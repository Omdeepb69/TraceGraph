import React from 'react';
import { TimelineStore } from '../state/timelineStore';
import { useTimeline } from '../state/useTimeline';
import { FrameState } from '../types';
import { Icon } from './Icon';

interface TimelinePlayerProps {
  store: TimelineStore;
}

const SPEEDS = [0.25, 0.5, 1, 2, 5];
const WIDTH = 1000;
const HEIGHT = 36;
const MAX_POINTS = 1000;

/**
 * Plots the running line's rank (or call depth, for recursive code) over time, which
 * gives each algorithm a recognisable outline: loops look like teeth.
 */
function outline(frames: FrameState[]): string {
  const deepest = Math.max(...frames.map((f) => f.call_stack?.length ?? 0));
  const recursive = deepest > 4;
  const lines = [...new Set(frames.map((f) => f.line_number))].sort((a, b) => a - b);
  const rank = new Map(lines.map((line, index) => [line, index]));
  const values = frames.map((f) => (recursive ? (f.call_stack?.length ?? 0) : rank.get(f.line_number)!));
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const stride = Math.max(1, Math.ceil(values.length / MAX_POINTS));

  let path = `M 0 ${HEIGHT}`;
  for (let i = 0; i < values.length; i += stride) {
    const height = ((values[i] - low) / range) * (HEIGHT - 6);
    const y = recursive ? HEIGHT - 3 - height : 3 + height;
    const left = (i / values.length) * WIDTH;
    const right = (Math.min(i + stride, values.length) / values.length) * WIDTH;
    path += ` L ${left.toFixed(1)} ${y.toFixed(1)} L ${right.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${path} L ${WIDTH} ${HEIGHT} Z`;
}

export const TimelinePlayer: React.FC<TimelinePlayerProps> = ({ store }) => {
  const { currentStep, totalSteps, isPlaying, playbackSpeed, frames } = useTimeline(store);
  const shape = React.useMemo(() => (frames?.length ? outline(frames) : null), [frames]);
  const clipId = React.useId();
  const progress = totalSteps > 1 ? (currentStep - 1) / (totalSteps - 1) : 0;
  const atStart = currentStep <= 1;
  const atEnd = currentStep >= totalSteps;

  return (
    <footer className="timeline">
      <div className="timeline-track">
        {shape && (
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <clipPath id={clipId}>
              <rect width={WIDTH * progress} height={HEIGHT} />
            </clipPath>
            <path d={shape} className="timeline-shape" />
            <path d={shape} className="timeline-shape is-played" clipPath={`url(#${clipId})`} />
            {frames!.map((f, i) =>
              f.event_type === 'exception' ? (
                <rect key={i} className="timeline-error" x={(i / totalSteps) * WIDTH} width={3} height={HEIGHT} />
              ) : null
            )}
          </svg>
        )}
        <input
          type="range"
          min={1}
          max={Math.max(1, totalSteps)}
          value={currentStep}
          disabled={totalSteps === 0}
          aria-label="Step"
          onChange={(e) => store.stepTo(Number(e.target.value))}
        />
      </div>
      <div className="timeline-controls">
        <button type="button" className="icon-button" aria-label="First step" title="First step (Home)" onClick={() => store.jumpToStart()} disabled={atStart}>
          <Icon name="start" />
        </button>
        <button type="button" className="icon-button" aria-label="Step back" title="Step back (←)" onClick={() => store.stepBack()} disabled={atStart}>
          <Icon name="back" />
        </button>
        <button
          type="button"
          className="icon-button is-primary"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          onClick={() => store.togglePlay()}
          disabled={totalSteps === 0}
        >
          <Icon name={isPlaying ? 'pause' : 'play'} />
        </button>
        <button type="button" className="icon-button" aria-label="Step forward" title="Step forward (→)" onClick={() => store.stepForward()} disabled={atEnd}>
          <Icon name="forward" />
        </button>
        <button type="button" className="icon-button" aria-label="Last step" title="Last step (End)" onClick={() => store.jumpToEnd()} disabled={atEnd}>
          <Icon name="end" />
        </button>
        <span className="step-counter">
          Step {currentStep} of {totalSteps}
        </span>
        <label className="speed">
          Speed
          <select value={playbackSpeed} onChange={(e) => store.setPlaybackSpeed(Number(e.target.value))}>
            {SPEEDS.map((speed) => (
              <option key={speed} value={speed}>
                {speed}×
              </option>
            ))}
          </select>
        </label>
      </div>
    </footer>
  );
};
