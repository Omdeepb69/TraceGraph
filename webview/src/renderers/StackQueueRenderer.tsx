import React from 'react';
import { formatValue } from '../format';
import { StackQueueModel } from '../types';
import { useFlip } from './useFlip';
import { useTrackedKeys } from './useTrackedKeys';
import { EmptyNotice, VisualCard } from './VisualCard';

interface StackQueueRendererProps {
  model: StackQueueModel;
}

export const StackQueueRenderer: React.FC<StackQueueRendererProps> = ({ model }) => {
  const { var_name, kind, elements = [], top_index, front_index, rear_index } = model;
  const isStack = kind === 'stack';
  const count = elements.length;
  const container = useFlip<HTMLDivElement>();
  const keys = useTrackedKeys(elements);

  const effectiveTopIndex =
    top_index !== undefined ? top_index : count > 0 ? count - 1 : -1;
  const effectiveFrontIndex =
    front_index !== undefined ? front_index : count > 0 ? 0 : -1;
  const effectiveRearIndex =
    rear_index !== undefined ? rear_index : count > 0 ? count - 1 : -1;

  return (
    <VisualCard
      className={`stackqueue-renderer-card ${kind}`}
      name={var_name}
      type={`${isStack ? 'STACK' : 'QUEUE'} [${count}]`}
    >
      {isStack ? (
        <div className="vertical-stack-container" ref={container}>
          {count === 0 ? (
            <EmptyNotice what="stack" />
          ) : (
            <div className="stack-elements-wrapper">
              {elements
                .slice()
                .reverse()
                .map((val, revIdx) => {
                  const actualIdx = count - 1 - revIdx;
                  const isTop = actualIdx === effectiveTopIndex;

                  return (
                    <div
                      key={actualIdx}
                      className={`stack-cell ${isTop ? 'top-cell' : ''}`}
                      data-index={actualIdx}
                      data-flip={keys[actualIdx]}
                    >
                      <span className="cell-idx">[{actualIdx}]</span>
                      <span className="cell-val">{formatValue(val)}</span>
                      {isTop && <span className="top-indicator">← top</span>}
                    </div>
                  );
                })}
              <div className="stack-base-line" title="Stack Base" />
            </div>
          )}
        </div>
      ) : (
        <div className="horizontal-queue-container" ref={container}>
          {count === 0 ? (
            <EmptyNotice what="queue" />
          ) : (
            <div className="queue-row">
              <span className="queue-direction-label">front →</span>
              {elements.map((val, idx) => {
                const isFront = idx === effectiveFrontIndex;
                const isRear = idx === effectiveRearIndex;

                return (
                  <div
                    key={idx}
                    className={`queue-cell ${isFront ? 'front-cell' : ''} ${
                      isRear ? 'rear-cell' : ''
                    }`}
                    data-index={idx}
                    data-flip={keys[idx]}
                  >
                    <span className="cell-val">{formatValue(val)}</span>
                    <span className="cell-idx">[{idx}]</span>
                    {isFront && <span className="badge-indicator front-badge">front</span>}
                    {isRear && <span className="badge-indicator rear-badge">rear</span>}
                  </div>
                );
              })}
              <span className="queue-direction-label">← rear</span>
            </div>
          )}
        </div>
      )}
    </VisualCard>
  );
};
