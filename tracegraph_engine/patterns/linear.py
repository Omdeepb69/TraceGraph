"""Recognizers for Arrays, Matrices, Stacks, Queues, Pointers, and Sliding Windows."""

from collections import deque
from typing import Any, Dict, List, Optional, Set, Tuple

from tracegraph_engine.patterns.types import (
    ArrayVisualModel,
    MatrixVisualModel,
    PatternContext,
    PointerHighlight,
    StackQueueVisualModel,
    VisualKind,
    VisualModel,
    WindowBounds,
)

POINTER_NAME_CANDIDATES = {
    "i",
    "j",
    "k",
    "left",
    "right",
    "lo",
    "hi",
    "mid",
    "start",
    "end",
    "l",
    "r",
    "p1",
    "p2",
    "ptr",
    "index",
    "pos",
    "head_idx",
    "tail_idx",
}


# Conventional pairs that bound the part of an array still being considered.
RANGE_NAME_PAIRS = (
    ("left", "right"),
    ("lo", "hi"),
    ("low", "high"),
    ("start", "end"),
    ("l", "r"),
)


def _is_index(value: Any, length: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and 0 <= value < length


class MatrixRecognizer:
    """Recognizes 2D lists/grids as matrix visual models."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if not isinstance(value, list) or len(value) == 0:
            return False
        first_row = value[0]
        if not isinstance(first_row, list):
            return False
        row_len = len(first_row)
        return all(isinstance(row, list) and len(row) == row_len for row in value)

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        rows = len(value)
        cols = len(value[0]) if rows > 0 else 0

        row_var: Optional[str] = None
        col_var: Optional[str] = None
        active_cell: Optional[List[int]] = None

        # Inspect local scope for candidate matrix indices (e.g. i, j or r, c)
        for r_name, c_name in self._index_pairs(var_name, context):
            r_val, c_val = context.local_scope.get(r_name), context.local_scope.get(c_name)
            if _is_index(r_val, rows) and _is_index(c_val, cols):
                row_var, col_var, active_cell = r_name, c_name, [r_val, c_val]
                break

        return MatrixVisualModel(
            var_name=var_name,
            kind=VisualKind.MATRIX,
            raw_type="list[list]",
            rows=rows,
            cols=cols,
            data=value,
            active_cell=active_cell,
            row_var=row_var,
            col_var=col_var,
        )

    def _index_pairs(self, var_name: str, context: PatternContext) -> List[Tuple[str, str]]:
        """Returns candidate (row, column) variable names, most trustworthy first."""
        if context.roles is None:
            names = [k for k, v in context.local_scope.items() if isinstance(v, int)]
            return [(row, col) for row in names for col in names if row != col]
        cells = context.roles.cells.get(var_name, [])
        on_this_line = [cell for cell in cells if cell.line_number == context.line_number]
        # Loops fill a table through its writes; a lone `return dp[n][m]` is not a cursor.
        written = [cell for cell in cells if cell.is_write]
        ranked = on_this_line + (written or cells)
        return [(cell.row_name, cell.col_name) for cell in ranked]


class StackQueueRecognizer:
    """Recognizes Stacks and Queues from deque objects or naming conventions."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if isinstance(value, deque):
            return True
        if isinstance(value, list):
            name_lower = var_name.lower()
            return "stack" in name_lower or "queue" in name_lower
        return False

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        elements = list(value)
        length = len(elements)
        name_lower = var_name.lower()

        if isinstance(value, deque) or "queue" in name_lower:
            return StackQueueVisualModel(
                var_name=var_name,
                kind=VisualKind.QUEUE,
                raw_type=type(value).__name__,
                elements=elements,
                front_index=0 if length > 0 else None,
                rear_index=(length - 1) if length > 0 else None,
            )

        return StackQueueVisualModel(
            var_name=var_name,
            kind=VisualKind.STACK,
            raw_type=type(value).__name__,
            elements=elements,
            top_index=(length - 1) if length > 0 else None,
        )


class ArrayRecognizer:
    """Recognizes 1D arrays/lists and derives pointer highlights and window bounds."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        if not isinstance(value, (list, tuple)):
            return False
        if len(value) > 0 and isinstance(value[0], list):
            return False  # 2D matrices handled by MatrixRecognizer
        return True

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        elements = list(value)
        arr_len = len(elements)

        scope = context.local_scope
        pointer_names = self._pointer_names(var_name, context)
        pointers = [
            PointerHighlight(name=name, index=value)
            for name, value in scope.items()
            if name in pointer_names and _is_index(value, arr_len)
        ]

        window: Optional[WindowBounds] = None
        for left_name, right_name in RANGE_NAME_PAIRS:
            if left_name not in pointer_names or right_name not in pointer_names:
                continue
            left_val, right_val = scope.get(left_name), scope.get(right_name)
            if _is_index(left_val, arr_len) and _is_index(right_val, arr_len):
                if left_val <= right_val:
                    window = WindowBounds(left_val, right_val, label="Range")
                break

        return ArrayVisualModel(
            var_name=var_name,
            kind=VisualKind.ARRAY,
            raw_type=type(value).__name__,
            elements=elements,
            pointers=pointers,
            window=window,
        )

    def _pointer_names(self, var_name: str, context: PatternContext) -> Set[str]:
        """Names that are positions in this array, according to the code when available."""
        if context.roles is None:
            return POINTER_NAME_CANDIDATES
        indexed_by = context.roles.index_names.get(var_name)
        if indexed_by is not None:
            return indexed_by
        # Passed along without being indexed here, e.g. merge_sort(arr, left, right).
        if var_name in context.roles.loaded_names:
            return {name for pair in RANGE_NAME_PAIRS for name in pair}
        return set()
