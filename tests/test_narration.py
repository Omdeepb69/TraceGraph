"""Unit tests for tracegraph_engine.narration: what learners are told about each step."""

import pytest

from tracegraph_engine.narration import StepNarrator
from tracegraph_engine.tracer import PythonTracer


def narrate(code):
    result = PythonTracer().run_code(code, filename="<lesson>")
    return result.frames, StepNarrator(code).narrate(result.frames)


def insights_at(code, line, event="line"):
    frames, insights = narrate(code)
    return [i for f, i in zip(frames, insights) if f.line_number == line and f.event_type == event]


def test_condition_shows_real_values_and_the_branch_taken():
    code = "arr = [5, 2]\nj = 0\nif arr[j] > arr[j + 1]:\n    done = True\n"
    [insight] = insights_at(code, 3)

    assert insight.kind == "condition"
    assert insight.substituted == "5 > 2"
    assert insight.outcome is True
    assert [a.path for a in insight.reads] == [[0], [1]]


def test_swap_is_recognised_as_one_action():
    code = "arr = [5, 2]\nj = 0\narr[j], arr[j + 1] = arr[j + 1], arr[j]\n"
    [insight] = insights_at(code, 3)

    assert insight.kind == "swap"
    assert "`5` and `2` trade places" in insight.text
    assert [a.path for a in insight.writes] == [[0], [1]]


def test_table_write_reports_cells_read_and_result():
    code = "dp = [[1, 4], [0, 0]]\ni = 1\nc = 1\ndp[i][c] = max(dp[i-1][c], dp[i-1][c-1] + 9)\n"
    [insight] = insights_at(code, 4)

    assert insight.result == "10"
    assert [a.path for a in insight.writes] == [[1, 1]]
    assert [a.path for a in insight.reads] == [[0, 1], [0, 0]]


def test_call_and_return_name_the_arguments():
    code = "def fib(n):\n    if n < 2:\n        return n\n    return fib(n-1) + fib(n-2)\nfib(2)\n"
    _, insights = narrate(code)

    labels = [i.label for i in insights if i.kind == "call"]
    returns = [i.text for i in insights if i.kind == "return"]
    assert labels == ["fib(2)", "fib(1)", "fib(0)"]
    assert returns == ["`fib(1)` returns `1`", "`fib(0)` returns `0`", "`fib(2)` returns `1`"]


def test_loop_end_is_reported_when_it_is_the_last_statement():
    code = "for v in [1]:\n    x = v\n"
    first, last = insights_at(code, 1)[-2:]

    assert (first.outcome, first.result) == (True, "1")
    assert last.outcome is False


def test_empty_container_condition_is_described_in_words():
    code = "queue = []\nwhile queue:\n    queue.pop()\n"
    [insight] = insights_at(code, 2)

    assert insight.text == "`queue` is empty, so the loop ends"


@pytest.mark.parametrize(
    ("code", "line", "expected"),
    [
        ("a = [1, 2]\ni = 2\nprint(a[i])\n", 3, "`i` is `2`, but the last valid index of `a` is `1`."),
        ("node = None\nnode.next\n", 2, "`node` is `None` here, so it has no `.next`."),
        ("seen = {}\nseen['x']\n", 2, "`seen` has no key `'x'` yet."),
    ],
)
def test_errors_name_the_value_at_fault(code, line, expected):
    [insight] = insights_at(code, line, event="exception")

    assert insight.hint == expected


def test_narration_never_runs_user_code_again():
    code = "calls = []\ndef probe():\n    calls.append(1)\n    return len(calls)\nif probe() == 1:\n    ok = True\n"
    frames, insights = narrate(code)

    assert len(insights) == len(frames)
    assert frames[-1].local_scope["calls"] == [1]
