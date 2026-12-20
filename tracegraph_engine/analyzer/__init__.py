"""AST parsing, structural semantic analysis, and complexity profiling."""

from tracegraph_engine.analyzer.ast_parser import ASTAnalyzer, extract_names
from tracegraph_engine.analyzer.source_index import ScopeRoles, SourceIndex
from tracegraph_engine.analyzer.complexity import ComplexityProfiler, StepStatistics
from tracegraph_engine.analyzer.types import (
    ASTAnalysisResult,
    LineMetadata,
    LoopInfo,
    PointerAssignmentInfo,
    SubscriptInfo,
)

__all__ = [
    "ASTAnalyzer",
    "ASTAnalysisResult",
    "ComplexityProfiler",
    "ScopeRoles",
    "SourceIndex",
    "extract_names",
    "LineMetadata",
    "LoopInfo",
    "PointerAssignmentInfo",
    "StepStatistics",
    "SubscriptInfo",
]
