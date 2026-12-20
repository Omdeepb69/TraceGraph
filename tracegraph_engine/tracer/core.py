"""Core execution tracer implementation using sys.settrace."""

import io
import os
import pickle
import sys
import types
import traceback
from collections import deque
from typing import Any, Dict, List, Optional, Set, Tuple

from tracegraph_engine.tracer.types import (
    EventKind,
    ObjectProxy,
    StackFrameInfo,
    TraceFrame,
    TraceResult,
)


# Python < 3.12 runs comprehensions in hidden frames; tracing them would show
# learners "functions" that do not exist in their code.
_COMPREHENSION_FRAMES = frozenset({"<listcomp>", "<setcomp>", "<dictcomp>", "<genexpr>"})


class MaxStepsExceededError(RuntimeError):
    """Raised when trace step limit is exceeded."""

    pass


def _make_safe_value(val: Any, memo: Optional[Dict[int, Any]] = None) -> Any:
    """Recursively converts variables to picklable and IPC-safe representations."""
    if memo is None:
        memo = {}
    if val is None or isinstance(val, (int, float, str, bool)):
        return val
    if id(val) in memo:
        return memo[id(val)]
    if isinstance(val, (types.FunctionType, types.BuiltinFunctionType, types.MethodType, types.ModuleType, type)):
        return f"<{type(val).__name__} {getattr(val, '__name__', repr(val))}>"
    if isinstance(val, (list, tuple)):
        lst: List[Any] = []
        memo[id(val)] = lst
        lst.extend(_make_safe_value(item, memo) for item in val)
        return lst if isinstance(val, list) else tuple(lst)
    if isinstance(val, deque):
        items: deque = deque(maxlen=val.maxlen)
        memo[id(val)] = items
        items.extend(_make_safe_value(item, memo) for item in val)
        return items
    if isinstance(val, dict):
        d: Dict[str, Any] = {}
        memo[id(val)] = d
        for k, v in val.items():
            d[str(k)] = _make_safe_value(v, memo)
        return d
    if isinstance(val, set):
        s: Set[Any] = set()
        memo[id(val)] = s
        for item in val:
            s.add(_make_safe_value(item, memo))
        return s

    if hasattr(val, "__dict__") or hasattr(val, "__slots__"):
        type_name = type(val).__name__
        obj_id = id(val)
        repr_val = f"<{type_name} object at {hex(obj_id)}>"
        proxy = ObjectProxy(obj_id, type_name, repr_val)
        memo[obj_id] = proxy
        if hasattr(val, "__dict__"):
            for k, v in val.__dict__.items():
                if not k.startswith("__"):
                    proxy.__dict__[k] = _make_safe_value(v, memo)
        elif hasattr(val, "__slots__"):
            for k in getattr(val, "__slots__"):
                if hasattr(val, k):
                    proxy.__dict__[k] = _make_safe_value(getattr(val, k), memo)
        return proxy

    try:
        # Copied, not referenced: later mutations must not rewrite recorded history.
        return pickle.loads(pickle.dumps(val))
    except Exception:
        return f"<{type(val).__name__} object at {hex(id(val))}>"


class PythonTracer:
    """Executes Python code and captures granular step-by-step trace frames."""

    def __init__(self, max_steps: int = 10000) -> None:
        self.max_steps = max_steps
        self.frames: List[TraceFrame] = []
        self.step_count = 0
        self.target_filename: str = ""
        self._target_abs_path: str = ""
        self.stdout_buffer = io.StringIO()
        self.tracing_active = False

    def run_code(
        self,
        code_str: str,
        filename: str = "<target_script>",
        global_vars: Optional[Dict[str, Any]] = None,
    ) -> TraceResult:
        """Executes a Python code string under sys.settrace and returns TraceResult."""
        self.frames = []
        self.step_count = 0
        self.target_filename = filename
        self._target_abs_path = os.path.abspath(filename) if os.path.exists(filename) else filename
        self.stdout_buffer = io.StringIO()

        if global_vars is None:
            global_vars = {}

        exec_globals: Dict[str, Any] = {
            "__name__": "__main__",
            "__file__": filename,
            "__builtins__": __builtins__,
            **global_vars,
        }

        orig_stdout = sys.stdout
        sys.stdout = self.stdout_buffer

        error_msg: Optional[str] = None
        try:
            compiled_code = compile(code_str, filename, "exec")
            self.tracing_active = True
            sys.settrace(self._trace_dispatch)
            try:
                exec(compiled_code, exec_globals)
            finally:
                sys.settrace(None)
                self.tracing_active = False
        except MaxStepsExceededError:
            error_msg = f"Execution exceeded maximum step limit ({self.max_steps} steps)."
        except Exception as exc:
            error_msg = f"{type(exc).__name__}: {exc}"
        finally:
            sys.stdout = orig_stdout

        captured_stdout = self.stdout_buffer.getvalue()
        return TraceResult(
            frames=self.frames,
            stdout=captured_stdout,
            total_steps=self.step_count,
            error=error_msg,
        )

    def run_file(self, file_path: str) -> TraceResult:
        """Reads and traces execution of a Python source file."""
        abs_path = os.path.abspath(file_path)
        if not os.path.isfile(abs_path):
            return TraceResult(
                frames=[],
                stdout="",
                total_steps=0,
                error=f"File not found: {file_path}",
            )
        with open(abs_path, "r", encoding="utf-8") as f:
            code_content = f.read()
        return self.run_code(code_content, filename=abs_path)

    def _trace_dispatch(self, frame: Any, event: str, arg: Any) -> Any:
        """Callback for sys.settrace handling execution events."""
        if not self.tracing_active:
            return None

        code_file = frame.f_code.co_filename
        if not self._is_target_filename(code_file):
            return self._trace_dispatch

        if frame.f_code.co_name in _COMPREHENSION_FRAMES:
            return None

        if event not in ("line", "call", "return", "exception"):
            return self._trace_dispatch

        if self.step_count >= self.max_steps:
            self.tracing_active = False
            sys.settrace(None)
            raise MaxStepsExceededError()

        self.step_count += 1
        func_name = frame.f_code.co_name
        line_no = frame.f_lineno
        local_scope = self._serialize_scope(frame.f_locals)
        call_stack = self._capture_call_stack(frame)
        current_stdout = self.stdout_buffer.getvalue()

        return_val = _make_safe_value(arg) if event == "return" else None
        exc_info = None
        if event == "exception" and isinstance(arg, tuple) and len(arg) >= 2:
            exc_type = getattr(arg[0], "__name__", str(arg[0]))
            exc_val = str(arg[1])
            exc_info = (exc_type, exc_val)

        trace_frame = TraceFrame(
            step_index=self.step_count,
            event_type=event,
            file_name=code_file,
            line_number=line_no,
            function_name=func_name,
            local_scope=local_scope,
            call_stack=call_stack,
            return_value=return_val,
            exception_info=exc_info,
            stdout=current_stdout,
        )
        self.frames.append(trace_frame)

        return self._trace_dispatch

    def _is_target_filename(self, filename: str) -> bool:
        """Determines if a frame's filename belongs to the traced program."""
        if filename == self.target_filename:
            return True
        if self._target_abs_path and os.path.abspath(filename) == self._target_abs_path:
            return True
        if "<" in filename and filename == self.target_filename:
            return True
        return False

    def _serialize_scope(self, scope_dict: Dict[str, Any]) -> Dict[str, Any]:
        """Safely captures local variable values excluding internal dunders and unpicklable objects."""
        cleaned = {}
        for key, val in scope_dict.items():
            if key.startswith("__") and key.endswith("__"):
                continue
            cleaned[key] = _make_safe_value(val)
        return cleaned

    def _capture_call_stack(self, current_frame: Any) -> List[StackFrameInfo]:
        """Traverses frame.f_back to construct the active call stack hierarchy."""
        stack: List[StackFrameInfo] = []
        curr = current_frame
        depth = 0

        while curr is not None:
            code_file = curr.f_code.co_filename
            is_comprehension = curr.f_code.co_name in _COMPREHENSION_FRAMES
            if self._is_target_filename(code_file) and not is_comprehension:
                stack.append(
                    StackFrameInfo(
                        frame_id=id(curr),
                        function_name=curr.f_code.co_name,
                        file_name=code_file,
                        line_number=curr.f_lineno,
                        local_scope=self._serialize_scope(curr.f_locals),
                    )
                )
            curr = curr.f_back
            depth += 1
            if depth > 200:
                break

        return list(reversed(stack))
