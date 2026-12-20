import React from 'react';
import { formatValue } from '../format';
import { HashMapModel, SetModel } from '../types';
import { useAccessClass } from './stageContext';
import { useFlip } from './useFlip';
import { EmptyNotice, VisualCard } from './VisualCard';

export const HashMapRenderer: React.FC<{ model: HashMapModel }> = ({ model }) => {
  const accessClass = useAccessClass(model.var_name);
  const container = useFlip<HTMLDivElement>();
  const { entries } = model;

  return (
    <VisualCard className="hashmap-renderer-card" name={model.var_name} type={`Hash map [${entries.length}]`}>
      {entries.length === 0 ? (
        <EmptyNotice what="hash map" />
      ) : (
        <div className="hashmap-entries" ref={container}>
          {entries.map(({ key, value }) => (
            <div
              key={key}
              className={['hashmap-entry', accessClass(key)].filter(Boolean).join(' ')}
              data-flip={key}
            >
              <span className="hashmap-key">{key}</span>
              <span className="hashmap-value">{formatValue(value)}</span>
            </div>
          ))}
        </div>
      )}
    </VisualCard>
  );
};

export const SetRenderer: React.FC<{ model: SetModel }> = ({ model }) => {
  const container = useFlip<HTMLDivElement>();
  return (
    <VisualCard className="set-renderer-card" name={model.var_name} type={`Set [${model.members.length}]`}>
      {model.members.length === 0 ? (
        <EmptyNotice what="set" />
      ) : (
        <div className="set-members" ref={container}>
          {model.members.map((member) => (
            <span key={formatValue(member)} className="set-member" data-flip={formatValue(member)}>
              {formatValue(member)}
            </span>
          ))}
        </div>
      )}
    </VisualCard>
  );
};
