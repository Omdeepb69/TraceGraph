import React from 'react';
import { formatValue } from '../format';
import { layoutGraph } from '../state/layout';
import { GraphModel, GraphNodeModel } from '../types';
import { EmptyNotice, VisualCard } from './VisualCard';

interface GraphRendererProps {
  model: GraphModel;
  /** Per-node values held in another variable, such as distances. */
  annotation?: { name: string; values: Record<string, any> };
}

const COLUMN = 110;
const ROW = 84;
const RADIUS = 22;
const MARGIN_X = 40;
const MARGIN_Y = 46;

type Status = 'current' | 'visited' | 'queued' | 'unvisited';
const LEGEND: Array<[Status, string]> = [
  ['current', 'CURRENT'],
  ['queued', 'QUEUED'],
  ['visited', 'VISITED'],
  ['unvisited', 'UNVISITED'],
];

function statusesOf(node: GraphNodeModel, current?: string | null): Status[] {
  const statuses: Status[] = [];
  if (node.is_current || node.id === current) statuses.push('current');
  if (node.is_visited) statuses.push('visited');
  if (node.is_queued) statuses.push('queued');
  return statuses.length > 0 ? statuses : ['unvisited'];
}

export const GraphRenderer: React.FC<GraphRendererProps> = ({ model, annotation }) => {
  const { var_name, nodes = [], edges = [], current_node } = model;
  const shape = JSON.stringify([nodes.map((n) => n.id), edges.map((e) => [e.source, e.target])]);
  const grid = React.useMemo(() => layoutGraph(nodes.map((n) => n.id), edges), [shape]);
  const type = `Graph [${nodes.length} nodes, ${edges.length} edges]`;

  if (nodes.length === 0) {
    return (
      <VisualCard className="graph-renderer-card" name={var_name} type={type}>
        <EmptyNotice what="graph" />
      </VisualCard>
    );
  }

  const at = (id: string) => {
    const point = grid.get(id)!;
    return { x: MARGIN_X + point.x * COLUMN, y: MARGIN_Y + point.y * ROW };
  };
  const points = nodes.map((n) => at(n.id));
  const width = Math.max(...points.map((p) => p.x)) + MARGIN_X;
  const height = Math.max(...points.map((p) => p.y)) + MARGIN_Y + (annotation ? 14 : 0);

  const pairs = new Set(edges.map((e) => `${e.source}\n${e.target}`));
  const goesBothWays = (source: string, target: string) => pairs.has(`${target}\n${source}`);
  const drawn = edges.filter((e) => !goesBothWays(e.source, e.target) || e.source < e.target);
  const present = new Set(nodes.flatMap((n) => statusesOf(n, current_node)));

  return (
    <VisualCard className="graph-renderer-card" name={var_name} type={type}>
      <div className="scene-viewport">
        <svg className="graph-canvas-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <defs>
            <marker id="graph-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 z" className="scene-arrow-head" />
            </marker>
          </defs>
          {drawn.map((edge) => {
            const from = at(edge.source);
            const to = at(edge.target);
            const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
            const ux = (to.x - from.x) / length;
            const uy = (to.y - from.y) / length;
            // Long or vertical edges bow outwards so they do not run through other nodes.
            const passesNodes = length > COLUMN * 1.6 || from.x === to.x;
            const bow = passesNodes ? length * 0.22 : 0;
            const mid = { x: (from.x + to.x) / 2 - uy * bow, y: (from.y + to.y) / 2 + ux * bow };
            const tail = trim(from, mid, RADIUS);
            const tip = trim(to, mid, RADIUS + 3);
            const isActive = edge.source === current_node;
            return (
              <g key={`${edge.source}-${edge.target}`}>
                <path
                  d={`M ${tail.x} ${tail.y} Q ${mid.x} ${mid.y} ${tip.x} ${tip.y}`}
                  className="graph-edge-line"
                  data-active={isActive || undefined}
                  markerEnd={goesBothWays(edge.source, edge.target) ? undefined : 'url(#graph-arrow)'}
                />
                {edge.weight != null && (
                  <text
                    className="graph-edge-weight"
                    x={(from.x + to.x) / 2 - uy * (bow / 2 + 11)}
                    y={(from.y + to.y) / 2 + ux * (bow / 2 + 11) + 4}
                    textAnchor="middle"
                  >
                    {edge.weight}
                  </text>
                )}
              </g>
            );
          })}
          {nodes.map((node) => {
            const { x, y } = at(node.id);
            const classes = statusesOf(node, current_node).map((s) => `${s}-node`).join(' ');
            return (
              <g key={node.id} className={`graph-node ${classes}`} data-node-id={node.id}>
                <circle cx={x} cy={y} r={RADIUS} />
                <text className="graph-node-text" x={x} y={y + 5} textAnchor="middle">
                  {formatValue(node.label)}
                </text>
                {annotation && (
                  <text className="graph-node-annotation" x={x} y={y + RADIUS + 16} textAnchor="middle">
                    {formatValue(annotation.values[node.id])}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="graph-legend">
        {LEGEND.filter(([status]) => present.has(status)).map(([status, label]) => (
          <span key={status} className={`badge badge-${status}`}>{label}</span>
        ))}
        {annotation && <span className="graph-annotation-note">Number below a node: {annotation.name}</span>}
      </div>
    </VisualCard>
  );
};

function trim(node: { x: number; y: number }, towards: { x: number; y: number }, distance: number) {
  const length = Math.hypot(towards.x - node.x, towards.y - node.y) || 1;
  return {
    x: node.x + ((towards.x - node.x) / length) * distance,
    y: node.y + ((towards.y - node.y) / length) * distance,
  };
}
