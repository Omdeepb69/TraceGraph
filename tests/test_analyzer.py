"""Unit tests for tracegraph_engine.analyzer module."""

import pytest
from tracegraph_engine.analyzer import ASTAnalyzer


def test_for_and_while_loop_extraction():
    code = """
arr = [5, 2, 8]
for i in range(len(arr)):
    print(arr[i])

left = 0
right = len(arr) - 1
while left < right:
    left += 1
"""
    analyzer = ASTAnalyzer()
    res = analyzer.analyze_code(code)

    assert len(res.loops) == 2

    # For loop check
    for_loop = res.loops[0]
    assert for_loop.loop_type == "for"
    assert for_loop.loop_vars == ["i"]
    assert "range(len(arr))" in for_loop.iterable_repr
    assert "arr" in for_loop.target_collections

    # While loop check
    while_loop = res.loops[1]
    assert while_loop.loop_type == "while"
    assert "left" in while_loop.loop_vars
    assert "right" in while_loop.loop_vars


def test_subscript_indexing_extraction():
    code = """
grid = [[0]*3 for _ in range(3)]
for i in range(3):
    for j in range(3):
        grid[i][j] = i + j
"""
    analyzer = ASTAnalyzer()
    res = analyzer.analyze_code(code)

    assert len(res.subscripts) > 0

    # Find 2D subscript for grid[i][j]
    grid_subs = [s for s in res.subscripts if s.target_name == "grid"]
    assert len(grid_subs) > 0
    matrix_sub = grid_subs[0]
    assert matrix_sub.target_name == "grid"
    assert matrix_sub.index_exprs == ["i", "j"]


def test_pointer_assignment_extraction():
    code = """
class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

head = Node(10)
head.next = Node(20)
head.next.next = Node(30)
"""
    analyzer = ASTAnalyzer()
    res = analyzer.analyze_code(code)

    assert len(res.pointer_assignments) >= 3

    # Check self.val and self.next in __init__
    # Check head.next and head.next.next assignments
    head_assigns = [p for p in res.pointer_assignments if "head" in p.target_name]
    assert len(head_assigns) >= 2
    assert head_assigns[0].target_name == "head"
    assert head_assigns[0].attribute_name == "next"
    assert head_assigns[0].value_expr == "Node(20)"


def test_line_metadata_aggregation():
    code = """
arr = [1, 2, 3]
for i in range(len(arr)):
    arr[i] *= 2
"""
    analyzer = ASTAnalyzer()
    res = analyzer.analyze_code(code)

    assert len(res.line_metadata) > 0
    # Line with for statement
    line_for = [meta for meta in res.line_metadata.values() if len(meta.loop_contexts) > 0][0]
    assert line_for.loop_contexts[0].loop_vars == ["i"]

    # Line with subscript arr[i]
    line_sub = [meta for meta in res.line_metadata.values() if len(meta.subscripts) > 0][0]
    assert line_sub.subscripts[0].target_name == "arr"
    assert line_sub.subscripts[0].index_exprs == ["i"]
