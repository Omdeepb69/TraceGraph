# Project Plan

This file is the persistent source of truth for project progress. It
survives across conversations and context resets. Conversation history is
not a record of project state — this file is. Update it after every
completed task, not at the end of a session.

## Goal

TraceGraph is an offline, zero-annotation execution-visualization engine for Python in VS Code that turns runtime state and AST analysis into real-time interactive data-structure visualizations (arrays, trees, graphs, linked lists, matrices, recursion, and time-travel replay).

## Current Phase

Phase 6 — Learning Experience

## Status

- [x] Phase 1 — Foundation: Python Tracing Engine & Process Sandbox
- [x] Phase 2 — Static AST Analysis & DSA Pattern Recognizer Registry
- [x] Phase 3 — VS Code Extension Host & IPC Bridge
- [x] Phase 4 — Webview Visual Engine & UI Panels
- [x] Phase 5 — Time Travel, Persistence & DSA Suite Verification
- [x] Phase 6 — Learning Experience

---

## Phase 1 — Foundation: Python Tracing Engine & Process Sandbox

### 1.1 Core Tracing Engine
- [x] Implement `sys.settrace` / `sys.monitoring` event collector capturing line, call, return, exception, locals, globals, and stdout streams into frame records.
- [x] Write unit tests verifying execution event ordering and scope extraction on raw Python functions.

### 1.2 Process Isolation & Safety Sandbox
- [x] Implement subprocess execution wrapper with step limits (10k steps), timeout controls (5s), memory caps, stdout interception, and infinite loop detection.
- [x] Write unit tests for sandbox timeout, step threshold termination, and clean exit behavior.

### 1.3 Heap Graph & Delta State Serializer
- [x] Build `id(obj)` identity tracker, snapshot + delta compression engine, and JSONL streaming protocol serializer.
- [x] Write unit tests for state delta generation, snapshot reconstruction, and JSONL stream validation.

---

## Phase 2 — Static AST Analysis & DSA Pattern Recognizer Registry

### 2.1 AST Analyzer for Pointer & Index Inferencing
- [x] Implement AST parser extracting loop variables (`for i in range(...)`), index targets (`arr[i]`), pointer assignments (`node.next`), and branch contexts.
- [x] Write unit tests for index expression detection and structural reference mapping.

### 2.2 Primitive & Linear Data Structure Visualizers
- [x] Build pattern recognizers for Arrays, DP Matrices/Grids, Stacks (`pop`/`push`), Queues (`deque`), 2-pointer, and sliding window boundaries.
- [x] Write unit tests for automatic data structure identification and VisualModel output.

### 2.3 Complex Data Structure & Recursion Recognizers
- [x] Build pattern recognizers for Trees (`left`/`right`), Linked Lists (`next`), Graphs (Adjacency maps), Heaps, Tries, Call Stack Recursion, and Generic Objects.
- [x] Write unit tests for tree node hierarchy building, graph edge detection, and stack frame call trees.

---

## Phase 3 — VS Code Extension Host & IPC Bridge

### 3.1 Extension Core & Child Process Launcher
- [x] Scaffold VS Code Extension (TypeScript) with Python runner process spawner, cancellation token support, and JSONL IPC reader.
- [x] Write tests verifying runner lifecycle, stdout stream parsing, and process termination.

### 3.2 Document Synchronization & Execution Trigger
- [x] Implement debounced `onDidChangeTextDocument` listener (150-300ms), active editor line decorator, status bar indicator, and manual/auto run commands.
- [x] Verify editor line highlighting and debounced auto-execution trigger behavior.

### 3.3 Webview Host & IPC Message Protocol
- [x] Implement bi-directional message routing protocol (`WebviewPanel` host) connecting Extension host and Webview application.
- [x] Verify message sending/receiving between VS Code Extension host and Webview context.

---

## Phase 4 — Webview Visual Engine & UI Panels

### 4.1 Webview App Shell, Player & Scrubber Timeline
- [x] Scaffold React app in `webview/` with timeline scrubber (play, pause, step back, step forward, jump, speed 0.25x-5x) and code line sync display.
- [x] Verify timeline state playback, frame stepping, and line synchronization.

### 4.2 Linear & Matrix Visualization Renderers
- [x] Implement React components for Array pointer highlights, sorting swaps, 2-pointer & sliding window, DP Matrix grid dependencies, Stack, and Queue.
- [x] Verify visual rendering and transition animations for linear data structures.

### 4.3 Graph, Tree & Linked List Visualizers
- [x] Implement React components for dynamic Binary Tree layout, Linked List node pointers with orphan object dimming, and Graph layout (BFS/DFS node states).
- [x] Verify node layout calculations and edge connection drawing in SVG/Canvas.

### 4.4 Call Stack & Recursion Visualizer
- [x] Build recursion call stack tree panel rendering active frame hierarchy, parameter inputs, return value animations, and frame local inspection.
- [x] Verify call stack frame expand/collapse and return value flow animations.

---

## Phase 5 — Time Travel, Persistence & DSA Suite Verification

### 5.1 Session Persistence & Replay Storage
- [x] Implement local session trace storage in `.tracegraph/sessions/<timestamp>/trace.json` and session history viewer UI.
- [x] Verify saving, loading, and replaying historic execution traces.

### 5.2 Watch Panel, Variable History & Complexity Profiling
- [x] Implement pinned watch panel, variable history sparklines/steppers, execution step statistics, and observed growth comparison tool.
- [x] Verify variable pinning, history tracking across timeline steps, and stats output.

### 5.3 End-to-End System Verification
- [x] Execute comprehensive suite of classic DSA algorithms (Binary Search, Bubble Sort, Merge Sort, Linked List Reverse, Binary Tree Traversal, BFS/DFS Graph Search, DP Knapsack, Recursion).
- [x] Verify zero failure trace generation, smooth visual replay, and accurate visual model rendering.

---

## Phase 6 — Learning Experience

### 6.1 Connect engine, extension and webview
- [x] Bundle the webview, load it in the panel, and wire run, stepping, auto-run, sessions and line highlighting.
- [x] Verify in VS Code 1.111 (headless): saved file, unsaved tab, panel opening, session recording, every command.

### 6.2 Teach, not just show
- [x] Step narration, read/write highlighting, DP dependency arrows, moving swaps, reversing list arrows, recursion tree with repeated-work callout, predict mode, line heat, error explanations, example programs.

---

## Current Task

None in progress.

---

## Next Task

**Task ID:** Not decided. Candidates: compare two algorithms side by side; measure growth by running one function on several input sizes; call LeetCode-style `Solution` classes with given inputs; practice exercises.

---

## Constraints

- 100% Offline: zero cloud APIs, zero external network calls, zero LLM dependencies.
- Zero source modification: user Python files remain pristine on disk without mandatory decorators or annotations.
- Standard Python stdlib for engine (`tracegraph_engine`), TypeScript + React + Canvas/SVG for VS Code Extension & Webview.

---

## Log

### 2026-09-13 — Task 1.1 complete
- Changed: Implemented low-level Python execution tracer in `tracegraph_engine/tracer/` using `sys.settrace`. Captures line steps, function calls, return values, stack frames, local scopes, exceptions, and stdout streams.
- Files: `tracegraph_engine/__init__.py`, `tracegraph_engine/tracer/types.py`, `tracegraph_engine/tracer/core.py`, `tracegraph_engine/tracer/__init__.py`, `tests/test_tracer.py`.
- Verified: All 8 unit tests passed cleanly.

### 2026-09-13 — Task 1.2 complete
- Changed: Implemented subprocess sandbox runner in `tracegraph_engine/sandbox/` enforcing execution step limits, wall-clock timeout controls, memory caps, stdout capture, and process termination on timeout.
- Files: `tracegraph_engine/sandbox/types.py`, `tracegraph_engine/sandbox/runner.py`, `tracegraph_engine/sandbox/__init__.py`, `tests/test_sandbox.py`, `LESSONS.md`.
- Verified: All 14 unit tests passed cleanly.

### 2026-09-13 — Task 1.3 complete
- Changed: Implemented Heap Graph identity tracker, snapshot + delta compression serializer, and JSONL stream reconstructor in `tracegraph_engine/state/`. Phase 1 complete.
- Files: `tracegraph_engine/state/types.py`, `tracegraph_engine/state/heap.py`, `tracegraph_engine/state/serializer.py`, `tracegraph_engine/state/__init__.py`, `tests/test_serializer.py`.
- Verified: All 17 unit tests passed cleanly.

### 2026-09-13 — Task 2.1 complete
- Changed: Implemented static AST analyzer in `tracegraph_engine/analyzer/` using `ast.NodeVisitor`. Extracted loop variables, subscript index targets, pointer assignments, and line metadata maps.
- Files: `tracegraph_engine/analyzer/types.py`, `tracegraph_engine/analyzer/ast_parser.py`, `tracegraph_engine/analyzer/__init__.py`, `tests/test_analyzer.py`.
- Verified: All 21 unit tests passed cleanly.

### 2026-09-13 — Task 2.2 complete
- Changed: Implemented `PatternRecognizer` protocol boundary and linear data structure visual models in `tracegraph_engine/patterns/` (Arrays with pointer highlights & sliding window bounds, 2D DP Matrices/Grids, Stacks, and Queues).
- Files: `tracegraph_engine/patterns/types.py`, `tracegraph_engine/patterns/protocol.py`, `tracegraph_engine/patterns/linear.py`, `tracegraph_engine/patterns/registry.py`, `tracegraph_engine/patterns/__init__.py`, `tests/test_patterns.py`.
- Verified: All 25 unit tests passed cleanly.

### 2026-09-13 — Task 2.3 complete
- Changed: Implemented recognizers for Binary/N-ary Trees, Linked Lists with orphan node detection, Graphs with BFS/DFS traversal state highlights, and Generic Object fallbacks. Phase 2 complete.
- Files: `tracegraph_engine/patterns/complex.py`, `tracegraph_engine/patterns/types.py`, `tracegraph_engine/patterns/registry.py`, `tracegraph_engine/patterns/__init__.py`, `tests/test_complex_patterns.py`.
- Verified: All 29 unit tests passed cleanly.

### 2026-09-13 — Task 3.1 complete
- Changed: Scaffolded VS Code Extension in `extension/` (TypeScript), built `tracegraph_engine/cli.py` CLI runner, and implemented `ProcessManager` supporting process spawning, readline JSONL stream parsing, and process cancellation.
- Files: `tracegraph_engine/cli.py`, `extension/package.json`, `extension/tsconfig.json`, `extension/src/types.ts`, `extension/src/runner/process_manager.ts`, `extension/src/extension.ts`, `extension/src/test/process_manager.test.ts`.
- Verified: All 29 Python pytest tests and all TS Node runner unit tests passed 100% cleanly.

### 2026-09-13 — Task 3.2 complete
- Changed: Implemented `DocumentWatcher` debouncing live typing edits (150-300ms) for auto-execution and `LineDecorator` for 0-based active editor line range highlights.
- Files: `extension/src/watcher/document_watcher.ts`, `extension/src/views/decorator.ts`, `extension/src/test/watcher_decorator.test.ts`, `LESSONS.md`.
- Verified: All 29 Python unit tests and all 5 TypeScript extension unit tests passed cleanly.

### 2026-09-13 — Task 3.3 complete
- Changed: Implemented `TraceGraphWebviewProvider` managing WebviewPanel creation, HTML loading, bi-directional event routing, and `MessageProtocolRouter` for host/webview payload formatting. Phase 3 complete.
- Files: `extension/src/types.ts`, `extension/src/views/webview_provider.ts`, `extension/src/test/webview_provider.test.ts`.
- Verified: All 29 Python pytest tests and all 8 TypeScript extension unit tests passed cleanly.

### 2026-09-13 — Task 4.1 complete
- Changed: Scaffolded Webview React application in `webview/`, built `TimelineStore` playback state controller (scrubbing, speed scaling 0.25x-5x, stepping, auto-pausing), `TimelinePlayer` toolbar, `HeaderBar`, and main `App` shell.
- Files: `webview/package.json`, `webview/tsconfig.json`, `webview/src/types.ts`, `webview/src/state/timelineStore.ts`, `webview/src/components/TimelinePlayer.tsx`, `webview/src/components/HeaderBar.tsx`, `webview/src/App.tsx`, `webview/test/timelineStore.test.ts`.
- Verified: All 29 Python unit tests, 8 Extension unit tests, and 4 Webview unit tests passed cleanly (100% success).
- Limitations: None. Next task is Linear & Matrix Visualization Renderers in Task 4.2.

### 2026-09-13 — Task 4.2 complete
- Changed: Implemented React visualization renderers in `webview/src/renderers/` for 1D Arrays (pointer badges with color hints, sorting updates, 2-pointer sliding window boundaries), 2D DP Matrices (active cell highlight, coordinate headers with active row/column indicators), Stacks (vertical stack layout, base line, top indicator), and Queues (horizontal queue layout, front/rear badges, flow directions). Built comprehensive dark-mode CSS stylesheet in `webview/src/styles/renderers.css` with responsive flex/grid layouts and micro-animations. Connected renderers to `App.tsx` and updated `TimelineStore` with frame retrieval.
- Files: `webview/src/renderers/ArrayRenderer.tsx`, `webview/src/renderers/MatrixRenderer.tsx`, `webview/src/renderers/StackQueueRenderer.tsx`, `webview/src/renderers/index.ts`, `webview/src/styles/renderers.css`, `webview/src/state/timelineStore.ts`, `webview/src/App.tsx`, `webview/test/renderers.test.ts`.
- Verified: All 16 Webview unit tests passed with 100% success; all 8 Extension unit tests passed; all 29 Python unit tests passed.
- Limitations: None. Next task is Graph, Tree & Linked List Visualizers in Task 4.3.

### 2026-09-13 — Task 4.3 complete
- Changed: Implemented React visualization renderers in `webview/src/renderers/` for dynamic Trees (`TreeRenderer` with hierarchical level depth badges `L0`/`L1`, branch tags `L`/`R`), Linked Lists (`LinkedListRenderer` with `HEAD` badge, pointer arrows `→`/`⇄`, terminal `null`, and orphan node dimming for memory leak visualization), and Graphs (`GraphRenderer` with responsive SVG vector canvas, directed marker arrows, and BFS/DFS traversal badges: `CURRENT`, `VISITED`, `QUEUED`, `UNVISITED`). Extended `App.tsx` and dark-mode styles in `renderers.css`.
- Files: `webview/src/renderers/TreeRenderer.tsx`, `webview/src/renderers/LinkedListRenderer.tsx`, `webview/src/renderers/GraphRenderer.tsx`, `webview/src/renderers/index.ts`, `webview/src/styles/renderers.css`, `webview/src/App.tsx`, `webview/test/complex_renderers.test.ts`.
- Verified: All 23 Webview unit tests passed with 100% success; all 8 Extension unit tests passed; all 29 Python unit tests passed.
- Limitations: None. Next task is Call Stack & Recursion Visualizer in Task 4.4.

### 2026-09-13 — Task 4.4 complete
- Changed: Built `CallStackRenderer` React component in `webview/src/renderers/CallStackRenderer.tsx` displaying the active call stack frame hierarchy (depth badges, function names, line tags), expandable parameter/local variable inspection, active frame indicators (`ACTIVE`), return value flow animations (`RETURN ➔ <val>`), and exception alert banners. Added dedicated `Recursion` tab in `HeaderBar.tsx` and connected call stack rendering to `App.tsx`. Phase 4 complete.
- Files: `webview/src/renderers/CallStackRenderer.tsx`, `webview/src/renderers/index.ts`, `webview/src/components/HeaderBar.tsx`, `webview/src/App.tsx`, `webview/src/styles/renderers.css`, `webview/test/callstack.test.ts`.
- Verified: All 30 Webview unit tests passed with 100% success; all 8 Extension unit tests passed; all 29 Python unit tests passed.
- Limitations: None. Next task is Session Persistence & Replay Storage in Task 5.1 (Phase 5).

### 2026-09-13 — Task 5.1 complete
- Changed: Implemented `SessionManager` in `extension/src/session/session_manager.ts` providing atomic file writes to `.tracegraph/sessions/<timestamp>/trace.json`, session loading, descending timestamp listing, session deletion, and trace replay reconstruction (`replaySession`). Extended IPC protocol with `SESSION_LIST` and `SESSION_LOADED` commands. Built `SessionHistoryViewer` React component in `webview/src/components/SessionHistoryViewer.tsx` with session metadata cards, status badges (`COMPLETED`, `ERROR`), steps, timestamps, load/replay triggers, and deletion actions. Added `History` view tab to `HeaderBar.tsx` and wired into `App.tsx`.
- Files: `extension/src/session/session_manager.ts`, `extension/src/types.ts`, `extension/src/views/webview_provider.ts`, `extension/src/test/session_manager.test.ts`, `webview/src/types.ts`, `webview/src/components/SessionHistoryViewer.tsx`, `webview/src/components/HeaderBar.tsx`, `webview/src/App.tsx`, `webview/src/styles/renderers.css`, `webview/test/session_history.test.ts`.
- Verified: All 13 Extension unit tests passed (including atomic save, load, list, replay, delete, and error cases); all 33 Webview unit tests passed; all 29 Python unit tests passed (100% success).
- Limitations: None. Next task is Watch Panel, Variable History & Complexity Profiling in Task 5.2.

### 2026-09-13 — Task 5.2 complete
- Changed: Implemented `ComplexityProfiler` in `tracegraph_engine/analyzer/complexity.py` extracting quantitative step metrics (total steps, line hotspot frequencies, function call counts, max stack depth) and inferring empirical algorithmic growth hints (O(1), O(log N), O(N), O(N log N), O(N²)). Enhanced `TimelineStore` with `getVariableHistory` computing step value deltas, step change tracking (`hasChanged`), and pure SVG polyline sparkline point generation (`computeSparklinePoints`). Built `WatchPanel` component in `webview/src/components/WatchPanel.tsx` with pinned variable cards, delta change badges (`UPDATED`), sparkline micro-charts with bounds, quick-pin local variable buttons, and step execution statistics tiles. Added `Watch` tab to `HeaderBar.tsx` and wired into `App.tsx`.
- Files: `tracegraph_engine/analyzer/complexity.py`, `tracegraph_engine/analyzer/__init__.py`, `tests/test_complexity.py`, `webview/src/types.ts`, `webview/src/state/timelineStore.ts`, `webview/src/components/WatchPanel.tsx`, `webview/src/components/HeaderBar.tsx`, `webview/src/App.tsx`, `webview/src/styles/renderers.css`, `webview/test/watch_panel.test.ts`.
- Verified: All 34 Python pytest unit tests passed; all 13 Extension unit tests passed; all 39 Webview unit tests passed (100% success).
- Limitations: None. Next task is End-to-End System Verification in Task 5.3.

### 2026-12-20 — Tasks 5.3, 6.1 and 6.2 complete
- Changed: see Phase 6. Engine fixes found on the way: results over the pipe buffer size always timed out; `deque` contents were recorded by reference, so every step showed the final state; infinity produced invalid JSON; DP cells and array pointers were guessed from variable names; stopping a replaced run could lose track of the new one.
- Contracts changed on purpose, with their tests: `LinkedListRenderer` takes a merged scene and no longer draws orphans; the invented "Observed Complexity" hint is replaced by counts; the panel HTML loads the bundle; `PatternContext.ast_metadata` (never set) is now `roles`; comprehensions are no longer traced as separate functions.
- Verified: 68 Python, 54 webview and 23 extension tests. In headless Chrome: light and dark, 320/768/1280 px, playback, predict mode, errors, reduced motion, text contrast under three editor palettes, the panel's real security policy. Engine on Python 3.10, 3.11 and 3.12.
- Not verified: screen readers, Windows and macOS.
- Limitations: a 6,400-step trace takes several seconds and tens of megabytes, because each step repeats the whole call stack. The extension stops at 5,000 steps by default (`tracegraph.maxSteps`). Programs that call `input()` stop with `EOFError`. Every manual run saves its trace under `.tracegraph/sessions/` in the workspace.

### 2026-12-20 — Packaged and tested as an installed extension
- Changed: README with screenshots; `npm run package`; the explanation stays in view in narrow panels; VS Code's inline-code colours no longer cover ours; History shows file names instead of full paths.
- Verified: the packaged `.vsix`, installed in VS Code 1.111 and driven by keyboard commands and panel clicks: all 12 examples, stepping, auto run, predict mode, playback, every tab, replaying a recording, errors, `input()` and an endless loop.
