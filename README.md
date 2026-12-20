# TraceGraph

**See your Python run, one step at a time, inside VS Code.**

TraceGraph records a Python program as it runs, then lets you move through it like a video. At each step it draws your data structures and says in plain language what the line does. It is built for learning data structures and algorithms with your own code.

It runs on your computer, needs no account, and sends your code nowhere.

![Dijkstra's algorithm: the code on the left, the graph, distances and heap on the right](docs/images/dijkstra.png)

## Contents

- [What it shows](#what-it-shows)
- [Install](#install)
- [Your first run](#your-first-run)
- [Using the panel](#using-the-panel)
- [Included examples](#included-examples)
- [Settings](#settings)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [How it works](#how-it-works)
- [Development](#development)

## What it shows

| In your code | What you see |
|---|---|
| Lists | Cells with bars for height, and markers for index variables such as `i`, `j`, `left` and `right`. Swapped items trade places. |
| 2D lists | A grid. When a cell is calculated from others, arrows show which ones. |
| Linked lists | One drawing with a tag for each variable pointing into it. Arrows turn around as you reverse the list. |
| Binary trees | A tree with the current node marked. |
| Graphs | Nodes and edges, with weights, the current node, and what is waiting in the queue. |
| Heaps | The list, and the same list drawn as a tree. |
| Stacks, queues, dictionaries, sets | Their contents as they change. |
| Recursion | The tree of calls, the value each one returned, and work that was repeated. |

Structures are recognised from how your code uses them, so no special imports or annotations are needed.

### Dynamic programming

The arrow shows which earlier answer is being reused.

![Knapsack table with an arrow from the reused cell to the cell being written](docs/images/knapsack.png)

### Recursion

Repeated calls are pointed out, which shows why memoization helps.

![Recursion tree for fib(6) with repeated calls marked](docs/images/fibonacci.png)

### Linked lists

![A linked list halfway through being reversed](docs/images/reverse_linked_list.png)

### Predict mode

Turn on **Predict** and TraceGraph stops at decisions and asks what will happen before showing you. It keeps score.

![Predict mode asking whether a comparison is true](docs/images/predict.png)

## Install

You need:

- VS Code 1.94 or newer
- Python 3.10 or newer (nothing to install with `pip`)
- Node.js 20 or newer, only to build the extension

TraceGraph is not on the VS Code Marketplace, so build it from this repository:

```bash
git clone https://github.com/Omdeepb69/TraceGraph.git
cd TraceGraph

(cd webview && npm install)
cd extension
npm install
npm run package
code --install-extension tracegraph.vsix
```

If VS Code was already open, run **Developer: Reload Window** from the Command Palette.

To remove it: `code --uninstall-extension tracegraph.tracegraph-vscode`

## Your first run

**With an example:** open the Command Palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS), run **TraceGraph: Open Examples**, and pick one. You get your own copy to edit.

**With your code:** open a Python file and select the play button at the top right of the editor, or run **TraceGraph: Visualize Current File**. Unsaved tabs work too.

The file has to *call* something. A file that only defines functions has nothing to show, so add a call at the bottom:

```python
def largest(numbers):
    best = numbers[0]
    for n in numbers:
        if n > best:
            best = n
    return best


print(largest([3, 8, 2, 9, 4]))
```

## Using the panel

| To do this | Use |
|---|---|
| Step forward or back | `→` / `←` in the panel, `Alt+→` / `Alt+←` in the editor |
| Play or pause | `Space` |
| Go to the first or last step | `Home` / `End` |
| Jump anywhere | Drag the timeline |
| Jump to the next time a line runs | Select that line in the **Code** tab |
| Answer in Predict mode | `1`, `2`, … |
| Run again whenever you edit | Turn on **Auto run** |

The current line is also highlighted in your editor.

| Tab | Contents |
|---|---|
| **Code** | Your code, shaded by how often each line has run |
| **Variables** | Counts of reads, writes, comparisons and calls, plus variables you pin |
| **Calls** | The call stack and each call's variables |
| **Output** | What the program has printed so far |
| **History** | Earlier runs, ready to replay |

If the program fails, TraceGraph takes you to the failing step. For common mistakes it also explains the cause, for example: "`len(a)` is 2, but the last valid index of `a` is 1."

## Included examples

| Topic | Examples |
|---|---|
| Searching and arrays | Binary search, sliding window, two sum |
| Sorting | Bubble sort, merge sort |
| Linked lists and trees | Reverse a linked list, binary search tree |
| Graphs | Breadth-first search, depth-first search, Dijkstra |
| Recursion and dynamic programming | Fibonacci, 0/1 knapsack |

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `tracegraph.pythonPath` | empty | Python to use. Empty means `python3`, or `python` on Windows. |
| `tracegraph.timeoutSeconds` | `5` | How long a program may run before it is stopped |
| `tracegraph.maxSteps` | `5000` | How many steps to record before stopping (100 to 20000) |

## Limits

- **No typed input.** Programs that call `input()` stop with `EOFError`. Put the values in the code instead.
- **Small inputs work best.** Long recordings are slow and large, and a list of 8 items teaches more than one of 800.
- **One file at a time.** Imported modules run, but their lines are not shown.
- **Your code really runs.** It runs in a separate process with time and step limits, but it can still read and write files. Only run code you trust. TraceGraph is turned off in untrusted workspaces.
- **Recordings take up space.** Each manual run is saved in `.tracegraph/` in your workspace. Add that folder to `.gitignore`, and delete it whenever you like.
- **Tested on Linux only.** Windows and macOS have not been tried yet.

## Troubleshooting

| Problem | Try |
|---|---|
| Python was not found | Set `tracegraph.pythonPath` to the full path of your Python |
| A package you installed is missing | Set `tracegraph.pythonPath` to the Python in your virtual environment |
| "Exceeded maximum step limit" | Use a smaller input, check for an endless loop, or raise `tracegraph.maxSteps` |
| "Execution timed out" | Raise `tracegraph.timeoutSeconds` |
| A structure is not drawn | Check the **Calls** tab: values that are not recognised as a structure are still listed there |

## How it works

```mermaid
flowchart LR
    A[Your Python file] --> B[Engine<br/>records each step]
    B -->|JSON lines| C[VS Code extension]
    C --> D[Panel<br/>draws and explains]
    D -->|current step| C
    C -->|highlights the line| A
```

| Folder | Contents |
|---|---|
| `tracegraph_engine/` | The recorder, in Python with no dependencies. It runs your file in a separate process, records every line with `sys.settrace`, recognises structures, and writes the explanations. |
| `extension/` | The VS Code extension, in TypeScript. It starts the engine, saves recordings and highlights lines. |
| `webview/` | The panel, in React. |
| `examples/` | The example programs. |
| `tests/` | Tests for the engine. |

The engine also works without VS Code and prints one JSON object per line:

```bash
python3 -m tracegraph_engine.cli examples/bubble_sort.py
```

## Development

Run from source without installing:

```bash
(cd webview && npm install && npm run bundle)
(cd extension && npm install && npm run compile)
code --extensionDevelopmentPath="$PWD/extension"
```

`npm run package` leaves a copy of everything in `extension/bundled/`, and the extension prefers that copy. Delete the folder before going back to working from source.

Run the tests (the engine tests need `pytest`):

```bash
python3 -m pytest
(cd webview && npm run compile && npm test)
(cd extension && npm run compile && npm test)
```

To add an example, put a `.py` file in `examples/` whose first line is `"""Title: one-line summary."""`. It appears in the panel automatically.
