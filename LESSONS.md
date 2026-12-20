# Lessons

A distilled reasoning library, not a log. `PROJECT_PLAN.md`'s Log records
*what happened, in order* — this file records *what would help on a
different task*, retrievable by relevance instead of by reading
chronologically.

## What belongs here

A lesson is **generalizable** — it should plausibly help on a task in a
*different* part of the codebase, or even a different project entirely.

## Format

Each entry: a short title, then 2-4 lines — what happened, what the
generalizable takeaway is, and where it applies.

---

## Testing VS Code Extension Modules Outside Extension Host
- What happened: Direct top-level `import * as vscode from 'vscode'` broke unit tests in `node --test` with `MODULE_NOT_FOUND`.
- Takeaway: Conditionally require or guard `vscode` imports in utility and decorator modules so they can be unit-tested outside the VS Code Extension Host.
- Applies to: VS Code extension components, webview host bridge code, and editor tool testing.

## Multiprocessing IPC of local code objects
- What happened: Dynamic functions defined in `exec()` inside traced frames caused `pickle` failures over `multiprocessing.Pipe` because `pickle` cannot lookup local scope functions on `__main__`.
- Takeaway: Convert function, class, and module references in scope dictionaries to safe string or structured primitive representations prior to process boundary transport.
- Applies to: Process isolation, subprocess IPC, trace frame serialization, and remote RPC execution.

## Fast React Component Testing with renderToStaticMarkup
- What happened: Testing React components in lightweight Node.js test suites without heavier browser test runners or JSDOM dependencies.
- Takeaway: `renderToStaticMarkup(React.createElement(Component, props))` provides fast, deterministic rendering for verifying DOM tag structures, active CSS classes, attributes, and text contents in `node --test`.
- Applies to: Webview UI testing, SSR components, and isolated frontend test suites.

## Read from a pipe before joining the process that writes to it
- What happened: The sandbox joined its child before receiving, so any result larger than the OS pipe buffer deadlocked and was reported as a timeout. Small test programs never hit it.
- Takeaway: Receive, then join. Test IPC with a payload larger than 64 KB.
- Applies to: `multiprocessing`, `subprocess` with pipes, any bounded channel.

## Recorded history must own its data
- What happened: Snapshots kept a reference to a live `deque`, so later mutations rewrote every earlier step.
- Takeaway: Copy mutable values when recording them, and assert on the whole history, not only the last state.
- Applies to: Tracers, undo stacks, event logs, state stores.
