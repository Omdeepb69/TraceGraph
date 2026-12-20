import React from 'react';
import { formatValue, isScalar } from '../format';
import { FrameState } from '../types';

interface ScalarStripProps {
  frame: FrameState;
  previous: FrameState | null;
}

/** Plain variables of the running function, with what just changed marked. */
export const ScalarStrip: React.FC<ScalarStripProps> = ({ frame, previous }) => {
  const scalars = Object.entries(frame.local_scope).filter(
    ([name, value]) => value !== null && isScalar(value) && !frame.visual_models?.[name]
  );
  if (scalars.length === 0) return null;
  const sameFunction = previous?.function_name === frame.function_name;

  return (
    <dl className="scalar-strip">
      {scalars.map(([name, value]) => {
        const changed = sameFunction && previous!.local_scope[name] !== value;
        return (
          <div key={name} className={changed ? 'scalar has-changed' : 'scalar'}>
            <dt>{name}</dt>
            <dd key={String(value)}>{formatValue(value)}</dd>
          </div>
        );
      })}
    </dl>
  );
};
