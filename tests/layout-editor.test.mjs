import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const layoutEditorApi = require('../src/layout-editor.js');

function matches(el, selector) {
  if (selector.startsWith('.')) return el.classList.contains(selector.slice(1));
  const attr = selector.match(/^\[([a-z0-9-]+)\]$/);
  if (attr) return el.hasAttribute(attr[1]);
  return false;
}

function createElement(tag) {
  let className = '';
  const attributes = new Map();
  const listeners = new Map();
  const el = {
    tagName: String(tag).toUpperCase(),
    style: {},
    children: [],
    parentNode: null,
    offsetHeight: 0,
    textContent: '',
    title: '',
    type: '',
    disabled: false,
    draggable: false,
    rect: { top: 0, left: 0, width: 0, height: 0 },
    get className() { return className; },
    set className(value) { className = String(value); },
    classList: {
      add(name) { if (name && !className.split(/\s+/).includes(name)) className = (className + ' ' + name).trim(); },
      remove(name) { className = className.split(/\s+/).filter(part => part && part !== name).join(' '); },
      contains(name) { return className.split(/\s+/).includes(name); },
    },
    get firstChild() { return this.children[0] || null; },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    hasAttribute(name) { return attributes.has(name); },
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    insertBefore(child, reference) {
      const index = this.children.indexOf(reference);
      if (index === -1) this.children.push(child);
      else this.children.splice(index, 0, child);
      child.parentNode = this;
      return child;
    },
    remove() {
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this);
      this.parentNode = null;
    },
    descendants() {
      const found = [];
      const walk = node => {
        for (const child of node.children) {
          found.push(child);
          walk(child);
        }
      };
      walk(this);
      return found;
    },
    querySelectorAll(selector) { return this.descendants().filter(child => matches(child, selector)); },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    closest(selector) {
      let node = this;
      while (node) {
        if (matches(node, selector)) return node;
        node = node.parentNode;
      }
      return null;
    },
    getBoundingClientRect() { return this.rect; },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    listenerCount(type) { return (listeners.get(type) || []).length; },
    dispatch(type, event) {
      const evt = Object.assign({ target: this, preventDefault() { evt.defaultPrevented = true; } }, event || {});
      for (const handler of (listeners.get(type) || []).slice()) handler(evt);
      return evt;
    },
  };
  return el;
}

function createDoc() {
  return {
    createElement(tag) {
      const el = createElement(tag);
      if (tag === 'div') el.offsetHeight = 24;
      return el;
    },
    querySelectorAll() { return []; },
  };
}

function createContext(overrides) {
  const calls = [];
  const layout = [{ id: 'a', width: 'half' }, { id: 'b', width: 'full' }];
  const specs = { a: { id: 'a' }, b: { id: 'b' } };
  const ctx = {
    document: createDoc(),
    translate: key => 'T:' + key,
    getWidgetLayout: () => layout,
    layoutEntryIndex: id => layout.findIndex(entry => entry.id === id),
    getSpec: id => specs[id],
    isEditing: () => true,
    getDashboard: () => null,
    removeWidget: id => calls.push(['remove', id]),
  };
  Object.assign(ctx, overrides || {});
  return { ctx, calls, layout, specs };
}

function createCard(id) {
  const card = createElement('div');
  card.setAttribute('data-cf-widget-id', id);
  return card;
}

test('appendCardEditBar builds only a drag handle and hide without touching card height', () => {
  const { ctx, calls, specs } = createContext();
  const editor = layoutEditorApi.createLayoutEditor(ctx);
  const card = createCard('a');
  card.style.height = '120px';

  editor.appendCardEditBar(card, specs.a);
  const bar = card.children[0];
  assert.equal(bar.className, 'cf-card-edit-bar');
  assert.equal(bar.getAttribute('data-cf-edit-widget'), 'a');
  assert.equal(card.style.height, '120px');

  const handle = bar.children[0];
  assert.equal(handle.className, 'cf-drag-handle');
  assert.equal(handle.textContent, '⋮⋮');
  assert.equal(handle.title, 'T:layoutHint');
  assert.equal(handle.getAttribute('aria-label'), 'T:layoutHint');
  assert.equal(handle.draggable, false);
  assert.equal(handle.listenerCount('dragstart'), 0);
  assert.equal(bar.children.length, 2, 'handle and hide');
  assert.equal(bar.querySelector('.cf-controls-group'), null);
  assert.equal(bar.querySelector('.cf-height-group'), null);
  assert.equal(bar.querySelector('.cf-height-chip'), null);

  const hideBtn = bar.children[1];
  assert.equal(hideBtn.className, 'cf-chip-btn cf-card-hide-btn');
  assert.equal(hideBtn.textContent, '×');
  assert.equal(hideBtn.title, 'T:widgetHide');
  assert.equal(hideBtn.getAttribute('aria-label'), 'T:widgetHide');
  assert.ok(!/320px|480px|640px|1\/3|1\/2|2\/3|100%/.test(bar.textContent));
  hideBtn.dispatch('click');
  assert.deepEqual(calls.pop(), ['remove', 'a']);

  editor.appendCardEditBar(card, specs.a);
  assert.equal(card.children.length, 1, 'appending again replaces the existing bar');

  const second = createCard('b');
  second.style.height = '200px';
  editor.appendCardEditBar(second, specs.b);
  assert.equal(second.children[0].children.length, 2);
  assert.equal(second.style.height, '200px');

  const missing = createCard('c');
  editor.appendCardEditBar(missing, { id: 'c' });
  assert.equal(missing.children.length, 0);
  assert.doesNotThrow(() => editor.appendCardEditBar(null, specs.a));
  assert.doesNotThrow(() => editor.appendCardEditBar(card, null));
});

test('syncCardEditBars strips bars, leaves card heights alone, and only adds bars while editing', () => {
  const dashboard = createElement('div');
  const cardA = createCard('a');
  cardA.style.height = '200px';
  const oldBar = createElement('div');
  oldBar.className = 'cf-card-edit-bar';
  cardA.appendChild(oldBar);
  const cardB = createCard('b');
  cardB.setAttribute('data-cf-placeholder', 'true');
  const cardC = createCard('c');
  const cardZ = createCard('z');
  dashboard.appendChild(cardA);
  dashboard.appendChild(cardB);
  dashboard.appendChild(cardC);
  dashboard.appendChild(cardZ);

  let editing = false;
  const { ctx } = createContext({ getDashboard: () => dashboard, isEditing: () => editing });
  const editor = layoutEditorApi.createLayoutEditor(ctx);

  editor.syncCardEditBars();
  assert.equal(cardA.children.length, 0);
  assert.equal(cardA.style.height, '200px');

  editing = true;
  editor.syncCardEditBars();
  assert.equal(cardA.children.length, 1);
  assert.equal(cardA.children[0].className, 'cf-card-edit-bar');
  assert.equal(cardB.children.length, 0, 'placeholder cards never get an edit bar');
  assert.equal(cardC.children.length, 0, 'unknown specs are skipped');

  editor.syncCardEditBars();
  assert.equal(cardA.children.filter(child => child.className === 'cf-card-edit-bar').length, 1, 'resync replaces the old bar');

  const noDashboard = layoutEditorApi.createLayoutEditor(createContext({ getDashboard: () => null }).ctx);
  assert.doesNotThrow(() => noDashboard.syncCardEditBars());
});

test('edit bars expose no width or height presets and work without preset callbacks', () => {
  const { ctx, calls } = createContext();
  const editor = layoutEditorApi.createLayoutEditor(ctx);
  const card = createCard('a');
  editor.appendCardEditBar(card, { id: 'a' });
  const bar = card.children[0];
  assert.equal(bar.children.length, 2);
  assert.equal(bar.querySelector('.cf-controls-group'), null);
  assert.equal(bar.querySelector('.cf-height-group'), null);
  assert.equal(bar.querySelectorAll('.cf-height-chip').length, 0);
  assert.equal(bar.querySelector('.cf-drag-handle'), bar.children[0]);
  assert.equal('setWidgetHeightPreset' in ctx, false);
  assert.ok(!/320px|480px|640px|1\/3|1\/2|2\/3|100%/.test(bar.textContent));
  bar.children[1].dispatch('click');
  assert.deepEqual(calls.pop(), ['remove', 'a']);
  assert.deepEqual(calls, []);
});
