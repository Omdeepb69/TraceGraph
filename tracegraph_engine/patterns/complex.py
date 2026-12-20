"""Recognizers for Trees, Linked Lists, Graphs, and Generic Custom Objects."""

from collections import deque
from typing import Any, Dict, List, Optional, Set, Tuple

from tracegraph_engine.patterns.types import (
    GenericObjectVisualModel,
    GraphEdgeModel,
    GraphNodeModel,
    GraphVisualModel,
    HashMapEntryModel,
    HashMapVisualModel,
    LinkedListNodeModel,
    LinkedListVisualModel,
    PatternContext,
    SetVisualModel,
    TreeNodeModel,
    TreeVisualModel,
    VisualKind,
    VisualModel,
)


class TreeRecognizer:
    """Recognizes Binary Trees and N-ary trees from root object pointer structures."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if not hasattr(value, "__dict__") and not hasattr(value, "__slots__"):
            return False
        # Must have tree pointer attributes (left/right or children)
        has_left_right = hasattr(value, "left") or hasattr(value, "right")
        has_children = hasattr(value, "children")
        return has_left_right or has_children

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        nodes: Dict[str, TreeNodeModel] = {}
        visited: Set[int] = set()

        root_id = self._build_node(value, nodes, visited)

        return TreeVisualModel(
            var_name=var_name,
            kind=VisualKind.TREE,
            raw_type=getattr(value, "__type_name__", type(value).__name__),
            root_id=root_id,
            nodes=nodes,
        )

    def _build_node(
        self, obj: Any, nodes: Dict[str, TreeNodeModel], visited: Set[int]
    ) -> Optional[str]:
        obj_id = getattr(obj, "__obj_id__", id(obj)) if obj is not None else None
        if obj is None or obj_id in visited:
            return None

        node_key = f"tree_node_{obj_id}"
        visited.add(obj_id)

        val = getattr(obj, "val", getattr(obj, "value", getattr(obj, "data", str(obj))))

        left_id: Optional[str] = None
        right_id: Optional[str] = None
        children_ids: List[str] = []

        if hasattr(obj, "left"):
            left_obj = getattr(obj, "left")
            left_id = self._build_node(left_obj, nodes, visited)
        if hasattr(obj, "right"):
            right_obj = getattr(obj, "right")
            right_id = self._build_node(right_obj, nodes, visited)
        if hasattr(obj, "children") and isinstance(getattr(obj, "children"), (list, tuple)):
            for child in getattr(obj, "children"):
                cid = self._build_node(child, nodes, visited)
                if cid:
                    children_ids.append(cid)

        node_model = TreeNodeModel(
            node_id=node_key,
            val=val,
            left_id=left_id,
            right_id=right_id,
            children_ids=children_ids,
        )
        nodes[node_key] = node_model
        return node_key


class LinkedListRecognizer:
    """Recognizes singly/doubly linked lists and detects orphan nodes."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if not hasattr(value, "__dict__") and not hasattr(value, "__slots__"):
            return False
        # Must have next pointer and NOT have left/right (which indicates a Tree)
        has_next = hasattr(value, "next")
        has_left_right = hasattr(value, "left") or hasattr(value, "right")
        return has_next and not has_left_right

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        nodes: List[LinkedListNodeModel] = []
        visited: Set[int] = set()

        curr = value
        head_id = f"node_{getattr(value, '__obj_id__', id(value))}" if value is not None else None

        while curr is not None and getattr(curr, "__obj_id__", id(curr)) not in visited:
            obj_id = getattr(curr, "__obj_id__", id(curr))
            visited.add(obj_id)
            node_key = f"node_{obj_id}"

            val = getattr(curr, "val", getattr(curr, "value", getattr(curr, "data", str(curr))))
            next_obj = getattr(curr, "next", None)
            prev_obj = getattr(curr, "prev", getattr(curr, "previous", None))

            next_id = f"node_{getattr(next_obj, '__obj_id__', id(next_obj))}" if next_obj is not None else None
            prev_id = f"node_{getattr(prev_obj, '__obj_id__', id(prev_obj))}" if prev_obj is not None else None

            node_model = LinkedListNodeModel(
                node_id=node_key,
                val=val,
                next_id=next_id,
                prev_id=prev_id,
                is_orphan=False,
            )
            nodes.append(node_model)
            curr = next_obj

        # Detect orphan nodes from heap_graph that match same type name but are not visited
        type_name = getattr(value, "__type_name__", type(value).__name__)
        orphan_nodes: List[LinkedListNodeModel] = []

        for h_id, h_node in context.heap_graph.items():
            if h_node.get("type_name") == type_name:
                try:
                    raw_ptr_id = int(h_id.replace("obj_", ""))
                    if raw_ptr_id not in visited:
                        val = h_node.get("fields", {}).get("val", h_node.get("repr_value"))
                        orphan_nodes.append(
                            LinkedListNodeModel(
                                node_id=f"orphan_{h_id}",
                                val=val,
                                is_orphan=True,
                            )
                        )
                except (ValueError, TypeError):
                    continue

        return LinkedListVisualModel(
            var_name=var_name,
            kind=VisualKind.LINKED_LIST,
            raw_type=type_name,
            head_id=head_id,
            nodes=nodes,
            orphan_nodes=orphan_nodes,
        )


class GraphRecognizer:
    """Recognizes adjacency map graph structures and evaluates BFS/DFS traversal state."""

    _NAME_HINTS = ("graph", "adj", "neighbor", "neighbour", "edges")
    _VISITED_HINTS = ("visited", "seen", "explored")
    _FRONTIER_HINTS = ("queue", "frontier", "stack", "heap")
    _FRONTIER_NAMES = ("q", "pq")
    _CURRENT_NAMES = ("curr", "current", "node", "u", "vertex")

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if not isinstance(value, dict) or len(value) == 0:
            return False
        if not all(isinstance(v, (list, set, tuple, dict)) for v in value.values()):
            return False
        if any(hint in var_name.lower() for hint in self._NAME_HINTS):
            return True
        # {"aet": ["eat", "tea"]} is a grouping, not a graph: its values are not keys.
        keys = {str(k) for k in value}
        targets = [t for neighbors in value.values() for t, _ in self._neighbors(neighbors)]
        return bool(targets) and sum(t in keys for t in targets) * 2 >= len(targets)

    @staticmethod
    def _neighbors(neighbors: Any) -> List[Tuple[str, Optional[float]]]:
        """Normalizes plain, (node, weight) and {node: weight} adjacency to pairs."""
        if isinstance(neighbors, dict):
            return [
                (str(n), w if isinstance(w, (int, float)) else None) for n, w in neighbors.items()
            ]
        pairs: List[Tuple[str, Optional[float]]] = []
        for item in neighbors:
            if isinstance(item, (tuple, list)) and len(item) == 2:
                node, weight = item
                pairs.append((str(node), weight if isinstance(weight, (int, float)) else None))
            else:
                pairs.append((str(item), None))
        return pairs

    @staticmethod
    def _mentioned_nodes(items: Any, node_ids: Set[str]) -> Set[str]:
        """Finds node ids in a container whose items may be nodes or (priority, node) tuples."""
        found: Set[str] = set()
        for item in items:
            if isinstance(item, (tuple, list)):
                # The node is conventionally last in (distance, node) and first in (node, depth).
                ordered = item if isinstance(item[0] if item else None, str) else reversed(item)
                found.update([str(part) for part in ordered if str(part) in node_ids][:1])
            elif str(item) in node_ids:
                found.add(str(item))
        return found

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        edges = [
            GraphEdgeModel(source=str(src), target=target, weight=weight)
            for src, neighbors in value.items()
            for target, weight in self._neighbors(neighbors)
        ]
        ordered_ids = list(dict.fromkeys([str(k) for k in value] + [e.target for e in edges]))
        node_ids = set(ordered_ids)

        visited: Set[str] = set()
        queued: Set[str] = set()
        current: Optional[str] = None
        for name, scoped in context.local_scope.items():
            lowered = name.lower().rsplit(".", 1)[-1]
            if isinstance(scoped, (list, set, tuple, deque)):
                if any(hint in lowered for hint in self._VISITED_HINTS):
                    visited |= self._mentioned_nodes(scoped, node_ids)
                elif lowered in self._FRONTIER_NAMES or any(
                    hint in lowered for hint in self._FRONTIER_HINTS
                ):
                    queued |= self._mentioned_nodes(scoped, node_ids)
            elif lowered in self._CURRENT_NAMES and str(scoped) in node_ids:
                current = str(scoped)

        return GraphVisualModel(
            var_name=var_name,
            kind=VisualKind.GRAPH,
            raw_type="dict",
            nodes=[
                GraphNodeModel(
                    id=node_id,
                    label=node_id,
                    is_visited=node_id in visited,
                    is_queued=node_id in queued,
                    is_current=node_id == current,
                )
                for node_id in ordered_ids
            ],
            edges=edges,
            current_node=current,
        )


class HashMapRecognizer:
    """Recognizes dictionaries used as lookup tables, counters or memos."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        return isinstance(value, dict)

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        return HashMapVisualModel(
            var_name=var_name,
            kind=VisualKind.HASH_MAP,
            raw_type=type(value).__name__,
            entries=[HashMapEntryModel(key=str(k), value=v) for k, v in value.items()],
        )


class SetRecognizer:
    """Recognizes sets, which most often record what has been seen."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        return isinstance(value, (set, frozenset))

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        return SetVisualModel(
            var_name=var_name,
            kind=VisualKind.SET,
            raw_type=type(value).__name__,
            members=sorted(value, key=lambda member: (type(member).__name__, str(member).zfill(12))),
        )


class GenericObjectRecognizer:
    """Fallback recognizer for arbitrary custom class instances."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        return hasattr(value, "__dict__") or hasattr(value, "__slots__")

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        fields: Dict[str, Any] = {}
        if hasattr(value, "__dict__"):
            for k, v in value.__dict__.items():
                if not k.startswith("__"):
                    fields[k] = str(v) if not isinstance(v, (int, float, str, bool, type(None))) else v
        elif hasattr(value, "__slots__"):
            for slot in getattr(value, "__slots__"):
                if hasattr(value, slot):
                    v = getattr(value, slot)
                    fields[slot] = str(v) if not isinstance(v, (int, float, str, bool, type(None))) else v

        return GenericObjectVisualModel(
            var_name=var_name,
            kind=VisualKind.GENERIC_OBJECT,
            raw_type=getattr(value, "__type_name__", type(value).__name__),
            fields=fields,
        )
