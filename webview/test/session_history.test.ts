import * as assert from 'assert';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionHistoryViewer } from '../src/components/SessionHistoryViewer';
import { SessionMetadata } from '../src/types';

describe('SessionHistoryViewer Component Unit Tests', () => {
  it('should render historical sessions list with files, steps, and status badges', () => {
    const sessions: SessionMetadata[] = [
      {
        sessionId: 'sess_1',
        timestamp: 1700000000000,
        targetFile: '/workspace/fibonacci.py',
        totalSteps: 42,
        durationMs: 120,
        status: 'completed',
      },
      {
        sessionId: 'sess_2',
        timestamp: 1699990000000,
        targetFile: '/workspace/buggy.py',
        totalSteps: 5,
        status: 'error',
        error: 'ZeroDivisionError',
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(SessionHistoryViewer, {
        sessions,
        currentSessionId: 'sess_1',
        onLoadSession: () => {},
        onDeleteSession: () => {},
      })
    );

    assert.ok(html.includes('class="session-history-card"'));
    assert.ok(html.includes('2 sessions'));

    // First session (active)
    assert.ok(html.includes('active-session'));
    assert.ok(html.includes('fibonacci.py'));
    assert.ok(html.includes('42 steps'));
    assert.ok(html.includes('120ms'));
    assert.ok(html.includes('class="session-status-badge status-completed">COMPLETED</span>'));
    assert.ok(html.includes('class="current-badge">CURRENT</span>'));

    // Second session (error)
    assert.ok(html.includes('buggy.py'));
    assert.ok(html.includes('5 steps'));
    assert.ok(html.includes('class="session-status-badge status-error">ERROR</span>'));

    // Action buttons
    assert.ok(html.includes('btn-load-session'));
    assert.ok(html.includes('btn-delete-session'));
  });

  it('should render empty notice when sessions list is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(SessionHistoryViewer, {
        sessions: [],
        onLoadSession: () => {},
      })
    );

    assert.ok(html.includes('0 sessions'));
    assert.ok(html.includes('&lt;no recorded sessions&gt;'));
  });

  it('should render refresh button when onRefreshSessions callback is provided', () => {
    const html = renderToStaticMarkup(
      React.createElement(SessionHistoryViewer, {
        sessions: [],
        onLoadSession: () => {},
        onRefreshSessions: () => {},
      })
    );

    assert.ok(html.includes('class="btn-refresh-sessions"'));
    assert.ok(html.includes('↻ Refresh'));
  });
});
