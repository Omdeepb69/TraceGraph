/**
 * Messages exchanged with the VS Code extension host.
 */

import { ExampleProgram, SessionMetadata } from './types';

export type HostRequest =
  | { command: 'READY' }
  | { command: 'STEP_TO'; data: { step: number; line: number; file: string } }
  | { command: 'RUN_REQUEST' }
  | { command: 'TOGGLE_AUTO_RUN'; data: { enabled: boolean } }
  | { command: 'OPEN_EXAMPLE'; data: { id: string } }
  | { command: 'LIST_SESSIONS' }
  | { command: 'LOAD_SESSION'; data: { sessionId: string } }
  | { command: 'DELETE_SESSION'; data: { sessionId: string } };

export interface HostStatus {
  running: boolean;
  autoRun: boolean;
  /** A problem that stopped a run from producing anything to show. */
  problem: string | null;
}

export type HostMessage =
  | { command: 'TRACE_BATCH'; data: any[] }
  | { command: 'STATUS_UPDATE'; data: HostStatus }
  | { command: 'SESSION_LIST'; data: SessionMetadata[] }
  | { command: 'SESSION_LOADED'; data: { sessionId: string; payloads: any[] } }
  | { command: 'EXAMPLE_LIST'; data: ExampleProgram[] }
  | { command: 'PLAYER_COMMAND'; data: { action: 'stepForward' | 'stepBack' } };

export interface Host {
  send(request: HostRequest): void;
  onMessage(handler: (message: HostMessage) => void): () => void;
}

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

export function connectHost(): Host {
  const vscode = acquireVsCodeApi();
  return {
    send: (request) => vscode.postMessage(request),
    onMessage: (handler) => {
      const listener = (event: MessageEvent) => handler(event.data as HostMessage);
      window.addEventListener('message', listener);
      return () => window.removeEventListener('message', listener);
    },
  };
}
