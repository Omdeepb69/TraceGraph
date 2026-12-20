/**
 * Coordinates a run: engine process, panel, editor highlight, auto-run and saved sessions.
 */

import {
  HostMessagePayload,
  ProcessOptions,
  ProcessResult,
  SessionData,
  SessionMetadata,
  WebviewMessagePayload,
} from './types';
import { Example } from './resources';

export interface SourceFile {
  path: string;
  text: string;
}

export interface PanelPort {
  createOrShowPanel(): unknown;
  postMessage(message: HostMessagePayload): void;
  onDidReceiveMessage(handler: (message: WebviewMessagePayload) => void): void;
}

export interface RunnerPort {
  execute(options: ProcessOptions): Promise<ProcessResult>;
  stop(): void;
}

export interface SessionPort {
  saveSession(data: SessionData): Promise<string>;
  loadSession(id: string): Promise<SessionData>;
  listSessions(): Promise<SessionMetadata[]>;
  deleteSession(id: string): Promise<boolean>;
}

export interface EditorPort {
  /** The Python file the learner is working on, including unsaved edits. */
  currentFile(): SourceFile | null;
  highlight(file: string, line: number): void;
  openExample(id: string): Promise<SourceFile>;
  reportError(message: string): void;
}

export interface AutoRunPort {
  setAutoRun(enabled: boolean): void;
  isAutoRunEnabled(): boolean;
}

export interface ControllerDependencies {
  panel: PanelPort;
  runner: RunnerPort;
  sessions: SessionPort;
  editor: EditorPort;
  autoRun: AutoRunPort;
  examples: () => Promise<Example[]>;
  runOptions: () => Omit<ProcessOptions, 'targetFilePath' | 'source'>;
  now: () => number;
}

export class TraceController {
  private latestRun = 0;
  private isRunning = false;
  private problem: string | null = null;

  constructor(private readonly deps: ControllerDependencies) {
    deps.panel.onDidReceiveMessage((message) => {
      this.handle(message).catch((error: Error) => deps.editor.reportError(error.message));
    });
  }

  public open(): void {
    this.deps.panel.createOrShowPanel();
  }

  /** Runs the current file. Automatic runs are not saved, or history would fill with keystrokes. */
  public async run(options: { automatic: boolean } = { automatic: false }): Promise<void> {
    const file = this.deps.editor.currentFile();
    if (!file) {
      this.deps.editor.reportError('Open a Python file first, then run it.');
      return;
    }
    await this.runFile(file, options.automatic);
  }

  public stop(): void {
    this.latestRun++;
    this.deps.runner.stop();
    this.isRunning = false;
    this.publishStatus();
  }

  public step(action: 'stepForward' | 'stepBack'): void {
    this.deps.panel.postMessage({ command: 'PLAYER_COMMAND', data: { action } });
  }

  public setAutoRun(enabled: boolean): void {
    this.deps.autoRun.setAutoRun(enabled);
    this.publishStatus();
  }

  private async runFile(file: SourceFile, automatic: boolean): Promise<void> {
    const { panel, runner, sessions, now } = this.deps;
    const run = ++this.latestRun;
    const startedAt = now();
    panel.createOrShowPanel();
    this.isRunning = true;
    this.problem = null;
    this.publishStatus();

    const result = await runner.execute({
      ...this.deps.runOptions(),
      targetFilePath: file.path,
      source: file.text,
    });
    if (run !== this.latestRun) {
      return;
    }

    this.isRunning = false;
    // With nothing recorded (a syntax error, say) the last good recording stays on screen.
    const hasSteps = result.payloads.some((p) => p.type === 'snapshot');
    this.problem = hasSteps ? null : (result.error ?? 'The program produced no steps to show.');
    this.publishStatus();
    if (!hasSteps) {
      return;
    }

    panel.postMessage({ command: 'TRACE_BATCH', data: result.payloads });
    if (!automatic) {
      await sessions.saveSession({
        metadata: {
          sessionId: String(startedAt),
          timestamp: startedAt,
          targetFile: file.path,
          totalSteps: result.totalSteps,
          durationMs: now() - startedAt,
          status: result.error ? 'error' : 'completed',
          error: result.error,
        },
        payloads: result.payloads,
        stdout: result.stdout,
      });
    }
  }

  private async handle(message: WebviewMessagePayload): Promise<void> {
    const { panel, sessions, editor } = this.deps;
    switch (message.command) {
      case 'READY':
        panel.postMessage({ command: 'EXAMPLE_LIST', data: await this.deps.examples() });
        this.publishStatus();
        return;
      case 'RUN_REQUEST':
        return this.run();
      case 'STOP_REQUEST':
        return this.stop();
      case 'TOGGLE_AUTO_RUN':
        return this.setAutoRun(Boolean(message.data?.enabled));
      case 'STEP_TO':
        return editor.highlight(String(message.data?.file), Number(message.data?.line));
      case 'OPEN_EXAMPLE':
        return this.runFile(await editor.openExample(String(message.data?.id)), false);
      case 'LOAD_SESSION': {
        const sessionId = String(message.data?.sessionId);
        const { payloads } = await sessions.loadSession(sessionId);
        panel.postMessage({ command: 'SESSION_LOADED', data: { sessionId, payloads } });
        return;
      }
      case 'DELETE_SESSION':
        await sessions.deleteSession(String(message.data?.sessionId));
        return this.publishSessions();
      case 'LIST_SESSIONS':
        return this.publishSessions();
      case 'PIN_VARIABLE':
        return;
    }
  }

  private async publishSessions(): Promise<void> {
    const data = await this.deps.sessions.listSessions();
    this.deps.panel.postMessage({ command: 'SESSION_LIST', data });
  }

  private publishStatus(): void {
    this.deps.panel.postMessage({
      command: 'STATUS_UPDATE',
      data: {
        running: this.isRunning,
        autoRun: this.deps.autoRun.isAutoRunEnabled(),
        problem: this.problem,
      },
    });
  }
}
