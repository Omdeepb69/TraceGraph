import React from 'react';
import { Access } from '../types';

export interface StageSettings {
  /** Off when jumping around the timeline, where movement would not mean anything. */
  animate: boolean;
  durationMs: number;
  reads: Access[];
  writes: Access[];
}

export const StageContext = React.createContext<StageSettings>({
  animate: false,
  durationMs: 0,
  reads: [],
  writes: [],
});

/** Class names marking an element the current line reads or writes. */
export function useAccessClass(target: string): (...path: Array<number | string>) => string {
  const { reads, writes } = React.useContext(StageContext);
  return (...path) => {
    const touches = (access: Access) =>
      access.target === target &&
      access.path.length === path.length &&
      access.path.every((part, i) => String(part) === String(path[i]));
    if (writes.some(touches)) return 'is-written';
    return reads.some(touches) ? 'is-read' : '';
  };
}
