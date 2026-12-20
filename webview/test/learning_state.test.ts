import * as assert from 'assert';
import { describe, it } from 'node:test';
import { buildCallTree, mostRepeatedCall } from '../src/state/callTree';
import { trackSequence } from '../src/state/identity';
import { layoutGraph } from '../src/state/layout';
import { questionFor } from '../src/state/quiz';
import { linkedListScene, surveyLinked } from '../src/state/scene';
import { TimelineStore } from '../src/state/timelineStore';
import { decodeTrace } from '../src/state/trace';
import { FrameState, StepInsight } from '../src/types';

function insight(kind: StepInsight['kind'], extra: Partial<StepInsight> = {}): StepInsight {
  return { kind, text: '', source: '', reads: [], writes: [], ...extra };
}

function frame(extra: Partial<FrameState> = {}): FrameState {
  return {
    step_index: 1,
    event_type: 'line',
    file_name: 'a.py',
    line_number: 1,
    function_name: 'f',
    local_scope: {},
    call_stack: [],
    heap_graph: {},
    stdout: '',
    ...extra,
  };
}

describe('decodeTrace', () => {
  it('rebuilds every frame without changing earlier ones', () => {
    const trace = decodeTrace([
      { type: 'header', source: 'x = 1', error: null, stdout: '' },
      { type: 'snapshot', data: frame({ local_scope: { x: 1, y: 2 } }) },
      {
        type: 'delta',
        data: { line_number: 2, scope_modified: { x: 5 }, scope_deleted: ['y'], heap_modified: {}, heap_deleted: [] },
      },
    ]);
    assert.deepStrictEqual(trace.frames.map((f) => f.local_scope), [{ x: 1, y: 2 }, { x: 5 }]);
    assert.strictEqual(trace.frames[1].line_number, 2);
    assert.strictEqual(trace.source, 'x = 1');
  });

  it('rejects a stream that starts with a change', () => {
    assert.throws(() => decodeTrace([{ type: 'delta', data: {} }]), /damaged/);
  });
});

describe('trackSequence', () => {
  const start = trackSequence(null, [5, 2, 9]);

  it('lets swapped elements keep their identity', () => {
    assert.deepStrictEqual(trackSequence(start, [2, 5, 9]).keys, [1, 0, 2]);
  });

  it('treats an overwrite as the same cell', () => {
    assert.deepStrictEqual(trackSequence(start, [5, 7, 9]).keys, [0, 1, 2]);
  });

  it('follows a queue whose front is removed and back is extended', () => {
    const shorter = trackSequence(start, [2, 9]);
    assert.deepStrictEqual(shorter.keys, [1, 2]);
    assert.deepStrictEqual(trackSequence(shorter, [2, 9, 4]).keys, [1, 2, 3]);
  });

  it('handles duplicates without reusing a key', () => {
    const keys = trackSequence(trackSequence(null, [1, 1, 2]), [2, 1, 1]).keys;
    assert.strictEqual(new Set(keys).size, 3);
  });
});

describe('call tree', () => {
  const call = (label: string) =>
    frame({ event_type: 'call', function_name: 'fib', insight: insight('call', { label }) });
  const back = (result: string) =>
    frame({ event_type: 'return', function_name: 'fib', insight: insight('return', { result }) });
  const frames = [
    frame({ event_type: 'call', insight: insight('start') }),
    call('fib(3)'), call('fib(1)'), back('1'), call('fib(1)'), back('1'), back('2'),
    frame({ event_type: 'return', insight: insight('finish') }),
  ];

  it('nests calls and records when each answer is known', () => {
    const tree = buildCallTree(frames);
    assert.strictEqual(tree.isRecursive, true);
    assert.deepStrictEqual(tree.nodes.map((n) => [n.label, n.parent, n.returnStep, n.result]), [
      ['fib(3)', null, 7, '2'],
      ['fib(1)', 0, 4, '1'],
      ['fib(1)', 0, 6, '1'],
    ]);
  });

  it('reports repeated work only once it has happened', () => {
    const tree = buildCallTree(frames);
    assert.strictEqual(mostRepeatedCall(tree, 5), null);
    assert.deepStrictEqual(mostRepeatedCall(tree, 6), { label: 'fib(1)', count: 2 });
  });
});

describe('questionFor', () => {
  it('asks about a branch without giving the values away', () => {
    const question = questionFor(
      frame({ insight: insight('condition', { source: 'if a > b', substituted: '5 > 2', outcome: true }) })
    );
    assert.deepStrictEqual(question, {
      prompt: 'Is `a > b` true right now?',
      options: ['Yes', 'No'],
      answer: 'Yes',
    });
  });

  it('offers four distinct numbers including the right one', () => {
    const question = questionFor(
      frame({
        insight: insight('assign', { source: 'dp[i][c] = max(a, b + 4)', substituted: 'max(4, 1 + 4)', result: '5' }),
      })
    );
    assert.strictEqual(question?.prompt, 'What will `dp[i][c]` be after this line?');
    assert.strictEqual(new Set(question?.options).size, 4);
    assert.ok(question?.options.includes('5'));
  });

  it('does not quiz on constants', () => {
    assert.strictEqual(
      questionFor(frame({ insight: insight('assign', { source: 'i = 0', substituted: null, result: '0' }) })),
      null
    );
  });
});

describe('linkedListScene', () => {
  const node = (node_id: string, next_id?: string) => ({ node_id, val: node_id, next_id, is_orphan: false });
  const list = (var_name: string, nodes: ReturnType<typeof node>[]) => ({
    var_name, kind: 'linked_list' as const, raw_type: 'Node', head_id: nodes[0].node_id, nodes, orphan_nodes: [],
  });

  it('keeps node positions while a list is reversed', () => {
    const before = frame({ visual_models: { curr: list('curr', [node('a', 'b'), node('b')]) } });
    const after = frame({
      visual_models: { prev: list('prev', [node('b', 'a'), node('a')]) },
      local_scope: { curr: null },
    });
    const scene = linkedListScene(after, surveyLinked([before, after]))!;
    assert.deepStrictEqual(scene.nodes.map((n) => n.node_id), ['a', 'b']);
    assert.deepStrictEqual(scene.pointers, [{ name: 'prev', nodeId: 'b' }]);
    assert.deepStrictEqual(scene.emptyPointers, ['curr']);
  });
});

describe('surveyLinked', () => {
  it('orders a list built back to front as it stood before being reversed', () => {
    const node = (node_id: string, next_id?: string) => ({ node_id, val: node_id, next_id, is_orphan: false });
    const step = (...nodes: ReturnType<typeof node>[]) =>
      frame({
        visual_models: {
          head: { var_name: 'head', kind: 'linked_list', raw_type: 'Node', head_id: nodes[0].node_id, nodes, orphan_nodes: [] },
        },
      });
    const { listOrder } = surveyLinked([
      step(node('b')),
      step(node('a', 'b'), node('b')),
      step(node('b', 'a'), node('a')),
    ]);
    assert.deepStrictEqual([...listOrder.keys()], ['a', 'b']);
  });
});

describe('TimelineStore navigation', () => {
  const frames = [
    frame({ insight: insight('start') }),
    frame({ insight: insight('define') }),
    frame({ line_number: 4, local_scope: { best: 1 }, insight: insight('assign') }),
    frame({ line_number: 5, local_scope: { best: 1 }, insight: insight('condition') }),
    frame({ line_number: 4, local_scope: { best: 8 }, insight: insight('assign') }),
  ];

  it('starts after the definitions and jumps by line and by change', () => {
    const store = new TimelineStore();
    store.loadTrace(frames);
    assert.strictEqual(store.getState().currentStep, 3);
    store.stepToNextChange('best');
    assert.strictEqual(store.getState().currentStep, 5);
    store.stepToLine(4);
    assert.strictEqual(store.getState().currentStep, 3);
  });

  it('gives subscribers a new state object for every change', () => {
    const store = new TimelineStore();
    const before = store.getState();
    store.loadTrace(frames);
    assert.notStrictEqual(store.getState(), before);
  });
});

describe('layoutGraph', () => {
  it('places nodes by distance from the start', () => {
    const at = layoutGraph(['A', 'B', 'C'], [{ source: 'A', target: 'B' }, { source: 'B', target: 'C' }]);
    assert.deepStrictEqual(['A', 'B', 'C'].map((id) => at.get(id)!.x), [0, 1, 2]);
  });
});
