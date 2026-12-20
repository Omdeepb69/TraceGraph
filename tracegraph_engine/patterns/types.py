"""Data models for visual representations of data structures."""

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Set

from tracegraph_engine.analyzer.source_index import ScopeRoles


class VisualKind(str, Enum):
    """Supported data structure visualization types."""

    ARRAY = "array"
    MATRIX = "matrix"
    STACK = "stack"
    QUEUE = "queue"
    TREE = "tree"
    LINKED_LIST = "linked_list"
    GRAPH = "graph"
    HASH_MAP = "hash_map"
    SET = "set"
    GENERIC_OBJECT = "generic_object"


@dataclass
class PointerHighlight:
    """Represents an active pointer pointing into an array or structure (e.g. i, left, right, mid)."""

    name: str
    index: int
    color_hint: Optional[str] = None


@dataclass
class WindowBounds:
    """Represents a sliding window range over an array."""

    left_index: int
    right_index: int
    label: str = "WINDOW"


@dataclass
class VisualModel:
    """Base container for a rendered visual data structure model."""

    var_name: str
    kind: str
    raw_type: str


@dataclass
class ArrayVisualModel(VisualModel):
    """Visual model for 1D arrays/lists with pointer highlights and window bounds."""

    elements: List[Any] = field(default_factory=list)
    pointers: List[PointerHighlight] = field(default_factory=list)
    window: Optional[WindowBounds] = None


@dataclass
class MatrixVisualModel(VisualModel):
    """Visual model for 2D DP grids and matrices."""

    rows: int = 0
    cols: int = 0
    data: List[List[Any]] = field(default_factory=list)
    active_cell: Optional[List[int]] = None
    row_var: Optional[str] = None
    col_var: Optional[str] = None


@dataclass
class StackQueueVisualModel(VisualModel):
    """Visual model for Stacks and Queues."""

    elements: List[Any] = field(default_factory=list)
    top_index: Optional[int] = None
    front_index: Optional[int] = None
    rear_index: Optional[int] = None


@dataclass
class TreeNodeModel:
    """Represents a single node in a tree visualization."""

    node_id: str
    val: Any
    left_id: Optional[str] = None
    right_id: Optional[str] = None
    children_ids: List[str] = field(default_factory=list)


@dataclass
class TreeVisualModel(VisualModel):
    """Visual model for binary and N-ary trees."""

    root_id: Optional[str] = None
    nodes: Dict[str, TreeNodeModel] = field(default_factory=dict)


@dataclass
class LinkedListNodeModel:
    """Represents a node in a linked list chain."""

    node_id: str
    val: Any
    next_id: Optional[str] = None
    prev_id: Optional[str] = None
    is_orphan: bool = False


@dataclass
class LinkedListVisualModel(VisualModel):
    """Visual model for singly/doubly linked lists with orphan node detection."""

    head_id: Optional[str] = None
    nodes: List[LinkedListNodeModel] = field(default_factory=list)
    orphan_nodes: List[LinkedListNodeModel] = field(default_factory=list)


@dataclass
class GraphNodeModel:
    """Represents a node in an adjacency graph."""

    id: str
    label: str
    is_visited: bool = False
    is_queued: bool = False
    is_current: bool = False


@dataclass
class GraphEdgeModel:
    """Represents a directed or undirected graph edge."""

    source: str
    target: str
    weight: Optional[float] = None


@dataclass
class GraphVisualModel(VisualModel):
    """Visual model for adjacency map graphs (BFS/DFS traversal states)."""

    nodes: List[GraphNodeModel] = field(default_factory=list)
    edges: List[GraphEdgeModel] = field(default_factory=list)
    current_node: Optional[str] = None


@dataclass
class HashMapEntryModel:
    """One key/value pair of a dictionary."""

    key: str
    value: Any


@dataclass
class HashMapVisualModel(VisualModel):
    """Visual model for dictionaries used as lookup tables, counters or memos."""

    entries: List[HashMapEntryModel] = field(default_factory=list)


@dataclass
class SetVisualModel(VisualModel):
    """Visual model for sets; members are sorted so they keep their place between steps."""

    members: List[Any] = field(default_factory=list)


@dataclass
class GenericObjectVisualModel(VisualModel):
    """Visual model fallback for generic custom classes."""

    fields: Dict[str, Any] = field(default_factory=dict)


@dataclass
class PatternContext:
    """Context information passed to pattern recognizers during state evaluation."""

    local_scope: Dict[str, Any]
    heap_graph: Dict[str, Any]
    line_number: int
    roles: Optional[ScopeRoles] = None
