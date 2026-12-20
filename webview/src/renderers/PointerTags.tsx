import React from 'react';
import { NodePointer } from '../state/scene';

const TAG_HEIGHT = 20;
const CHARACTER_WIDTH = 7.2;

interface PointerTagsProps {
  pointers: NodePointer[];
  position: (nodeId: string) => { x: number; y: number } | undefined;
}

/** Variable names drawn under the node they refer to, sliding along as they move. */
export const PointerTags: React.FC<PointerTagsProps> = ({ pointers, position }) => {
  const stacked = new Map<string, number>();
  return (
    <>
      {pointers.map(({ name, nodeId }) => {
        const at = position(nodeId);
        if (!at) return null;
        const row = stacked.get(nodeId) ?? 0;
        stacked.set(nodeId, row + 1);
        const width = name.length * CHARACTER_WIDTH + 14;
        return (
          <g
            key={name}
            className="node-pointer"
            style={{ transform: `translate(${at.x}px, ${at.y + row * (TAG_HEIGHT + 3)}px)` }}
          >
            <rect x={-width / 2} width={width} height={TAG_HEIGHT} rx={4} />
            <text y={14} textAnchor="middle">
              {name}
            </text>
          </g>
        );
      })}
    </>
  );
};

export const EmptyPointers: React.FC<{ names: string[] }> = ({ names }) =>
  names.length === 0 ? null : (
    <div className="empty-pointers">
      {names.map((name) => (
        <span key={name} className="empty-pointer">
          {name} = None
        </span>
      ))}
    </div>
  );
