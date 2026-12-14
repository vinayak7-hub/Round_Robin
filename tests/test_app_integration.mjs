import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// 1. Static HTML & CSS checks for Step 7.2
const htmlText = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cssText = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');

assert.equal(htmlText.includes('data-nav-target="theory"'), false, 'Theory nav tab must be removed');
assert.equal(htmlText.includes('id="view-theory"'), false, 'Theory view must be removed');
assert.equal(htmlText.includes('app-sidebar'), false, 'Left sidebar must not exist');

// Verify Introduction contains A-F + Worked Example math
for (const expectedText of [
  'A. CPU Scheduling Fundamentals',
  'B. Round Robin Scheduling',
  'C. Important Scheduling Concepts',
  'D. Performance Metrics &amp; Formulas',
  'E. Advantages &amp; Disadvantages',
  'F. Worked Numerical Example',
  '5.33 ms',
  '9.00 ms',
  '2.00 ms'
]) {
  assert.equal(htmlText.includes(expectedText), true, `Missing Introduction content: ${expectedText}`);
}

// Verify button contrast & disabled state rules in CSS
assert.match(cssText, /\.btn-primary\s*\{[^}]*background-color:\s*var\(--accent-primary\);/s);
assert.match(cssText, /\.btn:disabled\s*\{[^}]*opacity:\s*0\.45;/s);
assert.match(cssText, /#btn-play\s*\{[^}]*background-color:\s*var\(--accent-primary\);/s);

class MockClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  add(...names) {
    for (const n of names) if (n) this.set.add(n);
  }
  remove(...names) {
    for (const n of names) this.set.delete(n);
  }
  toggle(name, force) {
    if (force === undefined) {
      if (this.set.has(name)) {
        this.set.delete(name);
        return false;
      }
      this.set.add(name);
      return true;
    }
    if (force) {
      this.set.add(name);
      return true;
    }
    this.set.delete(name);
    return false;
  }
  contains(name) {
    return this.set.has(name);
  }
  toString() {
    return [...this.set].join(' ');
  }
}

class MockNode {
  constructor(nodeType) {
    this.nodeType = nodeType;
    this.childNodes = [];
    this.parentNode = null;
  }
  appendChild(child) {
    if (child.nodeType === 11) {
      for (const c of [...child.childNodes]) this.appendChild(c);
      child.childNodes = [];
      return child;
    }
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  append(...nodes) {
    for (const n of nodes) this.appendChild(typeof n === 'string' ? new MockText(n) : n);
  }
  replaceChildren(...nodes) {
    this.childNodes = [];
    this.append(...nodes);
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(val) {
    this.childNodes = val === '' ? [] : [new MockText(String(val))];
  }
}

class MockText extends MockNode {
  constructor(text) {
    super(3);
    this._text = String(text);
  }
  get textContent() {
    return this._text;
  }
  set textContent(v) {
    this._text = String(v);
  }
}

class MockElement extends MockNode {
  constructor(tagName, namespaceURI = null) {
    super(1);
    this.tagName = namespaceURI ? tagName : tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
    this.id = '';
    this.attributes = {};
    this.style = {};
    this.dataset = {};
    this.classList = new MockClassList(this);
    this.listeners = new Map();
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this.title = '';
    this.tabIndex = -1;
    this.scrollTop = 0;
    this.scrollHeight = 120;
  }
  set className(val) {
    this.classList = new MockClassList(this);
    for (const c of String(val).split(/\s+/).filter(Boolean)) this.classList.add(c);
  }
  get className() {
    return this.classList.toString();
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k.startsWith('data-')) {
      const dsKey = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[dsKey] = String(v);
    }
  }
  getAttribute(k) {
    return this.attributes[k] ?? null;
  }
  removeAttribute(k) {
    delete this.attributes[k];
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(event) {
    event.target = event.target || this;
    let current = this;
    while (current) {
      const fns = current.listeners?.get(event.type) || [];
      for (const fn of fns) fn(event);
      current = current.parentNode;
    }
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (matchesSimpleSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  querySelectorAll(selector) {
    const parts = selector.trim().split(/\s+/);
    const matches = [];
    function walk(node) {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (matchesChain(child, parts)) matches.push(child);
          walk(child);
        }
      }
    }
    walk(this);
    return matches;
  }
}

function matchesSimpleSelector(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  let rest = sel;
  const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    if (el.id !== m[1]) return false;
  }
  for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!el.classList.contains(m[1])) return false;
  }
  for (const m of rest.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
    const [, attr, val] = m;
    if (attr.startsWith('data-')) {
      const dsKey = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (val === undefined) {
        if (!(dsKey in el.dataset)) return false;
      } else if (el.dataset[dsKey] !== val) {
        return false;
      }
    } else if (val === undefined) {
      if (el.getAttribute(attr) === null) return false;
    } else if (el.getAttribute(attr) !== val) {
      return false;
    }
  }
  return true;
}

function matchesChain(el, parts) {
  if (!matchesSimpleSelector(el, parts[parts.length - 1])) return false;
  let cur = el.parentNode;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && cur.nodeType === 1 && !matchesSimpleSelector(cur, parts[i])) {
      cur = cur.parentNode;
    }
    if (!cur || cur.nodeType !== 1) return false;
    cur = cur.parentNode;
  }
  return true;
}

const rootDoc = new MockElement('html');
const docListeners = new Map();

function el(tag, attrs = {}, children = []) {
  const node = new MockElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'id') node.id = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, v);
  }
  for (const ch of children) node.appendChild(ch);
  return node;
}

function buildMockDocument() {
  const kpiCards = Array.from({ length: 6 }, () =>
    el('article', { class: 'kpi-card' }, [
      el('span', { class: 'kpi-label' }),
      el('strong', { class: 'kpi-value' }),
      el('span', { class: 'kpi-meta' })
    ])
  );

  rootDoc.append(
    el('header', { class: 'top-navbar' }, [
      el('nav', { class: 'top-nav' }, [
        el('button', { class: 'nav-tab is-active', 'data-nav-target': 'home', 'aria-current': 'page' }),
        el('button', { class: 'nav-tab', 'data-nav-target': 'introduction' }),
        el('button', { class: 'nav-tab', 'data-nav-target': 'simulator' }),
        el('button', { class: 'nav-tab', 'data-nav-target': 'analysis' })
      ]),
      el('span', { id: 'system-status', class: 'status-badge is-ready' })
    ]),
    el('main', { class: 'main-views' }, [
      el('section', { id: 'view-home', class: 'app-view', 'data-view': 'home' }, [
        el('button', { id: 'home-explore-btn' }),
        el('button', { id: 'home-learn-btn' })
      ]),
      el('section', { id: 'view-introduction', class: 'app-view', 'data-view': 'introduction', hidden: true }),
      el('section', { id: 'view-simulator', class: 'app-view', 'data-view': 'simulator', hidden: true }, [
        el('section', { id: 'config-panel' }, [
          el('span', { class: 'badge-muted' }),
          el('select', { id: 'preset-select' }),
          el('input', { id: 'time-quantum', value: '2' }),
          el('aside', { id: 'preset-explanation' }, [
            el('strong', { id: 'preset-explanation-title' }),
            el('p', { id: 'preset-explanation-text' })
          ]),
          el('table', { class: 'config-table' }, [el('tbody')]),
          el('div', { id: 'config-validation-message', hidden: true }),
          el('div', { id: 'playback-controls' }, [
            el('button', { id: 'add-process-btn' }),
            el('button', { id: 'reset-btn' }),
            el('button', { id: 'run-simulation-btn' }),
            el('span', { class: 'time-value' }),
            el('button', { id: 'btn-play' }),
            el('button', { id: 'btn-pause' }),
            el('button', { id: 'btn-prev-step' }),
            el('button', { id: 'btn-next-step' }),
            el('button', { id: 'btn-restart' }),
            el('select', { id: 'playback-speed-select' })
          ])
        ]),
        el('section', { id: 'execution-arena' }, [
          el('span', { class: 'badge-accent' }),
          el('div', { class: 'lane-not-arrived' }, [el('span', { class: 'lane-count' }), el('div', { class: 'lane-cards' })]),
          el('div', { class: 'lane-ready' }, [el('span', { class: 'lane-count' }), el('div', { class: 'lane-cards' })]),
          el('div', { class: 'lane-cpu' }, [el('span', { class: 'lane-count' }), el('div', { class: 'lane-cards' })]),
          el('div', { class: 'lane-completed' }, [el('span', { class: 'lane-count' }), el('div', { class: 'lane-cards' })])
        ]),
        el('section', { id: 'gantt-panel' }, [
          el('ul', { class: 'gantt-legend' }),
          el('div', { id: 'gantt-chart-container' })
        ]),
        el('section', { id: 'execution-trace' }, [
          el('span', { class: 'badge-muted' }),
          el('ol', { class: 'trace-timeline' })
        ]),
        el('section', { id: 'metrics-panel' }, [
          el('span', { class: 'badge-muted' }),
          el('div', { class: 'kpi-grid' }, kpiCards)
        ]),
        el('section', { id: 'results-panel' }, [
          el('span', { class: 'badge-muted' }),
          el('table', { class: 'results-table' }, [el('tbody')])
        ])
      ]),
      el('section', { id: 'view-analysis', class: 'app-view', 'data-view': 'analysis', hidden: true }, [
        el('div', { id: 'analysis-dataset-summary' }),
        el('div', { id: 'selected-quantum-indicator' }),
        el('button', { id: 'apply-quantum-btn' }),
        el('div', { id: 'analysis-stale-banner', hidden: true }, [
          el('button', { id: 'recalculate-analysis-btn' })
        ]),
        el('span', { id: 'analysis-sim-quantum-badge' }),
        el('div', { id: 'analysis-overview-grid' }),
        el('span', { id: 'process-analysis-count' }),
        el('div', { id: 'process-analysis-container' }),
        el('ul', { id: 'analysis-gantt-legend' }),
        el('div', { id: 'analysis-gantt-container' }),
        el('div', { id: 'analysis-gantt-summary' }),
        el('div', { id: 'analysis-metrics-breakdown' }),
        el('table', { id: 'quantum-comparison-table', class: 'analyzer-table' }, [el('tbody')]),
        el('div', { id: 'chart-avg-waiting' }),
        el('div', { id: 'chart-avg-turnaround' }),
        el('div', { id: 'chart-avg-response' }),
        el('div', { id: 'chart-context-switches' }),
        el('div', { id: 'chart-cpu-utilization' }),
        el('div', { id: 'optima-cards-grid' }),
        el('ul', { id: 'analysis-insights-list' })
      ])
    ])
  );
}

buildMockDocument();

let nextTimerId = 1;
const activeIntervals = new Map();

globalThis.HTMLInputElement = MockElement;
globalThis.document = {
  createElement: (tag) => new MockElement(tag),
  createElementNS: (ns, tag) => new MockElement(tag, ns),
  createTextNode: (txt) => new MockText(txt),
  createDocumentFragment: () => new MockNode(11),
  getElementById: (id) => rootDoc.querySelector(`#${id}`),
  querySelector: (sel) => rootDoc.querySelector(sel),
  querySelectorAll: (sel) => rootDoc.querySelectorAll(sel),
  addEventListener: (type, fn) => {
    if (!docListeners.has(type)) docListeners.set(type, []);
    docListeners.get(type).push(fn);
  }
};

globalThis.window = {
  setInterval: (fn, delay) => {
    const id = nextTimerId++;
    activeIntervals.set(id, { fn, delay });
    return id;
  },
  clearInterval: (id) => {
    activeIntervals.delete(id);
  }
};

const appUrl = new URL('../js/app.js', import.meta.url).href;
await import(appUrl);
for (const fn of docListeners.get('DOMContentLoaded') || []) fn();

const $ = (sel) => rootDoc.querySelector(sel);
const $$ = (sel) => rootDoc.querySelectorAll(sel);

function assertOnlyViewVisible(expectedView) {
  const views = $$('.app-view');
  assert.equal(views.length, 4);
  assert.deepEqual(views.map((v) => v.dataset.view), ['home', 'introduction', 'simulator', 'analysis']);
  const visible = views.filter((v) => !v.hidden).map((v) => v.dataset.view);
  assert.deepEqual(visible, [expectedView]);
}

// 1. Verify 4 tabs & initial Home view
assertOnlyViewVisible('home');
assert.deepEqual($$('.nav-tab').map((t) => t.dataset.navTarget), ['home', 'introduction', 'simulator', 'analysis']);

$('#home-learn-btn').dispatchEvent({ type: 'click' });
assertOnlyViewVisible('introduction');

$('#home-explore-btn').dispatchEvent({ type: 'click' });
assertOnlyViewVisible('simulator');

// 2. Advance simulator playback & switch to Analysis -> verify all Simulation-Specific sections
$('#btn-next-step').dispatchEvent({ type: 'click' });
assert.equal($('#playback-controls .time-value').textContent, '01 / 11 ms');

$('[data-nav-target="analysis"]').dispatchEvent({ type: 'click' });
assertOnlyViewVisible('analysis');
assert.equal($('#analysis-stale-banner').hidden, true);
assert.equal($('#analysis-overview-grid').querySelectorAll('.kpi-card').length, 7);
assert.equal($('#process-analysis-container').querySelectorAll('.process-analysis-card').length, 3);
assert.equal($('#analysis-gantt-container').querySelectorAll('.gantt-block').length, 6);
assert.equal($('#analysis-metrics-breakdown').querySelectorAll('.metric-analysis-card').length, 6);
assert.equal($('#quantum-comparison-table tbody').querySelectorAll('tr').length, 7);

// Interactive Gantt block click highlights matching process card
$('#analysis-gantt-container').querySelectorAll('.gantt-block')[1].dispatchEvent({ type: 'click' });
assert.equal($('#process-analysis-container').querySelectorAll('.is-highlighted-process').length, 1);

// 3. Edit Simulator input without running -> Analysis must flag stale & Refresh Analysis recalculates
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
assert.equal($('#playback-controls .time-value').textContent, '01 / 11 ms');

$('#add-process-btn').dispatchEvent({ type: 'click' });
$('[data-nav-target="analysis"]').dispatchEvent({ type: 'click' });
assert.equal($('#analysis-stale-banner').hidden, false, 'Stale banner must appear when inputs changed');

$('#recalculate-analysis-btn').dispatchEvent({ type: 'click' });
assert.equal($('#analysis-stale-banner').hidden, true, 'Stale banner must clear after recalculation');
assert.equal($('#process-analysis-container').querySelectorAll('.process-analysis-card').length, 4);
assert.equal($('#analysis-dataset-summary').querySelectorAll('.dataset-chip').length, 4);

console.log('STEP7_2_ALL_VERIFIED');
