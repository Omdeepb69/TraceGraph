"""Type definitions for process sandbox execution."""

from dataclasses import dataclass
from enum import Enum
from typing import Optional

from tracegraph_engine.tracer.types import TraceResult


class SandboxStatus(str, Enum):
    """Sandbox execution outcome status."""

    SUCCESS = "success"
    TIMEOUT = "timeout"
    STEP_LIMIT_EXCEEDED = "step_limit_exceeded"
    MEMORY_LIMIT_EXCEEDED = "memory_limit_exceeded"
    EXCEPTION = "exception"


@dataclass
class SandboxConfig:
    """Configuration options for process sandbox safety constraints."""

    timeout_seconds: float = 5.0
    max_steps: int = 10000
    memory_limit_mb: Optional[int] = 512


@dataclass
class SandboxResponse:
    """Result envelope returned by sandbox runner."""

    status: str
    trace_result: Optional[TraceResult] = None
    execution_time: float = 0.0
    error_message: Optional[str] = None
