import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlText = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const cssText = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');

// Verify 2-per-row + centered 5th chart layout in HTML & CSS
assert.equal(htmlText.includes('chart-card-wide'), false, '5th chart must not be wide');
assert.equal(htmlText.includes('chart-card-centered'), true, '5th chart must use centered class');
assert.match(cssText, /\.chart-card-centered\s*\{[^}]*width:\s*calc\(50% - var\(--space-4\) \/ 2\);[^}]*justify-self:\s*center;/s);
assert.match(cssText, /\.svg-chart-host\s*\{[^}]*aspect-ratio:\s*480\s*\/\s*265;/s);

class MockClassList {
  constructor() { this.set = new Set(); }
  add(...names) { for (const n of names) if (n) this.set.add(n); }
  remove(...names) { for (const n of names) this.set.delete(n); }
  toggle(name, force) {
    if (force === undefined) return this.set.has(name) ? (this.set.delete(name), false) : (this.set.add(name), true);
    return force ? (this.set.add(name), true) : (this.set.delete(name), false);
  }
  contains(name) { return this.set.has(name); }
  toString() { return [...this.set].join(' '); }
}

class MockNode {
  constructor(nodeType) { this.nodeType = nodeType; this.childNodes = []; this.parentNode = null; }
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
  append(...nodes) { for (const n of nodes) this.appendChild(typeof n === 'string' ? new MockText(n) : n); }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(val) { this.childNodes = val === '' ? [] : [new MockText(String(val))]; }
}

class MockText extends MockNode {
  constructor(text) { super(3); this._text = String(text); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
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
    this.classList = new MockClassList();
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
    this.classList = new MockClassList();
    for (const c of String(val).split(/\s+/).filter(Boolean)) this.classList.add(c);
  }
  get className() { return this.classList.toString(); }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
    if (k.startsWith('data-')) {
      const dsKey = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[dsKey] = String(v);
    }
  }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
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
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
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
  for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) if (el.id !== m[1]) return false;
  for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) if (!el.classList.contains(m[1])) return false;
  for (const m of rest.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
    const [, attr, val] = m;
    if (attr.startsWith('data-')) {
      const dsKey = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (val === undefined ? !(dsKey in el.dataset) : el.dataset[dsKey] !== val) return false;
    } else if (val === undefined ? el.getAttribute(attr) === null : el.getAttribute(attr) !== val) {
      return false;
    }
  }
  return true;
}

function matchesChain(el, parts) {
  if (!matchesSimpleSelector(el, parts[parts.length - 1])) return false;
  let cur = el.parentNode;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && cur.nodeType === 1 && !matchesSimpleSelector(cur, parts[i])) cur = cur.parentNode;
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
  setInterval: (fn, delay) => { const id = nextTimerId++; activeIntervals.set(id, { fn, delay }); return id; },
  clearInterval: (id) => { activeIntervals.delete(id); }
};

const { runRoundRobin, analyzeQuantumSensitivity } = await import(
  new URL('../js/scheduler.js', import.meta.url).href
);
await import(new URL('../js/app.js', import.meta.url).href);
for (const fn of docListeners.get('DOMContentLoaded') || []) fn();

const $ = (sel) => rootDoc.querySelector(sel);
const $$ = (sel) => rootDoc.querySelectorAll(sel);

const expectedCharts = [
  { id: '#chart-avg-waiting', yLabel: 'Average Waiting Time (time units)', colIdx: 1 },
  { id: '#chart-avg-turnaround', yLabel: 'Average Turnaround Time (time units)', colIdx: 2 },
  { id: '#chart-avg-response', yLabel: 'Average Response Time (time units)', colIdx: 3 },
  { id: '#chart-context-switches', yLabel: 'Number of Context Switches', colIdx: 4 },
  { id: '#chart-cpu-utilization', yLabel: 'CPU Utilization (%)', colIdx: 5 }
];

function verifyAnalysisMatchesInputs(scenarioName, processes, quantum) {
  const expectedSim = runRoundRobin(processes, quantum);
  const expectedAnalysis = analyzeQuantumSensitivity(processes);

  $('[data-nav-target="analysis"]').dispatchEvent({ type: 'click' });
  assert.equal($('#analysis-stale-banner').hidden, true, `${scenarioName}: stale banner must be hidden`);

  // Dataset summary
  assert.equal($('#analysis-dataset-summary').querySelectorAll('.dataset-chip').length, processes.length);

  // Overview
  const ovVals = $$('#analysis-overview-grid .kpi-value').map((n) => n.textContent);
  assert.deepEqual(ovVals, [
    String(processes.length),
    `Q = ${quantum} ms`,
    `${expectedSim.totalElapsedTime} ms`,
    `${expectedSim.cpuBusyTime} ms`,
    `${expectedSim.cpuIdleTime} ms`,
    `${expectedSim.metrics.cpuUtilization.toFixed(1)}%`,
    String(expectedSim.contextSwitches)
  ]);

  // Process-by-Process
  assert.equal($('#process-analysis-container').querySelectorAll('.process-analysis-card').length, processes.length);

  // Comparison table matches analyzeQuantumSensitivity
  const rows = $('#quantum-comparison-table tbody').querySelectorAll('tr');
  assert.equal(rows.length, 7);
  rows.forEach((row, idx) => {
    const comp = expectedAnalysis.comparisons[idx];
    const cells = row.querySelectorAll('td');
    assert.equal(cells[1].textContent, `${comp.metrics.averageWaitingTime.toFixed(2)} ms`);
    assert.equal(cells[2].textContent, `${comp.metrics.averageTurnaroundTime.toFixed(2)} ms`);
    assert.equal(cells[3].textContent, `${comp.metrics.averageResponseTime.toFixed(2)} ms`);
    assert.equal(cells[4].textContent, String(comp.contextSwitches));
    assert.equal(cells[5].textContent, `${comp.metrics.cpuUtilization.toFixed(1)}%`);
  });

  // Verify all 5 SVG charts: identical viewBox, X-axis label, Y-axis label, and values matching table!
  for (const ch of expectedCharts) {
    const svg = $(`${ch.id} svg.quantum-svg-chart`);
    assert.ok(svg, `${scenarioName}: missing SVG in ${ch.id}`);
    assert.equal(svg.getAttribute('viewBox'), '0 0 480 265');

    const texts = svg.querySelectorAll('text').map((t) => t.textContent);
    assert.equal(texts.includes('Time Quantum (Q)'), true, `${scenarioName}: missing X-axis label in ${ch.id}`);
    assert.equal(texts.includes(ch.yLabel), true, `${scenarioName}: missing Y-axis label "${ch.yLabel}" in ${ch.id}`);
    for (const cat of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'FCFS']) {
      assert.equal(texts.includes(cat), true, `${scenarioName}: missing X tick ${cat} in ${ch.id}`);
    }

    const bars = svg.querySelectorAll('.svg-bar-group');
    assert.equal(bars.length, 7);
    bars.forEach((bar, idx) => {
      const tableCellVal = rows[idx].querySelectorAll('td')[ch.colIdx].textContent;
      const numericFromTable = parseFloat(tableCellVal);
      const barValText = bar.querySelectorAll('text')[0].textContent;
      const numericFromBar = parseFloat(barValText);
      assert.ok(Math.abs(numericFromTable - numericFromBar) < 0.11, `${scenarioName} ${ch.id} bar ${idx}: table=${numericFromTable} vs bar=${numericFromBar}`);
      if (ch.id === '#chart-cpu-utilization') {
        assert.equal(barValText.endsWith('%'), true);
      }
    });
  }

  return {
    scenario: scenarioName,
    totalTime: expectedSim.totalElapsedTime,
    cpuUtil: Number(expectedSim.metrics.cpuUtilization.toFixed(1)),
    contextSwitches: expectedSim.contextSwitches,
    bestWT: expectedAnalysis.bestAverageWaitingTime.labels,
    bestRT: expectedAnalysis.bestAverageResponseTime.labels,
    fewestCS: expectedAnalysis.fewestContextSwitches.labels
  };
}

const scenarioReports = [];

// Scenario 1: Standard
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#preset-select').value = 'standard';
$('#preset-select').dispatchEvent({ type: 'change' });
scenarioReports.push(verifyAnalysisMatchesInputs('1. Standard', [
  { id: 'P1', arrivalTime: 0, burstTime: 5 },
  { id: 'P2', arrivalTime: 0, burstTime: 4 },
  { id: 'P3', arrivalTime: 0, burstTime: 2 }
], 2));

// Scenario 2: Staggered
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#preset-select').value = 'staggered';
$('#preset-select').dispatchEvent({ type: 'change' });
scenarioReports.push(verifyAnalysisMatchesInputs('2. Staggered', [
  { id: 'P1', arrivalTime: 0, burstTime: 5 },
  { id: 'P2', arrivalTime: 1, burstTime: 3 },
  { id: 'P3', arrivalTime: 2, burstTime: 4 },
  { id: 'P4', arrivalTime: 4, burstTime: 2 }
], 2));

// Scenario 3: CPU Idle
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#preset-select').value = 'cpu-idle';
$('#preset-select').dispatchEvent({ type: 'change' });
scenarioReports.push(verifyAnalysisMatchesInputs('3. CPU Idle', [
  { id: 'P1', arrivalTime: 0, burstTime: 3 },
  { id: 'P2', arrivalTime: 7, burstTime: 4 },
  { id: 'P3', arrivalTime: 10, burstTime: 2 }
], 2));

// Scenario 4: Small Quantum
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#preset-select').value = 'small-quantum';
$('#preset-select').dispatchEvent({ type: 'change' });
scenarioReports.push(verifyAnalysisMatchesInputs('4. Small Quantum', [
  { id: 'P1', arrivalTime: 0, burstTime: 6 },
  { id: 'P2', arrivalTime: 0, burstTime: 5 },
  { id: 'P3', arrivalTime: 0, burstTime: 4 }
], 1));

// Scenario 5: Custom dataset edited manually (IDs, ATs, BTs, Q=3)
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#preset-select').value = 'standard';
$('#preset-select').dispatchEvent({ type: 'change' });

const rows5 = $('.config-table tbody').querySelectorAll('tr');
const edits5 = [
  { id: 'JobA', at: '0', bt: '7' },
  { id: 'JobB', at: '2', bt: '4' },
  { id: 'JobC', at: '5', bt: '2' }
];
rows5.forEach((tr, i) => {
  const idIn = tr.querySelector('[data-field="id"]');
  const atIn = tr.querySelector('[data-field="arrival"]');
  const btIn = tr.querySelector('[data-field="burst"]');
  idIn.value = edits5[i].id; idIn.dispatchEvent({ type: 'input', target: idIn });
  atIn.value = edits5[i].at; atIn.dispatchEvent({ type: 'input', target: atIn });
  btIn.value = edits5[i].bt; btIn.dispatchEvent({ type: 'input', target: btIn });
});
$('#time-quantum').value = '3';
$('#time-quantum').dispatchEvent({ type: 'input', target: $('#time-quantum') });

// Verify stale banner appears BEFORE running simulation
$('[data-nav-target="analysis"]').dispatchEvent({ type: 'click' });
assert.equal($('#analysis-stale-banner').hidden, false);

// Run simulation and verify Scenario 5
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#run-simulation-btn').dispatchEvent({ type: 'click' });
scenarioReports.push(verifyAnalysisMatchesInputs('5. Custom Edited (JobA/B/C, Q=3)', [
  { id: 'JobA', arrivalTime: 0, burstTime: 7 },
  { id: 'JobB', arrivalTime: 2, burstTime: 4 },
  { id: 'JobC', arrivalTime: 5, burstTime: 2 }
], 3));

// Scenario 6: Custom dataset with different number of processes (5 processes)
$('[data-nav-target="simulator"]').dispatchEvent({ type: 'click' });
$('#add-process-btn').dispatchEvent({ type: 'click' });
$('#add-process-btn').dispatchEvent({ type: 'click' });
const rows6 = $('.config-table tbody').querySelectorAll('tr');
assert.equal(rows6.length, 5);
const p4At = rows6[3].querySelector('[data-field="arrival"]'); p4At.value = '1'; p4At.dispatchEvent({ type: 'input', target: p4At });
const p4Bt = rows6[3].querySelector('[data-field="burst"]'); p4Bt.value = '5'; p4Bt.dispatchEvent({ type: 'input', target: p4Bt });
const p5At = rows6[4].querySelector('[data-field="arrival"]'); p5At.value = '3'; p5At.dispatchEvent({ type: 'input', target: p5At });
const p5Bt = rows6[4].querySelector('[data-field="burst"]'); p5Bt.value = '3'; p5Bt.dispatchEvent({ type: 'input', target: p5Bt });
$('#run-simulation-btn').dispatchEvent({ type: 'click' });

scenarioReports.push(verifyAnalysisMatchesInputs('6. Custom 5-Process Workload', [
  { id: 'JobA', arrivalTime: 0, burstTime: 7 },
  { id: 'JobB', arrivalTime: 2, burstTime: 4 },
  { id: 'JobC', arrivalTime: 5, burstTime: 2 },
  { id: 'P4', arrivalTime: 1, burstTime: 5 },
  { id: 'P5', arrivalTime: 3, burstTime: 3 }
], 3));

// Test Apply to Simulator from Analysis
$('#quantum-comparison-table tbody').querySelectorAll('tr')[4].dispatchEvent({ type: 'click' }); // Q=5
$('#apply-quantum-btn').dispatchEvent({ type: 'click' });
assert.equal($('#view-simulator').hidden, false);
assert.equal($('#time-quantum').value, '5');

console.log(JSON.stringify({ status: 'STEP7_3_SIX_SCENARIOS_PASSED', scenarioReports }, null, 2));
