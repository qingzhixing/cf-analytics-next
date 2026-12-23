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
    getWidthKeys: () => ['third', 'half', 'full'],
    getSpec: id => specs[id],
    isEditing: () => true,
    getDashboard: () => null,
    moveWidget: (id, delta) => calls.push(['move', id, delta]),
    setWidgetWidth: (id, width) => calls.push(['width', id, width]),
    removeWidget: id => calls.push(['remove', id]),
    reorderByDrop: (...args) => calls.push(['reorder', ...args]),
  };
  Object.assign(ctx, overrides || {});
  return { ctx, calls, layout, specs };
}

function createCard(id) {
  const card = createElement('div');
  card.setAttribute('data-cf-widget-id', id);
  return card;
}

test('appendCardEditBar builds controls, wires actions, and adjusts the card height', () => {
  const { ctx, calls, specs } = createContext();
  const editor = layoutEditorApi.createLayoutEditor(ctx);
  const card = createCard('a');
  card.setAttribute('data-cf-base-height', '120px');
  card.style.height = '120px';

  editor.appendCardEditBar(card, specs.a);
  const bar = card.children[0];
  assert.equal(bar.className, 'cf-card-edit-bar');
  assert.equal(bar.getAttribute('data-cf-edit-widget'), 'a');
  assert.equal(card.style.height, '152px');

  const handle = bar.children[0];
  assert.equal(handle.className, 'cf-drag-handle');
  assert.equal(handle.textContent, '⋮⋮');
  assert.equal(handle.title, 'T:layoutHint');
  assert.equal(handle.getAttribute('aria-label'), 'T:layoutHint');
  assert.equal(handle.draggable, true);

  const upBtn = bar.children[1];
  const downBtn = bar.children[2];
  assert.equal(upBtn.textContent, '↑');
  assert.equal(upBtn.disabled, true);
  assert.equal(downBtn.textContent, '↓');
  assert.equal(downBtn.disabled, false);

  const widthGroup = bar.children[3];
  assert.equal(widthGroup.className, 'cf-controls-group');
  assert.equal(widthGroup.children[0].textContent, 'T:widgetWidth');
  const widthButtons = widthGroup.children.slice(1);
  assert.deepEqual(widthButtons.map(button => button.textContent), ['1/3', '1/2', '100%']);
  assert.equal(widthButtons[1].classList.contains('cf-chip-active'), true);
  widthButtons[0].dispatch('click');
  assert.deepEqual(calls.pop(), ['width', 'a', 'third']);

  upBtn.dispatch('click');
  assert.deepEqual(calls.pop(), ['move', 'a', -1]);
  downBtn.dispatch('click');
  assert.deepEqual(calls.pop(), ['move', 'a', 1]);

  const hideBtn = bar.children[4];
  assert.equal(hideBtn.textContent, 'T:widgetHide');
  hideBtn.dispatch('click');
  assert.deepEqual(calls.pop(), ['remove', 'a']);

  const dataTransfer = { setDataCalls: [], setData(type, value) { this.setDataCalls.push([type, value]); } };
  handle.dispatch('dragstart', { dataTransfer });
  assert.equal(card.classList.contains('cf-card-dragging'), true);
  assert.equal(dataTransfer.effectAllowed, 'move');
  assert.deepEqual(dataTransfer.setDataCalls, [['text/plain', 'a']]);
  handle.dispatch('dragend');
  assert.equal(card.classList.contains('cf-card-dragging'), false);

  editor.appendCardEditBar(card, specs.a);
  assert.equal(card.children.length, 1, 'appending again replaces the existing bar');

  const second = createCard('b');
  second.setAttribute('data-cf-base-height', '200px');
  second.style.height = '200px';
  editor.appendCardEditBar(second, specs.b);
  const secondBar = second.children[0];
  assert.equal(secondBar.children[1].disabled, false);
  assert.equal(secondBar.children[2].disabled, true);
  assert.equal(secondBar.children[3].children[3].classList.contains('cf-chip-active'), true);
  assert.equal(second.style.height, '232px');

  const missing = createCard('c');
  editor.appendCardEditBar(missing, { id: 'c' });
  assert.equal(missing.children.length, 0);
  assert.doesNotThrow(() => editor.appendCardEditBar(null, specs.a));
  assert.doesNotThrow(() => editor.appendCardEditBar(card, null));
});

test('syncCardEditBars strips bars, restores heights, and only adds bars while editing', () => {
  const dashboard = createElement('div');
  const cardA = createCard('a');
  cardA.setAttribute('data-cf-base-height', '140px');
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
  assert.equal(cardA.style.height, '140px');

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

test('initDashboardDragAndDrop wires guarded drag events and delegates reorder drops', () => {
  const dashboard = createElement('div');
  const cardA = createCard('a');
  const cardB = createCard('b');
  cardA.setAttribute('data-cf-base-height', '100px');
  cardB.rect = { top: 100, left: 50, width: 200, height: 100 };
  dashboard.appendChild(cardA);
  dashboard.appendChild(cardB);
  let editing = true;
  const { ctx, calls, specs } = createContext({
    getDashboard: () => dashboard,
    isEditing: () => editing,
  });
  const editor = layoutEditorApi.createLayoutEditor(ctx);
  editor.initDashboardDragAndDrop();
  assert.equal(dashboard.getAttribute('data-cf-dnd'), 'true');
  editor.initDashboardDragAndDrop();
  assert.equal(dashboard.listenerCount('dragover'), 1);
  assert.equal(dashboard.listenerCount('drop'), 1);

  const idleDragOver = dashboard.dispatch('dragover', { dataTransfer: {} });
  assert.equal(idleDragOver.defaultPrevented, undefined);

  editor.appendCardEditBar(cardA, specs.a);
  const handle = cardA.children[0].children[0];
  const dragTransfer = { setData() {} };
  handle.dispatch('dragstart', { dataTransfer: dragTransfer });
  assert.equal(cardA.classList.contains('cf-card-dragging'), true);

  const activeDragOver = dashboard.dispatch('dragover', { dataTransfer: {} });
  assert.equal(activeDragOver.defaultPrevented, true);
  assert.equal(activeDragOver.dataTransfer.dropEffect, 'move');

  const dropEvent = dashboard.dispatch('drop', { target: cardB, clientX: 60, clientY: 220 });
  assert.equal(dropEvent.defaultPrevented, true);
  assert.deepEqual(calls.pop(), ['reorder', 'a', 'b', cardB, 60, 220]);
  assert.equal(cardA.classList.contains('cf-card-dragging'), false);
  assert.equal(dashboard.querySelector('.cf-card-dragging'), null);

  const repeatDrop = dashboard.dispatch('drop', { target: cardB, clientX: 60, clientY: 220 });
  assert.equal(repeatDrop.defaultPrevented, undefined, 'drag state resets after a drop');

  handle.dispatch('dragstart', { dataTransfer: dragTransfer });
  const selfDrop = dashboard.dispatch('drop', { target: cardA, clientX: 60, clientY: 10 });
  assert.equal(selfDrop.defaultPrevented, true);
  assert.equal(calls.length, 0, 'dropping on the dragged card is ignored');
  assert.equal(cardA.classList.contains('cf-card-dragging'), false);

  handle.dispatch('dragstart', { dataTransfer: dragTransfer });
  dashboard.dispatch('drop', { target: dashboard, clientX: 7, clientY: 9 });
  assert.deepEqual(calls.pop(), ['reorder', 'a', '', null, 7, 9]);

  editing = false;
  handle.dispatch('dragstart', { dataTransfer: dragTransfer });
  const blockedDrop = dashboard.dispatch('drop', { target: cardB, clientX: 1, clientY: 2 });
  assert.equal(blockedDrop.defaultPrevented, undefined);
  assert.equal(calls.length, 0);
  handle.dispatch('dragend');
  assert.equal(cardA.classList.contains('cf-card-dragging'), false);
});
