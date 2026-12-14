/**
 * Round Robin CPU Scheduling Simulator — Application Controller
 *
 * Manages centralized application state across separated concerns:
 * - Top-bar navigation across 5 views (Home, Introduction, Theory & Concepts, Simulator, Analysis)
 * - Process configuration, sample preset explanations & validation
 * - Simulation execution via scheduler.js
 * - Snapshot-driven simulator playback
 * - Quantum Sensitivity Analysis & native SVG charts via charts.js
 */

import {
  SCHEDULER_MODULE,
  EVENT_TYPES,
  getSchedulerStatus,
  validateInput,
  runRoundRobin,
  analyzeQuantumSensitivity
} from './scheduler.js';
import {
  CHARTS_MODULE,
  getChartsStatus,
  createSvgElement,
  renderAllQuantumCharts
} from './charts.js';

const BASE_TICK_INTERVAL_MS = 800;
const VALID_VIEWS = Object.freeze(['home', 'introduction', 'simulator', 'analysis']);

const PRESETS = Object.freeze({
  standard: {
    label: 'Standard',
    explanationTitle: 'Standard Case',
    explanationText:
      'All processes (P1, P2, P3) arrive together at t = 0 with Q = 2. Demonstrates baseline FIFO Ready Queue rotation and fair time-slicing when multiple processes compete from the start.',
    timeQuantum: 2,
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 5 },
      { id: 'P2', arrivalTime: 0, burstTime: 4 },
      { id: 'P3', arrivalTime: 0, burstTime: 2 }
    ]
  },
  staggered: {
    label: 'Staggered',
    explanationTitle: 'Staggered Arrival Case',
    explanationText:
      'Processes enter the Ready Queue at different arrival times (t = 0, 1, 2, 4). Demonstrates how new arrivals join the queue while existing processes run or get preempted.',
    timeQuantum: 2,
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 5 },
      { id: 'P2', arrivalTime: 1, burstTime: 3 },
      { id: 'P3', arrivalTime: 2, burstTime: 4 },
      { id: 'P4', arrivalTime: 4, burstTime: 2 }
    ]
  },
  'cpu-idle': {
    label: 'CPU Idle',
    explanationTitle: 'CPU Idle Case',
    explanationText:
      'Long gaps exist between process arrivals (t = 0, 7, 10). Demonstrates what happens when no process is available in the Ready Queue and the CPU remains idle until the next arrival.',
    timeQuantum: 2,
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 3 },
      { id: 'P2', arrivalTime: 7, burstTime: 4 },
      { id: 'P3', arrivalTime: 10, burstTime: 2 }
    ]
  },
  'small-quantum': {
    label: 'Small Quantum',
    explanationTitle: 'Small Quantum Case',
    explanationText:
      'Uses a smaller Time Quantum (Q = 1) with simultaneous arrivals. Demonstrates how frequent time-slice expirations increase context switches and change responsiveness.',
    timeQuantum: 1,
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 6 },
      { id: 'P2', arrivalTime: 0, burstTime: 5 },
      { id: 'P3', arrivalTime: 0, burstTime: 4 }
    ]
  }
});

const CUSTOM_EXPLANATION = Object.freeze({
  title: 'Custom Workload',
  text: 'Custom process parameters or Time Quantum configured. Press Run Simulation to execute the scheduler and update snapshots, trace, and metrics.'
});

const EXTENDED_COLORS = Object.freeze([
  { color: '#db2777', soft: '#fdf2f8' },
  { color: '#4f46e5', soft: '#eef2ff' },
  { color: '#0d9488', soft: '#f0fdfa' },
  { color: '#ea580c', soft: '#fff7ed' },
  { color: '#65a30d', soft: '#f7fee7' }
]);

const EVENT_STYLE_MAP = Object.freeze({
  [EVENT_TYPES.PROCESS_ARRIVAL]: {
    itemClass: 'event-arrival',
    tagClass: 'tag-arrival',
    label: 'Arrival'
  },
  [EVENT_TYPES.CPU_ALLOCATION]: {
    itemClass: 'event-execution',
    tagClass: 'tag-execution',
    label: 'CPU Allocation'
  },
  [EVENT_TYPES.QUANTUM_EXPIRATION]: {
    itemClass: 'event-preemption',
    tagClass: 'tag-preemption',
    label: 'Quantum Expired'
  },
  [EVENT_TYPES.PREEMPTION]: {
    itemClass: 'event-preemption',
    tagClass: 'tag-preemption',
    label: 'Preemption'
  },
  [EVENT_TYPES.PROCESS_COMPLETION]: {
    itemClass: 'event-completion',
    tagClass: 'tag-completion',
    label: 'Completion'
  },
  [EVENT_TYPES.CPU_IDLE]: {
    itemClass: 'event-idle',
    tagClass: 'tag-idle',
    label: 'CPU Idle'
  }
});

function clonePreset(presetKey) {
  const preset = PRESETS[presetKey] || PRESETS.standard;
  return {
    presetKey: PRESETS[presetKey] ? presetKey : 'standard',
    timeQuantum: preset.timeQuantum,
    processes: preset.processes.map((proc) => ({ ...proc }))
  };
}

function createInitialState() {
  return {
    modules: {
      scheduler: SCHEDULER_MODULE,
      charts: CHARTS_MODULE
    },
    navigation: {
      activeView: 'home'
    },
    config: clonePreset('standard'),
    simulation: null,
    analysis: {
      result: null,
      analyzedProcesses: [],
      selectedQuantum: 2,
      selectedLabel: 'Q = 2',
      isStale: false,
      highlightedProcessId: null
    },
    processColorMap: new Map(),
    playback: {
      currentIndex: 0,
      isPlaying: false,
      speed: 1,
      timerId: null
    }
  };
}

function parseIntegerOrRaw(rawValue) {
  const trimmed = String(rawValue).trim();
  if (trimmed === '') {
    return NaN;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

function formatTwoDigits(value) {
  return String(value).padStart(2, '0');
}

function getProcessVisualStyle(index) {
  if (index >= 0 && index < 5) {
    return {
      slotClass: `pid-p${index + 1}`,
      blockClass: `block-p${index + 1}`,
      swatchClass: `pid-p${index + 1}-bg`,
      customColor: null
    };
  }
  const extended = EXTENDED_COLORS[(index - 5) % EXTENDED_COLORS.length];
  return {
    slotClass: '',
    blockClass: '',
    swatchClass: '',
    customColor: extended
  };
}

function buildColorMap(processes) {
  const map = new Map();
  processes.forEach((proc, idx) => {
    const pid = proc.processId ?? proc.id;
    map.set(pid, getProcessVisualStyle(idx));
  });
  return map;
}

function createPidPill(processId, colorMap) {
  const pill = document.createElement('span');
  pill.className = 'pid-pill';

  const visual = colorMap.get(processId);
  if (visual?.slotClass) {
    pill.classList.add(visual.slotClass);
  } else if (visual?.customColor) {
    pill.style.color = visual.customColor.color;
    pill.style.backgroundColor = visual.customColor.soft;
  } else {
    pill.classList.add('pid-p1');
  }

  const dot = document.createElement('span');
  dot.className = 'pid-dot';
  dot.setAttribute('aria-hidden', 'true');

  pill.appendChild(dot);
  pill.appendChild(document.createTextNode(processId));
  return pill;
}

function resolveInitialAnalysisSelection(analysisResult, activeQuantum) {
  const exactQuantum = analysisResult.comparisons.find(
    (c) => !c.isFcfsEquivalent && c.quantum === activeQuantum
  );
  if (exactQuantum) {
    return {
      selectedQuantum: exactQuantum.quantum,
      selectedLabel: exactQuantum.label
    };
  }

  const fcfs = analysisResult.comparisons.find((c) => c.isFcfsEquivalent);
  if (fcfs && activeQuantum >= fcfs.quantum) {
    return {
      selectedQuantum: fcfs.quantum,
      selectedLabel: fcfs.label
    };
  }

  return {
    selectedQuantum: activeQuantum,
    selectedLabel: `Q = ${activeQuantum}`
  };
}

function initApp() {
  const appState = createInitialState();

  const dom = {
    navButtons: document.querySelectorAll('.nav-tab[data-nav-target]'),
    views: document.querySelectorAll('.app-view[data-view]'),
    systemStatus: document.getElementById('system-status'),
    simStatusPill: document.getElementById('sim-status-pill'),

    homeExploreBtn: document.getElementById('home-explore-btn'),
    homeLearnBtn: document.getElementById('home-learn-btn'),

    presetSelect: document.getElementById('preset-select'),
    presetExplanationTitle: document.getElementById('preset-explanation-title'),
    presetExplanationText: document.getElementById('preset-explanation-text'),
    timeQuantumInput: document.getElementById('time-quantum'),
    configCountBadge: document.querySelector('#config-panel .badge-muted'),
    configTableBody: document.querySelector('.config-table tbody'),
    validationMessage: document.getElementById('config-validation-message'),
    addProcessBtn: document.getElementById('add-process-btn'),
    resetBtn: document.getElementById('reset-btn'),
    runSimulationBtn: document.getElementById('run-simulation-btn'),

    arenaSnapshotBadge: document.querySelector('#execution-arena .badge-accent'),
    notArrivedCount: document.querySelector('.lane-not-arrived .lane-count'),
    notArrivedCards: document.querySelector('.lane-not-arrived .lane-cards'),
    readyCount: document.querySelector('.lane-ready .lane-count'),
    readyCards: document.querySelector('.lane-ready .lane-cards'),
    cpuCount: document.querySelector('.lane-cpu .lane-count'),
    cpuCards: document.querySelector('.lane-cpu .lane-cards'),
    completedCount: document.querySelector('.lane-completed .lane-count'),
    completedCards: document.querySelector('.lane-completed .lane-cards'),

    simTimeValue: document.querySelector('#playback-controls .time-value'),
    restartBtn: document.getElementById('btn-restart'),
    prevStepBtn: document.getElementById('btn-prev-step'),
    playBtn: document.getElementById('btn-play'),
    pauseBtn: document.getElementById('btn-pause'),
    nextStepBtn: document.getElementById('btn-next-step'),
    playbackSpeedSelect: document.getElementById('playback-speed-select'),

    ganttLegend: document.querySelector('#gantt-panel .gantt-legend'),
    ganttContainer: document.getElementById('gantt-chart-container'),

    traceCountBadge: document.querySelector('#execution-trace .badge-muted'),
    traceTimeline: document.querySelector('#execution-trace .trace-timeline'),

    metricsQuantumBadge: document.querySelector('#metrics-panel .badge-muted'),
    kpiCards: document.querySelectorAll('#metrics-panel .kpi-card'),

    resultsCountBadge: document.querySelector('#results-panel .badge-muted'),
    resultsTableBody: document.querySelector('#results-panel .results-table tbody'),

    analysisDatasetSummary: document.getElementById('analysis-dataset-summary'),
    analysisStaleBanner: document.getElementById('analysis-stale-banner'),
    recalculateAnalysisBtn: document.getElementById('recalculate-analysis-btn'),
    analysisSimQuantumBadge: document.getElementById('analysis-sim-quantum-badge'),
    analysisOverviewGrid: document.getElementById('analysis-overview-grid'),
    processAnalysisCount: document.getElementById('process-analysis-count'),
    processAnalysisContainer: document.getElementById('process-analysis-container'),
    analysisGanttLegend: document.getElementById('analysis-gantt-legend'),
    analysisGanttContainer: document.getElementById('analysis-gantt-container'),
    analysisGanttSummary: document.getElementById('analysis-gantt-summary'),
    analysisMetricsBreakdown: document.getElementById('analysis-metrics-breakdown'),
    selectedQuantumIndicator: document.getElementById('selected-quantum-indicator'),
    applyQuantumBtn: document.getElementById('apply-quantum-btn'),
    comparisonTableBody: document.querySelector('#quantum-comparison-table tbody'),
    quantumCharts: {
      waitingTime: document.getElementById('chart-avg-waiting'),
      turnaroundTime: document.getElementById('chart-avg-turnaround'),
      responseTime: document.getElementById('chart-avg-response'),
      contextSwitches: document.getElementById('chart-context-switches'),
      cpuUtilization: document.getElementById('chart-cpu-utilization')
    },
    optimaGrid: document.getElementById('optima-cards-grid'),
    insightsList: document.getElementById('analysis-insights-list')
  };

  function setSystemStatus(text, variant = 'ready') {
    const targets = [dom.systemStatus, dom.simStatusPill].filter(Boolean);
    for (const el of targets) {
      el.classList.remove('is-ready');
      el.style.color = '';
      el.style.backgroundColor = '';
      el.style.borderColor = '';

      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.setAttribute('aria-hidden', 'true');

      el.replaceChildren(dot, document.createTextNode(text));

      if (variant === 'ready') {
        el.classList.add('is-ready');
      } else if (variant === 'running') {
        el.style.color = 'var(--accent-primary)';
        el.style.backgroundColor = 'var(--accent-soft)';
        el.style.borderColor = 'var(--accent-border)';
      } else if (variant === 'error') {
        el.style.color = 'var(--danger-text)';
        el.style.backgroundColor = 'var(--danger-bg)';
        el.style.borderColor = '#fecaca';
      }
    }
  }

  function navigateTo(viewName) {
    if (!VALID_VIEWS.includes(viewName)) {
      return;
    }

    appState.navigation.activeView = viewName;

    for (const btn of dom.navButtons) {
      const isMatch = btn.dataset.navTarget === viewName;
      btn.classList.toggle('is-active', isMatch);
      if (isMatch) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }

    for (const viewEl of dom.views) {
      const isMatch = viewEl.dataset.view === viewName;
      viewEl.hidden = !isMatch;
    }

    if (viewName === 'analysis') {
      renderQuantumAnalysisPage();
    }
  }

  function renderPresetExplanation() {
    const preset = PRESETS[appState.config.presetKey];
    const title = preset ? preset.explanationTitle : CUSTOM_EXPLANATION.title;
    const text = preset ? preset.explanationText : CUSTOM_EXPLANATION.text;

    if (dom.presetExplanationTitle) {
      dom.presetExplanationTitle.textContent = title;
    }
    if (dom.presetExplanationText) {
      dom.presetExplanationText.textContent = text;
    }
  }

  function showValidationErrors(errors) {
    if (!dom.validationMessage) {
      return;
    }
    if (!errors || errors.length === 0) {
      dom.validationMessage.hidden = true;
      dom.validationMessage.replaceChildren();
      return;
    }

    dom.validationMessage.hidden = false;
    dom.validationMessage.style.padding = '0.625rem 0.75rem';
    dom.validationMessage.style.borderRadius = 'var(--radius-sm)';
    dom.validationMessage.style.backgroundColor = 'var(--danger-bg)';
    dom.validationMessage.style.border = '1px solid #fecaca';
    dom.validationMessage.style.color = 'var(--danger-text)';
    dom.validationMessage.style.fontSize = '0.8125rem';

    const list = document.createElement('ul');
    list.style.margin = '0';
    list.style.paddingLeft = '1.125rem';
    for (const msg of errors) {
      const li = document.createElement('li');
      li.textContent = msg;
      list.appendChild(li);
    }
    dom.validationMessage.replaceChildren(list);
  }

  function clearPlaybackTimer() {
    if (appState.playback.timerId !== null) {
      window.clearInterval(appState.playback.timerId);
      appState.playback.timerId = null;
    }
  }

  function updatePlaybackControlsUI() {
    const sim = appState.simulation;
    const totalTicks = sim ? sim.totalElapsedTime : 0;
    const maxIndex = sim ? sim.snapshots.length - 1 : 0;
    const currentIndex = sim ? appState.playback.currentIndex : 0;
    const isPlaying = appState.playback.isPlaying;

    if (dom.simTimeValue) {
      const currentSpan = document.createTextNode(`${formatTwoDigits(currentIndex)} `);
      const totalSpan = document.createElement('span');
      totalSpan.className = 'time-total';
      totalSpan.textContent = `/ ${totalTicks} ms`;
      dom.simTimeValue.replaceChildren(currentSpan, totalSpan);
    }

    if (dom.restartBtn) dom.restartBtn.disabled = !sim;
    if (dom.prevStepBtn) dom.prevStepBtn.disabled = !sim || currentIndex <= 0;
    if (dom.nextStepBtn) dom.nextStepBtn.disabled = !sim || currentIndex >= maxIndex;
    if (dom.playBtn) dom.playBtn.disabled = !sim || isPlaying;
    if (dom.pauseBtn) dom.pauseBtn.disabled = !sim || !isPlaying;
  }

  function pauseSimulation() {
    clearPlaybackTimer();
    appState.playback.isPlaying = false;
    updatePlaybackControlsUI();

    if (appState.simulation) {
      const isComplete = appState.playback.currentIndex >= appState.simulation.snapshots.length - 1;
      setSystemStatus(isComplete ? 'Simulation Complete' : 'Paused', 'ready');
    }
  }

  function playSimulation() {
    const sim = appState.simulation;
    if (!sim || sim.snapshots.length === 0) {
      return;
    }

    clearPlaybackTimer();

    const maxIndex = sim.snapshots.length - 1;
    if (appState.playback.currentIndex >= maxIndex) {
      appState.playback.currentIndex = 0;
      renderCurrentSnapshotViews();
    }

    appState.playback.isPlaying = true;
    updatePlaybackControlsUI();
    setSystemStatus('Playback Running', 'running');

    const delayMs = Math.max(80, Math.round(BASE_TICK_INTERVAL_MS / appState.playback.speed));
    appState.playback.timerId = window.setInterval(() => {
      if (appState.playback.currentIndex >= maxIndex) {
        pauseSimulation();
        return;
      }

      appState.playback.currentIndex += 1;
      renderCurrentSnapshotViews();

      if (appState.playback.currentIndex >= maxIndex) {
        pauseSimulation();
      }
    }, delayMs);
  }

  function stepPlayback(delta) {
    const sim = appState.simulation;
    if (!sim || sim.snapshots.length === 0) {
      return;
    }

    if (appState.playback.isPlaying) {
      pauseSimulation();
    }

    const maxIndex = sim.snapshots.length - 1;
    const nextIndex = Math.max(0, Math.min(maxIndex, appState.playback.currentIndex + delta));
    appState.playback.currentIndex = nextIndex;
    renderCurrentSnapshotViews();
    setSystemStatus(nextIndex >= maxIndex ? 'Simulation Complete' : 'Step Mode', 'ready');
  }

  function restartPlayback() {
    if (!appState.simulation) {
      return;
    }
    pauseSimulation();
    appState.playback.currentIndex = 0;
    renderCurrentSnapshotViews();
    setSystemStatus('System Ready', 'ready');
  }

  function readProcessInputs() {
    const processes = [];
    if (dom.configTableBody) {
      const rows = dom.configTableBody.querySelectorAll('tr');
      for (const row of rows) {
        const idInput = row.querySelector('[data-field="id"]');
        const arrivalInput = row.querySelector('[data-field="arrival"]');
        const burstInput = row.querySelector('[data-field="burst"]');

        processes.push({
          id: idInput ? idInput.value.trim() : '',
          arrivalTime: arrivalInput ? parseIntegerOrRaw(arrivalInput.value) : NaN,
          burstTime: burstInput ? parseIntegerOrRaw(burstInput.value) : NaN
        });
      }
    }

    const timeQuantum = dom.timeQuantumInput
      ? parseIntegerOrRaw(dom.timeQuantumInput.value)
      : NaN;

    return { processes, timeQuantum };
  }

  function renderProcessTable() {
    if (!dom.configTableBody) {
      return;
    }

    if (dom.presetSelect) {
      dom.presetSelect.value = appState.config.presetKey;
    }
    if (dom.timeQuantumInput) {
      dom.timeQuantumInput.value = String(appState.config.timeQuantum);
    }

    renderPresetExplanation();

    const processes = appState.config.processes;
    if (dom.configCountBadge) {
      dom.configCountBadge.textContent = `${processes.length} ${processes.length === 1 ? 'Process' : 'Processes'}`;
    }

    const fragment = document.createDocumentFragment();

    processes.forEach((proc, idx) => {
      const tr = document.createElement('tr');
      const visual = getProcessVisualStyle(idx);

      const tdId = document.createElement('td');
      const idWrapper = document.createElement('div');
      idWrapper.style.display = 'inline-flex';
      idWrapper.style.alignItems = 'center';
      idWrapper.style.gap = '0.375rem';

      const dot = document.createElement('span');
      dot.className = 'pid-dot';
      dot.setAttribute('aria-hidden', 'true');
      if (visual.slotClass) {
        dot.style.backgroundColor = `var(--pid-p${idx + 1})`;
      } else if (visual.customColor) {
        dot.style.backgroundColor = visual.customColor.color;
      }

      const idInput = document.createElement('input');
      idInput.type = 'text';
      idInput.className = 'table-input';
      idInput.dataset.field = 'id';
      idInput.dataset.index = String(idx);
      idInput.value = proc.id;
      idInput.setAttribute('aria-label', `Process ${idx + 1} ID`);
      idInput.style.fontFamily = 'var(--font-mono)';
      idInput.style.fontWeight = '600';
      idInput.style.fontSize = '0.8125rem';
      idInput.style.border = '1px solid var(--border-strong)';
      idInput.style.borderRadius = 'var(--radius-sm)';
      idInput.style.color = 'var(--text-primary)';
      idInput.style.backgroundColor = 'var(--bg-surface)';

      idWrapper.append(dot, idInput);
      tdId.appendChild(idWrapper);

      const tdAt = document.createElement('td');
      const atInput = document.createElement('input');
      atInput.type = 'number';
      atInput.className = 'table-input';
      atInput.min = '0';
      atInput.step = '1';
      atInput.dataset.field = 'arrival';
      atInput.dataset.index = String(idx);
      atInput.value = Number.isNaN(proc.arrivalTime) ? '' : String(proc.arrivalTime);
      atInput.setAttribute('aria-label', `${proc.id || `Process ${idx + 1}`} Arrival Time`);
      tdAt.appendChild(atInput);

      const tdBt = document.createElement('td');
      const btInput = document.createElement('input');
      btInput.type = 'number';
      btInput.className = 'table-input';
      btInput.min = '1';
      btInput.step = '1';
      btInput.dataset.field = 'burst';
      btInput.dataset.index = String(idx);
      btInput.value = Number.isNaN(proc.burstTime) ? '' : String(proc.burstTime);
      btInput.setAttribute('aria-label', `${proc.id || `Process ${idx + 1}`} Burst Time`);
      tdBt.appendChild(btInput);

      const tdAction = document.createElement('td');
      tdAction.className = 'col-action';
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-icon-remove';
      removeBtn.dataset.action = 'remove';
      removeBtn.dataset.index = String(idx);
      removeBtn.setAttribute('aria-label', `Remove process ${proc.id || idx + 1}`);
      removeBtn.title = `Remove ${proc.id || 'process'}`;
      removeBtn.textContent = '\u00D7';
      tdAction.appendChild(removeBtn);

      tr.append(tdId, tdAt, tdBt, tdAction);
      fragment.appendChild(tr);
    });

    dom.configTableBody.replaceChildren(fragment);
  }

  function createEmptyLaneCard(text) {
    const empty = document.createElement('p');
    empty.className = 'panel-description';
    empty.textContent = text;
    return empty;
  }

  function renderExecutionState() {
    const sim = appState.simulation;
    if (!sim || sim.snapshots.length === 0) {
      return;
    }

    const snapshot = sim.snapshots[appState.playback.currentIndex];
    const processMap = new Map(sim.processResults.map((p) => [p.processId, p]));

    if (dom.arenaSnapshotBadge) {
      dom.arenaSnapshotBadge.textContent = `Snapshot @ t = ${snapshot.time} ms`;
    }

    if (dom.notArrivedCount && dom.notArrivedCards) {
      dom.notArrivedCount.textContent = String(snapshot.notArrived.length);
      if (snapshot.notArrived.length === 0) {
        dom.notArrivedCards.replaceChildren(createEmptyLaneCard('All processes arrived'));
      } else {
        const frag = document.createDocumentFragment();
        for (const pid of snapshot.notArrived) {
          const proc = processMap.get(pid);
          const card = document.createElement('article');
          card.className = 'process-card card-muted';

          const top = document.createElement('div');
          top.className = 'process-card-top';
          const tag = document.createElement('span');
          tag.className = 'process-state-tag';
          tag.textContent = `AT: ${proc.arrivalTime} ms`;
          top.append(createPidPill(pid, appState.processColorMap), tag);

          const meta = document.createElement('div');
          meta.className = 'process-card-meta';
          const burstSpan = document.createElement('span');
          burstSpan.textContent = 'Burst: ';
          const burstStrong = document.createElement('strong');
          burstStrong.textContent = `${proc.burstTime} ms`;
          burstSpan.appendChild(burstStrong);

          const remSpan = document.createElement('span');
          remSpan.textContent = 'Remaining: ';
          const remStrong = document.createElement('strong');
          remStrong.textContent = `${snapshot.remainingBurst[pid]} ms`;
          remSpan.appendChild(remStrong);

          meta.append(burstSpan, remSpan);
          card.append(top, meta);
          frag.appendChild(card);
        }
        dom.notArrivedCards.replaceChildren(frag);
      }
    }

    if (dom.readyCount && dom.readyCards) {
      dom.readyCount.textContent = String(snapshot.readyQueue.length);
      if (snapshot.readyQueue.length === 0) {
        dom.readyCards.replaceChildren(createEmptyLaneCard('Ready Queue empty'));
      } else {
        const frag = document.createDocumentFragment();
        snapshot.readyQueue.forEach((pid, queueIdx) => {
          const proc = processMap.get(pid);
          const rem = snapshot.remainingBurst[pid];

          const card = document.createElement('article');
          card.className = 'process-card';

          const top = document.createElement('div');
          top.className = 'process-card-top';
          const orderTag = document.createElement('span');
          orderTag.className = 'queue-order';
          orderTag.textContent = queueIdx === 0 ? 'Next #1' : `Queue #${queueIdx + 1}`;
          top.append(createPidPill(pid, appState.processColorMap), orderTag);

          const meta = document.createElement('div');
          meta.className = 'process-card-meta';
          const atSpan = document.createElement('span');
          atSpan.textContent = 'AT: ';
          const atStrong = document.createElement('strong');
          atStrong.textContent = `${proc.arrivalTime} ms`;
          atSpan.appendChild(atStrong);

          const remSpan = document.createElement('span');
          remSpan.textContent = 'Rem: ';
          const remStrong = document.createElement('strong');
          remStrong.textContent = `${rem} / ${proc.burstTime} ms`;
          remSpan.appendChild(remStrong);

          meta.append(atSpan, remSpan);
          card.append(top, meta);
          frag.appendChild(card);
        });
        dom.readyCards.replaceChildren(frag);
      }
    }

    if (dom.cpuCount && dom.cpuCards) {
      if (snapshot.runningProcess !== null) {
        const pid = snapshot.runningProcess;
        const proc = processMap.get(pid);
        const rem = snapshot.remainingBurst[pid];
        const completedWork = proc.burstTime - rem;
        const progressPercent = proc.burstTime > 0 ? Math.round((completedWork / proc.burstTime) * 100) : 0;

        dom.cpuCount.textContent = 'Running';
        dom.cpuCount.classList.add('badge-running');

        const card = document.createElement('article');
        card.className = 'process-card card-active-cpu';

        const top = document.createElement('div');
        top.className = 'process-card-top';
        const sliceTag = document.createElement('span');
        sliceTag.className = 'cpu-slice-tag';
        sliceTag.textContent = `Slice ${snapshot.quantumUsed} / ${snapshot.timeQuantum} ms`;
        top.append(createPidPill(pid, appState.processColorMap), sliceTag);

        const meta = document.createElement('div');
        meta.className = 'process-card-meta';
        const burstSpan = document.createElement('span');
        burstSpan.textContent = 'Burst: ';
        const burstStrong = document.createElement('strong');
        burstStrong.textContent = `${proc.burstTime} ms`;
        burstSpan.appendChild(burstStrong);

        const remSpan = document.createElement('span');
        remSpan.textContent = 'Rem: ';
        const remStrong = document.createElement('strong');
        remStrong.textContent = `${rem} ms`;
        remSpan.appendChild(remStrong);
        meta.append(burstSpan, remSpan);

        const track = document.createElement('div');
        track.className = 'progress-track';
        track.setAttribute('aria-label', `${pid} execution progress`);
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.width = `${progressPercent}%`;
        track.appendChild(fill);

        card.append(top, meta, track);
        dom.cpuCards.replaceChildren(card);
      } else {
        const allDone = snapshot.completed.length === sim.processResults.length;
        dom.cpuCount.textContent = allDone ? 'Done' : 'Idle';
        dom.cpuCount.classList.remove('badge-running');
        dom.cpuCards.replaceChildren(
          createEmptyLaneCard(allDone ? 'All processes completed' : 'CPU idle — waiting for arrival')
        );
      }
    }

    if (dom.completedCount && dom.completedCards) {
      dom.completedCount.textContent = String(snapshot.completed.length);
      if (snapshot.completed.length === 0) {
        dom.completedCards.replaceChildren(createEmptyLaneCard('No completed processes yet'));
      } else {
        const frag = document.createDocumentFragment();
        for (const pid of snapshot.completed) {
          const proc = processMap.get(pid);
          const card = document.createElement('article');
          card.className = 'process-card card-completed';

          const top = document.createElement('div');
          top.className = 'process-card-top';
          const doneTag = document.createElement('span');
          doneTag.className = 'done-tag';
          doneTag.textContent = `CT: ${proc.completionTime} ms`;
          top.append(createPidPill(pid, appState.processColorMap), doneTag);

          const meta = document.createElement('div');
          meta.className = 'process-card-meta';
          const tatSpan = document.createElement('span');
          tatSpan.textContent = 'TAT: ';
          const tatStrong = document.createElement('strong');
          tatStrong.textContent = `${proc.turnaroundTime} ms`;
          tatSpan.appendChild(tatStrong);

          const wtSpan = document.createElement('span');
          wtSpan.textContent = 'WT: ';
          const wtStrong = document.createElement('strong');
          wtStrong.textContent = `${proc.waitingTime} ms`;
          wtSpan.appendChild(wtStrong);

          meta.append(tatSpan, wtSpan);
          card.append(top, meta);
          frag.appendChild(card);
        }
        dom.completedCards.replaceChildren(frag);
      }
    }
  }

  function renderGanttChart() {
    const sim = appState.simulation;
    if (!sim || !dom.ganttContainer) {
      return;
    }

    const snapshot = sim.snapshots[appState.playback.currentIndex];
    const totalTime = sim.totalElapsedTime;
    const segments = snapshot.ganttSegments;

    if (dom.ganttLegend) {
      const legendFrag = document.createDocumentFragment();
      for (const proc of sim.processResults) {
        const li = document.createElement('li');
        li.className = 'legend-item';
        const swatch = document.createElement('span');
        swatch.className = 'legend-swatch';
        const visual = appState.processColorMap.get(proc.processId);
        if (visual?.swatchClass) {
          swatch.classList.add(visual.swatchClass);
        } else if (visual?.customColor) {
          swatch.style.backgroundColor = visual.customColor.color;
        }
        li.append(swatch, document.createTextNode(proc.processId));
        legendFrag.appendChild(li);
      }

      if (sim.cpuIdleTime > 0) {
        const idleLi = document.createElement('li');
        idleLi.className = 'legend-item';
        const idleSwatch = document.createElement('span');
        idleSwatch.className = 'legend-swatch swatch-idle';
        idleLi.append(idleSwatch, document.createTextNode('Idle'));
        legendFrag.appendChild(idleLi);
      }

      dom.ganttLegend.replaceChildren(legendFrag);
    }

    const svgWidth = 680;
    const svgHeight = 114;
    const padLeft = 16;
    const padRight = 16;
    const plotWidth = svgWidth - padLeft - padRight;
    const barY = 24;
    const barHeight = 52;
    const rulerY = barY + barHeight + 18;
    const safeTotal = Math.max(1, totalTime);
    const scaleX = (t) => padLeft + (t / safeTotal) * plotWidth;

    const BLOCK_COLORS = {
      'block-p1': '#B66D7B',
      'block-p2': '#49363C',
      'block-p3': '#0F766E',
      'block-p4': '#B45309',
      'block-p5': '#6D28D9'
    };

    const svg = createSvgElement('svg', {
      class: 'gantt-svg',
      viewBox: `0 0 ${svgWidth} ${svgHeight}`,
      role: 'img',
      'aria-label': `Round Robin Gantt chart at t=${snapshot.time} of ${totalTime} ms`
    });

    // Background track
    svg.appendChild(createSvgElement('rect', {
      x: padLeft,
      y: barY,
      width: plotWidth,
      height: barHeight,
      rx: 8,
      fill: '#FBF7F6',
      stroke: '#E6D7D6',
      'stroke-width': 1
    }));

    // Baseline ruler axis
    svg.appendChild(createSvgElement('line', {
      x1: padLeft,
      y1: barY + barHeight + 6,
      x2: padLeft + plotWidth,
      y2: barY + barHeight + 6,
      stroke: '#D3BEBD',
      'stroke-width': 1
    }));

    const tickSet = new Set([0, totalTime]);

    if (segments.length === 0 && totalTime > 0) {
      const group = createSvgElement('g', { class: 'gantt-block block-idle' });
      group.appendChild(createSvgElement('rect', {
        x: padLeft,
        y: barY,
        width: plotWidth,
        height: barHeight,
        rx: 8,
        fill: '#EADDDD',
        opacity: '0.6'
      }));
      const lbl = createSvgElement('text', {
        x: padLeft + plotWidth / 2,
        y: barY + 24,
        'text-anchor': 'middle',
        fill: '#49363C',
        'font-size': 12,
        'font-weight': 600
      });
      lbl.textContent = 'Ready at t = 0 ms';
      const sub = createSvgElement('text', {
        x: padLeft + plotWidth / 2,
        y: barY + 40,
        'text-anchor': 'middle',
        fill: '#66575C',
        'font-size': 10.5,
        'font-family': 'ui-monospace, SFMono-Regular, monospace'
      });
      sub.textContent = `0\u2013${totalTime} ms`;
      group.append(lbl, sub);
      svg.appendChild(group);
    } else {
      segments.forEach((seg) => {
        tickSet.add(seg.startTime);
        tickSet.add(seg.endTime);

        const x1 = scaleX(seg.startTime);
        const x2 = scaleX(seg.endTime);
        const w = Math.max(2, x2 - x1);

        const isIdle = seg.type === 'IDLE';
        const visual = appState.processColorMap.get(seg.processId);
        let fill = '#B66D7B';
        let textColor = '#FFFFFF';
        let blockClass = 'gantt-block';

        if (isIdle) {
          fill = '#EADDDD';
          textColor = '#49363C';
          blockClass += ' block-idle';
        } else if (visual?.blockClass && BLOCK_COLORS[visual.blockClass]) {
          fill = BLOCK_COLORS[visual.blockClass];
          blockClass += ` ${visual.blockClass}`;
        } else if (visual?.customColor) {
          fill = visual.customColor.color;
        }

        const group = createSvgElement('g', { class: blockClass });
        const titleEl = createSvgElement('title');
        titleEl.textContent = `${seg.processId}: ${seg.startTime}\u2013${seg.endTime} ms (${seg.duration} ms)`;
        group.appendChild(titleEl);

        group.appendChild(createSvgElement('rect', {
          x: x1,
          y: barY,
          width: w,
          height: barHeight,
          rx: 5,
          fill,
          stroke: '#FFFFFF',
          'stroke-width': 1.25
        }));

        if (w >= 26) {
          const pidText = createSvgElement('text', {
            x: x1 + w / 2,
            y: barY + 23,
            'text-anchor': 'middle',
            fill: textColor,
            'font-size': w >= 42 ? 12 : 10.5,
            'font-weight': 700,
            'font-family': 'ui-monospace, SFMono-Regular, monospace'
          });
          pidText.textContent = seg.processId;
          group.appendChild(pidText);

          if (w >= 40) {
            const spanText = createSvgElement('text', {
              x: x1 + w / 2,
              y: barY + 39,
              'text-anchor': 'middle',
              fill: textColor,
              opacity: isIdle ? '0.85' : '0.9',
              'font-size': 10,
              'font-family': 'ui-monospace, SFMono-Regular, monospace'
            });
            spanText.textContent = `${seg.startTime}\u2013${seg.endTime}`;
            group.appendChild(spanText);
          }
        }

        svg.appendChild(group);
      });

      const remainingTime = Math.max(0, totalTime - snapshot.time);
      if (remainingTime > 0) {
        const fx1 = scaleX(snapshot.time);
        const fw = Math.max(2, scaleX(totalTime) - fx1);
        svg.appendChild(createSvgElement('rect', {
          x: fx1,
          y: barY,
          width: fw,
          height: barHeight,
          rx: 5,
          fill: '#EADDDD',
          opacity: '0.45'
        }));
        if (fw >= 44) {
          const remText = createSvgElement('text', {
            x: fx1 + fw / 2,
            y: barY + 31,
            'text-anchor': 'middle',
            fill: '#66575C',
            'font-size': 10,
            'font-family': 'ui-monospace, SFMono-Regular, monospace'
          });
          remText.textContent = `${snapshot.time}\u2013${totalTime}`;
          svg.appendChild(remText);
        }
      }
    }

    // Tick labels along ruler
    const sortedTicks = Array.from(tickSet).sort((a, b) => a - b);
    let lastTickX = -Infinity;
    sortedTicks.forEach((t, i) => {
      const tx = scaleX(t);
      const isLast = i === sortedTicks.length - 1;
      if (!isLast && tx - lastTickX < 22) {
        return;
      }
      lastTickX = tx;

      svg.appendChild(createSvgElement('line', {
        x1: tx,
        y1: barY + barHeight + 3,
        x2: tx,
        y2: barY + barHeight + 9,
        stroke: '#A89499',
        'stroke-width': 1
      }));

      const tLbl = createSvgElement('text', {
        x: tx,
        y: rulerY,
        'text-anchor': i === 0 ? 'start' : isLast ? 'end' : 'middle',
        fill: '#66575C',
        'font-size': 10.5,
        'font-family': 'ui-monospace, SFMono-Regular, monospace'
      });
      tLbl.textContent = String(t);
      svg.appendChild(tLbl);
    });

    // Live playback cursor
    const cursorX = scaleX(snapshot.time);
    svg.appendChild(createSvgElement('line', {
      x1: cursorX,
      y1: 14,
      x2: cursorX,
      y2: barY + barHeight + 6,
      stroke: '#49363C',
      'stroke-width': 2,
      'stroke-dasharray': '3 2'
    }));
    const cursorBadge = createSvgElement('rect', {
      x: Math.min(Math.max(padLeft, cursorX - 22), svgWidth - padRight - 44),
      y: 2,
      width: 44,
      height: 15,
      rx: 4,
      fill: '#49363C'
    });
    const cursorText = createSvgElement('text', {
      x: Math.min(Math.max(padLeft + 22, cursorX), svgWidth - padRight - 22),
      y: 12.5,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-size': 9.5,
      'font-weight': 700,
      'font-family': 'ui-monospace, SFMono-Regular, monospace'
    });
    cursorText.textContent = `t=${snapshot.time}`;
    svg.append(cursorBadge, cursorText);

    const scrollArea = document.createElement('div');
    scrollArea.className = 'gantt-scroll-area';
    scrollArea.appendChild(svg);
    dom.ganttContainer.replaceChildren(scrollArea);
  }

  function renderExecutionTrace() {
    const sim = appState.simulation;
    if (!sim || !dom.traceTimeline) {
      return;
    }

    const snapshot = sim.snapshots[appState.playback.currentIndex];
    const events = snapshot.eventLog;

    if (dom.traceCountBadge) {
      dom.traceCountBadge.textContent = `${events.length} ${events.length === 1 ? 'Event' : 'Events'}`;
    }

    const fragment = document.createDocumentFragment();
    for (const event of events) {
      const styleInfo = EVENT_STYLE_MAP[event.type] || {
        itemClass: 'event-execution',
        tagClass: 'tag-execution',
        label: event.type
      };

      const li = document.createElement('li');
      li.className = `trace-item ${styleInfo.itemClass}`;
      if (event.time === snapshot.time) {
        li.style.borderColor = 'var(--border-strong)';
      }

      const timeEl = document.createElement('span');
      timeEl.className = 'trace-time';
      timeEl.textContent = `t = ${event.time}`;

      const marker = document.createElement('span');
      marker.className = 'trace-marker';
      marker.setAttribute('aria-hidden', 'true');

      const content = document.createElement('div');
      content.className = 'trace-content';

      const tag = document.createElement('span');
      tag.className = `event-tag ${styleInfo.tagClass}`;
      tag.textContent = styleInfo.label;

      const msg = document.createElement('p');
      msg.textContent = event.message;

      content.append(tag, msg);
      li.append(timeEl, marker, content);
      fragment.appendChild(li);
    }

    dom.traceTimeline.replaceChildren(fragment);
    if (typeof dom.traceTimeline.scrollHeight === 'number') {
      dom.traceTimeline.scrollTop = dom.traceTimeline.scrollHeight;
    }
  }

  function renderMetrics() {
    const sim = appState.simulation;
    if (!sim || !dom.kpiCards || dom.kpiCards.length < 6) {
      return;
    }

    const { metrics } = sim;
    if (dom.metricsQuantumBadge) {
      dom.metricsQuantumBadge.textContent = `Q = ${sim.timeQuantum} ms`;
    }

    const cardValues = [
      { value: metrics.averageWaitingTime.toFixed(2), unit: 'ms', meta: 'Mean ready-queue wait' },
      { value: metrics.averageTurnaroundTime.toFixed(2), unit: 'ms', meta: 'Arrival to completion' },
      { value: metrics.averageResponseTime.toFixed(2), unit: 'ms', meta: 'First CPU dispatch delay' },
      {
        value: metrics.cpuUtilization.toFixed(1),
        unit: '%',
        meta: `${metrics.cpuBusyTime} / ${metrics.totalElapsedTime} ms active time`
      },
      {
        value: metrics.throughput.toFixed(2),
        unit: 'proc/ms',
        meta: `${sim.processResults.length} processes in ${metrics.totalElapsedTime} ms`
      },
      { value: String(metrics.contextSwitches), unit: '', meta: 'Process-to-process switches' }
    ];

    cardValues.forEach((item, index) => {
      const card = dom.kpiCards[index];
      const valueEl = card.querySelector('.kpi-value');
      const metaEl = card.querySelector('.kpi-meta');

      if (valueEl) {
        if (item.unit) {
          const unitSpan = document.createElement('span');
          unitSpan.className = 'kpi-unit';
          unitSpan.textContent = item.unit;
          valueEl.replaceChildren(document.createTextNode(`${item.value} `), unitSpan);
        } else {
          valueEl.textContent = item.value;
        }
      }
      if (metaEl) {
        metaEl.textContent = item.meta;
      }
    });
  }

  function renderResultsTable() {
    const sim = appState.simulation;
    if (!sim || !dom.resultsTableBody) {
      return;
    }

    if (dom.resultsCountBadge) {
      const count = sim.processResults.length;
      dom.resultsCountBadge.textContent = `${count} ${count === 1 ? 'Entry' : 'Entries'}`;
    }

    const fragment = document.createDocumentFragment();
    for (const rowData of sim.processResults) {
      const tr = document.createElement('tr');

      const tdId = document.createElement('td');
      tdId.appendChild(createPidPill(rowData.processId, appState.processColorMap));

      const cells = [
        `${rowData.arrivalTime} ms`,
        `${rowData.burstTime} ms`,
        `${rowData.completionTime} ms`,
        `${rowData.turnaroundTime} ms`,
        `${rowData.waitingTime} ms`,
        `${rowData.responseTime} ms`
      ];

      tr.appendChild(tdId);
      for (const text of cells) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      }

      fragment.appendChild(tr);
    }

    dom.resultsTableBody.replaceChildren(fragment);
  }

  function selectAnalysisComparison(comparison) {
    if (!comparison) {
      return;
    }
    appState.analysis.selectedQuantum = comparison.quantum;
    appState.analysis.selectedLabel = comparison.label;
    renderQuantumAnalysisPage();
  }

  function createMetricCell(text, isBest) {
    const td = document.createElement('td');
    if (isBest) {
      td.className = 'is-best-cell';
      const pill = document.createElement('span');
      pill.className = 'best-cell-pill';
      pill.textContent = text;
      td.appendChild(pill);
    } else {
      td.textContent = text;
    }
    return td;
  }

  function toggleProcessHighlight(processId) {
    appState.analysis.highlightedProcessId =
      appState.analysis.highlightedProcessId === processId ? null : processId;
    renderProcessByProcessAnalysis(appState.simulation);
    renderAnalysisGantt(appState.simulation);
  }

  function renderAnalysisOverview(sim) {
    if (!dom.analysisOverviewGrid || !sim) {
      return;
    }

    if (dom.analysisSimQuantumBadge) {
      dom.analysisSimQuantumBadge.textContent = `Simulator: Q = ${sim.timeQuantum} ms`;
    }

    const items = [
      { label: 'Processes', value: String(sim.processResults.length) },
      { label: 'Time Quantum', value: `Q = ${sim.timeQuantum} ms` },
      { label: 'Total Time', value: `${sim.totalElapsedTime} ms` },
      { label: 'CPU Busy Time', value: `${sim.cpuBusyTime} ms` },
      { label: 'CPU Idle Time', value: `${sim.cpuIdleTime} ms` },
      { label: 'CPU Utilization', value: `${sim.metrics.cpuUtilization.toFixed(1)}%` },
      { label: 'Context Switches', value: String(sim.contextSwitches) }
    ];

    const frag = document.createDocumentFragment();
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'kpi-card';
      const lbl = document.createElement('span');
      lbl.className = 'kpi-label';
      lbl.textContent = item.label;
      const val = document.createElement('strong');
      val.className = 'kpi-value';
      val.style.fontSize = '1.125rem';
      val.textContent = item.value;
      card.append(lbl, val);
      frag.appendChild(card);
    }
    dom.analysisOverviewGrid.replaceChildren(frag);
  }

  function buildProcessExplanation(proc, slicesCount, preemptionsCount, sim) {
    const parts = [];

    if (proc.responseTime === 0) {
      parts.push(`Dispatched immediately at arrival (t = ${proc.arrivalTime} ms, RT = 0 ms).`);
    } else {
      parts.push(
        `Arrived at t = ${proc.arrivalTime} ms and waited ${proc.responseTime} ms before its first CPU turn at t = ${proc.firstAllocationTime} ms.`
      );
    }

    if (slicesCount <= 1) {
      parts.push(
        `Completed in 1 CPU allocation without quantum preemption (BT = ${proc.burstTime} ms <= Q = ${sim.timeQuantum} ms).`
      );
    } else {
      parts.push(
        `Executed across ${slicesCount} CPU slices and was preempted ${preemptionsCount} ${preemptionsCount === 1 ? 'time' : 'times'} before finishing at t = ${proc.completionTime} ms.`
      );
    }

    if (proc.waitingTime === 0) {
      parts.push('Experienced 0 ms of Ready Queue waiting time.');
    } else {
      const waitPct = proc.turnaroundTime > 0
        ? Math.round((proc.waitingTime / proc.turnaroundTime) * 100)
        : 0;
      parts.push(
        `Spent ${proc.waitingTime} ms waiting in the Ready Queue (${waitPct}% of its ${proc.turnaroundTime} ms turnaround time).`
      );
    }

    return parts.join(' ');
  }

  function renderProcessByProcessAnalysis(sim) {
    if (!dom.processAnalysisContainer || !sim) {
      return;
    }

    if (dom.processAnalysisCount) {
      const count = sim.processResults.length;
      dom.processAnalysisCount.textContent = `${count} ${count === 1 ? 'Process' : 'Processes'}`;
    }

    const frag = document.createDocumentFragment();
    for (const proc of sim.processResults) {
      const slices = sim.ganttSegments.filter(
        (s) => s.type === 'PROCESS' && s.processId === proc.processId
      );
      const preemptionsCount = sim.eventLog.filter(
        (e) => e.type === EVENT_TYPES.PREEMPTION && e.processId === proc.processId
      ).length;

      const isHighlighted = appState.analysis.highlightedProcessId === proc.processId;
      const card = document.createElement('article');
      card.className = isHighlighted
        ? 'process-analysis-card is-highlighted-process'
        : 'process-analysis-card';
      card.tabIndex = 0;

      const top = document.createElement('div');
      top.className = 'process-card-top';
      const sliceTag = document.createElement('span');
      sliceTag.className = 'badge-muted';
      sliceTag.textContent = `${slices.length} ${slices.length === 1 ? 'slice' : 'slices'}`;
      top.append(createPidPill(proc.processId, appState.processColorMap), sliceTag);

      const stats = document.createElement('div');
      stats.className = 'process-analysis-stats';
      for (const txt of [
        `AT:${proc.arrivalTime}`,
        `BT:${proc.burstTime}`,
        `CT:${proc.completionTime}`,
        `TAT:${proc.turnaroundTime}`,
        `WT:${proc.waitingTime}`,
        `RT:${proc.responseTime}`
      ]) {
        const sp = document.createElement('span');
        sp.textContent = txt;
        stats.appendChild(sp);
      }

      const narrative = document.createElement('p');
      narrative.className = 'process-analysis-narrative';
      narrative.textContent = buildProcessExplanation(proc, slices.length, preemptionsCount, sim);

      card.addEventListener('click', () => toggleProcessHighlight(proc.processId));
      card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleProcessHighlight(proc.processId);
        }
      });

      card.append(top, stats, narrative);
      frag.appendChild(card);
    }

    dom.processAnalysisContainer.replaceChildren(frag);
  }

  function renderAnalysisGantt(sim) {
    if (!dom.analysisGanttContainer || !sim) {
      return;
    }

    if (dom.analysisGanttLegend) {
      const legendFrag = document.createDocumentFragment();
      for (const proc of sim.processResults) {
        const li = document.createElement('li');
        li.className = 'legend-item';
        const swatch = document.createElement('span');
        swatch.className = 'legend-swatch';
        const visual = appState.processColorMap.get(proc.processId);
        if (visual?.swatchClass) swatch.classList.add(visual.swatchClass);
        else if (visual?.customColor) swatch.style.backgroundColor = visual.customColor.color;
        li.append(swatch, document.createTextNode(proc.processId));
        legendFrag.appendChild(li);
      }
      if (sim.cpuIdleTime > 0) {
        const idleLi = document.createElement('li');
        idleLi.className = 'legend-item';
        const idleSwatch = document.createElement('span');
        idleSwatch.className = 'legend-swatch swatch-idle';
        idleLi.append(idleSwatch, document.createTextNode('Idle'));
        legendFrag.appendChild(idleLi);
      }
      dom.analysisGanttLegend.replaceChildren(legendFrag);
    }

    const scrollArea = document.createElement('div');
    scrollArea.className = 'gantt-scroll-area';
    const track = document.createElement('div');
    track.className = 'gantt-track';
    const ruler = document.createElement('div');
    ruler.className = 'gantt-ruler';
    ruler.setAttribute('aria-hidden', 'true');

    sim.ganttSegments.forEach((seg, idx) => {
      const block = document.createElement('div');
      block.className = 'gantt-block';
      block.style.flex = String(seg.duration);
      block.title = `${seg.processId}: ${seg.startTime}\u2013${seg.endTime} ms (${seg.duration} ms)`;

      if (seg.type === 'IDLE') {
        block.classList.add('block-idle');
      } else {
        block.classList.add('is-clickable');
        if (appState.analysis.highlightedProcessId === seg.processId) {
          block.classList.add('is-selected-block');
        }
        const visual = appState.processColorMap.get(seg.processId);
        if (visual?.blockClass) block.classList.add(visual.blockClass);
        else if (visual?.customColor) block.style.backgroundColor = visual.customColor.color;
        block.addEventListener('click', () => toggleProcessHighlight(seg.processId));
      }

      const pidSpan = document.createElement('span');
      pidSpan.className = 'block-pid';
      pidSpan.textContent = seg.processId;
      const spanEl = document.createElement('span');
      spanEl.className = 'block-span';
      spanEl.textContent = `${seg.startTime}\u2013${seg.endTime}`;
      block.append(pidSpan, spanEl);
      track.appendChild(block);

      const isLast = idx === sim.ganttSegments.length - 1;
      const tick = document.createElement('div');
      tick.className = isLast ? 'ruler-tick ruler-tick-end' : 'ruler-tick';
      tick.style.flex = String(seg.duration);
      const startLbl = document.createElement('span');
      startLbl.textContent = String(seg.startTime);
      tick.appendChild(startLbl);
      if (isLast) {
        const endLbl = document.createElement('span');
        endLbl.className = 'ruler-end-label';
        endLbl.textContent = String(seg.endTime);
        tick.appendChild(endLbl);
      }
      ruler.appendChild(tick);
    });

    scrollArea.append(track, ruler);
    dom.analysisGanttContainer.replaceChildren(scrollArea);

    if (dom.analysisGanttSummary) {
      const execOrder = sim.ganttSegments
        .map((s) => `${s.processId} (${s.startTime}\u2013${s.endTime})`)
        .join(' \u2192 ');
      const preemptions = sim.eventLog
        .filter((e) => e.type === EVENT_TYPES.PREEMPTION)
        .map((e) => `${e.processId} @ t=${e.time}`);
      const completions = sim.eventLog
        .filter((e) => e.type === EVENT_TYPES.PROCESS_COMPLETION)
        .map((e) => `${e.processId} @ t=${e.time}`);
      const idleIntervals = sim.ganttSegments
        .filter((s) => s.type === 'IDLE')
        .map((s) => `${s.startTime}\u2013${s.endTime} ms (${s.duration} ms)`);

      const summaryCards = [
        { title: 'Execution Intervals', text: execOrder || 'None' },
        { title: 'Preemption Points', text: preemptions.length ? preemptions.join(', ') : 'None (no quantum expirations)' },
        { title: 'Completion Points', text: completions.join(', ') },
        { title: 'CPU Idle Intervals', text: idleIntervals.length ? idleIntervals.join(', ') : 'None (CPU continuously busy)' }
      ];

      const frag = document.createDocumentFragment();
      for (const item of summaryCards) {
        const box = document.createElement('div');
        box.className = 'gantt-summary-item';
        const h = document.createElement('strong');
        h.textContent = item.title;
        const t = document.createTextNode(item.text);
        box.append(h, t);
        frag.appendChild(box);
      }
      dom.analysisGanttSummary.replaceChildren(frag);
    }
  }

  function renderMetricsAnalysis(sim) {
    if (!dom.analysisMetricsBreakdown || !sim) {
      return;
    }

    const m = sim.metrics;
    const maxWtProc = [...sim.processResults].sort((a, b) => b.waitingTime - a.waitingTime)[0];
    const items = [
      {
        title: 'Average Waiting Time',
        value: `${m.averageWaitingTime.toFixed(2)} ms`,
        measures: 'Mean time each process spent waiting in the Ready Queue.',
        indicates: maxWtProc
          ? `Processes waited ${m.averageWaitingTime.toFixed(2)} ms on average; ${maxWtProc.processId} waited the longest (${maxWtProc.waitingTime} ms).`
          : 'No processes.',
        matters: 'Lower waiting time reduces queue delays and improves perceived fairness.'
      },
      {
        title: 'Average Turnaround Time',
        value: `${m.averageTurnaroundTime.toFixed(2)} ms`,
        measures: 'Mean total time from process arrival to completion (CT \u2212 AT).',
        indicates: `On average, a process remained in the system for ${m.averageTurnaroundTime.toFixed(2)} ms across ${sim.totalElapsedTime} ms total execution.`,
        matters: 'Measures overall job completion speed from a user or batch perspective.'
      },
      {
        title: 'Average Response Time',
        value: `${m.averageResponseTime.toFixed(2)} ms`,
        measures: 'Mean delay between process arrival and its first CPU allocation.',
        indicates: m.averageResponseTime === 0
          ? 'Every process began executing immediately upon arrival (0 ms delay).'
          : `First CPU dispatch occurred ${m.averageResponseTime.toFixed(2)} ms after arrival on average.`,
        matters: 'Critical for interactive workloads where fast initial feedback is required.'
      },
      {
        title: 'CPU Utilization',
        value: `${m.cpuUtilization.toFixed(1)}%`,
        measures: 'Percentage of total elapsed time the CPU spent executing processes.',
        indicates: sim.cpuIdleTime === 0
          ? `CPU was busy for all ${sim.cpuBusyTime} ms with 0 ms idle time.`
          : `CPU was busy for ${sim.cpuBusyTime} ms and idle for ${sim.cpuIdleTime} ms across ${sim.totalElapsedTime} ms.`,
        matters: 'Indicates how effectively processor capacity is kept productive.'
      },
      {
        title: 'Throughput',
        value: `${m.throughput.toFixed(3)} proc/ms`,
        measures: 'Rate of process completions per millisecond of elapsed time.',
        indicates: `${sim.processResults.length} processes completed in ${sim.totalElapsedTime} ms (${m.throughput.toFixed(3)} proc/ms).`,
        matters: 'Reflects overall system capacity for finishing work over time.'
      },
      {
        title: 'Context Switches',
        value: String(m.contextSwitches),
        measures: 'Number of times the CPU switched from one process to a different process.',
        indicates: m.contextSwitches === 0
          ? 'Zero process-to-process switches occurred.'
          : `${m.contextSwitches} switches occurred at Q = ${sim.timeQuantum} ms (approx. ${(m.contextSwitches / sim.processResults.length).toFixed(2)} per process).`,
        matters: 'Each switch incurs OS state-saving overhead; excessive switching reduces efficiency.'
      }
    ];

    const frag = document.createDocumentFragment();
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'metric-analysis-card';

      const top = document.createElement('div');
      top.className = 'metric-analysis-top';
      const h = document.createElement('h3');
      h.textContent = item.title;
      const v = document.createElement('span');
      v.className = 'metric-analysis-val';
      v.textContent = item.value;
      top.append(h, v);

      const p1 = document.createElement('p');
      p1.textContent = `Measures: ${item.measures}`;
      const p2 = document.createElement('p');
      p2.textContent = `Current run: ${item.indicates}`;
      const p3 = document.createElement('p');
      p3.textContent = `Why it matters: ${item.matters}`;

      card.append(top, p1, p2, p3);
      frag.appendChild(card);
    }
    dom.analysisMetricsBreakdown.replaceChildren(frag);
  }

  function renderQuantumAnalysisPage() {
    const analysis = appState.analysis.result;
    const sim = appState.simulation;
    if (!analysis || !sim) {
      return;
    }

    if (dom.analysisStaleBanner) {
      dom.analysisStaleBanner.hidden = !appState.analysis.isStale;
    }

    renderAnalysisOverview(sim);
    renderProcessByProcessAnalysis(sim);
    renderAnalysisGantt(sim);
    renderMetricsAnalysis(sim);

    const { selectedQuantum, selectedLabel, analyzedProcesses } = appState.analysis;

    if (dom.analysisDatasetSummary) {
      const frag = document.createDocumentFragment();
      for (const proc of analyzedProcesses) {
        const chip = document.createElement('span');
        chip.className = 'dataset-chip';
        chip.textContent = `${proc.id}: AT=${proc.arrivalTime}, BT=${proc.burstTime}`;
        frag.appendChild(chip);
      }
      dom.analysisDatasetSummary.replaceChildren(frag);
    }

    if (dom.selectedQuantumIndicator) {
      const strong = document.createElement('strong');
      strong.textContent =
        selectedLabel === 'FCFS Equivalent'
          ? `FCFS Equivalent (Q = ${selectedQuantum} ms)`
          : `${selectedLabel} ms`;
      dom.selectedQuantumIndicator.replaceChildren(
        document.createTextNode('Selected: '),
        strong
      );
    }

    if (dom.applyQuantumBtn) {
      dom.applyQuantumBtn.disabled = !Number.isInteger(selectedQuantum) || selectedQuantum <= 0;
    }

    if (dom.comparisonTableBody) {
      const bestWtSet = new Set(analysis.bestAverageWaitingTime.labels);
      const bestTatSet = new Set(analysis.bestAverageTurnaroundTime.labels);
      const bestRtSet = new Set(analysis.bestAverageResponseTime.labels);
      const bestCsSet = new Set(analysis.fewestContextSwitches.labels);

      const fragment = document.createDocumentFragment();
      for (const comp of analysis.comparisons) {
        const tr = document.createElement('tr');
        const isSelected = comp.label === selectedLabel;
        const isSimQuantum = !comp.isFcfsEquivalent && comp.quantum === sim.timeQuantum;

        tr.tabIndex = 0;
        tr.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        if (isSelected) {
          tr.classList.add('is-selected-quantum');
        } else if (comp.isFcfsEquivalent) {
          tr.classList.add('row-fcfs');
        }

        const tdLabel = document.createElement('td');
        const labelStrong = document.createElement('strong');
        labelStrong.textContent = comp.isFcfsEquivalent
          ? `${comp.label} (Q = ${comp.quantum})`
          : comp.label;
        tdLabel.appendChild(labelStrong);

        if (isSelected) {
          const activeTag = document.createElement('span');
          activeTag.className = 'selected-tag';
          activeTag.textContent = 'Selected';
          tdLabel.appendChild(activeTag);
        }
        if (isSimQuantum) {
          const simTag = document.createElement('span');
          simTag.className = 'badge-muted';
          simTag.style.marginLeft = '0.375rem';
          simTag.textContent = 'Simulator';
          tdLabel.appendChild(simTag);
        }

        tr.append(
          tdLabel,
          createMetricCell(`${comp.metrics.averageWaitingTime.toFixed(2)} ms`, bestWtSet.has(comp.label)),
          createMetricCell(`${comp.metrics.averageTurnaroundTime.toFixed(2)} ms`, bestTatSet.has(comp.label)),
          createMetricCell(`${comp.metrics.averageResponseTime.toFixed(2)} ms`, bestRtSet.has(comp.label)),
          createMetricCell(String(comp.contextSwitches), bestCsSet.has(comp.label)),
          createMetricCell(`${comp.metrics.cpuUtilization.toFixed(1)}%`, false),
          createMetricCell(`${comp.metrics.throughput.toFixed(3)} proc/ms`, false)
        );

        tr.addEventListener('click', () => selectAnalysisComparison(comp));
        tr.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            selectAnalysisComparison(comp);
          }
        });

        fragment.appendChild(tr);
      }
      dom.comparisonTableBody.replaceChildren(fragment);
    }

    renderAllQuantumCharts(dom.quantumCharts, analysis, {
      selectedQuantum,
      selectedLabel,
      onSelectComparison: selectAnalysisComparison
    });

    if (dom.optimaGrid) {
      const optimaItems = [
        {
          label: 'Best Average Waiting Time',
          value: `${analysis.bestAverageWaitingTime.value.toFixed(2)} ms`,
          labels: analysis.bestAverageWaitingTime.labels
        },
        {
          label: 'Best Average Turnaround Time',
          value: `${analysis.bestAverageTurnaroundTime.value.toFixed(2)} ms`,
          labels: analysis.bestAverageTurnaroundTime.labels
        },
        {
          label: 'Best Average Response Time',
          value: `${analysis.bestAverageResponseTime.value.toFixed(2)} ms`,
          labels: analysis.bestAverageResponseTime.labels
        },
        {
          label: 'Fewest Context Switches',
          value: String(analysis.fewestContextSwitches.value),
          labels: analysis.fewestContextSwitches.labels
        }
      ];

      const frag = document.createDocumentFragment();
      for (const item of optimaItems) {
        const card = document.createElement('article');
        card.className = 'optima-card';

        const lbl = document.createElement('span');
        lbl.className = 'optima-label';
        lbl.textContent = item.label;

        const val = document.createElement('strong');
        val.className = 'optima-value';
        val.textContent = item.value;

        const chips = document.createElement('div');
        chips.className = 'optima-quantums';
        for (const qLabel of item.labels) {
          const chip = document.createElement('span');
          chip.className = 'optima-chip';
          chip.textContent = qLabel;
          chips.appendChild(chip);
        }

        card.append(lbl, val, chips);
        frag.appendChild(card);
      }
      dom.optimaGrid.replaceChildren(frag);
    }

    if (dom.insightsList) {
      const combinedInsights = [...analysis.insights];
      if (sim.cpuIdleTime > 0) {
        combinedInsights.unshift(
          `Active run recorded ${sim.cpuIdleTime} ms of CPU idle time because the Ready Queue became empty between process arrivals.`
        );
      }
      const longestWaitProc = [...sim.processResults].sort((a, b) => b.waitingTime - a.waitingTime)[0];
      if (longestWaitProc && longestWaitProc.waitingTime > 0) {
        combinedInsights.unshift(
          `In the active Q = ${sim.timeQuantum} ms run, ${longestWaitProc.processId} experienced the highest waiting time (${longestWaitProc.waitingTime} ms) due to queue position and burst length.`
        );
      }

      const frag = document.createDocumentFragment();
      for (const text of combinedInsights) {
        const li = document.createElement('li');
        li.className = 'insight-item';
        li.textContent = text;
        frag.appendChild(li);
      }
      dom.insightsList.replaceChildren(frag);
    }
  }

  function renderCurrentSnapshotViews() {
    renderExecutionState();
    renderGanttChart();
    renderExecutionTrace();
    updatePlaybackControlsUI();
  }

  function runSimulation() {
    pauseSimulation();

    const { processes, timeQuantum } = readProcessInputs();
    appState.config.processes = processes;
    appState.config.timeQuantum = timeQuantum;

    const validation = validateInput(processes, timeQuantum);
    if (!validation.valid) {
      showValidationErrors(validation.errors);
      setSystemStatus('Validation Error', 'error');
      return false;
    }

    showValidationErrors([]);

    const simulationResult = runRoundRobin(processes, timeQuantum);
    const analysisResult = analyzeQuantumSensitivity(processes);
    const initialSelection = resolveInitialAnalysisSelection(analysisResult, timeQuantum);

    appState.simulation = simulationResult;
    appState.analysis = {
      result: analysisResult,
      analyzedProcesses: processes.map((p) => ({ ...p })),
      selectedQuantum: initialSelection.selectedQuantum,
      selectedLabel: initialSelection.selectedLabel,
      isStale: false,
      highlightedProcessId: null
    };
    appState.playback.currentIndex = 0;
    appState.processColorMap = buildColorMap(simulationResult.processResults);

    renderCurrentSnapshotViews();
    renderMetrics();
    renderResultsTable();

    if (appState.navigation.activeView === 'analysis') {
      renderQuantumAnalysisPage();
    }

    setSystemStatus('System Ready', 'ready');
    return true;
  }

  function resetSimulation() {
    pauseSimulation();
    const targetPreset = PRESETS[appState.config.presetKey] ? appState.config.presetKey : 'standard';
    appState.config = clonePreset(targetPreset);
    showValidationErrors([]);
    renderProcessTable();
    runSimulation();
  }

  function getNextProcessId() {
    const existingIds = new Set(appState.config.processes.map((p) => p.id.trim().toUpperCase()));
    let num = appState.config.processes.length + 1;
    while (existingIds.has(`P${num}`)) {
      num += 1;
    }
    return `P${num}`;
  }

  function applySelectedQuantumToSimulator() {
    const selectedQuantum = appState.analysis.selectedQuantum;
    if (!Number.isInteger(selectedQuantum) || selectedQuantum <= 0) {
      return;
    }

    appState.config.timeQuantum = selectedQuantum;
    appState.config.presetKey = 'custom';
    appState.analysis.isStale = appState.simulation
      ? selectedQuantum !== appState.simulation.timeQuantum
      : true;

    if (dom.timeQuantumInput) {
      dom.timeQuantumInput.value = String(selectedQuantum);
    }
    if (dom.presetSelect) {
      dom.presetSelect.value = 'custom';
    }
    renderPresetExplanation();

    showValidationErrors([]);
    navigateTo('simulator');
    setSystemStatus(`Quantum set to Q = ${selectedQuantum} ms (press Run)`, 'ready');
  }

  function bindEventListeners() {
    for (const navBtn of dom.navButtons) {
      navBtn.addEventListener('click', () => {
        navigateTo(navBtn.dataset.navTarget);
      });
    }

    if (dom.homeExploreBtn) {
      dom.homeExploreBtn.addEventListener('click', () => navigateTo('simulator'));
    }

    if (dom.homeLearnBtn) {
      dom.homeLearnBtn.addEventListener('click', () => navigateTo('introduction'));
    }

    if (dom.applyQuantumBtn) {
      dom.applyQuantumBtn.addEventListener('click', applySelectedQuantumToSimulator);
    }

    if (dom.recalculateAnalysisBtn) {
      dom.recalculateAnalysisBtn.addEventListener('click', () => {
        if (!runSimulation()) {
          navigateTo('simulator');
        }
      });
    }

    if (dom.presetSelect) {
      dom.presetSelect.addEventListener('change', (event) => {
        const selectedKey = event.target.value;
        if (!PRESETS[selectedKey]) {
          renderPresetExplanation();
          return;
        }
        pauseSimulation();
        appState.config = clonePreset(selectedKey);
        showValidationErrors([]);
        renderProcessTable();
        runSimulation();
      });
    }

    if (dom.timeQuantumInput) {
      dom.timeQuantumInput.addEventListener('input', (event) => {
        appState.config.timeQuantum = parseIntegerOrRaw(event.target.value);
        appState.config.presetKey = 'custom';
        appState.analysis.isStale = true;
        if (dom.presetSelect) {
          dom.presetSelect.value = 'custom';
        }
        renderPresetExplanation();
        showValidationErrors([]);
      });
    }

    if (dom.configTableBody) {
      dom.configTableBody.addEventListener('input', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) {
          return;
        }
        const index = Number(target.dataset.index);
        const field = target.dataset.field;
        const proc = appState.config.processes[index];
        if (!proc) {
          return;
        }

        if (field === 'id') {
          proc.id = target.value;
        } else if (field === 'arrival') {
          proc.arrivalTime = parseIntegerOrRaw(target.value);
        } else if (field === 'burst') {
          proc.burstTime = parseIntegerOrRaw(target.value);
        }

        appState.config.presetKey = 'custom';
        appState.analysis.isStale = true;
        if (dom.presetSelect) {
          dom.presetSelect.value = 'custom';
        }
        renderPresetExplanation();
        showValidationErrors([]);
      });

      dom.configTableBody.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action="remove"]');
        if (!button) {
          return;
        }
        const index = Number(button.dataset.index);
        if (!Number.isInteger(index) || index < 0 || index >= appState.config.processes.length) {
          return;
        }

        appState.config.processes.splice(index, 1);
        appState.config.presetKey = 'custom';
        appState.analysis.isStale = true;
        showValidationErrors([]);
        renderProcessTable();
      });
    }

    if (dom.addProcessBtn) {
      dom.addProcessBtn.addEventListener('click', () => {
        appState.config.processes.push({
          id: getNextProcessId(),
          arrivalTime: 0,
          burstTime: 3
        });
        appState.config.presetKey = 'custom';
        appState.analysis.isStale = true;
        showValidationErrors([]);
        renderProcessTable();
      });
    }

    if (dom.runSimulationBtn) {
      dom.runSimulationBtn.addEventListener('click', runSimulation);
    }

    if (dom.resetBtn) {
      dom.resetBtn.addEventListener('click', resetSimulation);
    }

    if (dom.playBtn) dom.playBtn.addEventListener('click', playSimulation);
    if (dom.pauseBtn) dom.pauseBtn.addEventListener('click', pauseSimulation);
    if (dom.prevStepBtn) dom.prevStepBtn.addEventListener('click', () => stepPlayback(-1));
    if (dom.nextStepBtn) dom.nextStepBtn.addEventListener('click', () => stepPlayback(1));
    if (dom.restartBtn) dom.restartBtn.addEventListener('click', restartPlayback);

    if (dom.playbackSpeedSelect) {
      dom.playbackSpeedSelect.addEventListener('change', (event) => {
        const newSpeed = Number(event.target.value);
        if (Number.isFinite(newSpeed) && newSpeed > 0) {
          appState.playback.speed = newSpeed;
          if (appState.playback.isPlaying) {
            playSimulation();
          }
        }
      });
    }
  }

  const schedulerStatus = getSchedulerStatus();
  const chartsStatus = getChartsStatus();
  if (schedulerStatus.status !== 'ready' || chartsStatus.status !== 'ready') {
    setSystemStatus('Module Error', 'error');
    return;
  }

  renderProcessTable();
  bindEventListeners();
  runSimulation();
  navigateTo('home');
}

document.addEventListener('DOMContentLoaded', initApp);
