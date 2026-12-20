/**
 * Rebuilds full frames from the engine's snapshot + delta stream in a single pass.
 */

import { FrameState, Trace } from '../types';

interface Payload {
  type: string;
  data?: any;
  source?: string | null;
  error?: string | null;
  stdout?: string;
}

function patched<T>(base: Record<string, T>, changed: Record<string, T>, removed: string[]): Record<string, T> {
  const next = { ...base, ...changed };
  removed.forEach((key) => delete next[key]);
  return next;
}

function applyDelta(previous: FrameState, delta: any): FrameState {
  const { scope_modified, scope_deleted, heap_modified, heap_deleted, ...rest } = delta;
  return {
    ...previous,
    ...rest,
    local_scope: patched(previous.local_scope, scope_modified, scope_deleted),
    heap_graph: patched(previous.heap_graph, heap_modified, heap_deleted),
  };
}

export function decodeTrace(payloads: Payload[]): Trace {
  const header = payloads.find((p) => p.type === 'header');
  const frames: FrameState[] = [];
  for (const payload of payloads) {
    if (payload.type === 'snapshot') {
      frames.push(payload.data);
    } else if (payload.type === 'delta') {
      const previous = frames[frames.length - 1];
      if (!previous) throw new Error('Trace is damaged: it starts with a change instead of a state.');
      frames.push(applyDelta(previous, payload.data));
    }
  }
  return {
    frames,
    source: header?.source ?? null,
    error: header?.error ?? null,
    stdout: header?.stdout ?? '',
  };
}

/** True when a file only defines things, so there is nothing to watch. */
export function onlyDefines(frames: FrameState[]): boolean {
  const quiet = new Set(['start', 'define', 'finish']);
  return frames.length > 0 && frames.every((f) => f.insight != null && quiet.has(f.insight.kind));
}
