"""Heap graph extractor inspects object identity and reference structures."""

import types
from typing import Any, Dict, List, Set, Tuple

from tracegraph_engine.state.types import HeapGraph, HeapNode


def is_primitive(val: Any) -> bool:
    """Returns True if value is a basic primitive that needs no heap node entry."""
    return val is None or isinstance(val, (int, float, str, bool))


def is_reference_object(val: Any) -> bool:
    """Returns True if object is a compound data structure or custom instance."""
    if is_primitive(val):
        return False
    if isinstance(val, (types.FunctionType, types.BuiltinFunctionType, types.MethodType, types.ModuleType, type)):
        return False
    return True


class HeapGraphBuilder:
    """Extracts object identity graphs from scope dictionaries."""

    def __init__(self) -> None:
        self.visited_ids: Set[int] = set()

    def build_heap_graph(self, scope: Dict[str, Any]) -> HeapGraph:
        """Traverses scope variables and returns HeapGraph of reference objects."""
        self.visited_ids = set()
        graph = HeapGraph()

        for var_name, var_val in scope.items():
            self._inspect_object(var_val, graph)

        return graph

    def _inspect_object(self, val: Any, graph: HeapGraph) -> Any:
        """Inspects an object, registers HeapNode if compound, and returns value/ref."""
        if not is_reference_object(val):
            return val

        obj_id = getattr(val, "__obj_id__", id(val))
        ref_id = f"ref:obj_{obj_id}"
        node_id = f"obj_{obj_id}"

        if obj_id in self.visited_ids:
            return ref_id

        self.visited_ids.add(obj_id)
        type_name = getattr(val, "__type_name__", type(val).__name__)

        node = HeapNode(
            object_id=node_id,
            type_name=type_name,
            repr_value=f"<{type_name} object at {hex(obj_id)}>" if not isinstance(val, (list, dict, set, tuple)) else str(val),
        )
        graph.nodes[node_id] = node

        if isinstance(val, (list, tuple)):
            for item in val:
                item_ref = self._inspect_object(item, graph)
                node.elements.append(item_ref)
        elif isinstance(val, set):
            for item in val:
                item_ref = self._inspect_object(item, graph)
                node.elements.append(item_ref)
        elif isinstance(val, dict):
            for k, v in val.items():
                k_key = str(k)
                v_ref = self._inspect_object(v, graph)
                node.entries[k_key] = v_ref
        elif hasattr(val, "__dict__"):
            for attr_name, attr_val in val.__dict__.items():
                if not attr_name.startswith("__"):
                    attr_ref = self._inspect_object(attr_val, graph)
                    node.fields[attr_name] = attr_ref
        elif hasattr(val, "__slots__"):
            for slot_name in getattr(val, "__slots__"):
                if hasattr(val, slot_name):
                    attr_val = getattr(val, slot_name)
                    attr_ref = self._inspect_object(attr_val, graph)
                    node.fields[slot_name] = attr_ref

        return ref_id
