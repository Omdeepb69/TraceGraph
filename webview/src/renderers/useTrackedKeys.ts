import React from 'react';
import { TrackedSequence, trackSequence } from '../state/identity';

/** Stable keys for the elements of a sequence across renders. */
export function useTrackedKeys(values: any[]): number[] {
  const tracked = React.useRef<TrackedSequence | null>(null);
  if (tracked.current?.values !== values) {
    tracked.current = trackSequence(tracked.current, values);
  }
  return tracked.current.keys;
}
