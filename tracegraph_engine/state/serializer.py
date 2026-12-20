"""Snapshot + Delta trace serializer and JSONL stream reconstructor."""

import json
import math
from dataclasses import asdict
from typing import Any, Dict, List, Optional, Tuple

from tracegraph_engine.analyzer.source_index import SourceIndex
from tracegraph_engine.narration import StepNarrator
from tracegraph_engine.patterns import PatternContext, PatternRegistry
from tracegraph_engine.state.heap import HeapGraphBuilder
from tracegraph_engine.state.scope import build_outer_models, visual_scope
from tracegraph_engine.state.types import (
    HeapNode,
    PayloadType,
    StateDelta,
    StateSnapshot,
)
from tracegraph_engine.tracer.types import TraceFrame, TraceResult


_NON_FINITE_LABELS = {math.inf: "∞", -math.inf: "-∞"}


def _replace_non_finite(value: Any) -> Any:
    if isinstance(value, float) and not math.isfinite(value):
        return _NON_FINITE_LABELS.get(value, "NaN")
    if isinstance(value, dict):
        return {key: _replace_non_finite(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_replace_non_finite(item) for item in value]
    return value


def _to_json(payload: Dict[str, Any]) -> str:
    """Encodes a payload as strict JSON, which has no infinity or NaN."""
    try:
        return json.dumps(payload, default=str, allow_nan=False)
    except ValueError:
        return json.dumps(_replace_non_finite(payload), default=str, allow_nan=False)


def _serialize_stack(stack: List[Any]) -> List[Dict[str, Any]]:
    """Converts call stack frames into dict representations."""
    res = []
    for sf in stack:
        if hasattr(sf, "__dict__"):
            res.append({
                "frame_id": sf.frame_id,
                "function_name": sf.function_name,
                "file_name": sf.file_name,
                "line_number": sf.line_number,
                "local_scope": sf.local_scope,
            })
        elif isinstance(sf, dict):
            res.append(sf)
    return res


def _serialize_heap_dict(heap_nodes: Dict[str, HeapNode]) -> Dict[str, Dict[str, Any]]:
    """Converts HeapNode instances into JSON-serializable dictionaries."""
    res = {}
    for node_id, node in heap_nodes.items():
        res[node_id] = {
            "object_id": node.object_id,
            "type_name": node.type_name,
            "repr_value": node.repr_value,
            "fields": node.fields,
            "elements": node.elements,
            "entries": node.entries,
        }
    return res


class StateSerializer:
    """Serializes trace results into snapshot checkpoints and delta JSONL lines."""

    def __init__(self, checkpoint_interval: int = 20) -> None:
        self.checkpoint_interval = checkpoint_interval
        self.heap_builder = HeapGraphBuilder()
        self.pattern_registry = PatternRegistry()

    def serialize_trace(self, trace_result: TraceResult, source: Optional[str] = None) -> List[str]:
        """Converts TraceResult into a list of JSONL payload strings.

        When ``source`` is given, each step also carries a plain-language
        explanation and visuals follow what the code indexes, not variable names.
        """
        lines: List[str] = []

        # 1. Header line
        header = {
            "type": PayloadType.HEADER,
            "total_steps": trace_result.total_steps,
            "stdout": trace_result.stdout,
            "error": trace_result.error,
            "source": source,
        }
        lines.append(json.dumps(header))

        if not trace_result.frames:
            # Empty footer
            footer = {"type": PayloadType.FOOTER, "total_steps": 0, "status": "completed"}
            lines.append(json.dumps(footer))
            return lines

        prev_snapshot: Optional[StateSnapshot] = None
        # Frames exist only if the source compiled, so it is safe to parse here.
        source_index = SourceIndex(source) if source is not None else None
        insights = StepNarrator(source).narrate(trace_result.frames) if source is not None else None

        for idx, frame in enumerate(trace_result.frames):
            is_checkpoint = (idx == 0) or ((idx + 1) % self.checkpoint_interval == 0)

            heap_graph = self.heap_builder.build_heap_graph(frame.local_scope)
            serialized_heap = _serialize_heap_dict(heap_graph.nodes)
            serialized_stack = _serialize_stack(frame.call_stack)

            roles = source_index.roles_at(frame.line_number) if source_index else None
            pattern_ctx = PatternContext(
                local_scope=visual_scope(frame, roles),
                heap_graph=serialized_heap,
                line_number=frame.line_number,
                roles=roles,
            )
            v_models = self.pattern_registry.build_visual_models(pattern_ctx)
            serialized_visual_models = {k: asdict(v) for k, v in v_models.items()}

            exc_info_list = list(frame.exception_info) if frame.exception_info else None

            curr_snapshot = StateSnapshot(
                step_index=frame.step_index,
                event_type=frame.event_type,
                file_name=frame.file_name,
                line_number=frame.line_number,
                function_name=frame.function_name,
                local_scope=frame.local_scope,
                call_stack=serialized_stack,
                heap_graph=serialized_heap,
                visual_models=serialized_visual_models,
                outer_models={
                    name: asdict(model)
                    for name, model in build_outer_models(frame, self.pattern_registry).items()
                },
                insight=asdict(insights[idx]) if insights is not None else None,
                return_value=frame.return_value,
                exception_info=exc_info_list,
                stdout=frame.stdout,
            )

            if is_checkpoint or prev_snapshot is None:
                payload = {
                    "type": PayloadType.SNAPSHOT,
                    "step": frame.step_index,
                    "data": dict(vars(curr_snapshot)),
                }
                lines.append(_to_json(payload))
            else:
                delta = self._compute_delta(prev_snapshot, curr_snapshot)
                payload = {
                    "type": PayloadType.DELTA,
                    "step": frame.step_index,
                    "data": dict(vars(delta)),
                }
                lines.append(_to_json(payload))

            prev_snapshot = curr_snapshot

        # Footer line
        footer = {
            "type": PayloadType.FOOTER,
            "total_steps": trace_result.total_steps,
            "status": "completed",
        }
        lines.append(json.dumps(footer))

        return lines

    def _compute_delta(self, prev: StateSnapshot, curr: StateSnapshot) -> StateDelta:
        """Computes incremental modifications between previous and current snapshot."""
        scope_modified: Dict[str, Any] = {}
        scope_deleted: List[str] = []

        for k, v in curr.local_scope.items():
            if k not in prev.local_scope or prev.local_scope[k] != v:
                scope_modified[k] = v

        for k in prev.local_scope:
            if k not in curr.local_scope:
                scope_deleted.append(k)

        heap_modified: Dict[str, Dict[str, Any]] = {}
        heap_deleted: List[str] = []

        for node_id, node_dict in curr.heap_graph.items():
            if node_id not in prev.heap_graph or prev.heap_graph[node_id] != node_dict:
                heap_modified[node_id] = node_dict

        for node_id in prev.heap_graph:
            if node_id not in curr.heap_graph:
                heap_deleted.append(node_id)

        return StateDelta(
            step_index=curr.step_index,
            event_type=curr.event_type,
            file_name=curr.file_name,
            line_number=curr.line_number,
            function_name=curr.function_name,
            scope_modified=scope_modified,
            scope_deleted=scope_deleted,
            heap_modified=heap_modified,
            heap_deleted=heap_deleted,
            call_stack=curr.call_stack,
            visual_models=curr.visual_models,
            outer_models=curr.outer_models,
            insight=curr.insight,
            return_value=curr.return_value,
            exception_info=curr.exception_info,
            stdout=curr.stdout,
        )


class StateReconstructor:
    """Parses JSONL payload streams and reconstructs exact state for any step."""

    def __init__(self, jsonl_lines: List[str]) -> None:
        self.header: Dict[str, Any] = {}
        self.snapshots: Dict[int, Dict[str, Any]] = {}
        self.deltas: Dict[int, Dict[str, Any]] = {}
        self.total_steps: int = 0
        self._parse(jsonl_lines)

    def _parse(self, lines: List[str]) -> None:
        for line in lines:
            if not line.strip():
                continue
            payload = json.loads(line)
            p_type = payload.get("type")

            if p_type == PayloadType.HEADER:
                self.header = payload
                self.total_steps = payload.get("total_steps", 0)
            elif p_type == PayloadType.SNAPSHOT:
                step = payload["step"]
                self.snapshots[step] = payload["data"]
            elif p_type == PayloadType.DELTA:
                step = payload["step"]
                self.deltas[step] = payload["data"]

    def get_frame(self, step_index: int) -> Dict[str, Any]:
        """Reconstructs complete frame dictionary at specified step_index."""
        all_steps = sorted(list(self.snapshots.keys()) + list(self.deltas.keys()))
        if step_index not in all_steps:
            raise KeyError(f"Step index {step_index} not present in trace stream.")

        # Find nearest preceding snapshot step <= step_index
        checkpoint_step = max(s for s in self.snapshots.keys() if s <= step_index)
        snapshot_data = self.snapshots[checkpoint_step]

        # Deep copy base snapshot state
        reconstructed_scope = dict(snapshot_data["local_scope"])
        reconstructed_heap = dict(snapshot_data["heap_graph"])
        event_type = snapshot_data["event_type"]
        file_name = snapshot_data["file_name"]
        line_number = snapshot_data["line_number"]
        function_name = snapshot_data["function_name"]
        call_stack = list(snapshot_data["call_stack"])
        visual_models = dict(snapshot_data.get("visual_models", {}))
        outer_models = dict(snapshot_data.get("outer_models", {}))
        insight = snapshot_data.get("insight")
        return_value = snapshot_data.get("return_value")
        exception_info = snapshot_data.get("exception_info")
        stdout = snapshot_data.get("stdout", "")

        # Apply deltas sequentially from checkpoint_step + 1 up to step_index
        for s in range(checkpoint_step + 1, step_index + 1):
            if s in self.deltas:
                delta = self.deltas[s]

                # Update scope
                for k in delta.get("scope_deleted", []):
                    reconstructed_scope.pop(k, None)
                reconstructed_scope.update(delta.get("scope_modified", {}))

                # Update heap
                for node_id in delta.get("heap_deleted", []):
                    reconstructed_heap.pop(node_id, None)
                reconstructed_heap.update(delta.get("heap_modified", {}))

                event_type = delta["event_type"]
                file_name = delta["file_name"]
                line_number = delta["line_number"]
                function_name = delta["function_name"]
                call_stack = list(delta.get("call_stack", []))
                if "visual_models" in delta:
                    visual_models = dict(delta["visual_models"])
                outer_models = dict(delta.get("outer_models", outer_models))
                insight = delta.get("insight")
                return_value = delta.get("return_value")
                exception_info = delta.get("exception_info")
                stdout = delta.get("stdout", stdout)

        return {
            "step_index": step_index,
            "event_type": event_type,
            "file_name": file_name,
            "line_number": line_number,
            "function_name": function_name,
            "local_scope": reconstructed_scope,
            "call_stack": call_stack,
            "heap_graph": reconstructed_heap,
            "visual_models": visual_models,
            "outer_models": outer_models,
            "insight": insight,
            "return_value": return_value,
            "exception_info": exception_info,
            "stdout": stdout,
        }

    def reconstruct_all_frames(self) -> List[Dict[str, Any]]:
        """Reconstructs complete frame dictionaries for all recorded steps."""
        all_steps = sorted(list(self.snapshots.keys()) + list(self.deltas.keys()))
        return [self.get_frame(s) for s in all_steps]
