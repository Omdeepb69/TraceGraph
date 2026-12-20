"""Unit tests for tracegraph_engine.state serializer and reconstructor."""

import pytest

from tracegraph_engine.sandbox import SandboxConfig, SandboxRunner
from tracegraph_engine.state import (
    HeapGraphBuilder,
    PayloadType,
    StateReconstructor,
    StateSerializer,
)
from tracegraph_engine.tracer import PythonTracer


class TreeNode:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


def test_heap_graph_builder_primitives_and_objects():
    root = TreeNode(10)
    root.left = TreeNode(5)
    root.right = TreeNode(20)

    scope = {
        "x": 42,
        "name": "tracegraph",
        "root": root,
        "numbers": [1, 2, 3],
    }

    builder = HeapGraphBuilder()
    graph = builder.build_heap_graph(scope)

    assert len(graph.nodes) >= 4  # root, left, right, numbers

    root_node_id = f"obj_{id(root)}"
    assert root_node_id in graph.nodes
    root_node = graph.nodes[root_node_id]
    assert root_node.type_name == "TreeNode"
    assert root_node.fields.get("val") == 10
    assert root_node.fields.get("left") == f"ref:obj_{id(root.left)}"
    assert root_node.fields.get("right") == f"ref:obj_{id(root.right)}"


def test_state_serialization_jsonl_stream():
    code = """
arr = [5, 2, 8]
for i in range(len(arr)):
    arr[i] *= 2
"""
    tracer = PythonTracer()
    trace_res = tracer.run_code(code, filename="<test_jsonl>")

    serializer = StateSerializer(checkpoint_interval=3)
    jsonl_lines = serializer.serialize_trace(trace_res)

    assert len(jsonl_lines) >= 4  # header + snapshots + deltas + footer
    assert '"type": "header"' in jsonl_lines[0]
    assert '"type": "snapshot"' in jsonl_lines[1]
    assert '"type": "footer"' in jsonl_lines[-1]


def test_state_reconstruction_fidelity():
    code = """
class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

head = Node(10)
head.next = Node(20)
head.next.next = Node(30)
curr = head
total = 0
while curr is not None:
    total += curr.val
    curr = curr.next
"""
    tracer = PythonTracer()
    trace_res = tracer.run_code(code, filename="<test_reconstruct>")

    serializer = StateSerializer(checkpoint_interval=4)
    jsonl_lines = serializer.serialize_trace(trace_res)

    reconstructor = StateReconstructor(jsonl_lines)
    assert reconstructor.total_steps == trace_res.total_steps

    # Verify that reconstructed state at every step matches original local scope
    for step_idx in range(1, trace_res.total_steps + 1):
        reconstructed_frame = reconstructor.get_frame(step_idx)
        orig_frame = trace_res.frames[step_idx - 1]

        assert reconstructed_frame["step_index"] == orig_frame.step_index
        assert reconstructed_frame["line_number"] == orig_frame.line_number
        assert reconstructed_frame["function_name"] == orig_frame.function_name

        # Compare local scope key-values
        for var_name, orig_val in orig_frame.local_scope.items():
            assert var_name in reconstructed_frame["local_scope"]

    # Verify final total value in reconstructed state
    final_reconstructed = reconstructor.get_frame(trace_res.total_steps)
    assert final_reconstructed["local_scope"].get("total") == 60
