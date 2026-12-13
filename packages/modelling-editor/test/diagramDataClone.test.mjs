import test from 'node:test';
import assert from 'node:assert/strict';
import * as go from 'gojs';
import { preserveDiagramRuntimeReferences } from '../dist/gojs/diagramDataClone.js';

test('GoJS merges and incremental updates copy diagram data without walking Metis references', () => {
  let graphReads = 0;
  const runtime = { get graph() { graphReads++; return [this]; } };
  const model = new go.GraphLinksModel();
  model.linkKeyProperty = 'key';
  model.undoManager.isEnabled = true;
  preserveDiagramRuntimeReferences(model);

  let incremental;
  model.addChangedListener(event => {
    if (event.isTransactionFinished) incremental = model.toIncrementalData(event);
  });
  const appearance = { visible: true };
  const points = [0, 0, 20, 20];
  model.commit(working => {
    working.mergeNodeDataArray([{ key: 'a', object: runtime, appearance }, { key: 'b' }]);
    working.mergeLinkDataArray([{ key: 'link', from: 'a', to: 'b', relshipview: runtime, points }]);
  }, 'initial merge');

  const node = model.findNodeDataForKey('a');
  const link = model.findLinkDataForKey('link');
  assert.equal(graphReads, 0);
  assert.equal(node.object, runtime);
  assert.equal(link.relshipview, runtime);
  assert.notEqual(node.appearance, appearance);
  assert.deepEqual(node.appearance, appearance);
  assert.notEqual(link.points, points);
  assert.deepEqual(link.points, points);
  assert.equal(incremental.modifiedNodeData.find(row => row.key === 'a').object, runtime);
  assert.equal(incremental.modifiedLinkData[0].relshipview, runtime);

  model.commit(working => working.setDataProperty(node, 'loc', '15 20'), 'move object');
  assert.equal(incremental.modifiedNodeData[0].loc, '15 20');
  assert.equal(incremental.modifiedNodeData[0].object, runtime);
  model.undoManager.undo();
  assert.equal(node.loc, undefined);
  assert.equal(graphReads, 0);
});
