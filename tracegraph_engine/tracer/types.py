"""Type definitions and data models for Python tracing."""

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple



class ObjectProxy:
    """Safe picklable proxy for compound user objects across process boundaries."""

    def __init__(self, obj_id: int, type_name: str, repr_val: str) -> None:
        self.__dict__['__obj_id__'] = obj_id
        self.__dict__['__type_name__'] = type_name
        self.__dict__['__repr_val__'] = repr_val

    def __repr__(self) -> str:
        return self.__dict__.get('__repr_val__', f'<{self.__dict__.get("__type_name__", "Object")} object>')

class EventKind(str, Enum):
    """Execution event types."""

    LINE = "line"
    CALL = "call"
    RETURN = "return"
    EXCEPTION = "exception"


@dataclass(frozen=True)
class StackFrameInfo:
    """Snapshot of an active call stack frame."""

    frame_id: int
    function_name: str
    file_name: str
    line_number: int
    local_scope: Dict[str, Any]


@dataclass
class TraceFrame:
    """A single execution event step in the program trace."""

    step_index: int
    event_type: str
    file_name: str
    line_number: int
    function_name: str
    local_scope: Dict[str, Any]
    call_stack: List[StackFrameInfo]
    return_value: Optional[Any] = None
    exception_info: Optional[Tuple[str, str]] = None
    stdout: str = ""


@dataclass
class TraceResult:
    """Complete result of executing and tracing a target Python script."""

    frames: List[TraceFrame] = field(default_factory=list)
    stdout: str = ""
    total_steps: int = 0
    error: Optional[str] = None
