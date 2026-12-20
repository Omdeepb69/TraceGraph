/**
 * Deterministic positions for trees and graphs, in unit grid cells.
 */

export interface Point {
  x: number;
  y: number;
}

export interface TreeShape {
  children: (id: string) => string[];
  /** Binary trees place a lone child on its own side instead of straight below. */
  sides?: (id: string) => [string | undefined, string | undefined];
}

export function layoutTree(rootId: string, shape: TreeShape): Map<string, Point> {
  const positions = new Map<string, Point>();
  let column = 0;

  const placeBinary = (id: string | undefined, depth: number): void => {
    if (id === undefined || positions.has(id)) return;
    const [left, right] = shape.sides!(id);
    const own = { x: 0, y: depth };
    positions.set(id, own);
    placeBinary(left, depth + 1);
    own.x = column++;
    placeBinary(right, depth + 1);
  };

  const placeAny = (id: string, depth: number): number => {
    const own = { x: 0, y: depth };
    positions.set(id, own);
    const xs = shape
      .children(id)
      .filter((child) => !positions.has(child))
      .map((child) => placeAny(child, depth + 1));
    own.x = xs.length > 0 ? (xs[0] + xs[xs.length - 1]) / 2 : column++;
    return own.x;
  };

  if (shape.sides) placeBinary(rootId, 0);
  else placeAny(rootId, 0);
  return positions;
}

/** Columns are distances from the first node, so BFS visibly moves one column at a time. */
export function layoutGraph(ids: string[], edges: Array<{ source: string; target: string }>): Map<string, Point> {
  const neighbours = new Map<string, string[]>(ids.map((id) => [id, []]));
  edges.forEach((e) => neighbours.get(e.source)?.push(e.target));

  const level = new Map<string, number>();
  const columns: string[][] = [];
  for (const start of ids) {
    if (level.has(start)) continue;
    level.set(start, 0);
    const pending = [start];
    while (pending.length > 0) {
      const id = pending.shift()!;
      const depth = level.get(id)!;
      (columns[depth] ??= []).push(id);
      for (const next of neighbours.get(id) ?? []) {
        if (!level.has(next)) {
          level.set(next, depth + 1);
          pending.push(next);
        }
      }
    }
  }

  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const positions = new Map<string, Point>();
  columns.forEach((column, x) => {
    const offset = (tallest - column.length) / 2;
    column.forEach((id, row) => positions.set(id, { x, y: row + offset }));
  });
  return positions;
}
