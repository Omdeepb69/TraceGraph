# Architecture

Stable architectural decisions for TraceGraph.

## Module Map

- `tracegraph_engine/` — Python execution tracer, AST analyzer, heap graph collector, and data structure recognizer registry. Zero vendor dependencies.
  - `tracer/` — Low-level Python execution hooks (`sys.settrace` / `sys.monitoring`) capturing step events.
  - `analyzer/` — `SourceIndex` maps lines to statements and records which names index which collections. AST parsing & static analysis to infer index expressions, pointer relationships, and loop variables.
  - `state/` — Heap graph builder (`id(obj)` identity tracking) and snapshot + delta state serialization engine.
  - `narration/` — Explains each step in plain language from the AST and recorded values. `StepNarrator` dispatches to explainers registered per statement type; `evaluator.py` interprets a safe subset of expressions and never re-runs user code.
  - `patterns/` — Extensible pattern recognizer registry for data structures (Arrays, Matrices, Trees, Graphs, Linked Lists, Stacks, Queues).
  - `sandbox/` — Process isolation wrapper enforcing execution limits (timeouts, max steps, memory cap) and JSONL streaming IPC.
  - `cli.py` — Engine CLI entry point.
- `extension/` — VS Code Extension Host (TypeScript).
  - `runner/` — Process manager to spawn `tracegraph_engine`, parse IPC stream, handle cancellation.
  - `trace_controller.ts` — Coordinates runs, panel, editor highlight, auto-run and sessions through injected ports; contains no VS Code imports.
  - `resources.ts` — Finds the engine, webview bundle and examples in `bundled/` (packaged) or the sibling folders (source checkout).
  - `watcher/` — Debounced text document change listener (`onDidChangeTextDocument`) and auto-run triggers.
  - `views/` — Webview panel controller and active editor line decoration manager.
  - `session/` — Local trace storage in `.tracegraph/sessions/`.
- `webview/` — Webview Visualization UI (React, TypeScript, Canvas/SVG).
  - `components/` — Webview shell, timeline player controls, watch panel, variable history.
  - `renderers/` — Visualizers for Arrays, DP Matrices, Trees, Linked Lists, Graphs, Stacks/Queues, and Recursion.
  - `state/` — Timeline store, trace decoding, call tree, quiz questions, element identity and layout.
  - `host.ts` — The only module that talks to the extension host.
- `examples/` — Programs offered on the welcome screen and used by `tests/test_e2e_dsa.py`. The first line is a `"""Title: summary"""` docstring.

## Interfaces / Contracts

### PatternRecognizer (Protocol - Python Engine)
- `can_recognize(obj: Any, context: EvaluationContext) -> bool`
- `build_model(obj: Any, context: EvaluationContext) -> VisualModel`
Consumed by: `tracegraph_engine.state.HeapGraphBuilder`.
Implemented by: `ArrayPattern`, `TreePattern`, `GraphPattern`, `LinkedListPattern`, `MatrixPattern`, `StackQueuePattern`.
Adding a new data structure visualization = register a new `PatternRecognizer`. Never alter core engine logic.

### TraceStreamProtocol (JSONL IPC)
- `Event`: `{ "type": "step" | "call" | "return" | "exception" | "stdout" | "error" | "limit_exceeded", "frame_id": int, "line": int, "file": str, "locals": dict, "stack": list, "heap_delta": dict, "visual_models": list }`
Consumed by: Extension runner process reader & Webview replay store.

### Step insight (engine to webview)
Every snapshot and delta carries `insight` (`kind`, `text`, `substituted`, `result`, `outcome`, `reads`, `writes`, `hint`) and `outer_models` (linked structures held by callers). The header carries `source`. A `line` step is recorded before its line runs, so insights describe what is about to happen. Explaining a new statement type = register an explainer with `@explains`.

## Running it

- Build the UI: `cd webview && npm install && npm run bundle`
- Build the extension: `cd extension && npm install && npm run compile`
- Try it: `code --extensionDevelopmentPath=<repo>/extension`
- Package: `npm run bundle` in `extension/` copies everything into `extension/bundled/`, which then takes precedence over the source folders. Delete it to go back to developing against source.

## Boundaries

- Core `tracegraph_engine` must strictly execute standard Python 3.10+ without external network access or AI model dependencies.
- User code is never modified on disk or annotated; execution happens in isolated temporary execution contexts.
- Extension host (`extension/`) only coordinates subprocess spawning, file watching, and Webview messaging — it does not perform raw trace snapshotting or code AST parsing itself.
- Webview (`webview/`) is purely deterministic presentation logic driven by TraceStream JSONL messages.

## Decisions Log

### 2026-09-13 — Deterministic Local-First Architecture
Reasoning: Zero-dependency, offline-first execution ensures privacy, zero cloud/API costs, zero latency, and seamless operation without network.
Alternatives considered: Cloud execution server, LLM annotation generator — rejected to guarantee instant offline execution and zero source code modification.

### 2026-09-13 — Snapshot + Delta Trace Serialization
Reasoning: Full heap snapshots on every line execution cause memory explosions on large loops; deltas provide fast rewinding with low memory overhead.
Alternatives considered: Storing full heap state per step — rejected due to RAM scaling issues.

### 2026-09-13 — AST + Runtime Pattern Recognition Engine
Reasoning: Pure runtime inspection lacks variable semantics (e.g. knowing `i` is a loop index for `arr`); AST analysis combined with runtime identity maps allows rich pointer/index visuals without code annotations.
Alternatives considered: Requiring user decorators (`@visualize`) — rejected per core project requirement.

### 2026-12-20 — esbuild for the webview bundle
Reasoning: `tsc` emits CommonJS modules, which a webview cannot load. esbuild is a development-only dependency that produces one script and one stylesheet, which a strict content security policy can allow.
Alternatives considered: Vite/webpack — more configuration for the same two files.

### 2026-12-20 — One scene per family of linked nodes
Reasoning: `head`, `prev` and `curr` are names for places in one list. Drawing one list per variable hid the thing being taught. The webview merges models by node id and keeps boxes still while arrows change.
Alternatives considered: merging in the engine — rejected because stable ordering needs the whole recording.
