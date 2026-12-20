import React from 'react';
import { fileName } from '../format';
import { SessionMetadata } from '../types';

export interface SessionHistoryViewerProps {
  sessions: SessionMetadata[];
  currentSessionId?: string;
  onLoadSession: (sessionId: string) => void;
  onDeleteSession?: (sessionId: string) => void;
  onRefreshSessions?: () => void;
}

export const SessionHistoryViewer: React.FC<SessionHistoryViewerProps> = ({
  sessions = [],
  currentSessionId,
  onLoadSession,
  onDeleteSession,
  onRefreshSessions,
}) => {
  const count = sessions.length;

  const formatDate = (timestamp: number) => {
    try {
      const d = new Date(timestamp);
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return String(timestamp);
    }
  };

  return (
    <div className="session-history-card" data-testid="session-history-viewer">
      <div className="card-header">
        <div className="header-title-group">
          <span className="var-name">Session History</span>
          <span className="var-type">{count} session{count === 1 ? '' : 's'}</span>
        </div>
        {onRefreshSessions && (
          <button
            type="button"
            className="btn-refresh-sessions"
            onClick={onRefreshSessions}
            title="Refresh historical sessions list"
          >
            ↻ Refresh
          </button>
        )}
      </div>

      {count === 0 ? (
        <div className="empty-notice">&lt;no recorded sessions&gt;</div>
      ) : (
        <div className="sessions-list">
          {sessions.map((sess) => {
            const isCurrent = sess.sessionId === currentSessionId;
            const statusClass = `status-${sess.status || 'completed'}`;

            return (
              <div
                key={sess.sessionId}
                className={`session-item-row ${isCurrent ? 'active-session' : ''}`}
                data-session-id={sess.sessionId}
              >
                <div className="session-info-main">
                  <div className="session-top-line">
                    <span className="session-file" title={sess.targetFile}>
                      {fileName(sess.targetFile || 'script.py')}
                    </span>
                    <span className={`session-status-badge ${statusClass}`}>
                      {sess.status?.toUpperCase() || 'COMPLETED'}
                    </span>
                    {isCurrent && <span className="current-badge">CURRENT</span>}
                  </div>
                  <div className="session-sub-line">
                    <span className="session-time">{formatDate(sess.timestamp)}</span>
                    <span className="session-dot">•</span>
                    <span className="session-steps">{sess.totalSteps} steps</span>
                    {sess.durationMs !== undefined && (
                      <>
                        <span className="session-dot">•</span>
                        <span className="session-duration">{sess.durationMs}ms</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="session-actions">
                  <button
                    type="button"
                    className="btn-action btn-load-session"
                    onClick={() => onLoadSession(sess.sessionId)}
                    title="Load and replay this execution trace"
                  >
                    Load &amp; Replay
                  </button>
                  {onDeleteSession && (
                    <button
                      type="button"
                      className="btn-action btn-delete-session"
                      onClick={() => onDeleteSession(sess.sessionId)}
                      title="Delete this saved session"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
