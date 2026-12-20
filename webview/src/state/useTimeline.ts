import React from 'react';
import { TimelineState, TimelineStore } from './timelineStore';

/** Subscribes a component to the timeline. */
export function useTimeline(store: TimelineStore): Readonly<TimelineState> {
  const subscribe = React.useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const snapshot = () => store.getState();
  return React.useSyncExternalStore(subscribe, snapshot, snapshot);
}
