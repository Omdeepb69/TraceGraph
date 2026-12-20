"""Execution step statistics and empirical algorithmic complexity estimation."""

import math
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence


@dataclass
class StepStatistics:
    """Quantitative metrics extracted from a trace execution."""

    total_steps: int
    line_counts: Dict[int, int] = field(default_factory=dict)
    call_counts: Dict[str, int] = field(default_factory=dict)
    max_stack_depth: int = 1
    observed_growth_hint: str = "O(1)"
    input_size_estimate: Optional[int] = None


class ComplexityProfiler:
    """Profiles trace frames to extract step statistics and infer observed growth."""

    def profile_trace(
        self,
        frames: Sequence[Any],
        input_size: Optional[int] = None,
    ) -> StepStatistics:
        total_steps = len(frames)
        if total_steps == 0:
            return StepStatistics(total_steps=0, observed_growth_hint="O(1)")

        line_counts: Dict[int, int] = {}
        call_counts: Dict[str, int] = {}
        max_depth = 1
        inferred_n = input_size

        for frame in frames:
            # Handle both TraceFrame and dict-like frame representations
            lineno = getattr(frame, "line_number", None)
            if lineno is None and isinstance(frame, dict):
                lineno = frame.get("line_number")
            if lineno is not None:
                line_counts[lineno] = line_counts.get(lineno, 0) + 1

            event_type = getattr(frame, "event_type", None)
            if event_type is None and isinstance(frame, dict):
                event_type = frame.get("event_type")

            fn_name = getattr(frame, "function_name", None)
            if fn_name is None and isinstance(frame, dict):
                fn_name = frame.get("function_name")

            if event_type == "call" and fn_name:
                call_counts[fn_name] = call_counts.get(fn_name, 0) + 1

            stack = getattr(frame, "call_stack", None)
            if stack is None and isinstance(frame, dict):
                stack = frame.get("call_stack", [])
            if stack:
                max_depth = max(max_depth, len(stack))

            # Infer input size from local collections or parameters if not specified
            if inferred_n is None:
                scope = getattr(frame, "local_scope", None)
                if scope is None and isinstance(frame, dict):
                    scope = frame.get("local_scope", {})
                if isinstance(scope, dict):
                    for v in scope.values():
                        if isinstance(v, (list, tuple, dict, set)) and len(v) > 1:
                            inferred_n = max(inferred_n or 0, len(v))
                        elif isinstance(v, int) and 2 <= v <= 10000:
                            inferred_n = max(inferred_n or 0, v)

        growth_hint = self.estimate_growth(total_steps, inferred_n)

        return StepStatistics(
            total_steps=total_steps,
            line_counts=line_counts,
            call_counts=call_counts,
            max_stack_depth=max_depth,
            observed_growth_hint=growth_hint,
            input_size_estimate=inferred_n,
        )

    def estimate_growth(self, total_steps: int, n: Optional[int]) -> str:
        """Estimates Big-O complexity class from total step count and input size N."""
        if total_steps <= 12:
            return "O(1) Constant"

        if n is None or n <= 1:
            return "O(N) Linear (estimated)"

        # Compare steps to theoretical curves relative to N
        log_n = math.log2(n) if n > 1 else 1.0
        n_log_n = n * log_n
        n_squared = n * n

        ratio_linear = total_steps / n
        ratio_log = total_steps / log_n if log_n > 0 else total_steps
        ratio_n_log = total_steps / n_log_n if n_log_n > 0 else total_steps
        ratio_squared = total_steps / n_squared if n_squared > 0 else total_steps

        # Check quadratic
        if total_steps > 1.8 * n_log_n and (0.3 <= ratio_squared <= 10.0 or total_steps >= n_squared * 0.4):
            return "O(N²) Quadratic"

        # Check linearithmic
        if 0.5 <= ratio_n_log <= 4.0 and total_steps > n * 2.5:
            return "O(N log N) Linearithmic"

        # Check logarithmic
        if total_steps <= 3.0 * log_n + 8:
            return "O(log N) Logarithmic"

        # Check linear
        if 0.4 <= ratio_linear <= 3.5:
            return "O(N) Linear"

        return "O(N) Linear"
