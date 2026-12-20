/**
 * Reconstructs every function call of a recording as a tree.
 */

import { FrameState } from '../types';

export interface CallNode {
  id: number;
  name: string;
  label: string;
  parent: number | null;
  children: number[];
  callStep: number;
  returnStep: number | null;
  result: string | null;
}

export interface CallTree {
  nodes: CallNode[];
  isRecursive: boolean;
}

export interface RepeatedCall {
  label: string;
  count: number;
}

export function buildCallTree(frames: FrameState[]): CallTree {
  const nodes: CallNode[] = [];
  const open: Array<number | null> = [];
  let isRecursive = false;

  frames.forEach((frame, index) => {
    const step = index + 1;
    if (frame.event_type === 'call') {
      if (frame.insight?.kind !== 'call' || !frame.insight.label) {
        open.push(null);
        return;
      }
      const ancestors = open.filter((id): id is number => id !== null);
      const parent = ancestors.length > 0 ? ancestors[ancestors.length - 1] : null;
      const id = nodes.length;
      nodes.push({
        id,
        name: frame.function_name,
        label: frame.insight.label,
        parent,
        children: [],
        callStep: step,
        returnStep: null,
        result: null,
      });
      if (parent !== null) nodes[parent].children.push(id);
      isRecursive = isRecursive || ancestors.some((a) => nodes[a].name === frame.function_name);
      open.push(id);
    } else if (frame.event_type === 'return') {
      const id = open.pop();
      if (id !== undefined && id !== null) {
        nodes[id].returnStep = step;
        nodes[id].result = frame.insight?.result ?? null;
      }
    }
  });
  return { nodes, isRecursive };
}

const SUMMARIZED_ARGUMENT = /\d+ items[\]}]/;

/** Finds the call most often finished again with the same arguments and the same answer. */
export function mostRepeatedCall(tree: CallTree, step: number): RepeatedCall | null {
  const finished = new Map<string, { count: number; results: Set<string> }>();
  for (const node of tree.nodes) {
    if (node.returnStep === null || node.returnStep > step) continue;
    if (node.result === null || node.result === 'None' || SUMMARIZED_ARGUMENT.test(node.label)) continue;
    const entry = finished.get(node.label) ?? { count: 0, results: new Set<string>() };
    entry.count++;
    entry.results.add(node.result);
    finished.set(node.label, entry);
  }
  let best: RepeatedCall | null = null;
  for (const [label, { count, results }] of finished) {
    if (count > 1 && results.size === 1 && count > (best?.count ?? 1)) best = { label, count };
  }
  return best;
}
