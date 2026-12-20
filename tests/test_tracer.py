"""Unit tests for tracegraph_engine.tracer module."""

import os
import tempfile
import pytest

from tracegraph_engine.tracer import (
    EventKind,
    PythonTracer,
    TraceResult,
)


def test_basic_line_tracing():
    code = """
a = 5
b = 10
c = a + b
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_basic>")

    assert result.error is None
    assert len(result.frames) > 0
    assert result.total_steps == len(result.frames)

    # Check variable evolution
    final_frame = result.frames[-1]
    assert final_frame.local_scope.get("a") == 5
    assert final_frame.local_scope.get("b") == 10
    assert final_frame.local_scope.get("c") == 15


def test_loop_tracing():
    code = """
total = 0
for i in range(3):
    total += i
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_loop>")

    assert result.error is None
    # Check that loop iterations produced multiple line events
    line_events = [f for f in result.frames if f.event_type == EventKind.LINE]
    assert len(line_events) >= 5

    final_frame = result.frames[-1]
    assert final_frame.local_scope.get("total") == 3
    assert final_frame.local_scope.get("i") == 2


def test_function_call_and_return():
    code = """
def add(x, y):
    return x + y

res = add(10, 20)
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_func>")

    assert result.error is None
    events = [f.event_type for f in result.frames]
    assert EventKind.CALL in events
    assert EventKind.RETURN in events

    # Find the return event of add
    return_frame = [f for f in result.frames if f.event_type == EventKind.RETURN][0]
    assert return_frame.function_name == "add"
    assert return_frame.return_value == 30

    final_frame = result.frames[-1]
    assert final_frame.local_scope.get("res") == 30


def test_recursion_call_stack():
    code = """
def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

res = fact(3)
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_recursion>")

    assert result.error is None
    # Check maximum call stack depth reached during recursion
    max_stack_depth = max(len(f.call_stack) for f in result.frames)
    assert max_stack_depth >= 3

    final_frame = result.frames[-1]
    assert final_frame.local_scope.get("res") == 6


def test_exception_tracing():
    code = """
a = 10
b = 0
res = a / b
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_exception>")

    assert result.error is not None
    assert "ZeroDivisionError" in result.error

    exception_frames = [f for f in result.frames if f.event_type == EventKind.EXCEPTION]
    assert len(exception_frames) > 0
    exc_frame = exception_frames[0]
    assert exc_frame.exception_info is not None
    assert exc_frame.exception_info[0] == "ZeroDivisionError"


def test_stdout_capture():
    code = """
print("hello world")
x = 42
print("value is", x)
"""
    tracer = PythonTracer()
    result = tracer.run_code(code, filename="<test_stdout>")

    assert result.error is None
    assert "hello world\nvalue is 42\n" in result.stdout

    # Verify cumulative stdout on final frame
    final_frame = result.frames[-1]
    assert "hello world\nvalue is 42\n" in final_frame.stdout


def test_max_steps_exceeded():
    code = """
i = 0
while True:
    i += 1
"""
    tracer = PythonTracer(max_steps=50)
    result = tracer.run_code(code, filename="<test_infinite>")

    assert result.error is not None
    assert "exceeded maximum step limit (50 steps)" in result.error
    assert result.total_steps == 50
    assert len(result.frames) == 50


def test_file_tracing():
    code = """
x = 100
y = 200
ans = x + y
"""
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
        f.write(code)
        temp_filename = f.name

    try:
        tracer = PythonTracer()
        result = tracer.run_file(temp_filename)

        assert result.error is None
        assert len(result.frames) > 0
        final_frame = result.frames[-1]
        assert final_frame.local_scope.get("ans") == 300
    finally:
        if os.path.exists(temp_filename):
            os.remove(temp_filename)


def test_recorded_containers_are_not_changed_by_later_steps():
    code = "from collections import deque\nq = deque([1])\nq.append(2)\nq.clear()\n"
    result = PythonTracer().run_code(code, filename="<history>")
    history = [list(f.local_scope["q"]) for f in result.frames if "q" in f.local_scope]

    assert history == [[1], [1, 2], []]
