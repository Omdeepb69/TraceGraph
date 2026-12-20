import * as assert from 'assert';
import { describe, it } from 'node:test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { checkOutExample, listExamples } from '../resources';
import { ProcessManager } from '../runner/process_manager';
import { SessionManager } from '../session/session_manager';
import { ControllerDependencies, TraceController } from '../trace_controller';
import { HostMessagePayload, ProcessResult, WebviewMessagePayload } from '../types';

const REPOSITORY = path.resolve(__dirname, '../../..');

function result(overrides: Partial<ProcessResult> = {}): ProcessResult {
  const payloads = [{ type: 'header' }, { type: 'snapshot', step: 1 }] as any[];
  return { payloads, totalSteps: 1, stdout: '', exitCode: 0, ...overrides };
}

function setUp(overrides: Partial<ControllerDependencies> = {}) {
  const sent: HostMessagePayload[] = [];
  const saved: any[] = [];
  const errors: string[] = [];
  const highlights: Array<[string, number]> = [];
  let receive: (message: WebviewMessagePayload) => void = () => undefined;
  let autoRun = false;
  const deps: ControllerDependencies = {
    panel: {
      createOrShowPanel: () => undefined,
      postMessage: (message) => void sent.push(message),
      onDidReceiveMessage: (handler) => void (receive = handler),
    },
    runner: { execute: async () => result(), stop: () => undefined },
    sessions: {
      saveSession: async (data) => (saved.push(data), data.metadata.sessionId),
      loadSession: async () => ({ metadata: {} as any, payloads: [], stdout: '' }),
      listSessions: async () => [],
      deleteSession: async () => true,
    },
    editor: {
      currentFile: () => ({ path: '/work/a.py', text: 'x = 1' }),
      highlight: (file, line) => void highlights.push([file, line]),
      openExample: async (id) => ({ path: `/examples/${id}.py`, text: 'y = 2' }),
      reportError: (message) => void errors.push(message),
    },
    autoRun: { setAutoRun: (on) => void (autoRun = on), isAutoRunEnabled: () => autoRun },
    examples: async () => [],
    runOptions: () => ({}),
    now: () => 1000,
    ...overrides,
  };
  const controller = new TraceController(deps);
  const commands = () => sent.map((m) => m.command);
  return { controller, sent, saved, errors, highlights, commands, receive: (m: WebviewMessagePayload) => receive(m) };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('TraceController', () => {
  it('shows a finished run and saves it to history', async () => {
    const { controller, commands, saved } = setUp();
    await controller.run();

    assert.ok(commands().includes('TRACE_BATCH'));
    assert.strictEqual(saved[0].metadata.targetFile, '/work/a.py');
    assert.strictEqual(saved[0].metadata.status, 'completed');
  });

  it('does not save automatic runs', async () => {
    const { controller, commands, saved } = setUp();
    await controller.run({ automatic: true });

    assert.ok(commands().includes('TRACE_BATCH'));
    assert.strictEqual(saved.length, 0);
  });

  it('keeps the last recording when a run produces nothing', async () => {
    const { controller, sent, commands } = setUp({
      runner: {
        execute: async () => result({ payloads: [{ type: 'header' }] as any[], error: 'SyntaxError: bad' }),
        stop: () => undefined,
      },
    });
    await controller.run();

    assert.ok(!commands().includes('TRACE_BATCH'));
    assert.strictEqual(sent[sent.length - 1].data.problem, 'SyntaxError: bad');
  });

  it('ignores a run that a newer one has replaced', async () => {
    const finish: Array<(r: ProcessResult) => void> = [];
    const { controller, sent } = setUp({
      runner: { execute: () => new Promise((resolve) => finish.push(resolve)), stop: () => undefined },
    });
    const first = controller.run();
    const second = controller.run();
    finish[1](result({ totalSteps: 2 }));
    finish[0](result({ totalSteps: 1 }));
    await Promise.all([first, second]);

    assert.strictEqual(sent.filter((m) => m.command === 'TRACE_BATCH').length, 1);
  });

  it('follows the webview: highlights steps, opens examples, toggles auto run', async () => {
    const { receive, highlights, commands, sent } = setUp();
    receive({ command: 'STEP_TO', data: { step: 4, line: 7, file: '/work/a.py' } });
    receive({ command: 'TOGGLE_AUTO_RUN', data: { enabled: true } });
    assert.deepStrictEqual(highlights, [['/work/a.py', 7]]);
    assert.strictEqual(sent[sent.length - 1].data.autoRun, true);

    receive({ command: 'OPEN_EXAMPLE', data: { id: 'knapsack' } });
    await settled();
    assert.ok(commands().includes('TRACE_BATCH'));
  });

  it('reports failures instead of swallowing them', async () => {
    const { receive, errors } = setUp({
      sessions: {
        saveSession: async () => '',
        loadSession: async () => Promise.reject(new Error('Session not found: 9')),
        listSessions: async () => [],
        deleteSession: async () => false,
      },
    });
    receive({ command: 'LOAD_SESSION', data: { sessionId: '9' } });
    await settled();
    assert.deepStrictEqual(errors, ['Session not found: 9']);
  });
});

describe('Running real programs', () => {
  it('traces unsaved code from any folder, even beside files named like standard modules', async () => {
    const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'tg_run_'));
    try {
      for (const name of ['queue.py', 'heapq.py', 'random.py', 'json.py']) {
        await fs.promises.writeFile(path.join(folder, name), 'raise RuntimeError("shadowed")\n');
      }
      await fs.promises.writeFile(path.join(folder, 'main.py'), '');
      await fs.promises.writeFile(path.join(folder, 'helper.py'), 'VALUE = 41\n');
      const outcome = await new ProcessManager().execute({
        targetFilePath: path.join(folder, 'main.py'),
        source: 'import heapq\nfrom helper import VALUE\nprint(VALUE + len(open("helper.py").readlines()))\n',
        engineRoot: REPOSITORY,
      });
      assert.strictEqual(outcome.error, undefined);
      assert.strictEqual(outcome.stdout, '42\n');
    } finally {
      await fs.promises.rm(folder, { recursive: true, force: true });
    }
  });

  it('keeps track of a new run after the one it replaced closes', async () => {
    const manager = new ProcessManager();
    const options = { targetFilePath: path.join(REPOSITORY, 'examples/fibonacci.py'), cwd: REPOSITORY };
    const replaced = manager.execute(options);
    const current = manager.execute(options);
    await replaced;
    assert.strictEqual(manager.isRunning(), true);
    assert.strictEqual((await current).exitCode, 0);
    assert.strictEqual(manager.isRunning(), false);
  });
});

describe('Examples and session ids', () => {
  it('describes every example and preserves edits to a checked-out copy', async () => {
    const source = path.join(REPOSITORY, 'examples');
    const examples = await listExamples(source);
    assert.ok(examples.length >= 12);
    assert.ok(examples.every((e) => e.title && e.summary));

    const target = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'tg_examples_'));
    try {
      const file = await checkOutExample(source, 'knapsack', target);
      await fs.promises.writeFile(file, '# mine');
      assert.strictEqual(await checkOutExample(source, 'knapsack', target), file);
      assert.strictEqual(await fs.promises.readFile(file, 'utf-8'), '# mine');
      await assert.rejects(checkOutExample(source, '../secrets', target), /Unknown example/);
    } finally {
      await fs.promises.rm(target, { recursive: true, force: true });
    }
  });

  it('refuses session ids that point outside the sessions folder', async () => {
    const sessions = new SessionManager(path.join(os.tmpdir(), 'tg_sessions_guard'));
    await assert.rejects(sessions.deleteSession('../other'), /Invalid session id/);
  });
});
