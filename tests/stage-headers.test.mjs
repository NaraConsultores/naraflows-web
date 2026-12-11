import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../modelador.js', import.meta.url), 'utf8');
const renderer = source.slice(source.indexOf('function decorateStages()'), source.indexOf('function roleFor(el)'));
const activation = source.slice(source.indexOf("eventBus.on('nara.sheet.changed'"), source.indexOf("eventBus.on('commandStack.shape.create.postExecuted'"));

function fixture() {
  const roots = [{}, {}];
  const stages = roots.map((root, index) => ({ root, id: 'Stage_' + index, x: 100, y: 80, width: 500, height: 240 }));
  const frames = [];
  let active = roots[0], visible = false, activate;
  function svg() {
    return {
      attrs: {}, style: {}, dataset: {}, children: [],
      classList: { add() {} },
      setAttribute(key, value) { this.attrs[key] = value; },
      querySelector() { return null; },
      insertBefore(child) { this.children.push(child); },
      appendChild(child) { this.children.push(child); },
      prepend(child) { this.background = child; },
      replaceChildren() { this.children = []; }
    };
  }
  const layers = roots.map(() => {
    const node = svg();
    node.querySelector = () => node.background ?? null;
    return node;
  });
  const registry = new Map(), graphics = new Map(), labels = new Map();
  for (const stage of stages) {
    const node = svg(), visual = svg(), label = svg(), text = svg();
    const entry = { id: stage.id + '_label' };
    text.getBBox = () => {
      assert.equal(active, stage.root, 'inactive stages must not be measured');
      return visible ? { x: 30, y: 2, width: 140, height: 14 } : { x: 0, y: 0, width: 0, height: 0 };
    };
    label.querySelector = () => text;
    node.querySelector = key => key === '.djs-visual' ? visual : null;
    label.setAttribute('transform', 'native positioning');
    registry.set(entry.id, entry);
    graphics.set(entry, label);
    graphics.set(stage, node);
    labels.set(stage.root, label);
  }
  const canvas = {
    getActiveLayer: () => layers[roots.indexOf(active)],
    getRootElement: () => active,
    findRoot: e => e.root
  };
  const context = {
    document: { createElementNS: svg },
    window: {}, isStage: () => true,
    modeler: { get: key => key === 'canvas' ? canvas : {
      getAll: () => stages, get: id => registry.get(id), getGraphics: key => graphics.get(key)
    } },
    eventBus: { on(name, handler) { assert.equal(name, 'nara.sheet.changed'); activate = handler; } },
    requestAnimationFrame: fn => frames.push(fn),
    renderStageNavigation() {}, updateProperties() {}, updateFocusSheet() {}
  };
  vm.runInNewContext(renderer + activation, context);
  return {
    roots, labels, frames,
    activate(root, painted = false) { active = root; visible = painted; activate(); },
    paint() { visible = true; frames.splice(0).forEach(fn => fn()); }
  };
}

test('activating an unpainted BPMN sheet keeps native label placement until real text can be centered', () => {
  const f = fixture();
  const [first, second] = f.roots;
  f.activate(first);
  assert.equal(f.labels.get(first).attrs.transform, 'native positioning');
  f.paint();
  assert.equal(f.labels.get(first).attrs.transform, 'translate(250,86)');
  f.activate(second);
  assert.equal(f.labels.get(second).attrs.transform, 'native positioning');
  f.paint();
  assert.equal(f.labels.get(second).attrs.transform, 'translate(250,86)');
});

test('switching twice before paint does not reposition headings on the hidden sheet', () => {
  const f = fixture();
  const [first, second] = f.roots;
  f.activate(first);
  f.activate(second);
  f.paint();
  assert.equal(f.labels.get(first).attrs.transform, 'native positioning');
  assert.equal(f.labels.get(second).attrs.transform, 'translate(250,86)');
});
