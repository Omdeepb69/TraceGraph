"""Unit tests for complex pattern recognizers (Trees, Linked Lists, Graphs, Generic Objects)."""

from collections import deque
import pytest

from tracegraph_engine.patterns import (
    GenericObjectVisualModel,
    GraphVisualModel,
    LinkedListVisualModel,
    PatternContext,
    PatternRegistry,
    TreeVisualModel,
    VisualKind,
)


class TreeNode:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


class ListNode:
    def __init__(self, val):
        self.val = val
        self.next = None


class CustomClass:
    def __init__(self, name, age):
        self.name = name
        self.age = age


def test_binary_tree_recognition():
    root = TreeNode(10)
    root.left = TreeNode(5)
    root.right = TreeNode(20)

    scope = {"root": root}
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=10)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "root" in models
    tree_model = models["root"]
    assert isinstance(tree_model, TreeVisualModel)
    assert tree_model.kind == VisualKind.TREE
    assert tree_model.root_id is not None
    assert len(tree_model.nodes) == 3

    root_node = tree_model.nodes[tree_model.root_id]
    assert root_node.val == 10
    assert root_node.left_id is not None
    assert root_node.right_id is not None


def test_linked_list_recognition():
    head = ListNode(10)
    head.next = ListNode(20)
    head.next.next = ListNode(30)

    scope = {"head": head}
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=15)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "head" in models
    list_model = models["head"]
    assert isinstance(list_model, LinkedListVisualModel)
    assert list_model.kind == VisualKind.LINKED_LIST
    assert len(list_model.nodes) == 3
    assert list_model.nodes[0].val == 10
    assert list_model.nodes[1].val == 20
    assert list_model.nodes[2].val == 30


def test_graph_bfs_traversal_recognition():
    graph = {0: [1, 2], 1: [3], 2: [3], 3: []}
    scope = {
        "graph": graph,
        "visited": {0, 1},
        "queue": deque([2, 3]),
        "curr": 1,
    }
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=20)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "graph" in models
    graph_model = models["graph"]
    assert isinstance(graph_model, GraphVisualModel)
    assert graph_model.kind == VisualKind.GRAPH
    assert len(graph_model.nodes) == 4
    assert len(graph_model.edges) == 4

    node_map = {n.id: n for n in graph_model.nodes}
    assert node_map["0"].is_visited is True
    assert node_map["1"].is_visited is True
    assert node_map["1"].is_current is True
    assert node_map["2"].is_queued is True
    assert node_map["3"].is_queued is True


def test_generic_object_fallback():
    obj = CustomClass("TraceGraph", 2026)
    scope = {"user": obj}
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=25)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "user" in models
    gen_model = models["user"]
    assert isinstance(gen_model, GenericObjectVisualModel)
    assert gen_model.kind == VisualKind.GENERIC_OBJECT
    assert gen_model.fields.get("name") == "TraceGraph"
    assert gen_model.fields.get("age") == 2026


def build(scope):
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=1)
    return PatternRegistry().build_visual_models(ctx)


def test_weighted_graph_and_priority_queue():
    models = build({
        "routes": {"A": [("B", 4)], "B": [("A", 4)]},
        "heap": [(4, "B")],
    })
    graph = models["routes"]

    assert graph.kind == VisualKind.GRAPH
    assert [(e.source, e.target, e.weight) for e in graph.edges] == [("A", "B", 4), ("B", "A", 4)]
    assert {n.id for n in graph.nodes if n.is_queued} == {"B"}


def test_grouping_dictionary_is_a_hash_map_not_a_graph():
    models = build({"groups": {"aet": ["eat", "tea"]}, "seen": {2, 10}})

    assert models["groups"].kind == VisualKind.HASH_MAP
    assert models["seen"].kind == VisualKind.SET
    assert models["seen"].members == [2, 10]
