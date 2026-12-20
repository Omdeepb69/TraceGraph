import * as assert from 'assert';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CallStackRenderer, StackFrameItem } from '../src/renderers/CallStackRenderer';
import { FrameState } from '../src/types';

describe('CallStackRenderer Component Unit Tests', () => {
  it('should render active frame indicator, depth badges, and function names', () => {
    const stack: StackFrameItem[] = [
      {
        frame_id: 101,
        function_name: '<module>',
        file_name: 'solution.py',
        line_number: 12,
        local_scope: { x: 10 },
      },
      {
        frame_id: 102,
        function_name: 'factorial',
        file_name: 'solution.py',
        line_number: 5,
        local_scope: { n: 3 },
      },
      {
        frame_id: 103,
        function_name: 'factorial',
        file_name: 'solution.py',
        line_number: 3,
        local_scope: { n: 2 },
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, {
        callStack: stack,
        currentFunction: 'factorial',
        currentLine: 3,
        currentEvent: 'line',
      })
    );

    assert.ok(html.includes('class="callstack-renderer-card"'));
    assert.ok(html.includes('Call Stack [3 frames]'));

    // Depth badges for all frames
    assert.ok(html.includes('class="frame-depth-badge">#2</span>'));
    assert.ok(html.includes('class="frame-depth-badge">#1</span>'));
    assert.ok(html.includes('class="frame-depth-badge">#0</span>'));

    // Top frame (103) is active
    assert.ok(html.includes('active-frame'));
    assert.ok(html.includes('class="active-indicator-badge">ACTIVE</span>'));

    // Function names & line numbers
    assert.ok(html.includes('factorial'));
    assert.ok(html.includes('&lt;module&gt;'));
    assert.ok(html.includes('line 3'));
    assert.ok(html.includes('line 12'));
  });

  it('should display parameter inputs and local scope key-values', () => {
    const stack: StackFrameItem[] = [
      {
        frame_id: 201,
        function_name: 'fib',
        file_name: 'fib.py',
        line_number: 4,
        local_scope: { n: 5, memo: '{0: 0, 1: 1}' },
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, { callStack: stack })
    );

    assert.ok(html.includes('Parameters &amp; Locals:'));
    assert.ok(html.includes('data-param-name="n"'));
    assert.ok(html.includes('class="local-key">n</span>'));
    assert.ok(html.includes('class="local-val">5</span>'));
    assert.ok(html.includes('data-param-name="memo"'));
    assert.ok(html.includes('{0: 0, 1: 1}'));
  });

  it('should render return value annotations and flow animation on return events', () => {
    const stack: StackFrameItem[] = [
      {
        frame_id: 301,
        function_name: 'compute_sum',
        file_name: 'math.py',
        line_number: 8,
        local_scope: { a: 20, b: 22 },
        return_value: 42,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, {
        callStack: stack,
        currentEvent: 'return',
        returnValue: 42,
      })
    );

    assert.ok(html.includes('returning-frame'));
    assert.ok(html.includes('class="event-badge event-return">RETURN</span>'));
    assert.ok(html.includes('class="return-flow-animation"'));
    assert.ok(html.includes('class="return-value-annotation">return 42</span>'));
  });

  it('should render exception alert banner when exceptionInfo is provided', () => {
    const stack: StackFrameItem[] = [
      {
        frame_id: 401,
        function_name: 'divide',
        file_name: 'calc.py',
        line_number: 2,
        local_scope: { a: 10, b: 0 },
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, {
        callStack: stack,
        currentEvent: 'exception',
        exceptionInfo: ['ZeroDivisionError', 'division by zero'],
      })
    );

    assert.ok(html.includes('class="exception-alert-banner"'));
    assert.ok(html.includes('ZeroDivisionError: division by zero'));
    assert.ok(html.includes('class="event-badge event-exception">EXCEPTION</span>'));
  });

  it('should render frame toggle buttons and expand state', () => {
    const stack: StackFrameItem[] = [
      {
        frame_id: 501,
        function_name: 'my_func',
        file_name: 'test.py',
        line_number: 1,
        local_scope: { val: 123 },
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, { callStack: stack })
    );

    assert.ok(html.includes('class="frame-toggle-btn"'));
    assert.ok(html.includes('is-expanded'));
    assert.ok(html.includes('class="frame-details-body"'));
  });

  it('should render empty call stack notice when stack is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, { callStack: [] })
    );

    assert.ok(html.includes('Call Stack [0 frames]'));
    assert.ok(html.includes('&lt;empty call stack&gt;'));
  });

  it('should integrate seamlessly when passed a complete FrameState object', () => {
    const frameState: FrameState = {
      step_index: 4,
      event_type: 'call',
      file_name: 'recursion.py',
      line_number: 10,
      function_name: 'recurse',
      local_scope: { depth: 3 },
      call_stack: [
        {
          frame_id: 1,
          function_name: 'main',
          file_name: 'recursion.py',
          line_number: 15,
          local_scope: {},
        },
        {
          frame_id: 2,
          function_name: 'recurse',
          file_name: 'recursion.py',
          line_number: 10,
          local_scope: { depth: 3 },
        },
      ],
      heap_graph: {},
      stdout: '',
    };

    const html = renderToStaticMarkup(
      React.createElement(CallStackRenderer, { frame: frameState })
    );

    assert.ok(html.includes('Call Stack [2 frames]'));
    assert.ok(html.includes('class="event-badge event-call">CALL</span>'));
    assert.ok(html.includes('recurse'));
    assert.ok(html.includes('main'));
    assert.ok(html.includes('depth'));
  });
});
