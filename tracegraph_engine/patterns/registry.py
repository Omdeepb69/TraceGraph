"""Central registry for discovering and executing data structure pattern recognizers."""

from typing import Any, Dict, List, Optional, Tuple

from tracegraph_engine.patterns.complex import (
    GenericObjectRecognizer,
    GraphRecognizer,
    HashMapRecognizer,
    LinkedListRecognizer,
    SetRecognizer,
    TreeRecognizer,
)
from tracegraph_engine.patterns.linear import (
    ArrayRecognizer,
    MatrixRecognizer,
    StackQueueRecognizer,
)
from tracegraph_engine.patterns.protocol import PatternRecognizer
from tracegraph_engine.patterns.types import PatternContext, VisualModel


class PatternRegistry:
    """Manages pattern recognizers and synthesizes visual models from scope state."""

    def __init__(self) -> None:
        self._recognizers: List[Tuple[int, PatternRecognizer]] = []
        self._register_default_recognizers()

    def _register_default_recognizers(self) -> None:
        # Register standard recognizers with priority (higher integer = higher priority)
        self.register_recognizer(MatrixRecognizer(), priority=100)
        self.register_recognizer(StackQueueRecognizer(), priority=90)
        self.register_recognizer(TreeRecognizer(), priority=80)
        self.register_recognizer(LinkedListRecognizer(), priority=75)
        self.register_recognizer(GraphRecognizer(), priority=70)
        self.register_recognizer(HashMapRecognizer(), priority=60)
        self.register_recognizer(SetRecognizer(), priority=55)
        self.register_recognizer(ArrayRecognizer(), priority=50)
        self.register_recognizer(GenericObjectRecognizer(), priority=10)

    def register_recognizer(self, recognizer: PatternRecognizer, priority: int = 0) -> None:
        """Registers a new pattern recognizer with an optional priority rank."""
        self._recognizers.append((priority, recognizer))
        self._recognizers.sort(key=lambda x: x[0], reverse=True)

    def build_visual_models(self, context: PatternContext) -> Dict[str, VisualModel]:
        """Evaluates local_scope variables and returns a dict of var_name -> VisualModel."""
        models: Dict[str, VisualModel] = {}

        for var_name, var_value in context.local_scope.items():
            if var_name.startswith("__") and var_name.endswith("__"):
                continue

            for _, recognizer in self._recognizers:
                if recognizer.can_recognize(var_name, var_value, context):
                    model = recognizer.build_model(var_name, var_value, context)
                    models[var_name] = model
                    break

        return models
