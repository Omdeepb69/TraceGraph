"""Turns recorded trace frames into plain-language explanations of each step.

A ``line`` event is recorded *before* its line runs, so a step is explained by
combining the values recorded with it and the state recorded when the same
activation next reports.
"""

import ast
from collections import deque
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Type

from tracegraph_engine.analyzer.source_index import (
    SourceIndex,
    outer_subscripts,
    unwrap_subscript,
)
from tracegraph_engine.narration.evaluator import (
    Unresolved,
    describe,
    describe_argument,
    evaluate,
    is_primitive,
    substitute,
    try_evaluate,
)
from tracegraph_engine.narration.types import Access, InsightKind, StepInsight
from tracegraph_engine.tracer.types import ObjectProxy, TraceFrame

MODULE_FRAME = "<module>"
CONSTRUCTOR = "__init__"
_UNKNOWN = object()


@dataclass
class StepContext:
    """Everything an explainer may look at for one ``line`` event."""

    scope: Mapping[str, Any]
    next_line: Optional[int]
    next_scope: Optional[Mapping[str, Any]]
    enters_function: bool
    leaves_function: bool

    def value_after(self, node: ast.expr) -> Any:
        if self.next_scope is None or self.enters_function:
            return _UNKNOWN
        return try_evaluate(node, self.next_scope, _UNKNOWN)


Explainer = Callable[[Any, StepContext], StepInsight]
_EXPLAINERS: Dict[Type[ast.stmt], Explainer] = {}


def explains(*statement_types: Type[ast.stmt]) -> Callable[[Explainer], Explainer]:
    """Registers an explainer for the given statement types."""

    def register(explainer: Explainer) -> Explainer:
        for statement_type in statement_types:
            _EXPLAINERS[statement_type] = explainer
        return explainer

    return register


def _accesses(nodes: Sequence[ast.AST], scope: Mapping[str, Any], written: bool) -> List[Access]:
    found: List[Access] = []
    wanted = ast.Store if written else ast.Load
    for node in nodes:
        for subscript in outer_subscripts(node):
            base, indices = unwrap_subscript(subscript)
            if not isinstance(subscript.ctx, wanted) or not isinstance(base, (ast.Name, ast.Attribute)):
                continue
            try:
                path = [evaluate(index, scope) for index in indices]
            except Unresolved:
                continue
            if not all(isinstance(part, (int, str)) for part in path):
                path = [describe(part) for part in path]
            container = try_evaluate(base, scope)
            if len(path) == 1 and isinstance(path[0], int) and path[0] < 0 and isinstance(container, (list, tuple)):
                path = [len(container) + path[0]]
            access = Access(target=ast.unparse(base), path=path)
            if access not in found:
                found.append(access)
    return found


def _show(value: Any) -> str:
    return f"`{describe(value)}`"


def _in_lines(line: Optional[int], body: Sequence[ast.stmt]) -> bool:
    return line is not None and body[0].lineno <= line <= (body[-1].end_lineno or body[-1].lineno)


def _entered_body(node: Any, context: StepContext, header_end: int) -> Optional[bool]:
    """Whether control went into the body, judged by where execution actually went."""
    if context.enters_function:
        return None
    if context.leaves_function and node.body[0].lineno > header_end:
        return False
    if context.next_line is None:
        return None
    if node.lineno <= context.next_line <= header_end:
        return None
    return _in_lines(context.next_line, node.body)


def _state_of(test: ast.expr, context: StepContext, outcome: bool) -> str:
    """Says what a condition's outcome means, e.g. "`queue` is empty" instead of "is false"."""
    source = ast.unparse(test)
    subject = test.operand if isinstance(test, ast.UnaryOp) and isinstance(test.op, ast.Not) else test
    if isinstance(subject, (ast.Name, ast.Attribute)):
        value = try_evaluate(subject, context.scope, _UNKNOWN)
        name = ast.unparse(subject)
        if value is None:
            return f"`{name}` is `None`"
        if isinstance(value, (list, tuple, set, dict, deque, str)):
            return f"`{name}` still has items" if value else f"`{name}` is empty"
        if isinstance(value, ObjectProxy):
            return f"`{name}` is {_show(value)}, not `None`"
    return f"`{source}` is {'true' if outcome else 'false'}"


@explains(ast.If, ast.While)
def _explain_condition(node: Any, context: StepContext) -> StepInsight:
    outcome = _entered_body(node, context, node.test.end_lineno or node.lineno)
    if outcome is None:
        value = try_evaluate(node.test, context.scope, _UNKNOWN)
        outcome = None if value is _UNKNOWN else bool(value)

    source = ast.unparse(node.test)
    is_loop = isinstance(node, ast.While)
    if outcome is None:
        text = f"Check whether `{source}`"
    else:
        if is_loop:
            consequence = "go round again" if outcome else "the loop ends"
        elif outcome:
            consequence = "run the block below"
        else:
            consequence = "go to the `else`" if node.orelse else "skip it"
        text = f"{_state_of(node.test, context, outcome)}, so {consequence}"
    return StepInsight(
        kind=InsightKind.CONDITION,
        text=text,
        source=f"{'while' if is_loop else 'if'} {source}",
        substituted=substitute(node.test, context.scope),
        outcome=outcome,
        reads=_accesses([node.test], context.scope, written=False),
    )


@explains(ast.For)
def _explain_for(node: ast.For, context: StepContext) -> StepInsight:
    target, iterable = ast.unparse(node.target), ast.unparse(node.iter)
    entered = _entered_body(node, context, node.iter.end_lineno or node.lineno)
    result = None
    if entered:
        value = context.value_after(node.target)
        result = None if value is _UNKNOWN else describe(value)
        text = f"Next `{target}` is `{result}`" if result else f"Take the next `{target}`"
    elif entered is False:
        text = f"No more items in `{iterable}`, so the loop ends"
    else:
        text = f"Go through `{iterable}`"
    return StepInsight(
        kind=InsightKind.LOOP,
        text=text,
        source=f"for {target} in {iterable}",
        substituted=substitute(node.iter, context.scope),
        result=result,
        outcome=entered,
        reads=_accesses([node.iter], context.scope, written=False),
    )


def _swapped_pair(node: ast.Assign) -> Optional[List[ast.expr]]:
    target, value = node.targets[0], node.value
    if not isinstance(target, ast.Tuple) or not isinstance(value, ast.Tuple):
        return None
    if len(target.elts) != 2 or len(value.elts) != 2:
        return None
    left, right = (ast.unparse(element) for element in target.elts)
    crossed = [ast.unparse(element) for element in value.elts] == [right, left]
    return list(target.elts) if crossed else None


@explains(ast.Assign, ast.AnnAssign)
def _explain_assign(node: Any, context: StepContext) -> StepInsight:
    if node.value is None:
        return StepInsight(kind=InsightKind.DEFINE, text=f"Declare `{ast.unparse(node)}`", source=ast.unparse(node))

    targets = node.targets if isinstance(node, ast.Assign) else [node.target]
    insight = StepInsight(
        kind=InsightKind.ASSIGN,
        text="",
        source=ast.unparse(node),
        substituted=substitute(node.value, context.scope),
        reads=_accesses([node.value], context.scope, written=False),
        writes=_accesses(targets, context.scope, written=True),
    )

    pair = _swapped_pair(node) if isinstance(node, ast.Assign) else None
    if pair is not None:
        left, right = (try_evaluate(side, context.scope, _UNKNOWN) for side in pair)
        insight.kind = InsightKind.SWAP
        insight.substituted = None
        insight.text = f"Swap `{ast.unparse(pair[0])}` and `{ast.unparse(pair[1])}`"
        if left is not _UNKNOWN and right is not _UNKNOWN:
            insight.text += f": {_show(left)} and {_show(right)} trade places"
        return insight

    called = _called_function(node.value) if context.enters_function else None
    if called is not None:
        insight.text = f"To get `{ast.unparse(targets[0])}`, first call `{called}`"
        return insight

    target = targets[0]
    target_text = ast.unparse(target)
    if isinstance(target, ast.Tuple):
        after = [context.value_after(element) for element in target.elts]
        if any(value is _UNKNOWN for value in after):
            insight.text = f"Set `{target_text}` together"
        else:
            parts = ", ".join(f"`{ast.unparse(e)}` = {_show(v)}" for e, v in zip(target.elts, after))
            removal = _explain_removal(node.value, context)
            insight.text = f"{removal}: {parts}" if removal else f"Set {parts}"
        return insight

    removal = _explain_removal(node.value, context)
    value = context.value_after(target)
    if value is not _UNKNOWN:
        insight.result = describe(value)
    if isinstance(target, ast.Attribute):
        owner = describe(try_evaluate(target.value, context.scope))
        owner_text = f"`{target_text}`" if owner.endswith("()") else f"`{owner}.{target.attr}`"
        verb = "Point" if value is None or isinstance(value, ObjectProxy) else "Set"
        joiner = "at" if verb == "Point" else "to"
        shown = "nothing (`None`)" if value is None else _show(value)
        insight.text = f"{verb} {owner_text} {joiner} {shown}" if value is not _UNKNOWN else f"Set `{target_text}`"
    elif removal is not None:
        insight.text = f"{removal} and call it `{target_text}`"
        if insight.result:
            insight.text += f": `{insight.result}`"
    elif insight.result is None:
        insight.text = f"Set `{target_text}`"
    elif isinstance(target, ast.Name) and target.id in context.scope:
        before = context.scope[target.id]
        changed = is_primitive(before) and describe(before) != insight.result
        insight.text = (
            f"`{target_text}` goes from {_show(before)} to `{insight.result}`"
            if changed
            else f"Set `{target_text}` to `{insight.result}`"
        )
    elif _is_empty(value):
        insight.text = f"Start with `{target_text}` empty"
    else:
        insight.text = f"Set `{target_text}` to `{insight.result}`"
    return insight


def _is_empty(value: Any) -> bool:
    return isinstance(value, (list, dict, set)) and not value


@explains(ast.AugAssign)
def _explain_augmented(node: ast.AugAssign, context: StepContext) -> StepInsight:
    target = ast.unparse(node.target)
    before, after = try_evaluate(node.target, context.scope, _UNKNOWN), context.value_after(node.target)
    result = None if after is _UNKNOWN else describe(after)
    expression = ast.BinOp(left=node.target, op=node.op, right=node.value)
    if result is not None and before is not _UNKNOWN:
        text = f"`{target}` goes from {_show(before)} to `{result}`"
    else:
        text = f"Update `{target}`"
    writes = _accesses([node.target], context.scope, written=True)
    return StepInsight(
        kind=InsightKind.ASSIGN,
        text=text,
        source=ast.unparse(node),
        substituted=substitute(expression, context.scope),
        result=result,
        reads=_accesses([node.value], context.scope, written=False),
        writes=writes,
    )


_METHOD_PHRASES: Dict[str, str] = {
    "append": "Add {args} to the end of `{owner}`",
    "appendleft": "Add {args} to the front of `{owner}`",
    "push": "Push {args} onto `{owner}`",
    "add": "Add {args} to `{owner}`",
    "insert": "Insert {args} into `{owner}`",
    "extend": "Add every item of {args} to `{owner}`",
    "remove": "Remove {args} from `{owner}`",
    "discard": "Remove {args} from `{owner}`",
    "sort": "Sort `{owner}`",
    "reverse": "Reverse `{owner}`",
    "clear": "Empty `{owner}`",
}
_FUNCTION_PHRASES: Dict[str, str] = {
    "heappush": "Push {rest} onto the heap `{first}`",
    "heapify": "Rearrange `{first}` into a heap",
    "print": "Print {args}",
}


def _argument_text(node: ast.expr, context: StepContext) -> str:
    value = try_evaluate(node, context.scope, _UNKNOWN)
    return f"`{ast.unparse(node)}`" if value is _UNKNOWN else _show(value)


def _called_function(node: ast.expr) -> Optional[str]:
    """Source of the outermost call in an expression that is about to enter user code."""
    for child in ast.walk(node):
        if isinstance(child, ast.Call):
            return ast.unparse(child)
    return None


def _explain_removal(node: ast.expr, context: StepContext) -> Optional[str]:
    if not isinstance(node, ast.Call):
        return None
    if isinstance(node.func, ast.Attribute):
        owner = ast.unparse(node.func.value)
        if node.func.attr == "popleft":
            return f"Take the front item off `{owner}`"
        if node.func.attr == "pop" and not node.args:
            return f"Take the last item off `{owner}`"
        if node.func.attr == "pop":
            return f"Remove {_argument_text(node.args[0], context)} from `{owner}`"
    if ast.unparse(node.func).endswith("heappop") and node.args:
        return f"Take the smallest item off the heap `{ast.unparse(node.args[0])}`"
    return None


@explains(ast.Expr)
def _explain_expression(node: ast.Expr, context: StepContext) -> StepInsight:
    source = ast.unparse(node.value)
    insight = StepInsight(
        kind=InsightKind.OPERATION,
        text=f"Run `{source}`",
        source=source,
        reads=_accesses([node.value], context.scope, written=False),
    )
    if isinstance(node.value, ast.Constant):
        insight.kind = InsightKind.DEFINE
        insight.text = "A note for people reading the code"
        return insight

    call = node.value
    if not isinstance(call, ast.Call):
        return insight
    if context.enters_function:
        insight.text = f"Call `{_called_function(call)}`"
        return insight

    removal = _explain_removal(call, context)
    arguments = [_argument_text(argument, context) for argument in call.args]
    if removal is not None:
        insight.text = removal
    elif isinstance(call.func, ast.Attribute) and call.func.attr in _METHOD_PHRASES:
        phrase = _METHOD_PHRASES[call.func.attr]
        if arguments or "{args}" not in phrase:
            insight.text = phrase.format(args=", ".join(arguments), owner=ast.unparse(call.func.value))
            return insight
    name = ast.unparse(call.func).rsplit(".", 1)[-1]
    if removal is None and name in _FUNCTION_PHRASES and arguments:
        insight.text = _FUNCTION_PHRASES[name].format(
            args=", ".join(arguments), rest=", ".join(arguments[1:]), first=ast.unparse(call.args[0])
        )
    return insight


@explains(ast.Return)
def _explain_return(node: ast.Return, context: StepContext) -> StepInsight:
    if node.value is None:
        return StepInsight(kind=InsightKind.STATEMENT, text="Return to the caller", source="return")
    source = ast.unparse(node.value)
    called = _called_function(node.value) if context.enters_function else None
    return StepInsight(
        kind=InsightKind.STATEMENT,
        text=f"Before returning, call `{called}`" if called else f"Work out `{source}` and return it",
        source=ast.unparse(node),
        substituted=substitute(node.value, context.scope),
        reads=_accesses([node.value], context.scope, written=False),
    )


@explains(ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
def _explain_definition(node: Any, context: StepContext) -> StepInsight:
    noun = "class" if isinstance(node, ast.ClassDef) else "function"
    return StepInsight(
        kind=InsightKind.DEFINE,
        text=f"Define the {noun} `{node.name}` (nothing runs yet)",
        source=f"{'class' if noun == 'class' else 'def'} {node.name}",
    )


@explains(ast.Import, ast.ImportFrom)
def _explain_import(node: Any, context: StepContext) -> StepInsight:
    names = ", ".join(f"`{alias.asname or alias.name}`" for alias in node.names)
    return StepInsight(kind=InsightKind.DEFINE, text=f"Import {names}", source=ast.unparse(node))


@explains(ast.Break)
def _explain_break(node: ast.Break, context: StepContext) -> StepInsight:
    return StepInsight(kind=InsightKind.STATEMENT, text="Leave the loop early", source="break")


@explains(ast.Continue)
def _explain_continue(node: ast.Continue, context: StepContext) -> StepInsight:
    return StepInsight(kind=InsightKind.STATEMENT, text="Skip to the next time round the loop", source="continue")


def _error_hint(statement: Optional[ast.stmt], scope: Mapping[str, Any]) -> Optional[str]:
    """Names the concrete value that made a failing line fail, when it can be found."""
    if statement is None:
        return None
    header = [getattr(statement, name) for name in ("test", "iter") if hasattr(statement, name)] or [statement]
    for node in (child for part in header for child in ast.walk(part)):
        if isinstance(node, ast.Attribute) and try_evaluate(node.value, scope, _UNKNOWN) is None:
            return f"`{ast.unparse(node.value)}` is `None` here, so it has no `.{node.attr}`."
        if not isinstance(node, ast.Subscript) or isinstance(node.slice, ast.Slice):
            continue
        container = try_evaluate(node.value, scope, _UNKNOWN)
        index = try_evaluate(node.slice, scope, _UNKNOWN)
        owner = ast.unparse(node.value)
        if container is None:
            return f"`{owner}` is `None` here, so it has no items."
        if isinstance(container, (list, tuple, str)) and isinstance(index, int):
            if not container:
                return f"`{owner}` is empty, so it has no index `{index}`."
            if not -len(container) <= index < len(container):
                return (
                    f"`{ast.unparse(node.slice)}` is `{index}`, but the last valid index "
                    f"of `{owner}` is `{len(container) - 1}`."
                )
        if isinstance(container, dict) and index is not _UNKNOWN and str(index) not in container:
            return f"`{owner}` has no key {_show(index)} yet."
    return None


def _owner_type(frame: TraceFrame) -> str:
    owner = frame.local_scope.get("self")
    return owner.__dict__["__type_name__"] if isinstance(owner, ObjectProxy) else "object"


class StepNarrator:
    """Explains every step of a trace using the program's own source and values."""

    def __init__(self, source: str) -> None:
        self._index = SourceIndex(source)

    def narrate(self, frames: Sequence[TraceFrame]) -> List[StepInsight]:
        """Returns one insight per frame, in order."""
        following = self._next_in_same_activation(frames)
        labels: Dict[int, str] = {}
        raising: Dict[int, bool] = {}
        insights: List[StepInsight] = []

        for position, frame in enumerate(frames):
            activation = frame.call_stack[-1].frame_id if frame.call_stack else 0
            if frame.event_type == "call":
                insight = self._narrate_call(frame)
                labels[activation] = insight.label or frame.function_name
            elif frame.event_type == "return":
                insight = self._narrate_return(frame, labels, activation, raising.get(activation, False))
            elif frame.event_type == "exception":
                insight = self._narrate_exception(frame)
            else:
                insight = self._narrate_line(frame, frames, position, following[position])
            raising[activation] = frame.event_type == "exception"
            insights.append(insight)
        return insights

    @staticmethod
    def _next_in_same_activation(frames: Sequence[TraceFrame]) -> List[Optional[TraceFrame]]:
        upcoming: Dict[int, TraceFrame] = {}
        following: List[Optional[TraceFrame]] = [None] * len(frames)
        for position in range(len(frames) - 1, -1, -1):
            frame = frames[position]
            activation = frame.call_stack[-1].frame_id if frame.call_stack else 0
            following[position] = upcoming.get(activation)
            upcoming[activation] = frame
        return following

    def _narrate_line(
        self,
        frame: TraceFrame,
        frames: Sequence[TraceFrame],
        position: int,
        following: Optional[TraceFrame],
    ) -> StepInsight:
        statement = self._index.statement_at(frame.line_number)
        if statement is None:
            return StepInsight(kind=InsightKind.STATEMENT, text=f"Run line {frame.line_number}")
        upcoming = frames[position + 1] if position + 1 < len(frames) else None
        enters = (
            upcoming is not None
            and upcoming.event_type == "call"
            and not self._index.is_class_body(upcoming.function_name, upcoming.line_number)
        )
        failed = following is not None and following.event_type == "exception"
        context = StepContext(
            scope=visible_scope(frame),
            next_line=following.line_number if following and following.event_type == "line" else None,
            next_scope=visible_scope(following) if following and not failed else None,
            enters_function=enters,
            leaves_function=following is not None and following.event_type == "return",
        )
        explainer = _EXPLAINERS.get(type(statement))
        if explainer is None:
            source = ast.unparse(statement).splitlines()[0]
            return StepInsight(kind=InsightKind.STATEMENT, text=f"Run `{source}`", source=source)
        return explainer(statement, context)

    def _narrate_call(self, frame: TraceFrame) -> StepInsight:
        name = frame.function_name
        if name == MODULE_FRAME:
            return StepInsight(kind=InsightKind.START, text="Start the program")
        if self._index.is_class_body(name, frame.line_number):
            return StepInsight(kind=InsightKind.DEFINE, text=f"Read the body of class `{name}`")
        received = {
            key: describe_argument(value) for key, value in frame.local_scope.items() if key != "self"
        }
        arguments = ", ".join(f"{key}={value}" for key, value in received.items())
        detail = f" with `{arguments}`" if arguments else ""
        if name == CONSTRUCTOR:
            return StepInsight(
                kind=InsightKind.OPERATION, text=f"Create a new `{_owner_type(frame)}`{detail}"
            )
        return StepInsight(
            kind=InsightKind.CALL,
            text=f"Enter `{name}`{detail}",
            source=f"def {name}",
            label=f"{name}({', '.join(received.values())})",
        )

    def _narrate_return(
        self, frame: TraceFrame, labels: Mapping[int, str], activation: int, raising: bool
    ) -> StepInsight:
        name = frame.function_name
        if name == MODULE_FRAME:
            text = "The program stops because of the error" if raising else "The program is finished"
            return StepInsight(kind=InsightKind.FINISH, text=text)
        if name == CONSTRUCTOR and not raising:
            built = describe(frame.local_scope.get("self"))
            return StepInsight(kind=InsightKind.OPERATION, text=f"The new `{built}` is ready")
        label = labels.get(activation, name)
        if label == name and name != CONSTRUCTOR:
            return StepInsight(kind=InsightKind.DEFINE, text=f"`{name}` is defined")
        if raising and frame.return_value is None:
            return StepInsight(kind=InsightKind.ERROR, text=f"`{label}` stops because of the error", label=label)
        result = describe(frame.return_value)
        text = (
            f"`{label}` is done"
            if frame.return_value is None
            else f"`{label}` returns `{result}`"
        )
        return StepInsight(kind=InsightKind.RETURN, text=text, result=result, label=label)

    def _narrate_exception(self, frame: TraceFrame) -> StepInsight:
        kind, message = frame.exception_info or ("Error", "")
        statement = self._index.statement_at(frame.line_number)
        return StepInsight(
            kind=InsightKind.ERROR,
            text=f"`{kind}`: {message}" if message else f"`{kind}`",
            source=ast.unparse(statement).splitlines()[0] if statement else "",
            hint=_error_hint(statement, visible_scope(frame)),
        )


def visible_scope(frame: TraceFrame) -> Dict[str, Any]:
    """Local variables plus the module-level ones the frame can see."""
    module = frame.call_stack[0] if frame.call_stack else None
    outer = module.local_scope if module and module.function_name == MODULE_FRAME else {}
    return {**outer, **frame.local_scope}
