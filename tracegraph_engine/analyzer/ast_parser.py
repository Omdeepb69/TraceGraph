"""AST Visitor and static parser extracting structural semantic metadata."""

import ast
from typing import Dict, List, Optional, Set, Tuple

from tracegraph_engine.analyzer.types import (
    ASTAnalysisResult,
    LineMetadata,
    LoopInfo,
    PointerAssignmentInfo,
    SubscriptInfo,
)


class _NameExtractor(ast.NodeVisitor):
    """Utility visitor extracting variable names from an AST expression."""

    def __init__(self) -> None:
        self.names: Set[str] = set()

    def visit_Name(self, node: ast.Name) -> None:
        self.names.add(node.id)
        self.generic_visit(node)


def extract_names(node: ast.AST) -> List[str]:
    """Helper returning list of variable names referenced in an AST node."""
    visitor = _NameExtractor()
    visitor.visit(node)
    return sorted(list(visitor.names))


def _unwrap_subscript(node: ast.Subscript) -> Tuple[str, List[str]]:
    """Unwraps nested subscript expressions like dp[i][j] into root target and index list."""
    indices = [ast.unparse(node.slice)]
    curr = node.value
    while isinstance(curr, ast.Subscript):
        indices.append(ast.unparse(curr.slice))
        curr = curr.value
    target_name = ast.unparse(curr)
    return target_name, list(reversed(indices))


class ASTAnalyzer(ast.NodeVisitor):
    """Parses Python source code and builds structural semantic metadata."""

    def __init__(self) -> None:
        self.loops: List[LoopInfo] = []
        self.subscripts: List[SubscriptInfo] = []
        self.pointer_assignments: List[PointerAssignmentInfo] = []
        self.line_metadata: Dict[int, LineMetadata] = {}
        self._processed_subscript_lines: Set[Tuple[int, str]] = set()

    def analyze_code(self, code_str: str) -> ASTAnalysisResult:
        """Parses a Python source string and returns ASTAnalysisResult."""
        try:
            tree = ast.parse(code_str)
        except SyntaxError:
            return ASTAnalysisResult()

        self.loops = []
        self.subscripts = []
        self.pointer_assignments = []
        self.line_metadata = {}
        self._processed_subscript_lines = set()

        self.visit(tree)

        return ASTAnalysisResult(
            loops=self.loops,
            subscripts=self.subscripts,
            pointer_assignments=self.pointer_assignments,
            line_metadata=self.line_metadata,
        )

    def _get_or_create_line_meta(self, line_no: int) -> LineMetadata:
        if line_no not in self.line_metadata:
            self.line_metadata[line_no] = LineMetadata(line_number=line_no)
        return self.line_metadata[line_no]

    def visit_For(self, node: ast.For) -> None:
        loop_vars: List[str] = []
        if isinstance(node.target, ast.Name):
            loop_vars = [node.target.id]
        elif isinstance(node.target, (ast.Tuple, ast.List)):
            loop_vars = [elt.id for elt in node.target.elts if isinstance(elt, ast.Name)]

        iterable_repr = ast.unparse(node.iter)
        target_cols = extract_names(node.iter)

        info = LoopInfo(
            loop_type="for",
            line_number=node.lineno,
            loop_vars=loop_vars,
            iterable_repr=iterable_repr,
            target_collections=target_cols,
        )
        self.loops.append(info)
        self._get_or_create_line_meta(node.lineno).loop_contexts.append(info)

        self.generic_visit(node)

    def visit_While(self, node: ast.While) -> None:
        cond_vars = extract_names(node.test)
        iterable_repr = ast.unparse(node.test)

        info = LoopInfo(
            loop_type="while",
            line_number=node.lineno,
            loop_vars=cond_vars,
            iterable_repr=iterable_repr,
            target_collections=cond_vars,
        )
        self.loops.append(info)
        self._get_or_create_line_meta(node.lineno).loop_contexts.append(info)

        self.generic_visit(node)

    def visit_Subscript(self, node: ast.Subscript) -> None:
        target_name, index_exprs = _unwrap_subscript(node)
        dedup_key = (node.lineno, target_name)

        if dedup_key not in self._processed_subscript_lines:
            self._processed_subscript_lines.add(dedup_key)
            info = SubscriptInfo(
                line_number=node.lineno,
                target_name=target_name,
                index_exprs=index_exprs,
            )
            self.subscripts.append(info)
            self._get_or_create_line_meta(node.lineno).subscripts.append(info)

        self.generic_visit(node)

    def visit_Assign(self, node: ast.Assign) -> None:
        for target in node.targets:
            if isinstance(target, ast.Attribute):
                target_name = ast.unparse(target.value)
                attr_name = target.attr
                val_expr = ast.unparse(node.value)

                info = PointerAssignmentInfo(
                    line_number=node.lineno,
                    target_name=target_name,
                    attribute_name=attr_name,
                    value_expr=val_expr,
                )
                self.pointer_assignments.append(info)
                self._get_or_create_line_meta(node.lineno).pointer_assignments.append(info)

        self.generic_visit(node)
