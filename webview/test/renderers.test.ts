import * as assert from 'assert';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrayRenderer } from '../src/renderers/ArrayRenderer';
import { MatrixRenderer } from '../src/renderers/MatrixRenderer';
import { StackQueueRenderer } from '../src/renderers/StackQueueRenderer';
import { ArrayModel, MatrixModel, StackQueueModel } from '../src/types';

describe('Linear & Matrix Renderers Component Unit Tests', () => {
  describe('ArrayRenderer', () => {
    it('should render array DOM structure with elements and length badge', () => {
      const model: ArrayModel = {
        var_name: 'arr',
        kind: 'array',
        raw_type: 'list',
        elements: [10, 20, 30, 40],
        pointers: [],
      };

      const html = renderToStaticMarkup(React.createElement(ArrayRenderer, { model }));

      assert.ok(html.includes('class="array-renderer-card"'));
      assert.ok(html.includes('data-var-name="arr"'));
      assert.ok(html.includes('Array[4]'));
      assert.ok(html.includes('class="array-cell"'));
      assert.ok(html.includes('>10<'));
      assert.ok(html.includes('>40<'));
      assert.ok(html.includes('class="array-index-label">0</div>'));
      assert.ok(html.includes('class="array-index-label">3</div>'));
    });

    it('should render pointer index labels and color hints accurately', () => {
      const model: ArrayModel = {
        var_name: 'arr',
        kind: 'array',
        raw_type: 'list',
        elements: [5, 2, 8, 1],
        pointers: [
          { name: 'i', index: 0, color_hint: '#ff5555' },
          { name: 'j', index: 1 },
          { name: 'mid', index: 1 },
        ],
      };

      const html = renderToStaticMarkup(React.createElement(ArrayRenderer, { model }));

      // Element 0 has pointer 'i' with color hint
      assert.ok(html.includes('↑ i'));
      assert.ok(html.includes('background-color:#ff5555'));

      // Element 1 has both 'j' and 'mid' pointers
      assert.ok(html.includes('↑ j'));
      assert.ok(html.includes('↑ mid'));

      // Both cells should have 'has-pointer' class
      assert.ok(html.includes('has-pointer'));
    });

    it('should render 2-pointer sliding window boundaries and footer', () => {
      const model: ArrayModel = {
        var_name: 'nums',
        kind: 'array',
        raw_type: 'list',
        elements: [1, 2, 3, 4, 5],
        pointers: [
          { name: 'left', index: 1 },
          { name: 'right', index: 3 },
        ],
        window: { left_index: 1, right_index: 3, label: 'SLIDING_WINDOW' },
      };

      const html = renderToStaticMarkup(React.createElement(ArrayRenderer, { model }));

      assert.ok(html.includes('in-window'));
      assert.ok(html.includes('window-start'));
      assert.ok(html.includes('window-end'));
      assert.ok(html.includes('class="window-bounds-footer"'));
      assert.ok(html.includes('SLIDING_WINDOW [1 .. 3]'));
    });

    it('should render empty array notice when elements list is empty', () => {
      const model: ArrayModel = {
        var_name: 'empty_arr',
        kind: 'array',
        raw_type: 'list',
        elements: [],
        pointers: [],
      };

      const html = renderToStaticMarkup(React.createElement(ArrayRenderer, { model }));

      assert.ok(html.includes('Array[0]'));
      assert.ok(html.includes('&lt;empty array&gt;'));
    });
  });

  describe('MatrixRenderer', () => {
    it('should render matrix grid DOM structure with coordinate headers', () => {
      const model: MatrixModel = {
        var_name: 'dp',
        kind: 'matrix',
        raw_type: 'list[list]',
        rows: 2,
        cols: 3,
        data: [
          [1, 2, 3],
          [4, 5, 6],
        ],
        row_var: 'r',
        col_var: 'c',
      };

      const html = renderToStaticMarkup(React.createElement(MatrixRenderer, { model }));

      assert.ok(html.includes('class="matrix-renderer-card"'));
      assert.ok(html.includes('data-var-name="dp"'));
      assert.ok(html.includes('Matrix [2 × 3]'));
      assert.ok(html.includes('class="corner-header">r\\c</th>'));
      assert.ok(html.includes('data-row="0"'));
      assert.ok(html.includes('data-col="2"'));
      assert.ok(html.includes('>6</td>'));
    });

    it('should render active cell and active row/col header classes', () => {
      const model: MatrixModel = {
        var_name: 'dp',
        kind: 'matrix',
        raw_type: 'list[list]',
        rows: 3,
        cols: 3,
        data: [
          [0, 0, 0],
          [0, 1, 99],
          [0, 0, 0],
        ],
        active_cell: [1, 2],
        row_var: 'i',
        col_var: 'j',
      };

      const html = renderToStaticMarkup(React.createElement(MatrixRenderer, { model }));

      // Active cell check
      assert.ok(html.includes('class="matrix-cell active-cell" data-row="1" data-col="2"'));
      assert.ok(html.includes('>99</td>'));

      // Active headers check
      assert.ok(html.includes('class="row-header active-header" data-row="1">i=1</th>'));
      assert.ok(html.includes('class="col-header active-header" data-col="2">j=2</th>'));

      // Non-active header should not have active-header class
      assert.ok(html.includes('class="row-header" data-row="0">0</th>'));
      assert.ok(html.includes('class="col-header" data-col="0">0</th>'));
    });

    it('should render empty matrix notice when data is empty', () => {
      const model: MatrixModel = {
        var_name: 'empty_dp',
        kind: 'matrix',
        raw_type: 'list[list]',
        rows: 0,
        cols: 0,
        data: [],
      };

      const html = renderToStaticMarkup(React.createElement(MatrixRenderer, { model }));

      assert.ok(html.includes('Matrix [0 × 0]'));
      assert.ok(html.includes('&lt;empty matrix&gt;'));
    });
  });

  describe('StackQueueRenderer', () => {
    it('should render vertical stack with element counts and top indicator', () => {
      const model: StackQueueModel = {
        var_name: 'stk',
        kind: 'stack',
        raw_type: 'list',
        elements: [100, 200, 300],
        top_index: 2,
      };

      const html = renderToStaticMarkup(React.createElement(StackQueueRenderer, { model }));

      assert.ok(html.includes('class="stackqueue-renderer-card stack"'));
      assert.ok(html.includes('data-var-name="stk"'));
      assert.ok(html.includes('STACK [3]'));
      assert.ok(html.includes('class="vertical-stack-container"'));

      // Top cell has 'top-cell' and '← top'
      assert.ok(html.includes('class="stack-cell top-cell" data-index="2"'));
      assert.ok(html.includes('← top'));
      assert.ok(html.includes('class="stack-base-line"'));
    });

    it('should render empty stack notice', () => {
      const model: StackQueueModel = {
        var_name: 'empty_stk',
        kind: 'stack',
        raw_type: 'list',
        elements: [],
      };

      const html = renderToStaticMarkup(React.createElement(StackQueueRenderer, { model }));

      assert.ok(html.includes('STACK [0]'));
      assert.ok(html.includes('&lt;empty stack&gt;'));
    });

    it('should render horizontal queue with front/rear cells and directional labels', () => {
      const model: StackQueueModel = {
        var_name: 'q',
        kind: 'queue',
        raw_type: 'deque',
        elements: ['first', 'second', 'third'],
        front_index: 0,
        rear_index: 2,
      };

      const html = renderToStaticMarkup(React.createElement(StackQueueRenderer, { model }));

      assert.ok(html.includes('class="stackqueue-renderer-card queue"'));
      assert.ok(html.includes('data-var-name="q"'));
      assert.ok(html.includes('QUEUE [3]'));
      assert.ok(html.includes('class="horizontal-queue-container"'));

      // Direction labels
      assert.ok(html.includes('front →'));
      assert.ok(html.includes('← rear'));

      // Front and rear classes
      assert.ok(html.includes('front-cell'));
      assert.ok(html.includes('front-badge'));
      assert.ok(html.includes('rear-cell'));
      assert.ok(html.includes('rear-badge'));
    });

    it('should handle single-element queue where front and rear coincide', () => {
      const model: StackQueueModel = {
        var_name: 'single_q',
        kind: 'queue',
        raw_type: 'deque',
        elements: [42],
        front_index: 0,
        rear_index: 0,
      };

      const html = renderToStaticMarkup(React.createElement(StackQueueRenderer, { model }));

      assert.ok(html.includes('QUEUE [1]'));
      assert.ok(html.includes('front-cell rear-cell'));
      assert.ok(html.includes('front-badge'));
      assert.ok(html.includes('rear-badge'));
    });

    it('should render empty queue notice', () => {
      const model: StackQueueModel = {
        var_name: 'empty_q',
        kind: 'queue',
        raw_type: 'deque',
        elements: [],
      };

      const html = renderToStaticMarkup(React.createElement(StackQueueRenderer, { model }));

      assert.ok(html.includes('QUEUE [0]'));
      assert.ok(html.includes('&lt;empty queue&gt;'));
    });
  });
});
