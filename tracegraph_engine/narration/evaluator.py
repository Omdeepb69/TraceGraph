"""Side-effect-free evaluation of expressions against recorded variable values.

User code is never re-executed: only arithmetic, comparisons, lookups and a few
pure builtins are interpreted, and anything else is reported as unresolved.
"""

import ast
import copy
import operator
from collections import deque
from typing import Any, Callable, Dict, List, Mapping, Optional, Type

from tracegraph_engine.tracer.types import ObjectProxy

MAX_EXPONENT = 64
MAX_TEXT_LENGTH = 24
MAX_LISTED_ITEMS = 6
MAX_ARGUMENT_LENGTH = 20
_LABEL_ATTRIBUTES = ("val", "value", "data", "key", "name")
_SEQUENCES = (list, tuple, deque)


class Unresolved(Exception):
    """The expression cannot be evaluated safely from recorded values."""


_ARITHMETIC: Dict[Type[ast.operator], Callable[[Any, Any], Any]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.BitAnd: operator.and_,
    ast.BitOr: operator.or_,
    ast.BitXor: operator.xor,
    ast.RShift: operator.rshift,
}
_COMPARISONS: Dict[Type[ast.cmpop], Callable[[Any, Any], bool]] = {
    ast.Eq: operator.eq,
    ast.NotEq: operator.ne,
    ast.Lt: operator.lt,
    ast.LtE: operator.le,
    ast.Gt: operator.gt,
    ast.GtE: operator.ge,
}
_PURE_BUILTINS: Dict[str, Callable[..., Any]] = {
    "abs": abs,
    "int": int,
    "len": len,
    "max": max,
    "min": min,
    "ord": ord,
    "sum": sum,
}


def is_primitive(value: Any) -> bool:
    return value is None or isinstance(value, (bool, int, float, str))


def _identity(value: Any) -> Any:
    return getattr(value, "__obj_id__", None)


def _lookup(container: Any, key: Any) -> Any:
    if isinstance(container, dict):
        # Recorded dictionaries store their keys as strings.
        if str(key) in container:
            return container[str(key)]
        raise Unresolved(key)
    if isinstance(container, (*_SEQUENCES, str)):
        try:
            return container[key]
        except (IndexError, TypeError) as exc:
            raise Unresolved(key) from exc
    raise Unresolved(key)


def _compare(op: ast.cmpop, left: Any, right: Any) -> bool:
    if isinstance(op, (ast.Is, ast.IsNot)):
        if left is None or right is None:
            same = left is right
        elif _identity(left) is not None and _identity(right) is not None:
            same = _identity(left) == _identity(right)
        else:
            raise Unresolved("identity")
        return same if isinstance(op, ast.Is) else not same
    if isinstance(op, (ast.In, ast.NotIn)):
        if isinstance(right, dict):
            found = str(left) in right
        elif is_primitive(left) and isinstance(right, (*_SEQUENCES, set, frozenset, str)):
            found = left in right
        else:
            raise Unresolved("membership")
        return found if isinstance(op, ast.In) else not found
    if isinstance(left, ObjectProxy) or isinstance(right, ObjectProxy):
        raise Unresolved("custom comparison")
    return _COMPARISONS[type(op)](left, right)


def evaluate(node: ast.expr, scope: Mapping[str, Any]) -> Any:
    """Returns the value of ``node``, or raises ``Unresolved``."""
    try:
        return _evaluate(node, scope)
    except (TypeError, ValueError, ArithmeticError, KeyError, RecursionError) as exc:
        raise Unresolved(str(exc)) from exc


def _evaluate(node: ast.expr, scope: Mapping[str, Any]) -> Any:
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.Name):
        if node.id in scope:
            return scope[node.id]
        raise Unresolved(node.id)
    if isinstance(node, (ast.Tuple, ast.List)):
        items = [_evaluate(element, scope) for element in node.elts]
        return tuple(items) if isinstance(node, ast.Tuple) else items
    if isinstance(node, ast.Attribute):
        owner = _evaluate(node.value, scope)
        if isinstance(owner, ObjectProxy) and node.attr in owner.__dict__:
            return owner.__dict__[node.attr]
        raise Unresolved(node.attr)
    if isinstance(node, ast.Subscript):
        container = _evaluate(node.value, scope)
        if isinstance(node.slice, ast.Slice):
            if not isinstance(container, (list, tuple, str)):
                raise Unresolved("slice")
            parts = (node.slice.lower, node.slice.upper, node.slice.step)
            return container[slice(*(p and _evaluate(p, scope) for p in parts))]
        return _lookup(container, _evaluate(node.slice, scope))
    if isinstance(node, ast.UnaryOp):
        operand = _evaluate(node.operand, scope)
        if isinstance(node.op, ast.Not):
            return not operand
        if isinstance(node.op, ast.USub):
            return -operand
        raise Unresolved("unary operator")
    if isinstance(node, ast.BinOp):
        return _binary(node, scope)
    if isinstance(node, ast.BoolOp):
        stops_on = isinstance(node.op, ast.Or)
        value: Any = None
        for part in node.values:
            value = _evaluate(part, scope)
            if bool(value) is stops_on:
                break
        return value
    if isinstance(node, ast.Compare):
        left = _evaluate(node.left, scope)
        for op, comparator in zip(node.ops, node.comparators):
            right = _evaluate(comparator, scope)
            if not _compare(op, left, right):
                return False
            left = right
        return True
    if isinstance(node, ast.IfExp):
        return _evaluate(node.body if _evaluate(node.test, scope) else node.orelse, scope)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        function = _PURE_BUILTINS.get(node.func.id)
        if function is not None and node.func.id not in scope:
            return function(*(_evaluate(argument, scope) for argument in node.args))
    raise Unresolved(type(node).__name__)


def _binary(node: ast.BinOp, scope: Mapping[str, Any]) -> Any:
    left, right = _evaluate(node.left, scope), _evaluate(node.right, scope)
    numeric = isinstance(left, (int, float)) and isinstance(right, (int, float))
    concatenation = isinstance(node.op, ast.Add) and type(left) is type(right)
    if not numeric and not (concatenation and isinstance(left, (str, list, tuple))):
        raise Unresolved("operands")
    if isinstance(node.op, ast.Pow) and abs(right) > MAX_EXPONENT:
        raise Unresolved("exponent")
    if type(node.op) not in _ARITHMETIC:
        raise Unresolved("operator")
    return _ARITHMETIC[type(node.op)](left, right)


def try_evaluate(node: ast.expr, scope: Mapping[str, Any], default: Any = None) -> Any:
    """Like ``evaluate`` but returns ``default`` when the value is unknown."""
    try:
        return evaluate(node, scope)
    except Unresolved:
        return default


def _grid_size(value: Any) -> Optional[str]:
    if not isinstance(value, list) or len(value) < 2:
        return None
    if not all(isinstance(row, list) and row and len(row) == len(value[0]) for row in value):
        return None
    return f"{len(value)} × {len(value[0])} grid"


def describe_argument(value: Any) -> str:
    """Formats a function argument, summarizing collections too long to read in a label."""
    text = describe(value)
    if len(text) <= MAX_ARGUMENT_LENGTH or not isinstance(value, (dict, set, frozenset, *_SEQUENCES)):
        return text
    opening, closing = ("{", "}") if isinstance(value, (dict, set, frozenset)) else ("[", "]")
    return f"{opening}{len(value)} items{closing}"


def describe(value: Any) -> str:
    """Formats a recorded value briefly, naming objects by what they hold."""
    if isinstance(value, ObjectProxy):
        type_name = value.__dict__.get("__type_name__", "object")
        for attribute in _LABEL_ATTRIBUTES:
            held = value.__dict__.get(attribute)
            if held is not None and is_primitive(held):
                return f"{type_name}({describe(held)})"
        return f"{type_name}()"
    if isinstance(value, float):
        return f"{value:.6g}".replace("inf", "∞")
    if is_primitive(value):
        text = repr(value)
        return text if len(text) <= MAX_TEXT_LENGTH else text[: MAX_TEXT_LENGTH - 1] + "…"
    grid = _grid_size(value)
    if grid is not None:
        return grid
    if isinstance(value, dict):
        items = [f"{key}: {describe_item(item)}" for key, item in value.items()]
        return _bracketed("{", items, "}")
    if isinstance(value, (set, frozenset)):
        return _bracketed("{", sorted(describe_item(item) for item in value), "}") if value else "set()"
    if isinstance(value, _SEQUENCES):
        opening, closing = ("(", ")") if isinstance(value, tuple) else ("[", "]")
        return _bracketed(opening, [describe_item(item) for item in value], closing)
    return type(value).__name__


def describe_item(value: Any) -> str:
    """Formats a value nested in a container, collapsing deeper containers."""
    if isinstance(value, tuple) and all(is_primitive(part) for part in value):
        return describe(value)
    if isinstance(value, (dict, set, frozenset, *_SEQUENCES)) and value:
        return "[…]" if isinstance(value, (list, deque)) else "{…}"
    return describe(value)


def _bracketed(opening: str, items: List[str], closing: str) -> str:
    shown = items[:MAX_LISTED_ITEMS]
    if len(items) > MAX_LISTED_ITEMS:
        shown.append("…")
    return opening + ", ".join(shown) + closing


class _ValueSubstituter(ast.NodeTransformer):
    def __init__(self, scope: Mapping[str, Any]) -> None:
        self._scope = scope

    def visit(self, node: ast.AST) -> ast.AST:
        if isinstance(node, (ast.Name, ast.Subscript, ast.Attribute, ast.Call)):
            try:
                value = evaluate(node, self._scope)
            except Unresolved:
                return self._visit_parts(node)
            if is_primitive(value) or isinstance(value, ObjectProxy):
                return ast.Name(id=describe(value), ctx=ast.Load())
            return node
        return self.generic_visit(node)

    def _visit_parts(self, node: ast.AST) -> ast.AST:
        if isinstance(node, ast.Call):
            node.args = [self.visit(argument) for argument in node.args]
            return node
        return self.generic_visit(node)


def substitute(node: ast.expr, scope: Mapping[str, Any]) -> Optional[str]:
    """Rewrites ``arr[j] > arr[j + 1]`` as ``9 > 1``; None when nothing changes."""
    original = ast.unparse(node)
    substituted = ast.unparse(_ValueSubstituter(scope).visit(copy.deepcopy(node)))
    return substituted if substituted != original else None
