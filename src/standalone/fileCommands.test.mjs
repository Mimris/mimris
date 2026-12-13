import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as core from '@mimris/modelling-core';

function setup() {
  const imports = [];
  const downloads = [];
  const dispatches = [];
  const constructors = { TextDecoder, Blob, crypto, structuredClone, setTimeout() {} };
  const editor = { model: { id: 'm', name: 'Source', metamodelRef: 'mm', modelviews: [{ id: 'mv', name: 'Plan', objectviews: [{ id: 'ov', name: 'Before', loc: '12 20', extension: 'keep' }] }] } };
  const source = {
    slug: 'fixture',
    originWorld: { foundationModels: { typeDefinition: { metis: { models: [{ id: 'origin' }] } } } },
    world: {
      worldDefinition: { domain: { name: 'World' } },
      worldModel: { metis: { name: 'Project', models: [editor.model], metamodels: [{ id: 'mm' }] }, foundationRefs: ['origin'] },
      blueprint: {
        browserDocuments: { version: 1, ownerSlug: 'fixture', referenceSlugs: ['fixture'], documents: { 'documents/start.md': 'x'.repeat(4096) } },
        previewScenario: { universeSlug: 'fixture', scenarios: [{ id: 'saved' }] },
      },
      focus: { worldModel: { model: { id: 'm' }, modelview: { id: 'mv' } }, document: { doc: { id: 'doc' } } },
    },
    workspace: { activeMetisScope: 'origin-type-foundation', operationalModel: { tasks: { work: { id: 'work' } } } },
    future: { anything: true },
  };
  let blob;
  const modules = {
    '../sharedUniverse': core,
    '../../reducers/reducer.js': { InitialState: { phData: {}, phFocus: {}, phUser: {} } },
    '../components/utils/ReadModelFromFile': {
      async ReadModelFromFile(state, dispatch, event) { imports.push(['model', event.target.files[0]]); },
      async ReadMetamodelFromFile(state, dispatch, event) { imports.push(['metamodel', event.target.files[0]]); },
    },
  };
  function load(path) {
    const module = { exports: {} };
    const sourceText = readFileSync(new URL(path, import.meta.url), 'utf8');
    vm.runInNewContext(ts.transpileModule(sourceText, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
      ...constructors, module, exports: module.exports,
      require: name => {
        assert.ok(Object.hasOwn(modules, name), `Unexpected import ${name}`);
        return modules[name];
      },
      URL: { createObjectURL(value) { blob = value; return 'blob:world'; }, revokeObjectURL() {} },
      document: {
        body: { append() {} },
        createElement: () => ({ click() { downloads.push({ filename: this.download, blob }); }, remove() {} }),
      },
    });
    return module.exports;
  }
  modules['./worldFileSession'] = load('./worldFileSession.ts');
  modules['./worldFileFormat'] = load('./worldFileFormat.ts');
  modules['../components/utils/workspaceUniverseAdapter'] = load('../components/utils/workspaceUniverseAdapter.ts');
  const { createStandaloneFileCommands } = load('./fileCommands.ts');
  let state = { universe: core.universeReducer(undefined, core.setUniverseUser({ focusUser: { name: 'Current user' } })) };
  const host = {
    getState: () => state,
    dispatch(action) { dispatches.push(action); state = { universe: core.universeReducer(state.universe, action) }; },
  };
  const owner = {};
  const commands = createStandaloneFileCommands(host, owner);
  return { commands, owner, host, source, dispatches, downloads, imports, createStandaloneFileCommands, ...modules['./worldFileSession'] };
}
const asFile = (name, value) => new File([typeof value === 'string' ? value : JSON.stringify(value)], name, { type: 'application/json' });

test('Open and Save As preserve portable content and flush edits into a separate copy', async () => {
  const s = setup();
  const file = asFile('fixture.json', s.source);
  const bytesBefore = await file.text();
  await s.commands.openWorld(file);
  assert.equal(s.dispatches.length, 1);
  const loaded = core.selectMimrisCompatibilityProps(s.host.getState());
  assert.equal(loaded.phData.metis.models[0].id, 'm');
  assert.equal(loaded.phFocus.focusModelview.id, 'mv');
  assert.equal(loaded.phUser.focusUser.name, 'Current user');
  assert.equal(loaded.phSource, 'fixture.json');

  // Use a different menu instance with the same store owner.
  s.bindWorldFileEditor(s.owner, () => {
    s.host.dispatch({ type: 'UPDATE_OBJECTVIEW_PROPERTIES', data: { id: 'ov', loc: '90 100', name: 'Changed' } });
  });
  const commands = s.createStandaloneFileCommands(s.host, s.owner);
  assert.equal(commands.saveWorldCopy(), 'fixture-copy.json');
  const copy = JSON.parse(await s.downloads[0].blob.text());
  const view = copy.world.worldModel.metis.models[0].modelviews[0].objectviews[0];
  assert.equal(view.loc, '90 100');
  assert.equal(view.name, 'Changed');
  assert.equal(view.extension, 'keep');
  assert.deepEqual(copy.world.blueprint, s.source.world.blueprint);
  assert.deepEqual(copy.originWorld, s.source.originWorld);
  assert.deepEqual(copy.workspace, s.source.workspace);
  assert.deepEqual(copy.future, s.source.future);
  assert.equal(copy.slug, s.source.slug);
  assert.equal(await file.text(), bytesBefore);
  assert.doesNotMatch(JSON.stringify(copy), /localWorldFileSession|Current user/);
});

test('compact World Library exports open and save as portable World JSON', async () => {
  const s = setup();
  const path = 'documents/start.md';
  const content = s.source.world.blueprint.browserDocuments.documents[path];
  s.source.world.blueprint.browserDocuments.documents[path] = { $mimrisStringRef: 0 };
  s.source.future = { $mimrisEscapedObject: [['$mimrisStringRef', 'ordinary field']] };
  await s.commands.openWorld(asFile('library.json', {
    format: 'mimris-universe-interned-v1', strings: [content], payload: s.source,
  }));
  s.commands.saveWorldCopy();
  const copy = JSON.parse(await s.downloads[0].blob.text());
  assert.equal(copy.world.blueprint.browserDocuments.documents[path], content);
  assert.deepEqual(copy.future, { $mimrisStringRef: 'ordinary field' });
});

test('invalid files and protected versioned files leave the active editor state intact', async () => {
  const s = setup();
  await s.commands.openWorld(asFile('fixture.json', s.source));
  const active = s.host.getState();
  await assert.rejects(s.commands.openWorld(asFile('broken.json', '{')), /valid JSON/);
  const invalid = structuredClone(s.source);
  invalid.world.worldModel.metis.models.push(invalid.world.worldModel.metis.models[0]);
  await assert.rejects(s.commands.openWorld(asFile('duplicate.json', invalid)), /duplicate ID/);
  await assert.rejects(s.commands.importFile(asFile('versioned.json', {
    ...s.source, originWorld: { schemaVersion: 'akm-universe/1' },
  }), 'model'), /preservation workflow/);
  assert.equal(s.host.getState(), active);
  assert.equal(s.imports.length, 0);
});

test('legacy imports retain both readers and save the current editor state as a World', async () => {
  const s = setup();
  for (const kind of ['model', 'metamodel']) {
    await s.commands.importFile(asFile(`${kind}.json`, { phData: { metis: {} } }), kind);
  }
  assert.deepEqual(s.imports.map(([kind]) => kind), ['model', 'metamodel']);
  const metis = s.source.world.worldModel.metis;
  s.host.dispatch(core.openLegacyUniverseSnapshot({ phData: { metis, domain: { name: 'Imported' } } }));
  assert.equal(s.commands.saveWorldCopy(), 'Project-copy.json');
  const copy = JSON.parse(await s.downloads[0].blob.text());
  assert.deepEqual(copy.world.worldModel.metis.models, metis.models);
  assert.equal(copy.world.worldDefinition.domain.name, 'Imported');
  assert.equal(copy.phData, undefined);
});

test('World files restore an Ontology overview and resolve linked operational palette types', async () => {
  const s = setup();
  const metis = s.source.world.worldModel.metis;
  metis.models.push(
    {
      id: 'ontology', metamodelRef: 'ontology-meta',
      objects: [{ id: 'a', name: 'EditorialPage', displayLabel: 'Editorial Page' }, { id: 'b', name: 'Experience' }],
      relships: [{ id: 'r', fromobjectRef: 'a', toobjectRef: 'b' }],
      modelviews: [],
    },
    { id: 'ocim', metamodelRef: 'ocim-meta', modelviews: [{ id: 'config', name: 'Config' }] },
  );
  metis.metamodels.push({ id: 'ontology-meta', objecttypes: [{ id: 'concept', name: 'Concept' }] });
  s.source.world.blueprint.operationalModel = {
    metis: { metamodels: [
      { id: 'ocim-meta', objecttypes: [{ id: 'mechanism', name: 'Mechanism' }] },
      { id: 'unrelated' },
    ] },
  };

  await s.commands.openWorld(asFile('fixture.json', s.source));
  const loaded = core.selectMimrisCompatibilityProps(s.host.getState()).phData.metis;
  const ontology = loaded.models.find(model => model.id === 'ontology');
  assert.equal(ontology.objects[0].name, 'EditorialPage');
  assert.equal(ontology.objects[0].displayLabel, 'Editorial Page');
  const overview = ontology.modelviews[0];
  assert.equal(overview.name, 'Overview');
  assert.equal(overview.objectviews.map(view => view.objectRef).join(','), 'a,b');
  assert.equal(overview.relshipviews[0].relshipRef, 'r');
  assert.equal(overview.relshipviews[0].fromobjviewRef, overview.objectviews[0].id);
  assert.equal(overview.relshipviews[0].toobjviewRef, overview.objectviews[1].id);
  assert.equal(loaded.models.find(model => model.id === 'ocim').modelviews[0].id, 'config');
  assert.equal(loaded.metamodels.find(meta => meta.id === 'ontology-meta').objecttypes0[0].id, 'concept');
  assert.equal(loaded.metamodels.find(meta => meta.id === 'ocim-meta').objecttypes0[0].id, 'mechanism');
  assert.equal(loaded.metamodels.some(meta => meta.id === 'unrelated'), false);

  s.commands.saveWorldCopy();
  const copy = JSON.parse(await s.downloads[0].blob.text());
  const savedOntology = copy.world.worldModel.metis.models.find(model => model.id === 'ontology');
  assert.equal(savedOntology.modelviews[0].id, overview.id);
  assert.deepEqual(savedOntology.objects, ontology.objects);
  assert.deepEqual(savedOntology.relships, ontology.relships);
  assert.equal(copy.world.worldModel.metis.metamodels.some(meta => meta.id === 'ocim-meta'), false);
  assert.deepEqual(copy.world.blueprint.operationalModel, s.source.world.blueprint.operationalModel);
  assert.equal(metis.models.find(model => model.id === 'ontology').modelviews.length, 0);
});
