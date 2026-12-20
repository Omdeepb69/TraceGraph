import React from 'react';
import { formatValue } from '../format';
import { MatrixModel } from '../types';
import { StageContext, useAccessClass } from './stageContext';
import { EmptyNotice, VisualCard } from './VisualCard';

interface MatrixRendererProps {
  model: MatrixModel;
}

const ARROW_INSET_PX = 14;

/** Draws an arrow from each cell the line reads to the cell it fills in. */
function useDependencyArrows(target: string): [React.RefObject<HTMLDivElement | null>, string[]] {
  const container = React.useRef<HTMLDivElement>(null);
  const { reads, writes } = React.useContext(StageContext);
  const [paths, setPaths] = React.useState<string[]>([]);

  React.useLayoutEffect(() => {
    const centre = (path: Array<number | string>) => {
      const cell = container.current?.querySelector<HTMLElement>(
        `td[data-row="${path[0]}"][data-col="${path[1]}"]`
      );
      return (
        cell && {
          x: cell.offsetLeft + cell.offsetWidth / 2,
          y: cell.offsetTop + cell.offsetHeight / 2,
        }
      );
    };
    const isCell = (path: unknown[]) => path.length === 2 && path.every(Number.isInteger);
    const write = writes.find((w) => w.target === target && isCell(w.path));
    const to = write && centre(write.path);
    const next = to
      ? reads
          .filter((r) => r.target === target && isCell(r.path))
          .flatMap((r) => {
            const from = centre(r.path);
            const length = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
            if (!from || length === 0) return [];
            const ux = (to.x - from.x) / length;
            const uy = (to.y - from.y) / length;
            const end = { x: to.x - ux * ARROW_INSET_PX, y: to.y - uy * ARROW_INSET_PX };
            return [`M ${from.x} ${from.y} L ${end.x} ${end.y}`];
          })
      : [];
    setPaths((current) => (current.join() === next.join() ? current : next));
  }, [reads, writes, target]);

  return [container, paths];
}

export const MatrixRenderer: React.FC<MatrixRendererProps> = ({ model }) => {
  const { var_name, rows, cols, data, active_cell, row_var, col_var } = model;
  const [activeRow, activeCol] = active_cell ?? [-1, -1];
  const hasData = Array.isArray(data) && rows > 0 && cols > 0;
  const accessClass = useAccessClass(var_name);
  const [container, arrows] = useDependencyArrows(var_name);
  const markerId = React.useId();

  return (
    <VisualCard className="matrix-renderer-card" name={var_name} type={`Matrix [${rows} × ${cols}]`}>
      {!hasData ? (
        <EmptyNotice what="matrix" />
      ) : (
        <div className="matrix-grid-container" ref={container}>
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="corner-header">
                  {row_var && col_var ? `${row_var}\\${col_var}` : row_var || col_var || 'r\\c'}
                </th>
                {Array.from({ length: cols }, (_, col) => (
                  <th
                    key={col}
                    className={col === activeCol ? 'col-header active-header' : 'col-header'}
                    data-col={col}
                  >
                    {col_var && col === activeCol ? `${col_var}=${col}` : col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((cells, row) => (
                <tr key={row}>
                  <th
                    className={row === activeRow ? 'row-header active-header' : 'row-header'}
                    data-row={row}
                  >
                    {row_var && row === activeRow ? `${row_var}=${row}` : row}
                  </th>
                  {cells.map((value, col) => (
                    <td
                      key={col}
                      className={[
                        'matrix-cell',
                        row === activeRow && col === activeCol && 'active-cell',
                        accessClass(row, col),
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      data-row={row}
                      data-col={col}
                      title={`[${row}, ${col}] = ${String(value)}`}
                    >
                      {formatValue(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {arrows.length > 0 && (
            <svg className="matrix-arrows" aria-hidden="true">
              <defs>
                <marker id={markerId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M 0 0 L 8 4 L 0 8 z" className="matrix-arrow-head" />
                </marker>
              </defs>
              {arrows.map((d) => (
                <path key={d} d={d} className="matrix-arrow" markerEnd={`url(#${markerId})`} />
              ))}
            </svg>
          )}
        </div>
      )}
    </VisualCard>
  );
};
