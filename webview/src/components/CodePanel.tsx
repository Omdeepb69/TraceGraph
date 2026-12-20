import React from 'react';
import { FrameState } from '../types';

interface CodePanelProps {
  source: string;
  frames: FrameState[];
  step: number;
  onSelectLine: (line: number) => void;
}

/** `scrollIntoView` would also scroll the page, dragging a narrow panel away from the drawing. */
function revealWithin(box: Element, item: Element): void {
  const outer = box.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  if (inner.top < outer.top) box.scrollTop += inner.top - outer.top;
  else if (inner.bottom > outer.bottom) box.scrollTop += inner.bottom - outer.bottom;
}

/** The recorded source, shaded by how often each line has run so far. */
export const CodePanel: React.FC<CodePanelProps> = ({ source, frames, step, onSelectLine }) => {
  const active = React.useRef<HTMLLIElement>(null);
  const currentLine = frames[step - 1]?.line_number;
  React.useEffect(() => {
    const box = active.current?.closest('.side-content');
    if (box && active.current) revealWithin(box, active.current);
  }, [currentLine]);

  const runs = new Map<number, number>();
  const everRuns = new Set<number>();
  frames.forEach((frame, index) => {
    if (frame.event_type !== 'line') return;
    everRuns.add(frame.line_number);
    if (index < step) runs.set(frame.line_number, (runs.get(frame.line_number) ?? 0) + 1);
  });
  const most = Math.max(1, ...runs.values());

  return (
    <div className="code-panel">
      <p className="panel-hint">Stronger shading means a line has run more often. Select a line to jump to its next run.</p>
      <ol className="code-lines">
        {source.split('\n').map((text, index) => {
          const line = index + 1;
          const count = runs.get(line) ?? 0;
          const heat = { '--heat': count / most } as React.CSSProperties;
          return (
            <li
              key={line}
              ref={line === currentLine ? active : undefined}
              className={line === currentLine ? 'code-line is-current' : 'code-line'}
              style={heat}
            >
              <button
                type="button"
                disabled={!everRuns.has(line)}
                onClick={() => onSelectLine(line)}
                aria-current={line === currentLine || undefined}
              >
                <span className="code-number">{line}</span>
                <span className="code-text">{text || ' '}</span>
                <span className="code-count" aria-label={count > 0 ? `ran ${count} times` : undefined}>
                  {count > 0 ? `${count}×` : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
