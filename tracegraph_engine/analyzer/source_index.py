"""Line-addressable view of a source file: statements, and which names index which collections."""

import ast
from dataclasses import dataclass, field
from typing import Dict, Iterator, List, Optional, Set, Tuple, Union

FunctionNode = Union[ast.FunctionDef, ast.AsyncFunctionDef]
_SCOPE_NODES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)


@dataclass
class CellReference:
    """A two-dimensional access such as ``dp[i][c]`` whose indices are plain names."""

    line_number: int
    row_name: str
    col_name: str
    is_write: bool


@dataclass
class ScopeRoles:
    """How the names inside one function (or the module body) are used."""

    start_line: int
    end_line: int
    index_names: Dict[str, Set[str]] = field(default_factory=dict)
    cells: Dict[str, List[CellReference]] = field(default_factory=dict)
    loaded_names: Set[str] = field(default_factory=set)


def _walk_scope(root: ast.AST) -> Iterator[ast.AST]:
    """Yields nodes belonging to ``root`` without entering nested functions or classes."""
    pending = list(ast.iter_child_nodes(root))
    while pending:
        node = pending.pop(0)
        yield node
        if not isinstance(node, _SCOPE_NODES):
            pending.extend(ast.iter_child_nodes(node))


def _names_in(node: ast.AST) -> Set[str]:
    return {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}


def unwrap_subscript(node: ast.Subscript) -> Tuple[ast.expr, List[ast.expr]]:
    """Splits ``dp[i][j]`` or ``dp[i, j]`` into its base expression and ordered indices."""
    indices: List[ast.expr] = []
    current: ast.expr = node
    while isinstance(current, ast.Subscript):
        part = current.slice
        indices = (list(part.elts) if isinstance(part, ast.Tuple) else [part]) + indices
        current = current.value
    return current, indices


def outer_subscripts(root: ast.AST) -> Iterator[ast.Subscript]:
    """Yields subscripts under ``root``, reporting ``dp[i][j]`` once instead of also ``dp[i]``."""
    nested: Set[int] = set()
    for node in ast.walk(root):
        if isinstance(node, ast.Subscript):
            if id(node) not in nested:
                yield node
            if isinstance(node.value, ast.Subscript):
                nested.add(id(node.value))


def _build_roles(root: ast.AST, start: int, end: int) -> ScopeRoles:
    roles = ScopeRoles(start_line=start, end_line=end)
    derived_from: Dict[str, Set[str]] = {}

    nested: Set[int] = set()
    for node in _walk_scope(root):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
            roles.loaded_names.add(node.id)
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    derived_from.setdefault(target.id, set()).update(_names_in(node.value))
        elif isinstance(node, ast.Subscript):
            if isinstance(node.value, ast.Subscript):
                nested.add(id(node.value))
            if id(node) in nested:
                continue
            base, indices = unwrap_subscript(node)
            target_name = ast.unparse(base)
            names = roles.index_names.setdefault(target_name, set())
            if len(indices) == 1:
                names.update(_names_in(indices[0]))
            elif all(isinstance(index, ast.Name) for index in indices[:2]):
                row, col = indices[0], indices[1]
                assert isinstance(row, ast.Name) and isinstance(col, ast.Name)
                roles.cells.setdefault(target_name, []).append(
                    CellReference(node.lineno, row.id, col.id, isinstance(node.ctx, ast.Store))
                )

    # `mid = (lo + hi) // 2` makes lo and hi positions in whatever mid indexes.
    for names in roles.index_names.values():
        pending = list(names)
        while pending:
            for source in derived_from.get(pending.pop(), set()) - names:
                names.add(source)
                pending.append(source)
    return roles


def _header_end(node: ast.stmt) -> int:
    """Last line of the part of a compound statement that runs before its body."""
    if isinstance(node, (ast.If, ast.While)):
        return node.test.end_lineno or node.lineno
    if isinstance(node, (ast.For, ast.AsyncFor)):
        return node.iter.end_lineno or node.lineno
    if getattr(node, "body", None) is not None:
        return node.lineno
    return node.end_lineno or node.lineno


class SourceIndex:
    """Answers "what is on this line?" for a parsed Python file."""

    def __init__(self, source: str) -> None:
        self._scopes: List[ScopeRoles] = []
        self._statements: Dict[int, ast.stmt] = {}
        self._functions: Dict[Tuple[str, int], FunctionNode] = {}
        self._class_lines: Set[Tuple[str, int]] = set()

        tree = ast.parse(source)
        self._module_roles = _build_roles(tree, 1, len(source.splitlines()) or 1)
        self._index(tree)

    def _index(self, parent: ast.AST) -> None:
        for node in ast.iter_child_nodes(parent):
            if isinstance(node, ast.stmt):
                for line in range(node.lineno, _header_end(node) + 1):
                    self._statements[line] = node
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                first_line = min([node.lineno] + [d.lineno for d in node.decorator_list])
                self._functions[(node.name, first_line)] = node
                self._scopes.append(_build_roles(node, node.lineno, node.end_lineno or node.lineno))
            elif isinstance(node, ast.ClassDef):
                first_line = min([node.lineno] + [d.lineno for d in node.decorator_list])
                self._class_lines.add((node.name, first_line))
            self._index(node)

    def statement_at(self, line: int) -> Optional[ast.stmt]:
        """Returns the innermost statement whose own code is on ``line``."""
        return self._statements.get(line)

    def function_at(self, name: str, first_line: int) -> Optional[FunctionNode]:
        """Returns the function a call event entered, if it is defined in this file."""
        return self._functions.get((name, first_line))

    def is_class_body(self, name: str, first_line: int) -> bool:
        """True when a call event is Python executing a ``class`` block."""
        return (name, first_line) in self._class_lines

    def roles_at(self, line: int) -> ScopeRoles:
        """Returns the usage roles of the innermost function containing ``line``."""
        enclosing = [s for s in self._scopes if s.start_line <= line <= s.end_line]
        if not enclosing:
            return self._module_roles
        return min(enclosing, key=lambda scope: scope.end_line - scope.start_line)
