"""Data models for heap graph, state deltas, and JSONL trace payloads."""

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Set


class PayloadType(str, Enum):
    """Payload envelope type in JSONL stream."""

    HEADER = "header"
    SNAPSHOT = "snapshot"
    DELTA = "delta"
    FOOTER = "footer"


@dataclass
class HeapNode:
    """Represents a discrete object instance in the Python heap graph."""

    object_id: str
    type_name: str
    repr_value: str
    fields: Dict[str, Any] = field(default_factory=dict)
    elements: List[Any] = field(default_factory=list)
    entries: Dict[str, Any] = field(default_factory=dict)


@dataclass
class HeapGraph:
    """Container for heap object nodes mapped by object_id."""

    nodes: Dict[str, HeapNode] = field(default_factory=dict)


@dataclass
class StateSnapshot:
    """Full snapshot checkpoint of program state at a specific execution step."""

    step_index: int
    event_type: str
    file_name: str
    line_number: int
    function_name: str
    local_scope: Dict[str, Any]
    call_stack: List[Dict[str, Any]]
    heap_graph: Dict[str, Dict[str, Any]]
    visual_models: Dict[str, Any] = field(default_factory=dict)
    outer_models: Dict[str, Any] = field(default_factory=dict)
    insight: Optional[Dict[str, Any]] = None
    return_value: Optional[Any] = None
    exception_info: Optional[List[str]] = None
    stdout: str = ""


@dataclass
class StateDelta:
    """Incremental state mutation relative to the preceding step."""

    step_index: int
    event_type: str
    file_name: str
    line_number: int
    function_name: str
    scope_modified: Dict[str, Any] = field(default_factory=dict)
    scope_deleted: List[str] = field(default_factory=list)
    heap_modified: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    heap_deleted: List[str] = field(default_factory=list)
    call_stack: List[Dict[str, Any]] = field(default_factory=list)
    visual_models: Dict[str, Any] = field(default_factory=dict)
    outer_models: Dict[str, Any] = field(default_factory=dict)
    insight: Optional[Dict[str, Any]] = None
    return_value: Optional[Any] = None
    exception_info: Optional[List[str]] = None
    stdout: str = ""
