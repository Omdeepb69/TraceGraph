import React from 'react';
import { formatValue } from '../format';
import { LinkedListScene } from '../state/scene';
import { EmptyPointers, PointerTags } from './PointerTags';
import { VisualCard } from './VisualCard';

const NODE_WIDTH = 52;
const NODE_HEIGHT = 40;
const SPACING = 96;
const TOP = 46;
const MARGIN = 12;
const TAGS_TOP = TOP + NODE_HEIGHT + 34;
const TAG_ROW = 23;

/** One cubic for every link, so a link that changes direction bends instead of jumping. */
function linkPath(from: number, to: number): string {
  const middle = TOP + NODE_HEIGHT / 2;
  if (to === from + 1) {
    const start = MARGIN + from * SPACING + NODE_WIDTH;
    const end = MARGIN + to * SPACING - 4;
    const third = (end - start) / 3;
    return `M ${start} ${middle} C ${start + third} ${middle} ${end - third} ${middle} ${end} ${middle}`;
  }
  const backwards = to < from;
  const edge = backwards ? TOP + NODE_HEIGHT : TOP;
  const reach = Math.min(40, 16 + Math.abs(to - from) * 10) * (backwards ? 0.75 : -1);
  const start = MARGIN + from * SPACING + NODE_WIDTH / 2;
  const end = MARGIN + to * SPACING + NODE_WIDTH / 2 + (backwards ? 10 : -10);
  const tip = edge + (backwards ? 4 : -4);
  return `M ${start} ${edge} C ${start} ${edge + reach} ${end} ${edge + reach} ${end} ${tip}`;
}

export const LinkedListRenderer: React.FC<{ scene: LinkedListScene }> = ({ scene }) => {
  const { nodes, pointers, emptyPointers } = scene;
  const markerId = React.useId();
  const slot = new Map(nodes.map((node, index) => [node.node_id, index]));
  const tagRows = Math.max(
    1,
    ...nodes.map((n) => pointers.filter((p) => p.nodeId === n.node_id).length)
  );
  const width = MARGIN * 2 + (nodes.length - 1) * SPACING + NODE_WIDTH + 44;
  const height = TAGS_TOP + tagRows * TAG_ROW;

  return (
    <VisualCard
      className="linked-list-renderer-card"
      name="Linked list"
      type={`${nodes.length} node${nodes.length === 1 ? '' : 's'}`}
    >
      <div className="scene-viewport">
        <svg className="scene-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <defs>
            <marker id={markerId} viewBox="0 0 8 8" refX="5" refY="4" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 z" className="scene-arrow-head" />
            </marker>
          </defs>
          {nodes.map((node, index) => {
            const target = node.next_id ? slot.get(node.next_id) : undefined;
            if (target === undefined) {
              const x = MARGIN + index * SPACING + NODE_WIDTH;
              return (
                <text key={`end-${node.node_id}`} className="null-terminal" x={x + 8} y={TOP + 25}>
                  None
                </text>
              );
            }
            const d = linkPath(index, target);
            return (
              <path
                key={`link-${node.node_id}`}
                className="scene-link"
                data-link={`${index}-${target}`}
                d={d}
                style={{ d: `path("${d}")` } as React.CSSProperties}
                markerEnd={`url(#${markerId})`}
              />
            );
          })}
          {nodes.map((node, index) => (
            <g
              key={node.node_id}
              className="linked-list-node"
              data-node-id={node.node_id}
              style={{ transform: `translate(${MARGIN + index * SPACING}px, ${TOP}px)` }}
            >
              <rect width={NODE_WIDTH} height={NODE_HEIGHT} rx={6} />
              <text x={NODE_WIDTH / 2} y={NODE_HEIGHT / 2 + 5} textAnchor="middle">
                {formatValue(node.val)}
              </text>
            </g>
          ))}
          <PointerTags
            pointers={pointers}
            position={(id) => {
              const index = slot.get(id);
              return index === undefined
                ? undefined
                : { x: MARGIN + index * SPACING + NODE_WIDTH / 2, y: TAGS_TOP };
            }}
          />
        </svg>
      </div>
      <EmptyPointers names={emptyPointers} />
    </VisualCard>
  );
};
