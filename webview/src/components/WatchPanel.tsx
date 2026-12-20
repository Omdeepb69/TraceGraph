import React from 'react';
import { formatValue, isData } from '../format';
import { TimelineStore } from '../state/timelineStore';
import { useTimeline } from '../state/useTimeline';

export interface WatchPanelProps {
  store: TimelineStore;
}

export const WatchPanel: React.FC<WatchPanelProps> = ({ store }) => {
  const state = useTimeline(store);
  const currentFrame = store.getCurrentFrame();
  const pinnedVars = state.pinnedVariables || [];
  const currentLocals = currentFrame?.local_scope || {};
  const availableVars = Object.keys(currentLocals).filter(
    (k) => !pinnedVars.includes(k) && !k.startsWith('__') && isData(currentLocals[k])
  );

  const stats = store.getExecutionStatistics();

  return (
    <div className="watch-panel-card" data-testid="watch-panel">
      <div className="card-header">
        <div className="header-title-group">
          <span className="var-name">Variables &amp; Work Done</span>
          <span className="var-type">{pinnedVars.length} pinned</span>
        </div>
      </div>

      {/* Execution Step & Complexity Metrics */}
      <div className="metrics-summary-grid">
        <div className="metric-box">
          <span className="metric-label">Step Progress</span>
          <span className="metric-value">
            {stats.currentStep} / {stats.totalSteps}
          </span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Function Calls</span>
          <span className="metric-value">{stats.functionCallsCount}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Max Stack Depth</span>
          <span className="metric-value">{stats.maxCallStackDepth}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Reads / Writes</span>
          <span className="metric-value">
            {stats.reads} / {stats.writes}
          </span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Conditions Checked</span>
          <span className="metric-value">{stats.comparisons}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Busiest Line</span>
          <span className="metric-value">
            {stats.busiestLine ? `Line ${stats.busiestLine.line} (${stats.busiestLine.count}×)` : '–'}
          </span>
        </div>
      </div>

      {/* Pinned Variables Section */}
      <div className="pinned-variables-section">
        <div className="section-title">Pinned Variables:</div>
        {pinnedVars.length === 0 ? (
          <div className="empty-watch-notice">
            No pinned variables. Click &quot;+ pin&quot; below to track variable history across steps.
          </div>
        ) : (
          <div className="pinned-cards-grid">
            {pinnedVars.map((vName) => {
              const hist = store.getVariableHistory(vName);
              const hasNumericSparkline = Boolean(hist.sparklinePoints);

              return (
                <div
                  key={vName}
                  className={`pinned-var-card ${hist.hasChanged ? 'has-changed' : ''}`}
                  data-var-name={vName}
                >
                  <div className="pinned-card-top">
                    <div className="pinned-var-name-group">
                      <span className="pinned-name">{vName}</span>
                    </div>
                    <div className="pinned-card-actions">
                      {hist.hasChanged && (
                        <span className="value-changed-badge">
                          UPDATED
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn-unpin"
                        onClick={() => store.stepToNextChange(vName)}
                        title={`Go to the next step where ${vName} changes`}
                      >
                        Next change
                      </button>
                      <button
                        type="button"
                        className="btn-unpin"
                        aria-label={`Unpin ${vName}`}
                        onClick={() => store.togglePinVariable(vName)}
                        title="Unpin variable"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="pinned-val-display">
                    <span className="val-label">Value:</span>
                    <span className="val-current">
                      {formatValue(hist.currentValue)}
                    </span>
                    {hist.previousValue !== undefined && hist.hasChanged && (
                      <span className="val-previous">
                        (prev: {formatValue(hist.previousValue)})
                      </span>
                    )}
                  </div>

                  {hasNumericSparkline && (
                    <div className="sparkline-container" title="Variable value trend">
                      <svg
                        className="sparkline-svg"
                        viewBox="0 0 100 24"
                        preserveAspectRatio="none"
                      >
                        <polyline
                          points={hist.sparklinePoints!}
                          className="sparkline-line"
                        />
                      </svg>
                      <div className="sparkline-bounds">
                        <span className="bound-min">min: {hist.min}</span>
                        <span className="bound-max">max: {hist.max}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Pin Local Variables */}
      {availableVars.length > 0 && (
        <div className="quick-pin-bar">
          <span className="quick-pin-label">Quick Pin Scope:</span>
          <div className="quick-pin-buttons">
            {availableVars.map((vName) => (
              <button
                key={vName}
                type="button"
                className="btn-quick-pin"
                onClick={() => store.togglePinVariable(vName)}
                title={`Pin ${vName}`}
              >
                + {vName}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
