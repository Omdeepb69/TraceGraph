import React from 'react';
import { fileName as baseName } from '../format';

interface HeaderBarProps {
  fileName: string | null;
  isRunning: boolean;
  autoRun: boolean;
  predicting: boolean;
  score: { right: number; asked: number };
  onRun: () => void;
  onToggleAutoRun: (enabled: boolean) => void;
  onTogglePredict: (enabled: boolean) => void;
  onShowExamples: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  fileName,
  isRunning,
  autoRun,
  predicting,
  score,
  onRun,
  onToggleAutoRun,
  onTogglePredict,
  onShowExamples,
}) => (
  <header className="header-bar">
    <h1 className="file-name" title={fileName ?? undefined}>
      {fileName ? baseName(fileName) : 'TraceGraph'}
    </h1>
    <div className="header-actions">
      <label className="toggle" title="Pause at each decision and guess what happens before seeing it">
        <input type="checkbox" checked={predicting} onChange={(e) => onTogglePredict(e.target.checked)} />
        Predict
        {predicting && score.asked > 0 && (
          <span className="score">
            {score.right} of {score.asked} right
          </span>
        )}
      </label>
      <label className="toggle" title="Run again whenever the code changes">
        <input type="checkbox" checked={autoRun} onChange={(e) => onToggleAutoRun(e.target.checked)} />
        Auto run
      </label>
      <button type="button" className="button" onClick={onShowExamples}>
        Examples
      </button>
      <button type="button" className="button is-primary" onClick={onRun} disabled={isRunning}>
        {isRunning ? 'Running…' : 'Run file'}
      </button>
    </div>
  </header>
);
