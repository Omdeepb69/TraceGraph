import React from 'react';
import { formatValue } from '../format';
import { ArrayModel, PointerHighlight } from '../types';
import { HeapTree } from './TreeRenderer';
import { useAccessClass } from './stageContext';
import { useFlip } from './useFlip';
import { useTrackedKeys } from './useTrackedKeys';
import { EmptyNotice, VisualCard } from './VisualCard';

interface ArrayRendererProps {
  model: ArrayModel;
}

const MIN_BAR_ITEMS = 3;
const MAX_BAR_ITEMS = 40;
const BAR_HEIGHT_PX = 56;
const POINTER_ROW_PX = 20;
const HEAP_NAME = /heap|^pq$/i;

function barScale(elements: any[]): number | null {
  const numeric = elements.every((v) => typeof v === 'number' && v >= 0);
  if (!numeric || elements.length < MIN_BAR_ITEMS || elements.length > MAX_BAR_ITEMS) return null;
  const largest = Math.max(...elements);
  return largest > 0 ? BAR_HEIGHT_PX / largest : null;
}

export const ArrayRenderer: React.FC<ArrayRendererProps> = ({ model }) => {
  const { var_name, elements = [], pointers = [], window } = model;
  const accessClass = useAccessClass(var_name);
  const row = useFlip<HTMLDivElement>();
  const keys = useTrackedKeys(elements);
  const scale = barScale(elements);

  const pointersAt = new Map<number, PointerHighlight[]>();
  pointers.forEach((p) => pointersAt.set(p.index, [...(pointersAt.get(p.index) ?? []), p]));

  // Every column reserves the tallest stack of pointers, so cells stay level.
  const pointerRows = Math.max(1, ...[...pointersAt.values()].map((list) => list.length));

  return (
    <VisualCard className="array-renderer-card" name={var_name} type={`Array[${elements.length}]`}>
      {elements.length === 0 ? (
        <EmptyNotice what="array" />
      ) : (
        <div className={scale === null ? 'array-boxes-row' : 'array-boxes-row has-bars'} ref={row}>
          {elements.map((value, index) => {
            const inWindow = window && index >= window.left_index && index <= window.right_index;
            const here = pointersAt.get(index) ?? [];
            const cellClasses = [
              'array-cell',
              inWindow && 'in-window',
              window && !inWindow && 'out-of-window',
              window && index === window.left_index && 'window-start',
              window && index === window.right_index && 'window-end',
              here.length > 0 && 'has-pointer',
              accessClass(index),
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div key={index} className="array-column" data-index={index}>
                <div className="array-slot" data-flip={`cell-${keys[index]}`} data-flip-arc="">
                  {scale !== null && (
                    <div
                      className="array-bar"
                      style={{ height: Math.max(2, value * scale) }}
                      aria-hidden="true"
                    />
                  )}
                  <div className={cellClasses} title={`[${index}] = ${String(value)}`}>
                    {value === null || value === undefined ? '∅' : formatValue(value)}
                  </div>
                </div>
                <div className="array-index-label">{index}</div>
                {pointers.length > 0 && (
                  <div className="pointer-badges" style={{ minHeight: pointerRows * POINTER_ROW_PX }}>
                    {here.map((p) => (
                      <span
                        key={p.name}
                        className="pointer-badge"
                        data-flip={`pointer-${p.name}`}
                        style={p.color_hint ? { backgroundColor: p.color_hint } : undefined}
                      >
                        ↑ {p.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {elements.length > 0 && window && (
        <div className="window-bounds-footer">
          <span className="window-label">
            {window.label || 'WINDOW'} [{window.left_index} .. {window.right_index}]
          </span>
        </div>
      )}
      {HEAP_NAME.test(var_name) && elements.length > 1 && <HeapTree elements={elements} />}
    </VisualCard>
  );
};
