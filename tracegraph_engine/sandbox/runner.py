"""Subprocess execution wrapper providing process isolation and safety limits."""

import multiprocessing
from multiprocessing.connection import Connection
import os
import sys
import time
from typing import Optional

from tracegraph_engine.sandbox.types import (
    SandboxConfig,
    SandboxResponse,
    SandboxStatus,
)
from tracegraph_engine.tracer.core import PythonTracer
from tracegraph_engine.tracer.types import TraceResult

_EXIT_GRACE_SECONDS = 0.5


def _sandbox_worker(
    conn: Connection,
    code_str: str,
    filename: str,
    max_steps: int,
    memory_limit_mb: Optional[int],
) -> None:
    """Child process worker target executing Python code under safety constraints."""
    if memory_limit_mb is not None:
        try:
            import resource

            bytes_limit = memory_limit_mb * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (bytes_limit, bytes_limit))
        except (ImportError, Exception):
            pass

    if os.path.isfile(filename):
        # Appended, so a learner's queue.py cannot shadow the standard library's.
        folder = os.path.dirname(os.path.abspath(filename))
        sys.path.append(folder)
        os.chdir(folder)

    tracer = PythonTracer(max_steps=max_steps)
    result = tracer.run_code(code_str, filename=filename)
    try:
        conn.send(result)
    except Exception as exc:
        conn.send(
            TraceResult(
                frames=[],
                stdout="",
                total_steps=0,
                error=f"Serialization failure: {exc}",
            )
        )
    finally:
        conn.close()


class SandboxRunner:
    """Executes target Python code in an isolated subprocess with strict safety limits."""

    @staticmethod
    def run_code(
        code_str: str,
        filename: str = "<target_script>",
        config: Optional[SandboxConfig] = None,
    ) -> SandboxResponse:
        """Runs Python code string inside a sandboxed subprocess."""
        if config is None:
            config = SandboxConfig()

        ctx = multiprocessing.get_context("spawn")
        parent_conn, child_conn = ctx.Pipe(duplex=False)

        start_time = time.perf_counter()
        proc = ctx.Process(
            target=_sandbox_worker,
            args=(
                child_conn,
                code_str,
                filename,
                config.max_steps,
                config.memory_limit_mb,
            ),
        )

        proc.start()
        child_conn.close()

        # Receive before joining: a child whose result exceeds the OS pipe buffer
        # cannot exit until the parent reads it.
        has_message = parent_conn.poll(config.timeout_seconds)
        elapsed_time = time.perf_counter() - start_time

        if not has_message:
            proc.terminate()
            proc.join(timeout=_EXIT_GRACE_SECONDS)
            if proc.is_alive():
                proc.kill()
                proc.join()
            return SandboxResponse(
                status=SandboxStatus.TIMEOUT,
                trace_result=None,
                execution_time=elapsed_time,
                error_message=f"Execution timed out after {config.timeout_seconds:.1f} seconds.",
            )

        try:
            result: Optional[TraceResult] = parent_conn.recv()
        except EOFError:
            result = None  # The child died before reporting; its exit code says how.

        proc.join(timeout=_EXIT_GRACE_SECONDS)
        if proc.is_alive():
            proc.kill()
            proc.join()

        if result is not None:
            status = SandboxStatus.SUCCESS
            if result.error:
                if "exceeded maximum step limit" in result.error:
                    status = SandboxStatus.STEP_LIMIT_EXCEEDED
                else:
                    status = SandboxStatus.EXCEPTION
            return SandboxResponse(
                status=status,
                trace_result=result,
                execution_time=elapsed_time,
                error_message=result.error,
            )

        exit_code = proc.exitcode
        status = (
            SandboxStatus.MEMORY_LIMIT_EXCEEDED
            if exit_code != 0
            else SandboxStatus.EXCEPTION
        )
        return SandboxResponse(
            status=status,
            trace_result=None,
            execution_time=elapsed_time,
            error_message=f"Sandbox process terminated abruptly (exit code: {exit_code}).",
        )

    @staticmethod
    def run_file(
        file_path: str, config: Optional[SandboxConfig] = None
    ) -> SandboxResponse:
        """Reads and runs a target Python file inside the sandbox."""
        abs_path = os.path.abspath(file_path)
        if not os.path.isfile(abs_path):
            return SandboxResponse(
                status=SandboxStatus.EXCEPTION,
                trace_result=None,
                execution_time=0.0,
                error_message=f"File not found: {file_path}",
            )
        with open(abs_path, "r", encoding="utf-8") as f:
            code_content = f.read()
        return SandboxRunner.run_code(code_content, filename=abs_path, config=config)
