import React, { useState } from 'react';
import { formatValue, isData } from '../format';
import { FrameState } from '../types';

export interface StackFrameItem {
  frame_id: number | string;
  function_name: string;
  file_name?: string;
  line_number: number;
  local_scope?: Record<string, any>;
  return_value?: any;
}

export interface CallStackRendererProps {
  callStack?: StackFrameItem[];
  activeFrameId?: number | string;
  currentFunction?: string;
  currentLine?: number;
  currentEvent?: string;
  returnValue?: any;
  exceptionInfo?: string[];
  frame?: FrameState;
}

export const CallStackRenderer: React.FC<CallStackRendererProps> = ({
  callStack: propStack,
  activeFrameId: propActiveId,
  currentFunction: propFn,
  currentLine: propLine,
  currentEvent: propEvent,
  returnValue: propReturnVal,
  exceptionInfo: propException,
  frame,
}) => {
  // Derive props from frame if provided
  const rawStack = propStack || (frame?.call_stack as StackFrameItem[]) || [];
  const currentFn = propFn || frame?.function_name || '';
  const currentLine = propLine !== undefined ? propLine : frame?.line_number;
  const currentEvent = propEvent || frame?.event_type || 'line';
  const effectiveReturnVal = propReturnVal !== undefined ? propReturnVal : frame?.return_value;
  const effectiveException = propException || frame?.exception_info;

  // Build normalized stack
  const stack: StackFrameItem[] = rawStack.map((item, idx) => ({
    frame_id: item.frame_id !== undefined ? item.frame_id : `frame_${idx}`,
    function_name: item.function_name || (idx === rawStack.length - 1 ? currentFn : 'unknown'),
    file_name: item.file_name || frame?.file_name || 'script.py',
    line_number: item.line_number !== undefined ? item.line_number : (idx === rawStack.length - 1 ? (currentLine || 1) : 1),
    local_scope: item.local_scope || (idx === rawStack.length - 1 ? frame?.local_scope : {}),
    return_value: idx === rawStack.length - 1 ? effectiveReturnVal : item.return_value,
  }));

  const activeId =
    propActiveId !== undefined
      ? propActiveId
      : stack.length > 0
      ? stack[stack.length - 1].frame_id
      : undefined;

  // Track expanded state of each frame (default to all expanded)
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  const toggleFrameCollapse = (fId: string | number) => {
    const key = String(fId);
    setCollapsedMap((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const frameCount = stack.length;

  if (frameCount === 0) {
    return (
      <div className="callstack-renderer-card" data-testid="callstack-renderer">
        <div className="card-header">
          <span className="var-name">Recursion Call Stack</span>
          <span className="var-type">Call Stack [0 frames]</span>
        </div>
        <div className="empty-notice">&lt;empty call stack&gt;</div>
      </div>
    );
  }

  // Display stack reversed so active (leaf/top) frame is rendered at the top
  const displayStack = stack.slice().reverse();

  return (
    <div className="callstack-renderer-card" data-testid="callstack-renderer">
      <div className="card-header">
        <div className="header-title-group">
          <span className="var-name">Recursion Call Stack</span>
          {currentEvent && (
            <span className={`event-badge event-${currentEvent}`}>
              {currentEvent.toUpperCase()}
            </span>
          )}
        </div>
        <span className="var-type">
          Call Stack [{frameCount} frame{frameCount === 1 ? '' : 's'}]
        </span>
      </div>

      {effectiveException && (
        <div className="exception-alert-banner">
          <span className="alert-icon">⚠</span>
          <span className="exception-text">
            {effectiveException.join(': ')}
          </span>
        </div>
      )}

      <div className="callstack-frames-list">
        {displayStack.map((fItem, revIdx) => {
          const depth = frameCount - 1 - revIdx;
          const isActive = fItem.frame_id === activeId;
          const isCollapsed = Boolean(collapsedMap[String(fItem.frame_id)]);
          const locals = fItem.local_scope || {};
          const localKeys = Object.keys(locals).filter((k) => isData(locals[k]));
          const isReturning = isActive && currentEvent === 'return';

          const frameClasses = [
            'callstack-frame',
            isActive && 'active-frame',
            isReturning && 'returning-frame',
            isCollapsed ? 'is-collapsed' : 'is-expanded',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={String(fItem.frame_id)}
              className={frameClasses}
              data-frame-id={fItem.frame_id}
              data-depth={depth}
            >
              <div
                className="frame-summary-header"
                onClick={() => toggleFrameCollapse(fItem.frame_id)}
              >
                <div className="frame-meta-left">
                  <button
                    type="button"
                    className="frame-toggle-btn"
                    title={isCollapsed ? 'Expand Frame' : 'Collapse Frame'}
                  >
                    {isCollapsed ? '▶' : '▼'}
                  </button>
                  <span className="frame-depth-badge">#{depth}</span>
                  <span className="frame-function-name">
                    {fItem.function_name}
                  </span>
                  <span className="frame-line-tag">
                    line {fItem.line_number}
                  </span>
                </div>

                <div className="frame-meta-right">
                  {isActive && <span className="active-indicator-badge">ACTIVE</span>}
                  {isReturning && (
                    <div className="return-flow-animation">
                      <span className="return-arrow">➔</span>
                      <span className="return-value-annotation">
                        return {formatValue(effectiveReturnVal)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {!isCollapsed && (
                <div className="frame-details-body">
                  <div className="locals-section-header">
                    <span className="locals-label">Parameters &amp; Locals:</span>
                    <span className="locals-count">({localKeys.length})</span>
                  </div>

                  {localKeys.length === 0 ? (
                    <div className="empty-locals-notice">No local variables</div>
                  ) : (
                    <div className="locals-keyval-grid">
                      {localKeys.map((k) => (
                        <div key={k} className="local-var-row" data-param-name={k}>
                          <span className="local-key">{k}</span>
                          <span className="local-eq">=</span>
                          <span className="local-val">
                            {formatValue(locals[k])}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
