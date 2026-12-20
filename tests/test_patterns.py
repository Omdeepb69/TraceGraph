"""Unit tests for tracegraph_engine.patterns module."""

from collections import deque
import pytest

from tracegraph_engine.patterns import (
    ArrayVisualModel,
    MatrixVisualModel,
    PatternContext,
    PatternRegistry,
    StackQueueVisualModel,
    VisualKind,
)


def test_array_recognizer_and_pointers():
    scope = {
        "arr": [5, 2, 8, 1],
        "i": 0,
        "j": 1,
    }
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=5)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "arr" in models
    arr_model = models["arr"]
    assert isinstance(arr_model, ArrayVisualModel)
    assert arr_model.kind == VisualKind.ARRAY
    assert arr_model.elements == [5, 2, 8, 1]

    # Verify pointer highlights
    ptr_names = {p.name: p.index for p in arr_model.pointers}
    assert ptr_names.get("i") == 0
    assert ptr_names.get("j") == 1


def test_sliding_window_recognition():
    scope = {
        "nums": [2, 3, 1, 2, 4, 3],
        "left": 1,
        "right": 4,
    }
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=12)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "nums" in models
    arr_model = models["nums"]
    assert arr_model.window is not None
    assert arr_model.window.left_index == 1
    assert arr_model.window.right_index == 4


def test_matrix_recognizer():
    scope = {
        "dp": [
            [0, 0, 0],
            [0, 1, 1],
            [0, 1, 2],
        ],
        "i": 1,
        "j": 2,
    }
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=18)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "dp" in models
    mat_model = models["dp"]
    assert isinstance(mat_model, MatrixVisualModel)
    assert mat_model.kind == VisualKind.MATRIX
    assert mat_model.rows == 3
    assert mat_model.cols == 3
    assert mat_model.active_cell == [1, 2]
    assert mat_model.row_var == "i"
    assert mat_model.col_var == "j"


def test_stack_queue_recognizers():
    scope = {
        "my_stack": [10, 20, 30],
        "my_queue": deque(["A", "B", "C"]),
    }
    ctx = PatternContext(local_scope=scope, heap_graph={}, line_number=25)

    registry = PatternRegistry()
    models = registry.build_visual_models(ctx)

    assert "my_stack" in models
    assert "my_queue" in models

    stack_model = models["my_stack"]
    assert isinstance(stack_model, StackQueueVisualModel)
    assert stack_model.kind == VisualKind.STACK
    assert stack_model.top_index == 2

    queue_model = models["my_queue"]
    assert isinstance(queue_model, StackQueueVisualModel)
    assert queue_model.kind == VisualKind.QUEUE
    assert queue_model.front_index == 0
    assert queue_model.rear_index == 2
