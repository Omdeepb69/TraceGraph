import React from 'react';
import { CallNode, CallTree, mostRepeatedCall } from '../state/callTree';
import { layoutTree } from '../state/layout';
import { VisualCard } from './VisualCard';

interface CallTreeRendererProps {
  tree: CallTree;
  step: number;
  onSelectStep: (step: number) => void;
}

const MAX_DRAWN_CALLS = 300;
const CHARACTER_WIDTH = 7.2;
const NODE_HEIGHT = 26;
const LEVEL = 62;
const MARGIN = 10;

export const CallTreeRenderer: React.FC<CallTreeRendererProps> = ({ tree, step, onSelectStep }) => {
  const { nodes } = tree;
  const viewport = React.useRef<HTMLDivElement>(null);
  const { positions, column } = React.useMemo(() => {
    const widest = Math.max(1, ...nodes.slice(0, MAX_DRAWN_CALLS).map((n) => n.label.length));
    const all = new Map<number, { x: number; y: number }>();
    let offset = 0;
    for (const root of nodes.filter((n) => n.parent === null)) {
      const placed = layoutTree(String(root.id), {
        children: (id) => nodes[Number(id)].children.map(String),
      });
      let right = 0;
      placed.forEach((p, id) => {
        all.set(Number(id), { x: p.x + offset, y: p.y });
        right = Math.max(right, p.x);
      });
      offset += right + 1;
    }
    return { positions: all, column: widest * CHARACTER_WIDTH + 30 };
  }, [nodes]);

  // The answer appears once the return step has passed, so it can be predicted first.
  const isDone = (n: CallNode) => n.returnStep !== null && n.returnStep < step;
  const started = nodes.filter((n) => n.callStep <= step);
  const active = [...started].reverse().find((n) => !isDone(n));
  const activeId = active?.id;
  React.useEffect(() => {
    const box = viewport.current;
    const spot = activeId === undefined ? undefined : positions.get(activeId);
    if (!box || !spot) return;
    const x = MARGIN + spot.x * column;
    if (x < box.scrollLeft || x + column > box.scrollLeft + box.clientWidth) {
      box.scrollTo({ left: x - box.clientWidth / 2 + column / 2 });
    }
  }, [activeId, positions, column]);

  if (nodes.length > MAX_DRAWN_CALLS) {
    return (
      <VisualCard className="calltree-renderer-card" name="Recursion tree" type={`${nodes.length} calls`}>
        <p className="card-note">
          {nodes.length} calls are too many to draw. Try a smaller input to see the shape.
        </p>
      </VisualCard>
    );
  }

  const boxWidth = column - 14;
  const at = (id: number) => {
    const p = positions.get(id)!;
    return { x: MARGIN + boxWidth / 2 + p.x * column, y: MARGIN + p.y * LEVEL };
  };
  const points = [...positions.values()];
  const width = MARGIN * 2 + boxWidth + Math.max(...points.map((p) => p.x)) * column;
  const height = MARGIN * 2 + NODE_HEIGHT + 18 + Math.max(...points.map((p) => p.y)) * LEVEL;

  const repeated = mostRepeatedCall(tree, step - 1);

  return (
    <VisualCard
      className="calltree-renderer-card"
      name="Recursion tree"
      type={`${started.length} of ${nodes.length} calls`}
    >
      <div className="scene-viewport" ref={viewport}>
        <svg className="scene-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {started.map((n) => {
            if (n.parent === null) return null;
            const from = at(n.parent);
            const to = at(n.id);
            return (
              <path
                key={n.id}
                className={isDone(n) ? 'scene-link is-done' : 'scene-link'}
                d={`M ${from.x} ${from.y + NODE_HEIGHT} L ${to.x} ${to.y}`}
              />
            );
          })}
          {started.map((n) => {
            const { x, y } = at(n.id);
            const done = isDone(n);
            const classes = [
              'call-node',
              done ? 'is-done' : 'is-open',
              n === active && 'is-active',
              n.label === repeated?.label && 'is-repeated',
            ];
            return (
              <g
                key={n.id}
                className={classes.filter(Boolean).join(' ')}
                role="button"
                tabIndex={0}
                aria-label={`${n.label}${done && n.result ? ` returned ${n.result}` : ''}. Go to this call.`}
                onClick={() => onSelectStep(n.callStep)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSelectStep(n.callStep);
                }}
              >
                <rect x={x - boxWidth / 2} y={y} width={boxWidth} height={NODE_HEIGHT} rx={6} />
                <text x={x} y={y + 17} textAnchor="middle">{n.label}</text>
                {done && n.result !== null && n.result !== 'None' && (
                  <text className="call-result" x={x} y={y + NODE_HEIGHT + 14} textAnchor="middle">
                    ↑ {n.result}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {repeated && (
        <p className="card-note is-lesson">
          <code>{repeated.label}</code> has been worked out {repeated.count} times with the same answer.
          Saving answers as you go (memoization) would skip the repeats.
        </p>
      )}
    </VisualCard>
  );
};
