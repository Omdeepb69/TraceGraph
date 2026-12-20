"""Data models for static AST analysis results."""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set


@dataclass
class LoopInfo:
    """Static metadata for loop construct."""

    loop_type: str  # "for" or "while"
    line_number: int
    loop_vars: List[str] = field(default_factory=list)
    iterable_repr: Optional[str] = None
    target_collections: List[str] = field(default_factory=list)


@dataclass
class SubscriptInfo:
    """Static metadata for array/matrix indexing (e.g. arr[i], dp[i][j])."""

    line_number: int
    target_name: str
    index_exprs: List[str] = field(default_factory=list)


@dataclass
class PointerAssignmentInfo:
    """Static metadata for object pointer assignments (e.g. node.next = head)."""

    line_number: int
    target_name: str
    attribute_name: str
    value_expr: str


@dataclass
class LineMetadata:
    """Semantic metadata attached to a specific source line."""

    line_number: int
    loop_contexts: List[LoopInfo] = field(default_factory=list)
    subscripts: List[SubscriptInfo] = field(default_factory=list)
    pointer_assignments: List[PointerAssignmentInfo] = field(default_factory=list)


@dataclass
class ASTAnalysisResult:
    """Complete static analysis summary of a target Python source file."""

    loops: List[LoopInfo] = field(default_factory=list)
    subscripts: List[SubscriptInfo] = field(default_factory=list)
    pointer_assignments: List[PointerAssignmentInfo] = field(default_factory=list)
    line_metadata: Dict[int, LineMetadata] = field(default_factory=dict)
