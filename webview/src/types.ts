/**
 * UI State and Visual Model types for TraceGraph Webview app.
 */

export interface PointerHighlight {
  name: string;
  index: number;
  color_hint?: string;
}

export interface WindowBounds {
  left_index: number;
  right_index: number;
  label?: string;
}

export interface ArrayModel {
  var_name: string;
  kind: 'array';
  raw_type: string;
  elements: any[];
  pointers: PointerHighlight[];
  window?: WindowBounds;
}

export interface MatrixModel {
  var_name: string;
  kind: 'matrix';
  raw_type: string;
  rows: number;
  cols: number;
  data: any[][];
  active_cell?: [number, number];
  row_var?: string;
  col_var?: string;
}

export interface StackQueueModel {
  var_name: string;
  kind: 'stack' | 'queue';
  raw_type: string;
  elements: any[];
  top_index?: number;
  front_index?: number;
  rear_index?: number;
}

export interface TreeNodeModel {
  node_id: string;
  val: any;
  left_id?: string;
  right_id?: string;
  children_ids: string[];
}

export interface TreeModel {
  var_name: string;
  kind: 'tree';
  raw_type: string;
  root_id?: string;
  nodes: Record<string, TreeNodeModel>;
}

export interface LinkedListNodeModel {
  node_id: string;
  val: any;
  next_id?: string;
  prev_id?: string;
  is_orphan: boolean;
}

export interface LinkedListModel {
  var_name: string;
  kind: 'linked_list';
  raw_type: string;
  head_id?: string;
  nodes: LinkedListNodeModel[];
  orphan_nodes: LinkedListNodeModel[];
}

export interface GraphNodeModel {
  id: string;
  label: string;
  is_visited: boolean;
  is_queued: boolean;
  is_current: boolean;
}

export interface GraphEdgeModel {
  source: string;
  target: string;
  weight?: number | null;
}

export interface GraphModel {
  var_name: string;
  kind: 'graph';
  raw_type: string;
  nodes: GraphNodeModel[];
  edges: GraphEdgeModel[];
  current_node?: string;
}

export interface HashMapModel {
  var_name: string;
  kind: 'hash_map';
  raw_type: string;
  entries: Array<{ key: string; value: any }>;
}

export interface SetModel {
  var_name: string;
  kind: 'set';
  raw_type: string;
  members: any[];
}

export interface GenericObjectModel {
  var_name: string;
  kind: 'generic_object';
  raw_type: string;
  fields: Record<string, any>;
}

export type AnyVisualModel =
  | ArrayModel
  | MatrixModel
  | StackQueueModel
  | TreeModel
  | LinkedListModel
  | GraphModel
  | HashMapModel
  | SetModel
  | GenericObjectModel;

/** One element of a collection being read or written, e.g. `dp` at `[2, 5]`. */
export interface Access {
  target: string;
  path: Array<number | string>;
}

export type InsightKind =
  | 'start'
  | 'finish'
  | 'define'
  | 'call'
  | 'return'
  | 'condition'
  | 'loop'
  | 'assign'
  | 'swap'
  | 'operation'
  | 'error'
  | 'statement';

/** The engine's explanation of a step. Backticks in `text` and `hint` mark code. */
export interface StepInsight {
  kind: InsightKind;
  text: string;
  source: string;
  substituted?: string | null;
  result?: string | null;
  outcome?: boolean | null;
  label?: string | null;
  hint?: string | null;
  reads: Access[];
  writes: Access[];
}

export interface Trace {
  frames: FrameState[];
  source: string | null;
  error: string | null;
  stdout: string;
}

export interface ExampleProgram {
  id: string;
  title: string;
  summary: string;
}

export interface FrameState {
  step_index: number;
  event_type: string;
  file_name: string;
  line_number: number;
  function_name: string;
  local_scope: Record<string, any>;
  call_stack: Array<Record<string, any>>;
  heap_graph: Record<string, any>;
  visual_models?: Record<string, AnyVisualModel>;
  outer_models?: Record<string, AnyVisualModel>;
  insight?: StepInsight | null;
  return_value?: any;
  exception_info?: string[];
  stdout: string;
}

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
  payloads: any[];
  stdout: string;
}

export interface VariableHistoryPoint {
  step: number;
  value: any;
  numericValue?: number;
}

export interface VariableHistory {
  varName: string;
  currentValue: any;
  previousValue?: any;
  hasChanged: boolean;
  history: VariableHistoryPoint[];
  sparklinePoints?: string;
  min?: number;
  max?: number;
}

export interface ExecutionStatistics {
  totalSteps: number;
  currentStep: number;
  functionCallsCount: number;
  maxCallStackDepth: number;
  uniqueVariablesCount: number;
  reads: number;
  writes: number;
  comparisons: number;
  busiestLine?: { line: number; count: number };
}
