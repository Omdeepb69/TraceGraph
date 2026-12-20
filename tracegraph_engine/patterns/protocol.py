"""Protocol interface for pattern recognizers."""

from typing import Any, Protocol, runtime_checkable

from tracegraph_engine.patterns.types import PatternContext, VisualModel


@runtime_checkable
class PatternRecognizer(Protocol):
    """Extensible protocol for data structure recognizers."""

    def can_recognize(self, var_name: str, value: Any, context: PatternContext) -> bool:
        """Returns True if this recognizer handles the given variable/value."""
        ...

    def build_model(self, var_name: str, value: Any, context: PatternContext) -> VisualModel:
        """Constructs and returns the VisualModel representation."""
        ...
