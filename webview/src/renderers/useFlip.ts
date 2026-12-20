import React from 'react';
import { StageContext } from './stageContext';

interface Spot {
  x: number;
  y: number;
}

const ARC_HEIGHT = 0.45;
const MAX_ARC = 34;

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Glides elements carrying the same `data-flip` key from where they last were.
 * Cells moving right arc above and cells moving left arc below, so a swap reads
 * as two things passing each other.
 */
export function useFlip<T extends HTMLElement>(): React.RefObject<T | null> {
  const container = React.useRef<T>(null);
  const previous = React.useRef<Map<string, Spot> | null>(null);
  const { animate, durationMs } = React.useContext(StageContext);

  React.useLayoutEffect(() => {
    if (!container.current) return;
    const spots = new Map<string, Spot>();
    const moves = animate && previous.current && !reducedMotion();

    container.current.querySelectorAll<HTMLElement>('[data-flip]').forEach((element) => {
      const key = element.dataset.flip!;
      const spot = { x: element.offsetLeft, y: element.offsetTop };
      spots.set(key, spot);
      if (!moves) return;

      const from = previous.current!.get(key);
      const timing = { duration: durationMs, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' };
      if (!from) {
        element.animate([{ opacity: 0, transform: 'scale(0.9)' }, {}], timing);
        return;
      }
      const dx = from.x - spot.x;
      const dy = from.y - spot.y;
      if (dx === 0 && dy === 0) return;
      const arcs = element.dataset.flipArc !== undefined && dy === 0;
      const lift = arcs ? Math.min(MAX_ARC, Math.abs(dx) * ARC_HEIGHT) * (dx < 0 ? -1 : 1) : 0;
      element.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)` },
          { transform: `translate(${dx / 2}px, ${dy / 2 + lift}px)` },
          { transform: 'translate(0, 0)' },
        ],
        timing
      );
    });
    previous.current = spots;
  });

  return container;
}
