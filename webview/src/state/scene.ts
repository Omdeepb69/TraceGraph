/**
 * Combines the separate per-variable models of linked structures into one picture,
 * because `head`, `prev` and `curr` are usually names for places in the same list.
 */

import {
  AnyVisualModel,
  FrameState,
  LinkedListModel,
  LinkedListNodeModel,
  TreeModel,
} from '../types';

export interface NodePointer {
  name: string;
  nodeId: string;
}

export interface LinkedListScene {
  nodes: LinkedListNodeModel[];
  pointers: NodePointer[];
  emptyPointers: string[];
}

export interface TreeScene {
  trees: TreeModel[];
  pointers: NodePointer[];
  emptyPointers: string[];
}

/** Facts about linked structures that only the whole recording can tell. */
export interface LinkedOverview {
  listOrder: Map<string, number>;
  pointerNames: Map<string, { linked_list: Set<string>; tree: Set<string> }>;
}

const modelsOf = (frame: FrameState): AnyVisualModel[] => [
  ...Object.values(frame.outer_models ?? {}),
  ...Object.values(frame.visual_models ?? {}),
];

const isList = (m: AnyVisualModel): m is LinkedListModel => m.kind === 'linked_list';
const isTree = (m: AnyVisualModel): m is TreeModel => m.kind === 'tree';

export function surveyLinked(frames: FrameState[]): LinkedOverview {
  const pointerNames: LinkedOverview['pointerNames'] = new Map();
  const chains = new Map<string, string[]>();

  for (const frame of frames) {
    for (const model of Object.values(frame.visual_models ?? {})) {
      if (model.kind !== 'linked_list' && model.kind !== 'tree') continue;
      const names = pointerNames.get(frame.function_name) ?? {
        linked_list: new Set<string>(),
        tree: new Set<string>(),
      };
      names[model.kind].add(model.var_name);
      pointerNames.set(frame.function_name, names);
    }
    for (const model of modelsOf(frame).filter(isList)) {
      const ids = model.nodes.map((n) => n.node_id);
      const known = chains.get(ids[0]);
      if (!known || ids.length > known.length) {
        // Re-inserted so the map stays ordered by when each chain reached its full length.
        chains.delete(ids[0]);
        chains.set(ids[0], ids);
      }
    }
  }

  // Nodes keep the order of the first longest chain they formed, so reversing a
  // list turns its arrows around instead of reshuffling its boxes.
  const listOrder = new Map<string, number>();
  for (const chain of [...chains.values()].sort((a, b) => b.length - a.length)) {
    for (const id of chain) if (!listOrder.has(id)) listOrder.set(id, listOrder.size);
  }
  return { listOrder, pointerNames };
}

function emptyPointersIn(frame: FrameState, overview: LinkedOverview, kind: 'linked_list' | 'tree'): string[] {
  const names = overview.pointerNames.get(frame.function_name)?.[kind] ?? new Set<string>();
  return [...names].filter((name) => frame.local_scope[name] === null);
}

export function linkedListScene(frame: FrameState, overview: LinkedOverview): LinkedListScene | null {
  const nodes = new Map<string, LinkedListNodeModel>();
  for (const model of modelsOf(frame).filter(isList)) {
    for (const node of model.nodes) nodes.set(node.node_id, node);
  }
  if (nodes.size === 0) return null;

  const rank = (id: string) => overview.listOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
  return {
    nodes: [...nodes.values()].sort((a, b) => rank(a.node_id) - rank(b.node_id)),
    pointers: Object.values(frame.visual_models ?? {})
      .filter(isList)
      .flatMap((m) => (m.head_id ? [{ name: m.var_name, nodeId: m.head_id }] : [])),
    emptyPointers: emptyPointersIn(frame, overview, 'linked_list'),
  };
}

export function treeScene(frame: FrameState, overview: LinkedOverview): TreeScene | null {
  const bySize = modelsOf(frame)
    .filter(isTree)
    .sort((a, b) => Object.keys(b.nodes).length - Object.keys(a.nodes).length);
  const covered = new Set<string>();
  const trees: TreeModel[] = [];
  for (const model of bySize) {
    if (!model.root_id || covered.has(model.root_id)) continue;
    Object.keys(model.nodes).forEach((id) => covered.add(id));
    trees.push(model);
  }
  if (trees.length === 0) return null;

  return {
    trees,
    pointers: Object.values(frame.visual_models ?? {})
      .filter(isTree)
      .flatMap((m) => (m.root_id ? [{ name: m.var_name, nodeId: m.root_id }] : [])),
    emptyPointers: emptyPointersIn(frame, overview, 'tree'),
  };
}
