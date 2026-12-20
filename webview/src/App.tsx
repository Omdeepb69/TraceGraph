import React from 'react';
import { CodePanel } from './components/CodePanel';
import { HeaderBar } from './components/HeaderBar';
import { Narration } from './components/Narration';
import { SessionHistoryViewer } from './components/SessionHistoryViewer';
import { Stage } from './components/Stage';
import { TimelinePlayer } from './components/TimelinePlayer';
import { WatchPanel } from './components/WatchPanel';
import { Welcome } from './components/Welcome';
import { Host, HostStatus } from './host';
import { CallStackRenderer } from './renderers';
import { StageContext } from './renderers/stageContext';
import { buildCallTree } from './state/callTree';
import { questionFor } from './state/quiz';
import { surveyLinked } from './state/scene';
import { TimelineStore } from './state/timelineStore';
import { decodeTrace, onlyDefines } from './state/trace';
import { useTimeline } from './state/useTimeline';
import { ExampleProgram, SessionMetadata, Trace } from './types';

const TABS = [
  { id: 'code', label: 'Code' },
  { id: 'watch', label: 'Variables' },
  { id: 'recursion', label: 'Calls' },
  { id: 'output', label: 'Output' },
  { id: 'history', label: 'History' },
];
const MAX_ANIMATION_MS = 320;
const IDLE: HostStatus = { running: false, autoRun: false, problem: null };
const NO_TRACE: Trace = { frames: [], source: null, error: null, stdout: '' };

function usePrevious(value: number): number {
  const [pair, setPair] = React.useState({ current: value, previous: value });
  if (pair.current !== value) {
    setPair({ current: value, previous: pair.current });
    return pair.current;
  }
  return pair.previous;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName);
}

export const App: React.FC<{ host: Host }> = ({ host }) => {
  const [store] = React.useState(() => new TimelineStore());
  const { currentStep, frames, isPlaying, selectedView } = useTimeline(store);
  const previousStep = usePrevious(currentStep);

  const [trace, setTrace] = React.useState<Trace>(NO_TRACE);
  const [status, setStatus] = React.useState<HostStatus>(IDLE);
  const [sessions, setSessions] = React.useState<SessionMetadata[]>([]);
  const [sessionId, setSessionId] = React.useState<string>();
  const [examples, setExamples] = React.useState<ExampleProgram[]>([]);
  const [showWelcome, setShowWelcome] = React.useState(false);
  const [predicting, setPredicting] = React.useState(false);
  const [answers, setAnswers] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    const load = (payloads: any[], id?: string) => {
      const next = decodeTrace(payloads);
      setTrace(next);
      setAnswers({});
      setSessionId(id);
      setShowWelcome(false);
      store.loadTrace(next.frames);
    };
    const unsubscribe = host.onMessage((message) => {
      switch (message.command) {
        case 'TRACE_BATCH':
          return load(message.data);
        case 'SESSION_LOADED':
          return load(message.data.payloads, message.data.sessionId);
        case 'STATUS_UPDATE':
          return setStatus(message.data);
        case 'SESSION_LIST':
          return setSessions(message.data);
        case 'EXAMPLE_LIST':
          return setExamples(message.data);
        case 'PLAYER_COMMAND':
          return message.data.action === 'stepForward' ? store.stepForward() : store.stepBack();
      }
    });
    host.send({ command: 'READY' });
    return unsubscribe;
  }, [host, store]);

  const frame = store.getCurrentFrame();
  const question = React.useMemo(() => (predicting ? questionFor(frame) : null), [predicting, frame]);
  const isPending = question !== null && answers[currentStep] === undefined;
  const callTree = React.useMemo(() => buildCallTree(trace.frames), [trace]);
  const overview = React.useMemo(() => surveyLinked(trace.frames), [trace]);

  const answer = (option: string) => setAnswers((given) => ({ ...given, [currentStep]: option }));
  const score = React.useMemo(() => {
    const given = Object.entries(answers);
    const right = given.filter(([step, option]) => questionFor(trace.frames[Number(step) - 1])?.answer === option);
    return { right: right.length, asked: given.length };
  }, [answers, trace]);

  React.useEffect(() => {
    if (frame) {
      host.send({
        command: 'STEP_TO',
        data: { step: currentStep, line: frame.line_number, file: frame.file_name },
      });
    }
  }, [host, frame, currentStep]);

  React.useEffect(() => {
    if (!isPlaying || isPending) return;
    const timer = setTimeout(() => store.stepForward(), store.computeStepDelayMs());
    return () => clearTimeout(timer);
  }, [store, isPlaying, isPending, currentStep]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const option = isPending ? question?.options[Number(event.key) - 1] : undefined;
      if (option !== undefined) return answer(option);
      const onButton = event.target instanceof HTMLButtonElement;
      const actions: Record<string, () => void> = {
        ArrowRight: () => store.stepForward(),
        ArrowLeft: () => store.stepBack(),
        Home: () => store.jumpToStart(),
        End: () => store.jumpToEnd(),
      };
      if (!onButton) actions[' '] = () => store.togglePlay();
      const action = actions[event.key];
      if (action) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const stageSettings = React.useMemo(
    () => ({
      animate: Math.abs(currentStep - previousStep) === 1,
      durationMs: Math.min(MAX_ANIMATION_MS, store.computeStepDelayMs() * 0.6),
      reads: frame?.insight?.reads ?? [],
      writes: frame?.insight?.writes ?? [],
    }),
    [store, currentStep, previousStep, frame]
  );

  const problem = status.problem ?? (trace.frames.length === 0 ? trace.error : null);
  const errorStep = trace.frames.findIndex((f) => f.event_type === 'exception') + 1;
  const isWelcome = showWelcome || frame === null;

  return (
    <div className="tracegraph-app">
      <HeaderBar
        fileName={frame?.file_name ?? null}
        isRunning={status.running}
        autoRun={status.autoRun}
        predicting={predicting}
        score={score}
        onRun={() => host.send({ command: 'RUN_REQUEST' })}
        onToggleAutoRun={(enabled) => host.send({ command: 'TOGGLE_AUTO_RUN', data: { enabled } })}
        onTogglePredict={setPredicting}
        onShowExamples={() => setShowWelcome((shown) => !shown)}
      />

      {problem && (
        <div className="banner is-error" role="alert">
          {problem}
        </div>
      )}
      {!isWelcome && trace.error && (
        <div className="banner is-error">
          <span>{trace.error}</span>
          {errorStep > 0 && errorStep !== currentStep && (
            <button type="button" className="button" onClick={() => store.stepTo(errorStep)}>
              Go to the error
            </button>
          )}
        </div>
      )}
      {!isWelcome && onlyDefines(trace.frames) && (
        <div className="banner">
          This file defines things but never uses them. Add a call at the bottom, such as{' '}
          <code>print(my_function([3, 1, 2]))</code>, then run it again.
        </div>
      )}

      {isWelcome ? (
        <main className="workspace is-welcome">
          <Welcome
            examples={examples}
            onOpenExample={(id) => host.send({ command: 'OPEN_EXAMPLE', data: { id } })}
          />
        </main>
      ) : (
        <main className="workspace">
          <div className="stage-column">
            <Narration frame={frame} question={question} given={answers[currentStep]} onAnswer={answer} />
            <StageContext.Provider value={stageSettings}>
              <Stage
                frame={frame}
                previous={frames?.[currentStep - 2] ?? null}
                step={currentStep}
                overview={overview}
                callTree={callTree}
                onSelectStep={(step) => store.stepTo(step)}
              />
            </StageContext.Provider>
          </div>
          <aside className="side-panel">
            <nav className="tabs" aria-label="Details">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  className="tab"
                  aria-pressed={selectedView === id}
                  onClick={() => {
                    if (id === 'history') host.send({ command: 'LIST_SESSIONS' });
                    store.setSelectedView(id);
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="side-content">
              {selectedView === 'code' &&
                (trace.source !== null ? (
                  <CodePanel
                    source={trace.source}
                    frames={trace.frames}
                    step={currentStep}
                    onSelectLine={(line) => store.stepToLine(line)}
                  />
                ) : (
                  <p className="panel-hint">This recording was made before source code was saved with it.</p>
                ))}
              {selectedView === 'watch' && <WatchPanel store={store} />}
              {selectedView === 'recursion' && <CallStackRenderer frame={frame} />}
              {selectedView === 'output' &&
                (frame.stdout ? (
                  <pre className="program-output">{frame.stdout}</pre>
                ) : (
                  <p className="panel-hint">Nothing has been printed yet.</p>
                ))}
              {selectedView === 'history' && (
                <SessionHistoryViewer
                  sessions={sessions}
                  currentSessionId={sessionId}
                  onLoadSession={(id) => host.send({ command: 'LOAD_SESSION', data: { sessionId: id } })}
                  onDeleteSession={(id) => host.send({ command: 'DELETE_SESSION', data: { sessionId: id } })}
                />
              )}
            </div>
          </aside>
        </main>
      )}

      {!isWelcome && <TimelinePlayer store={store} />}
    </div>
  );
};
