"""Data models describing what a single execution step does."""

from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional, Union


class InsightKind(str, Enum):
    """Broad category of a step, used for pacing, colour and quiz questions."""

    START = "start"
    FINISH = "finish"
    DEFINE = "define"
    CALL = "call"
    RETURN = "return"
    CONDITION = "condition"
    LOOP = "loop"
    ASSIGN = "assign"
    SWAP = "swap"
    OPERATION = "operation"
    ERROR = "error"
    STATEMENT = "statement"


@dataclass
class Access:
    """A single element of a collection being read or written, e.g. ``dp`` at ``[2, 5]``."""

    target: str
    path: List[Union[int, str]]


@dataclass
class StepInsight:
    """Explanation of one step. Text uses backticks around code."""

    kind: str
    text: str
    source: str = ""
    substituted: Optional[str] = None
    result: Optional[str] = None
    outcome: Optional[bool] = None
    label: Optional[str] = None
    hint: Optional[str] = None
    reads: List[Access] = field(default_factory=list)
    writes: List[Access] = field(default_factory=list)
