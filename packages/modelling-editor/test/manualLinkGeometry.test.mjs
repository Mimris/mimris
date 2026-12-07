import test from 'node:test';
import assert from 'node:assert/strict';
import * as go from 'gojs';
import { PreservedSelfLink, getPreservedRouting, sanitizeModifiedLinkDataForReact, reanchorManualLinkPoints, shiftManualLinkEndpointSegments } from '@mimris/modelling-editor/gojs';

test('routing enum and saved-string values preserve the first supported routing', () => {
  assert.equal(getPreservedRouting('unknown', go.Link.Orthogonal, 'Normal'), 'Orthogonal');
  assert.equal(getPreservedRouting(go.Link.AvoidsNodes), 'AvoidsNodes');
  assert.equal(getPreservedRouting(' Normal '), 'Normal');
  assert.equal(getPreservedRouting(null), 'Normal');
});

test('automatic routing points are excluded while explicit saved paths and unknown fields survive', () => {
  const points = [0, 0, 10, 0, 10, 20];
  const link = { key: 'saved', fromPort: 'named-port', toPort: null, routing: go.Link.Orthogonal, points, custom: 'keep' };
  const automatic = sanitizeModifiedLinkDataForReact(link);
  assert.equal('points' in automatic, false);
  assert.equal(link.points, points);
  assert.equal(automatic.fromPort, 'named-port');
  assert.equal(automatic.toPort, '');
  assert.equal(automatic.custom, 'keep');
  assert.equal(sanitizeModifiedLinkDataForReact({ ...link, __manualPath: true }).points, points);
  assert.equal(sanitizeModifiedLinkDataForReact({ ...link, routing: 'Normal' }).points, points);
});

test('joint endpoint movement translates the whole manual route without mutating saved points', () => {
  const points = [0, 0, 10, 0, 10, 20, 30, 20];
  assert.deepEqual(shiftManualLinkEndpointSegments(points, { moveFrom: { dx: 4, dy: 6 }, moveTo: { dx: 4, dy: 6 } }), [4, 6, 14, 6, 14, 26, 34, 26]);
  assert.deepEqual(shiftManualLinkEndpointSegments(points, { moveFrom: { dx: 4, dy: 6 } }), points);
  assert.deepEqual(points, [0, 0, 10, 0, 10, 20, 30, 20]);
  assert.equal(shiftManualLinkEndpointSegments([1, 2], {}), null);
});

test('endpoint reanchoring preserves orthogonal segment direction and untouched interior bends', () => {
  const points = [0, 0, 10, 0, 10, 20, 30, 20];
  const port = { getDocumentPoint: () => new go.Point() };
  const link = { isOrthogonal: true, fromNode: { port }, toNode: { port }, getLinkPointFromPoint(_node, _port, _current, _adjacent, from, output) { output.x = from ? 2 : 32; output.y = from ? 3 : 23; } };
  assert.deepEqual(reanchorManualLinkPoints(link, points), [2, 3, 10, 3, 10, 23, 32, 23]);
  assert.deepEqual(reanchorManualLinkPoints(link, points, { anchorFrom: false }), [0, 0, 10, 0, 10, 23, 32, 23]);
  assert.deepEqual(points, [0, 0, 10, 0, 10, 20, 30, 20]);
  assert.equal(reanchorManualLinkPoints(link, null), null);
});

test('endpoint reanchoring keeps all collinear stubs and projects toward the saved side', () => {
  const calls = [];
  const port = { getDocumentPoint: () => new go.Point(7, 50) };
  const link = {
    fromNode: { port },
    isOrthogonal: true,
    getLinkPointFromPoint(_node, _port, center, toward, _from, output) {
      calls.push([center.x, center.y, toward.x, toward.y]);
      output.setTo(10, 50);
    },
  };
  const original = [0, 0, 15, 0, 30, 0, 30, 90, 50, 90];
  assert.deepEqual(reanchorManualLinkPoints(link, original), [10, 50, 15, 50, 30, 50, 30, 90, 50, 90]);
  assert.deepEqual(calls, [[7, 50, 100007, 50]]);
});

test('saved self-link points survive GoJS route invalidation and persisted view JSON reload', () => {
  const points = [40, 10, 70, 10, 70, -30, 20, -30, 20, 0];
  const createDiagram = model => {
    const diagram = new go.Diagram();
    diagram.nodeTemplate = new go.Node('Auto').add(new go.Shape('Rectangle', {
      width: 40, height: 20, portId: '', fromLinkable: true, toLinkable: true,
      fromLinkableSelfNode: true, toLinkableSelfNode: true,
    }));
    diagram.linkTemplate = new PreservedSelfLink({ routing: go.Link.Orthogonal }).add(new go.Shape());
    diagram.model = model;
    diagram.nodes.each(node => {
      node.location = new go.Point(0, 0);
      node.ensureBounds();
    });
    return diagram;
  };
  const model = new go.GraphLinksModel([{ key: 'node' }], [
    { from: 'node', to: 'node', __manualPath: true, points },
  ]);
  const original = createDiagram(model);
  // Mimris persists its view data as plain JSON, including the manual-path marker.
  const reopened = createDiagram(new go.GraphLinksModel(
    JSON.parse(JSON.stringify(model.nodeDataArray)),
    JSON.parse(JSON.stringify(model.linkDataArray)),
  ));
  for (const diagram of [original, reopened]) {
    const link = diagram.links.first();
    link.invalidateRoute();
    link.updateRoute();
    assert.deepEqual(link.points.toArray().flatMap(point => [point.x, point.y]), points);
  }
});
