import * as assert from 'assert';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TreeRenderer } from '../src/renderers/TreeRenderer';
import { LinkedListRenderer } from '../src/renderers/LinkedListRenderer';
import { GraphRenderer } from '../src/renderers/GraphRenderer';
import { TreeModel, GraphModel } from '../src/types';

describe('Tree, Linked List & Graph Component Unit Tests', () => {
  describe('TreeRenderer', () => {
    it('should render binary tree hierarchy levels and branch tags', () => {
      const model: TreeModel = {
        var_name: 'tree',
        kind: 'tree',
        raw_type: 'TreeNode',
        root_id: 'node_1',
        nodes: {
          node_1: {
            node_id: 'node_1',
            val: 'root_val',
            left_id: 'node_2',
            right_id: 'node_3',
            children_ids: [],
          },
          node_2: {
            node_id: 'node_2',
            val: 'left_val',
            children_ids: [],
          },
          node_3: {
            node_id: 'node_3',
            val: 'right_val',
            children_ids: [],
          },
        },
      };

      const html = renderToStaticMarkup(React.createElement(TreeRenderer, { model }));

      assert.ok(html.includes('class="tree-renderer-card"'));
      assert.ok(html.includes('data-var-name="tree"'));
      assert.ok(html.includes('Tree [3 nodes]'));

      // Root level 0 depth badge
      assert.ok(html.includes('L0'));
      assert.ok(html.includes('root_val'));

      // Child level 1 depth badges & L/R branch labels
      assert.ok(html.includes('L1'));
      assert.ok(html.includes('>L<'));
      assert.ok(html.includes('left_val'));
      assert.ok(html.includes('>R<'));
      assert.ok(html.includes('right_val'));
    });

    it('should render empty tree notice when tree model has no nodes', () => {
      const model: TreeModel = {
        var_name: 'empty_tree',
        kind: 'tree',
        raw_type: 'TreeNode',
        nodes: {},
      };

      const html = renderToStaticMarkup(React.createElement(TreeRenderer, { model }));

      assert.ok(html.includes('Tree [0 nodes]'));
      assert.ok(html.includes('&lt;empty tree&gt;'));
    });
  });

  describe('LinkedListRenderer', () => {
    const node = (node_id: string, val: number, next_id?: string) => ({ node_id, val, next_id, is_orphan: false });

    it('should draw each node once, its links, the final None and every pointer name', () => {
      const html = renderToStaticMarkup(
        React.createElement(LinkedListRenderer, {
          scene: {
            nodes: [node('n1', 10, 'n2'), node('n2', 20, 'n3'), node('n3', 30)],
            pointers: [{ name: 'head', nodeId: 'n1' }, { name: 'curr', nodeId: 'n2' }],
            emptyPointers: ['prev'],
          },
        })
      );

      assert.ok(html.includes('class="linked-list-renderer-card"'));
      assert.ok(html.includes('3 nodes'));
      assert.ok(html.includes('>10<'));
      assert.deepStrictEqual(html.match(/data-link="[^"]+"/g), ['data-link="0-1"', 'data-link="1-2"']);
      assert.strictEqual(html.match(/class="null-terminal"/g)?.length, 1);
      assert.ok(html.includes('>head<') && html.includes('>curr<'));
      assert.ok(html.includes('prev = None'));
    });

    it('should turn a link around in place when the list is reversed', () => {
      const html = renderToStaticMarkup(
        React.createElement(LinkedListRenderer, {
          scene: { nodes: [node('n1', 1), node('n2', 2, 'n1')], pointers: [], emptyPointers: [] },
        })
      );
      assert.deepStrictEqual(html.match(/data-link="[^"]+"/g), ['data-link="1-0"']);
    });
  });

  describe('GraphRenderer', () => {
    it('should render SVG vector graph canvas with visited, queued, and current node badges', () => {
      const model: GraphModel = {
        var_name: 'adj_graph',
        kind: 'graph',
        raw_type: 'dict',
        current_node: 'A',
        nodes: [
          { id: 'A', label: 'A', is_current: true, is_visited: true, is_queued: false },
          { id: 'B', label: 'B', is_current: false, is_visited: false, is_queued: true },
          { id: 'C', label: 'C', is_current: false, is_visited: false, is_queued: false },
        ],
        edges: [
          { source: 'A', target: 'B' },
          { source: 'A', target: 'C' },
        ],
      };

      const html = renderToStaticMarkup(React.createElement(GraphRenderer, { model }));

      assert.ok(html.includes('class="graph-renderer-card"'));
      assert.ok(html.includes('data-var-name="adj_graph"'));
      assert.ok(html.includes('Graph [3 nodes, 2 edges]'));

      // SVG canvas and edges
      assert.ok(html.includes('class="graph-canvas-svg"'));
      assert.ok(html.includes('class="graph-edge-line"'));
      assert.ok(html.includes('marker-end="url(#graph-arrow)"'));

      // Node A: current & visited
      assert.ok(html.includes('current-node'));
      assert.ok(html.includes('visited-node'));
      assert.ok(html.includes('class="badge badge-current">CURRENT</span>'));
      assert.ok(html.includes('class="badge badge-visited">VISITED</span>'));

      // Node B: queued
      assert.ok(html.includes('queued-node'));
      assert.ok(html.includes('class="badge badge-queued">QUEUED</span>'));

      // Node C: unvisited
      assert.ok(html.includes('unvisited-node'));
      assert.ok(html.includes('class="badge badge-unvisited">UNVISITED</span>'));
    });

    it('should render empty graph notice when nodes array is empty', () => {
      const model: GraphModel = {
        var_name: 'empty_graph',
        kind: 'graph',
        raw_type: 'dict',
        nodes: [],
        edges: [],
      };

      const html = renderToStaticMarkup(React.createElement(GraphRenderer, { model }));

      assert.ok(html.includes('Graph [0 nodes, 0 edges]'));
      assert.ok(html.includes('&lt;empty graph&gt;'));
    });
  });
});
