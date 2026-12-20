"""Decides which variables beyond plain locals are worth drawing at a step."""

from typing import Any, Dict, Iterator, Optional, Set

from tracegraph_engine.analyzer.source_index import ScopeRoles
from tracegraph_engine.patterns import PatternContext, PatternRegistry
from tracegraph_engine.patterns.types import VisualModel
from tracegraph_engine.tracer.types import ObjectProxy, TraceFrame

_MODULE_FRAME = "<module>"
_LINK_FIELDS = ("left", "right", "next", "prev", "children")


def _links(value: Any) -> Iterator[ObjectProxy]:
    for name in _LINK_FIELDS:
        linked = value.__dict__.get(name)
        for candidate in linked if isinstance(linked, (list, tuple)) else [linked]:
            if isinstance(candidate, ObjectProxy):
                yield candidate


def _is_linked_node(value: Any) -> bool:
    return isinstance(value, ObjectProxy) and any(name in value.__dict__ for name in _LINK_FIELDS)


def _mark_reachable(value: Any, reached: Set[int]) -> None:
    pending = [value]
    while pending:
        node = pending.pop()
        node_id = node.__dict__["__obj_id__"]
        if node_id not in reached:
            reached.add(node_id)
            pending.extend(_links(node))


def visual_scope(frame: TraceFrame, roles: Optional[ScopeRoles]) -> Dict[str, Any]:
    """Locals, the module variables this function reads, and collections held by ``self``."""
    scope: Dict[str, Any] = {}
    module = frame.call_stack[0] if frame.call_stack else None
    if roles is not None and module is not None and module.function_name == _MODULE_FRAME:
        scope.update({k: v for k, v in module.local_scope.items() if k in roles.loaded_names})
    scope.update(frame.local_scope)

    for name, value in list(scope.items()):
        if isinstance(value, ObjectProxy) and not _is_linked_node(value):
            for attribute, held in value.__dict__.items():
                if isinstance(held, (list, dict, set, tuple)) or _is_linked_node(held):
                    scope[f"{name}.{attribute}"] = held
    return scope


def build_outer_models(frame: TraceFrame, registry: PatternRegistry) -> Dict[str, VisualModel]:
    """Models linked structures held by callers, so recursion keeps the whole tree in view."""
    reached: Set[int] = set()
    models: Dict[str, VisualModel] = {}
    for caller in frame.call_stack[:-1]:
        held = {
            name: value
            for name, value in caller.local_scope.items()
            if _is_linked_node(value) and value.__dict__["__obj_id__"] not in reached
        }
        context = PatternContext(local_scope=held, heap_graph={}, line_number=caller.line_number)
        for name, model in registry.build_visual_models(context).items():
            if held[name].__dict__["__obj_id__"] not in reached:
                _mark_reachable(held[name], reached)
                models.setdefault(name, model)
    return models
