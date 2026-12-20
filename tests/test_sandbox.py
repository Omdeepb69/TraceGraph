"""Unit tests for tracegraph_engine.sandbox module."""

import os
import tempfile
import time
import pytest

from tracegraph_engine.sandbox import (
    SandboxConfig,
    SandboxRunner,
    SandboxStatus,
)


def test_sandbox_normal_execution():
    code = """
x = 10
y = 20
total = x + y
"""
    config = SandboxConfig(timeout_seconds=2.0, max_steps=100)
    response = SandboxRunner.run_code(code, filename="<test_normal>", config=config)

    assert response.status == SandboxStatus.SUCCESS
    assert response.trace_result is not None
    assert response.trace_result.error is None
    assert len(response.trace_result.frames) > 0
    final_frame = response.trace_result.frames[-1]
    assert final_frame.local_scope.get("total") == 30


def test_sandbox_timeout():
    code = """
import time
while True:
    time.sleep(0.01)
"""
    config = SandboxConfig(timeout_seconds=0.5, max_steps=10000)
    start_time = time.perf_counter()
    response = SandboxRunner.run_code(code, filename="<test_timeout>", config=config)
    elapsed = time.perf_counter() - start_time

    assert response.status == SandboxStatus.TIMEOUT
    assert response.trace_result is None
    assert "timed out after 0.5 seconds" in response.error_message
    assert elapsed >= 0.45


def test_sandbox_step_limit():
    code = """
i = 0
while True:
    i += 1
"""
    config = SandboxConfig(timeout_seconds=2.0, max_steps=30)
    response = SandboxRunner.run_code(code, filename="<test_steps>", config=config)

    assert response.status == SandboxStatus.STEP_LIMIT_EXCEEDED
    assert response.trace_result is not None
    assert "exceeded maximum step limit" in response.error_message
    assert response.trace_result.total_steps == 30


def test_sandbox_exception():
    code = """
def divide(a, b):
    return a / b

res = divide(10, 0)
"""
    config = SandboxConfig(timeout_seconds=2.0)
    response = SandboxRunner.run_code(code, filename="<test_exc>", config=config)

    assert response.status == SandboxStatus.EXCEPTION
    assert response.trace_result is not None
    assert "ZeroDivisionError" in response.error_message


def test_sandbox_stdout():
    code = """
print("Line 1 from sandbox")
print("Line 2 from sandbox")
"""
    config = SandboxConfig(timeout_seconds=2.0)
    response = SandboxRunner.run_code(code, filename="<test_stdout>", config=config)

    assert response.status == SandboxStatus.SUCCESS
    assert response.trace_result is not None
    assert "Line 1 from sandbox\nLine 2 from sandbox\n" in response.trace_result.stdout


def test_sandbox_file_execution():
    code = """
arr = [3, 1, 2]
arr.sort()
"""
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
        f.write(code)
        temp_filename = f.name

    try:
        config = SandboxConfig(timeout_seconds=2.0)
        response = SandboxRunner.run_file(temp_filename, config=config)

        assert response.status == SandboxStatus.SUCCESS
        assert response.trace_result is not None
        assert response.trace_result.frames[-1].local_scope.get("arr") == [1, 2, 3]
    finally:
        if os.path.exists(temp_filename):
            os.remove(temp_filename)


def test_sandbox_returns_results_larger_than_the_pipe_buffer():
    code = "rows = []\nfor i in range(150):\n    rows.append('x' * 100)\n"
    config = SandboxConfig(timeout_seconds=10.0)
    response = SandboxRunner.run_code(code, filename="<test_large>", config=config)

    assert response.status == SandboxStatus.SUCCESS
    assert len(response.trace_result.frames[-1].local_scope["rows"]) == 150


def test_sandbox_reports_a_child_that_dies_without_answering():
    code = "import os\nos._exit(3)\n"
    response = SandboxRunner.run_code(code, filename="<test_exit>", config=SandboxConfig())

    assert response.trace_result is None
    assert "exit code: 3" in response.error_message
