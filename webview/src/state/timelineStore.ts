/**
 * Timeline scrubber, variable history extraction, and playback state controller.
 */

import { ExecutionStatistics, FrameState, VariableHistory, VariableHistoryPoint } from '../types';

export interface TimelineState {
  currentStep: number;
  totalSteps: number;
  isPlaying: boolean;
  playbackSpeed: number;
  selectedView: string;
  pinnedVariables: string[];
  frames?: FrameState[];
}

const DEFAULT_PLAYBACK_SPEED = 0.5;
const SETUP_KINDS = new Set(['start', 'define']);

export function computeSparklinePoints(values: number[], width = 100, height = 24): string {
  if (values.length === 0) return '';
  if (values.length === 1) return `0,${height / 2} ${width},${height / 2}`;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;

  return values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * width;
      const y = range === 0 ? height / 2 : height - 2 - ((val - min) / range) * (height - 4);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(' ');
}

export class TimelineStore {
  private state: TimelineState;
  private listeners: Set<() => void> = new Set();

  constructor(initialState?: Partial<TimelineState>) {
    this.state = {
      currentStep: 1,
      totalSteps: 0,
      isPlaying: false,
      playbackSpeed: DEFAULT_PLAYBACK_SPEED,
      selectedView: 'code',
      pinnedVariables: [],
      ...initialState,
    };
  }

  public getState(): Readonly<TimelineState> {
    return this.state;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Replaces the state object so subscribers can compare snapshots by reference. */
  private update(changes: Partial<TimelineState>): void {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  public setFrames(frames: FrameState[]): void {
    const total = frames.length;
    const currentStep = total > 0 ? Math.min(this.state.currentStep, total) : this.state.currentStep;
    this.update({ frames, totalSteps: total, currentStep });
  }

  /** Loads a new recording and starts at the first step that is not just definitions. */
  public loadTrace(frames: FrameState[]): void {
    const first = frames.findIndex((f) => f.insight && !SETUP_KINDS.has(f.insight.kind));
    this.update({
      frames,
      totalSteps: frames.length,
      currentStep: Math.max(0, first) + 1,
      isPlaying: false,
    });
  }

  public getCurrentFrame(): FrameState | null {
    if (!this.state.frames || this.state.frames.length === 0) {
      return null;
    }
    const idx = Math.max(0, Math.min(this.state.currentStep - 1, this.state.frames.length - 1));
    return this.state.frames[idx] || null;
  }

  public setTotalSteps(total: number): void {
    const totalSteps = Math.max(0, total);
    const currentStep =
      totalSteps > 0 ? Math.min(this.state.currentStep, totalSteps) : this.state.currentStep;
    this.update({ totalSteps, currentStep });
  }

  public stepTo(step: number): void {
    const last = Math.max(1, this.state.totalSteps);
    this.update({ currentStep: Math.max(1, Math.min(step, last)) });
  }

  /** Moves to the next time `line` runs, wrapping to its first run. */
  public stepToLine(line: number): void {
    const runs = (this.state.frames || []).flatMap((f, i) =>
      f.line_number === line && f.event_type === 'line' ? [i + 1] : []
    );
    if (runs.length > 0) {
      this.stepTo(runs.find((step) => step > this.state.currentStep) ?? runs[0]);
    }
  }

  /** Moves to the next step where `varName` holds something else in the same function. */
  public stepToNextChange(varName: string): void {
    const frames = this.state.frames || [];
    const from = this.getCurrentFrame();
    if (!from) return;
    const before = JSON.stringify(from.local_scope[varName]);
    const index = frames.findIndex(
      (f, i) =>
        i >= this.state.currentStep &&
        f.function_name === from.function_name &&
        varName in f.local_scope &&
        JSON.stringify(f.local_scope[varName]) !== before
    );
    if (index >= 0) this.stepTo(index + 1);
  }

  public stepForward(): void {
    if (this.state.currentStep < this.state.totalSteps) {
      this.stepTo(this.state.currentStep + 1);
    } else {
      this.pause();
    }
  }

  public stepBack(): void {
    if (this.state.currentStep > 1) {
      this.stepTo(this.state.currentStep - 1);
    }
  }

  public jumpToStart(): void {
    this.stepTo(1);
  }

  public jumpToEnd(): void {
    if (this.state.totalSteps > 0) {
      this.stepTo(this.state.totalSteps);
    }
  }

  public togglePlay(): void {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public play(): void {
    if (this.state.totalSteps > 0) {
      const atEnd = this.state.currentStep >= this.state.totalSteps;
      this.update({ isPlaying: true, currentStep: atEnd ? 1 : this.state.currentStep });
    }
  }

  public pause(): void {
    this.update({ isPlaying: false });
  }

  public setPlaybackSpeed(playbackSpeed: number): void {
    this.update({ playbackSpeed });
  }

  public setSelectedView(selectedView: string): void {
    this.update({ selectedView });
  }

  public togglePinVariable(varName: string): void {
    const pinned = this.state.pinnedVariables;
    this.update({
      pinnedVariables: pinned.includes(varName)
        ? pinned.filter((name) => name !== varName)
        : [...pinned, varName],
    });
  }

  public computeStepDelayMs(): number {
    return Math.max(50, Math.round(500 / this.state.playbackSpeed));
  }

  /**
   * Computes variable value history, delta changes, and sparkline points across timeline steps.
   */
  public getVariableHistory(varName: string): VariableHistory {
    const frames = this.state.frames || [];
    const currentStep = this.state.currentStep;
    const history: VariableHistoryPoint[] = [];

    const limit = Math.min(currentStep, frames.length);
    for (let i = 0; i < limit; i++) {
      const f = frames[i];
      const val = f?.local_scope?.[varName];
      if (val !== undefined) {
        const numVal = typeof val === 'number' && !isNaN(val) ? val : undefined;
        history.push({
          step: i + 1,
          value: val,
          numericValue: numVal,
        });
      }
    }

    const currentFrame = this.getCurrentFrame();
    const currentValue = currentFrame?.local_scope?.[varName];

    let previousValue: any = undefined;
    if (currentStep > 1 && frames.length >= currentStep - 1) {
      previousValue = frames[currentStep - 2]?.local_scope?.[varName];
    }

    const hasChanged =
      previousValue !== undefined &&
      currentValue !== undefined &&
      JSON.stringify(previousValue) !== JSON.stringify(currentValue);

    const numericSeries = history
      .map((h) => h.numericValue)
      .filter((n): n is number => n !== undefined);

    let sparklinePoints: string | undefined;
    let min: number | undefined;
    let max: number | undefined;

    if (numericSeries.length > 0) {
      min = Math.min(...numericSeries);
      max = Math.max(...numericSeries);
      sparklinePoints = computeSparklinePoints(numericSeries, 100, 24);
    }

    return {
      varName,
      currentValue,
      previousValue,
      hasChanged,
      history,
      sparklinePoints,
      min,
      max,
    };
  }

  /** Counts what the program has done up to the current step. */
  public getExecutionStatistics(): ExecutionStatistics {
    const { currentStep, totalSteps } = this.state;
    const frames = this.state.frames || [];
    const elapsed = frames.slice(0, currentStep);
    const variables = new Set<string>();
    const lineRuns = new Map<number, number>();
    const counts = { calls: 0, depth: 1, reads: 0, writes: 0, comparisons: 0 };

    for (const frame of elapsed) {
      if (frame.event_type === 'call') counts.calls++;
      counts.depth = Math.max(counts.depth, frame.call_stack?.length ?? 0);
      Object.keys(frame.local_scope || {}).forEach((name) => variables.add(name));
      counts.reads += frame.insight?.reads.length ?? 0;
      counts.writes += frame.insight?.writes.length ?? 0;
      if (frame.insight?.kind === 'condition') counts.comparisons++;
      if (frame.event_type === 'line') {
        lineRuns.set(frame.line_number, (lineRuns.get(frame.line_number) ?? 0) + 1);
      }
    }

    const busiest = [...lineRuns].sort((a, b) => b[1] - a[1])[0];
    return {
      totalSteps: totalSteps || frames.length,
      currentStep,
      functionCallsCount: counts.calls,
      maxCallStackDepth: counts.depth,
      uniqueVariablesCount: variables.size,
      reads: counts.reads,
      writes: counts.writes,
      comparisons: counts.comparisons,
      busiestLine: busiest && { line: busiest[0], count: busiest[1] },
    };
  }
}
