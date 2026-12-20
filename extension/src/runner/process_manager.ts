/**
 * Child process launcher managing python execution tracer lifecycle and streaming JSONL IPC.
 */

import { ChildProcess, spawn } from 'child_process';
import * as path from 'path';
import * as readline from 'readline';
import {
  ProcessOptions,
  ProcessResult,
  TraceStreamHeader,
  TraceStreamPayload,
} from '../types';

const FORCE_KILL_DELAY_MS = 300;

export class ProcessManager {
  private activeProcess: ChildProcess | null = null;

  /**
   * Executes python CLI tracer on target file and streams payloads via callbacks.
   */
  public execute(
    options: ProcessOptions,
    onPayload?: (payload: TraceStreamPayload) => void
  ): Promise<ProcessResult> {
    return new Promise((resolve) => {
      // Cancel any ongoing process before starting a new run
      this.stop();

      const pythonExec = options.pythonPath || 'python3';
      const timeoutSec = options.timeoutSeconds ?? 5.0;
      const maxSteps = options.maxSteps ?? 10000;
      const cwd = options.cwd || process.cwd();

      const args = [
        '-m',
        'tracegraph_engine.cli',
        options.targetFilePath,
        timeoutSec.toString(),
        maxSteps.toString(),
      ];
      if (options.source !== undefined) {
        args.push('--source-stdin');
      }
      const inherited = process.env.PYTHONPATH;
      const engineRoot = options.engineRoot ?? cwd;

      // Python imports from its working directory first, so starting in the learner's folder
      // would let their queue.py or heapq.py replace the standard library's.
      const child = spawn(pythonExec, args, {
        cwd: engineRoot,
        env: {
          ...process.env,
          PYTHONPATH: inherited ? `${engineRoot}${path.delimiter}${inherited}` : engineRoot,
          PYTHONIOENCODING: 'utf-8',
        },
      });

      this.activeProcess = child;

      if (options.source !== undefined) {
        // The process may exit before reading; 'close' then reports why.
        child.stdin.on('error', () => undefined);
        child.stdin.end(options.source);
      }

      const payloads: TraceStreamPayload[] = [];
      let headerPayload: TraceStreamHeader | undefined;
      let stderrBuffer = '';

      if (child.stdout) {
        const rl = readline.createInterface({
          input: child.stdout,
          crlfDelay: Infinity,
        });

        rl.on('line', (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return;
          }
          try {
            const parsed = JSON.parse(trimmed) as TraceStreamPayload;
            payloads.push(parsed);
            if (parsed.type === 'header') {
              headerPayload = parsed;
            }
            if (onPayload) {
              onPayload(parsed);
            }
          } catch {
            // Ignore non-JSON output chunks
          }
        });
      }

      if (child.stderr) {
        child.stderr.on('data', (chunk: Buffer | string) => {
          stderrBuffer += chunk.toString();
        });
      }

      child.on('error', (err: Error) => {
        this.release(child);
        resolve({
          header: headerPayload,
          payloads,
          totalSteps: headerPayload?.total_steps ?? 0,
          stdout: headerPayload?.stdout ?? '',
          error: `Process failed to start: ${err.message}`,
          exitCode: -1,
        });
      });

      child.on('close', (exitCode: number | null) => {
        this.release(child);
        const err = headerPayload?.error || (exitCode !== 0 ? stderrBuffer.trim() : undefined);

        resolve({
          header: headerPayload,
          payloads,
          totalSteps: headerPayload?.total_steps ?? 0,
          stdout: headerPayload?.stdout ?? '',
          error: err || undefined,
          exitCode,
        });
      });
    });
  }

  /**
   * Terminate any active running python process.
   */
  public stop(): void {
    const child = this.activeProcess;
    if (!child) {
      return;
    }
    this.activeProcess = null;
    child.kill('SIGTERM');
    const forceKill = setTimeout(() => child.kill('SIGKILL'), FORCE_KILL_DELAY_MS);
    child.once('close', () => clearTimeout(forceKill));
  }

  /** Forgets a finished process, unless a newer run has already taken its place. */
  private release(child: ChildProcess): void {
    if (this.activeProcess === child) {
      this.activeProcess = null;
    }
  }

  /**
   * Returns True if a child process is actively running.
   */
  public isRunning(): boolean {
    return this.activeProcess !== null && !this.activeProcess.killed;
  }
}
