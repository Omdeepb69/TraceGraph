"""Command-line entry point for running TraceGraph engine on a Python target file."""

import argparse
import json
import sys
from pathlib import Path
from typing import List, Optional

from tracegraph_engine.sandbox import SandboxConfig, SandboxRunner
from tracegraph_engine.state import StateSerializer


def _parse_arguments(argv: Optional[List[str]]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m tracegraph_engine.cli")
    parser.add_argument("target_file")
    parser.add_argument("timeout_seconds", nargs="?", type=float, default=5.0)
    parser.add_argument("max_steps", nargs="?", type=int, default=10000)
    parser.add_argument(
        "--source-stdin",
        action="store_true",
        help="run the code read from stdin as if it were target_file (for unsaved edits)",
    )
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> None:
    arguments = _parse_arguments(argv)
    config = SandboxConfig(
        timeout_seconds=arguments.timeout_seconds, max_steps=arguments.max_steps
    )

    source: Optional[str] = None
    if arguments.source_stdin:
        source = sys.stdin.read()
        # An editor tab that was never saved has a name but no path to resolve.
        target = Path(arguments.target_file)
        filename = str(target.resolve()) if target.exists() else arguments.target_file
        response = SandboxRunner.run_code(source, filename=filename, config=config)
    else:
        response = SandboxRunner.run_file(arguments.target_file, config=config)
        target = Path(arguments.target_file)
        if target.is_file():
            source = target.read_text(encoding="utf-8")

    if response.trace_result is None:
        error_header = {
            "type": "header",
            "total_steps": 0,
            "stdout": "",
            "error": response.error_message or "Execution failed",
        }
        print(json.dumps(error_header))
        sys.exit(1)

    serializer = StateSerializer(checkpoint_interval=20)
    for line in serializer.serialize_trace(response.trace_result, source=source):
        print(line, flush=True)


if __name__ == "__main__":
    main()
