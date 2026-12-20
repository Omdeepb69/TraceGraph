import React from 'react';
import { formatValue } from '../format';
import { layoutTree } from '../state/layout';
import { NodePointer } from '../state/scene';
import { TreeModel, TreeNodeModel } from '../types';
import { EmptyPointers, PointerTags } from './PointerTags';
import { EmptyNotice, VisualCard } from './VisualCard';

const COLUMN = 54;
const LEVEL = 68;
const RADIUS = 20;
const MARGIN = 34;
const GUTTER = 22;

interface TreeCanvasProps {
  nodes: Record<string, TreeNodeModel>;
  rootId: string;
  pointers?: NodePointer[];
}

const TreeCanvas: React.FC<TreeCanvasProps> = ({ nodes, rootId, pointers = [] }) => {
  const isBinary = Object.values(nodes).every((n) => n.children_ids.length === 0);
  const known = (id?: string | null) => (id && nodes[id] ? id : undefined);
  const childrenOf = (id: string): Array<[string, string]> =>
    isBinary
      ? ([
          ['L', known(nodes[id].left_id)],
          ['R', known(nodes[id].right_id)],
        ].filter(([, child]) => child) as Array<[string, string]>)
      : nodes[id].children_ids.filter(known).map((child) => ['', child]);

  const grid = layoutTree(rootId, {
    children: (id) => childrenOf(id).map(([, child]) => child),
    sides: isBinary ? (id) => [known(nodes[id].left_id), known(nodes[id].right_id)] : undefined,
  });
  const at = (id: string) => {
    const point = grid.get(id);
    return point && { x: GUTTER + MARGIN + point.x * COLUMN, y: MARGIN + point.y * LEVEL };
  };

  const points = [...grid.values()];
  const depth = Math.max(...points.map((p) => p.y));
  const width = GUTTER + MARGIN * 2 + Math.max(...points.map((p) => p.x)) * COLUMN;
  const height = MARGIN * 2 + depth * LEVEL + 24;

  return (
    <div className="scene-viewport">
      <svg className="scene-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {Array.from({ length: depth + 1 }, (_, level) => (
          <text key={level} className="tree-depth-badge" x={0} y={MARGIN + level * LEVEL + 4}>
            L{level}
          </text>
        ))}
        {[...grid.keys()].flatMap((id) =>
          childrenOf(id).map(([side, child]) => {
            const from = at(id)!;
            const to = at(child)!;
            const d = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
            return (
              <g key={child}>
                <path className="scene-link" d={d} style={{ d: `path("${d}")` } as React.CSSProperties} />
                {side && (
                  <text
                    className="tree-branch-tag"
                    x={(from.x + to.x) / 2 + (side === 'L' ? -10 : 10)}
                    y={(from.y + to.y) / 2}
                    textAnchor="middle"
                  >
                    {side}
                  </text>
                )}
              </g>
            );
          })
        )}
        {[...grid.keys()].map((id) => {
          const { x, y } = at(id)!;
          const isPointed = pointers.some((p) => p.nodeId === id);
          return (
            <g
              key={id}
              className={isPointed ? 'tree-node is-pointed' : 'tree-node'}
              data-node-id={id}
              style={{ transform: `translate(${x}px, ${y}px)` }}
            >
              <circle r={RADIUS} />
              <text y={5} textAnchor="middle">
                {formatValue(nodes[id].val)}
              </text>
            </g>
          );
        })}
        <PointerTags
          pointers={pointers}
          position={(id) => {
            const point = at(id);
            return point && { x: point.x, y: point.y + RADIUS + 3 };
          }}
        />
      </svg>
    </div>
  );
};

interface TreeRendererProps {
  model: TreeModel;
  pointers?: NodePointer[];
  emptyPointers?: string[];
}

export const TreeRenderer: React.FC<TreeRendererProps> = ({ model, pointers, emptyPointers = [] }) => {
  const count = Object.keys(model.nodes).length;
  return (
    <VisualCard className="tree-renderer-card" name={model.var_name} type={`Tree [${count} nodes]`}>
      {count === 0 || !model.root_id ? (
        <EmptyNotice what="tree" />
      ) : (
        <TreeCanvas nodes={model.nodes} rootId={model.root_id} pointers={pointers} />
      )}
      <EmptyPointers names={emptyPointers} />
    </VisualCard>
  );
};

/** The tree a heap's array stands for: children of `i` live at `2i + 1` and `2i + 2`. */
export const HeapTree: React.FC<{ elements: any[] }> = ({ elements }) => {
  const id = (index: number) => (index < elements.length ? `heap-${index}` : undefined);
  const nodes = Object.fromEntries(
    elements.map((val, index): [string, TreeNodeModel] => [
      `heap-${index}`,
      {
        node_id: `heap-${index}`,
        val: Array.isArray(val) ? val.map(formatValue).join(' ') : val,
        left_id: id(2 * index + 1),
        right_id: id(2 * index + 2),
        children_ids: [],
      },
    ])
  );
  return (
    <div className="heap-tree">
      <p className="heap-caption">The same array, read as a heap</p>
      <TreeCanvas nodes={nodes} rootId="heap-0" />
    </div>
  );
};
