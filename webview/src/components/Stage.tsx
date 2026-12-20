import React from 'react';
import {
  ArrayRenderer,
  CallTreeRenderer,
  GraphRenderer,
  HashMapRenderer,
  LinkedListRenderer,
  MatrixRenderer,
  SetRenderer,
  StackQueueRenderer,
  TreeRenderer,
} from '../renderers';
import { isScalar } from '../format';
import { CallTree } from '../state/callTree';
import { LinkedOverview, linkedListScene, treeScene } from '../state/scene';
import { AnyVisualModel, FrameState, GraphModel } from '../types';
import { ScalarStrip } from './ScalarStrip';

interface StageProps {
  frame: FrameState;
  previous: FrameState | null;
  step: number;
  overview: LinkedOverview;
  callTree: CallTree;
  onSelectStep: (step: number) => void;
}

/** A lookup table keyed by every node of the graph, such as Dijkstra's distances. */
function annotationFor(graph: GraphModel, models: AnyVisualModel[]) {
  for (const model of models) {
    if (model.kind !== 'hash_map') continue;
    const values = Object.fromEntries(model.entries.map((e) => [e.key, e.value]));
    if (graph.nodes.every((n) => n.id in values && isScalar(values[n.id]))) {
      return { name: model.var_name, values };
    }
  }
  return undefined;
}

function renderModel(model: AnyVisualModel, all: AnyVisualModel[]): React.ReactNode {
  const key = `${model.kind}-${model.var_name}`;
  switch (model.kind) {
    case 'array':
      return <ArrayRenderer key={key} model={model} />;
    case 'matrix':
      return <MatrixRenderer key={key} model={model} />;
    case 'stack':
    case 'queue':
      return <StackQueueRenderer key={key} model={model} />;
    case 'graph':
      return <GraphRenderer key={key} model={model} annotation={annotationFor(model, all)} />;
    case 'hash_map':
      return <HashMapRenderer key={key} model={model} />;
    case 'set':
      return <SetRenderer key={key} model={model} />;
    case 'tree':
    case 'linked_list':
    case 'generic_object':
      return null;
  }
}

export const Stage: React.FC<StageProps> = ({ frame, previous, step, overview, callTree, onSelectStep }) => {
  const all = Object.values(frame.visual_models ?? {});
  const isCentrepiece = (m: AnyVisualModel) => m.kind === 'matrix' || m.kind === 'graph';
  const models = [...all.filter(isCentrepiece), ...all.filter((m) => !isCentrepiece(m))];
  const list = linkedListScene(frame, overview);
  const forest = treeScene(frame, overview);

  return (
    <div className="stage">
      <ScalarStrip frame={frame} previous={previous} />
      {forest?.trees.map((tree, index) => (
        <TreeRenderer
          key={tree.root_id}
          model={tree}
          pointers={forest.pointers.filter((p) => p.nodeId in tree.nodes)}
          emptyPointers={index === 0 ? forest.emptyPointers : []}
        />
      ))}
      {list && <LinkedListRenderer scene={list} />}
      {models.map((model) => renderModel(model, models))}
      {callTree.isRecursive && <CallTreeRenderer tree={callTree} step={step} onSelectStep={onSelectStep} />}
    </div>
  );
};
