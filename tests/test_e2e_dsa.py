"""Runs every bundled example through the real CLI and checks what a learner would see."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

from tracegraph_engine.state import StateReconstructor

ROOT = Path(__file__).resolve().parent.parent
EXAMPLES = ROOT / "examples"


def reject_constant(name):
    raise AssertionError(f"{name} is not valid JSON")


def trace(path, stdin=None):
    arguments = [sys.executable, "-m", "tracegraph_engine.cli", str(path), "20", "5000"]
    if stdin is not None:
        arguments.append("--source-stdin")
    completed = subprocess.run(
        arguments, cwd=ROOT, input=stdin, capture_output=True, text=True, check=False
    )
    lines = completed.stdout.splitlines()
    for line in lines:
        json.loads(line, parse_constant=reject_constant)
    reconstructor = StateReconstructor(lines)
    return reconstructor.header, reconstructor.reconstruct_all_frames()


def models(frames, kind):
    return [m for f in frames for m in f["visual_models"].values() if m["kind"] == kind]


EXPECTED = {
    "binary_search": ("5", "array"),
    "bubble_sort": ("[1, 2, 3, 5, 7, 9]", "array"),
    "merge_sort": ("[1, 2, 3, 5, 7, 9]", "array"),
    "sliding_window": ("9", "array"),
    "two_sum": ("[1, 3]", "hash_map"),
    "reverse_linked_list": ("[4, 3, 2, 1]", "linked_list"),
    "binary_search_tree": ("[1, 3, 6, 8, 10, 14]", "tree"),
    "breadth_first_search": ("['A', 'B', 'C', 'D', 'E', 'F']", "graph"),
    "depth_first_search": ("['A', 'B', 'D', 'F', 'C', 'E']", "graph"),
    "dijkstra": ("{'A': 0, 'B': 3, 'C': 1, 'D': 4}", "graph"),
    "knapsack": ("9", "matrix"),
    "fibonacci": ("8", "generic_object"),
}


def test_every_bundled_example_has_an_expectation():
    assert {p.stem for p in EXAMPLES.glob("*.py")} == set(EXPECTED)


@pytest.mark.parametrize("name", sorted(EXPECTED))
def test_example_traces_cleanly(name):
    output, kind = EXPECTED[name]
    header, frames = trace(EXAMPLES / f"{name}.py")

    assert header["error"] is None
    assert header["stdout"].strip().splitlines()[-1] == output
    assert len(frames) == header["total_steps"]
    assert all(f["insight"]["text"] for f in frames)
    if name != "fibonacci":
        assert models(frames, kind), f"no {kind} was drawn"


def test_queue_history_shows_each_state_not_just_the_last():
    _, frames = trace(EXAMPLES / "breadth_first_search.py")
    states = [m["elements"] for m in models(frames, "queue")]

    assert states[0] == ["A"]
    assert states[-1] == []
    assert ["B", "C"] in states


def test_knapsack_highlights_the_cell_the_loops_point_at():
    _, frames = trace(EXAMPLES / "knapsack.py")
    cursors = {}
    for frame in frames:
        for table in models([frame], "matrix"):
            if table["active_cell"]:
                names = (table["row_var"], table["col_var"])
                cursors.setdefault(names, set()).add(frame["insight"]["source"].split(" ")[0])

    # `n` and `capacity` index the table only in the final `return`.
    assert set(cursors) == {("i", "c"), ("n", "capacity")}
    assert cursors[("n", "capacity")] <= {"return", ""}


def test_binary_search_marks_bounds_but_not_unrelated_integers():
    _, frames = trace(EXAMPLES / "binary_search.py")
    names = {p["name"] for m in models(frames, "array") for p in m["pointers"]}

    assert names == {"lo", "mid", "hi"}


def test_recursion_keeps_the_callers_whole_tree_in_view():
    _, frames = trace(EXAMPLES / "binary_search_tree.py")
    deep = [f for f in frames if f["function_name"] == "insert" and len(f["call_stack"]) > 3]

    assert deep
    for frame in deep:
        local = frame["visual_models"].get("root")
        outer = frame["outer_models"]["root"]
        assert local is None or len(outer["nodes"]) > len(local["nodes"])


def test_unsaved_source_is_traced_under_the_real_file_name():
    header, frames = trace(EXAMPLES / "fibonacci.py", stdin="x = 41\nx += 1\nprint(x)\n")

    assert header["stdout"] == "42\n"
    assert frames[0]["file_name"] == str(EXAMPLES / "fibonacci.py")


def test_code_from_a_tab_that_was_never_saved_keeps_the_tab_name():
    header, frames = trace("Untitled-1", stdin="print(1)\n")

    assert header["error"] is None
    assert frames[0]["file_name"] == "Untitled-1"
