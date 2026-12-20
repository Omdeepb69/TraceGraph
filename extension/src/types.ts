/**
 * Types and interface definitions for TraceGraph VS Code Extension IPC and Session Storage.
 */

export type PayloadKind = 'header' | 'snapshot' | 'delta' | 'footer';

export interface TraceStreamHeader {
  type: 'header';
  total_steps: number;
  stdout: string;
  error?: string;
  source?: string | null;
}

export interface TraceStreamSnapshot {
  type: 'snapshot';
  step: number;
  data: {
    step_index: number;
    event_type: string;
    file_name: string;
    line_number: number;
    function_name: string;
    local_scope: Record<string, any>;
    call_stack: Array<Record<string, any>>;
    heap_graph: Record<string, any>;
    return_value?: any;
    exception_info?: string[];
    stdout: string;
  };
}

export interface TraceStreamDelta {
  type: 'delta';
  step: number;
  data: {
    step_index: number;
    event_type: string;
    file_name: string;
    line_number: number;
    function_name: string;
    scope_modified: Record<string, any>;
    scope_deleted: string[];
    heap_modified: Record<string, any>;
    heap_deleted: string[];
    call_stack: Array<Record<string, any>>;
    return_value?: any;
    exception_info?: string[];
    stdout: string;
  };
}

export interface TraceStreamFooter {
  type: 'footer';
  total_steps: number;
  status: string;
}

export type TraceStreamPayload =
  | TraceStreamHeader
  | TraceStreamSnapshot
  | TraceStreamDelta
  | TraceStreamFooter;

export interface ProcessOptions {
  pythonPath?: string;
  targetFilePath: string;
  timeoutSeconds?: number;
  maxSteps?: number;
  cwd?: string;
  /** Directory containing the `tracegraph_engine` package; defaults to `cwd`. The engine runs programs from their own folder. */
  engineRoot?: string;
  /** Code to run in place of the file's saved contents, e.g. unsaved edits. */
  source?: string;
}

export interface ProcessResult {
  header?: TraceStreamHeader;
  payloads: TraceStreamPayload[];
  totalSteps: number;
  stdout: string;
  error?: string;
  exitCode: number | null;
}

// Session Persistence Models (.tracegraph/sessions/<timestamp>/trace.json)
export interface SessionMetadata {
  sessionId: string;
  timestamp: number;
  targetFile: string;
  totalSteps: number;
  durationMs?: number;
  status: 'completed' | 'error' | 'terminated';
  error?: string;
}

export interface SessionData {
  metadata: SessionMetadata;
  payloads: TraceStreamPayload[];
  stdout: string;
}

// Host -> Webview Protocol Messages
export interface HostMessagePayload {
  command:
    | 'TRACE_PAYLOAD'
    | 'TRACE_BATCH'
    | 'LINE_HIGHLIGHT'
    | 'STATUS_UPDATE'
    | 'SESSION_LIST'
    | 'SESSION_LOADED'
    | 'EXAMPLE_LIST'
    | 'PLAYER_COMMAND';
  data: any;
}

// Webview -> Host Protocol Messages
export interface WebviewMessagePayload {
  command:
    | 'READY'
    | 'OPEN_EXAMPLE'
    | 'STEP_TO'
    | 'RUN_REQUEST'
    | 'STOP_REQUEST'
    | 'TOGGLE_AUTO_RUN'
    | 'PIN_VARIABLE'
    | 'LOAD_SESSION'
    | 'LIST_SESSIONS'
    | 'DELETE_SESSION';
  data?: any;
}
