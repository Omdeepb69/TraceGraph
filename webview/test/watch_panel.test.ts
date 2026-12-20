import * as assert from 'assert';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WatchPanel } from '../src/components/WatchPanel';
import { TimelineStore, computeSparklinePoints } from '../src/state/timelineStore';
import { FrameState } from '../src/types';

describe('WatchPanel & Complexity Profiler Unit Tests', () => {
  describe('computeSparklinePoints', () => {
    it('should compute valid SVG points for empty and single values', () => {
      assert.strictEqual(computeSparklinePoints([]), '');
      assert.strictEqual(computeSparklinePoints([42]), '0,12 100,12');
    });

    it('should normalize numeric values across bounds into valid SVG polyline points', () => {
      // Min 10 -> y=22, Max 30 -> y=2, Mid 20 -> y=12
      const points = computeSparklinePoints([10, 20, 30], 100, 24);
      assert.strictEqual(points, '0,22 50,12 100,2');
    });
  });

  describe('TimelineStore Variable History & Metrics', () => {
    it('should track variable value changes across execution steps', () => {
      const mockFrames: FrameState[] = [
        {
          step_index: 1,
          event_type: 'call',
          file_name: 'test.py',
          line_number: 1,
          function_name: 'run',
          local_scope: { counter: 1, text: 'start' },
          call_stack: [{ function_name: 'run' }],
          heap_graph: {},
          stdout: '',
        },
        {
          step_index: 2,
          event_type: 'line',
          file_name: 'test.py',
          line_number: 2,
          function_name: 'run',
          local_scope: { counter: 5, text: 'middle' },
          call_stack: [{ function_name: 'run' }, { function_name: 'sub' }],
          heap_graph: {},
          stdout: '',
        },
      ];

      const store = new TimelineStore();
      store.setFrames(mockFrames);

      // At step 1
      store.stepTo(1);
      const histStep1 = store.getVariableHistory('counter');
      assert.strictEqual(histStep1.currentValue, 1);
      assert.strictEqual(histStep1.hasChanged, false);

      // At step 2 (value changed from 1 to 5)
      store.stepTo(2);
      const histStep2 = store.getVariableHistory('counter');
      assert.strictEqual(histStep2.currentValue, 5);
      assert.strictEqual(histStep2.previousValue, 1);
      assert.strictEqual(histStep2.hasChanged, true);
      assert.strictEqual(histStep2.min, 1);
      assert.strictEqual(histStep2.max, 5);
      assert.ok(histStep2.sparklinePoints);
    });

    it('should aggregate execution metrics up to the current step', () => {
      const mockFrames: FrameState[] = [
        {
          step_index: 1,
          event_type: 'call',
          file_name: 'test.py',
          line_number: 1,
          function_name: 'main',
          local_scope: { a: 1 },
          call_stack: [{ function_name: 'main' }],
          heap_graph: {},
          stdout: '',
        },
        {
          step_index: 2,
          event_type: 'call',
          file_name: 'test.py',
          line_number: 5,
          function_name: 'helper',
          local_scope: { b: 2 },
          call_stack: [{ function_name: 'main' }, { function_name: 'helper' }],
          heap_graph: {},
          stdout: '',
        },
      ];

      const store = new TimelineStore();
      store.setFrames(mockFrames);

      store.stepTo(2);
      const stats = store.getExecutionStatistics();
      assert.strictEqual(stats.totalSteps, 2);
      assert.strictEqual(stats.functionCallsCount, 2);
      assert.strictEqual(stats.maxCallStackDepth, 2);
      assert.strictEqual(stats.uniqueVariablesCount, 2);
      assert.strictEqual(stats.comparisons, 0);
      assert.strictEqual(stats.busiestLine, undefined);
    });
  });

  describe('WatchPanel Component Rendering', () => {
    it('should render pinned variable card with value, sparkline, and change highlights', () => {
      const mockFrames: FrameState[] = [
        {
          step_index: 1,
          event_type: 'call',
          file_name: 'algo.py',
          line_number: 1,
          function_name: 'bubble_sort',
          local_scope: { i: 0, swaps: 0, n: 10 },
          call_stack: [{ function_name: 'bubble_sort' }],
          heap_graph: {},
          stdout: '',
        },
        {
          step_index: 2,
          event_type: 'line',
          file_name: 'algo.py',
          line_number: 2,
          function_name: 'bubble_sort',
          local_scope: { i: 1, swaps: 3, n: 10 },
          call_stack: [{ function_name: 'bubble_sort' }],
          heap_graph: {},
          stdout: '',
        },
      ];

      const store = new TimelineStore();
      store.setFrames(mockFrames);
      store.stepTo(2);
      store.togglePinVariable('swaps');

      const html = renderToStaticMarkup(React.createElement(WatchPanel, { store }));

      assert.ok(html.includes('class="watch-panel-card"'));
      assert.ok(html.includes('Variables &amp; Work Done'));
      assert.ok(html.includes('1 pinned'));

      // Execution step metrics display
      assert.ok(html.includes('Step Progress'));
      assert.ok(html.includes('2 / 2'));
      assert.ok(html.includes('Function Calls'));
      assert.ok(html.includes('Max Stack Depth'));
      assert.ok(html.includes('Busiest Line'));

      // Pinned variable card
      assert.ok(html.includes('data-var-name="swaps"'));
      assert.ok(html.includes('has-changed'));
      assert.ok(html.includes('class="value-changed-badge">UPDATED</span>'));
      assert.ok(html.includes('class="val-current">3</span>'));
      assert.ok(html.includes('(prev: 0)'));

      // Sparkline SVG micro-chart
      assert.ok(html.includes('class="sparkline-svg"'));
      assert.ok(html.includes('class="sparkline-line"'));
      assert.ok(html.includes('min: 0'));
      assert.ok(html.includes('max: 3'));

      // Quick pin bar showing remaining unpinned variables ('i', 'n')
      assert.ok(html.includes('Quick Pin Scope:'));
      assert.ok(html.includes('+ i'));
      assert.ok(html.includes('+ n'));
    });

    it('should render empty prompt when no variables are pinned', () => {
      const store = new TimelineStore();
      const html = renderToStaticMarkup(React.createElement(WatchPanel, { store }));

      assert.ok(html.includes('0 pinned'));
      assert.ok(html.includes('class="empty-watch-notice"'));
      assert.ok(html.includes('No pinned variables.'));
    });
  });
});
