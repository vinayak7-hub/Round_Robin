/**
 * Round Robin CPU Scheduling Simulator — Educational Animations Module
 *
 * Strictly independent of scheduler.js, charts.js, and app.js.
 * Enhances ONLY the educational sections on the Home and Introduction pages:
 *   1. Home CPU Scheduling Lifecycle pause/resume synchronization
 *   2. Interactive Round Robin Ready Queue Demo (P1:5, P2:3, P3:1, AT=0, Q=2)
 *   3. Time Quantum Countdown (Q = 3 -> 2 -> 1 -> 0)
 *   4. Terminology Cards viewport fade-in stagger
 *   5. Formula & Worked Example progressive scroll reveal
 */

const REDUCED_MOTION_QUERY =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

function prefersReducedMotion() {
  return Boolean(REDUCED_MOTION_QUERY && REDUCED_MOTION_QUERY.matches);
}

function getScrollRoot() {
  return document.querySelector('.main-views') || null;
}

function isViewVisible(viewId) {
  const view = document.getElementById(viewId);
  return Boolean(view && !view.hidden);
}

function observeViewVisibility(viewId, onChange) {
  const view = document.getElementById(viewId);
  if (!view || typeof MutationObserver === 'undefined') return null;
  const observer = new MutationObserver(() => {
    onChange(!view.hidden);
  });
  observer.observe(view, { attributes: true, attributeFilter: ['hidden'] });
  return observer;
}

/* ==========================================================================
   Animation 1: Home Lifecycle SVG (Pause when Home view is hidden)
   ========================================================================== */
function initHomeLifecycleSync() {
  const svg = document.getElementById('home-lifecycle-svg');
  const panel = svg ? svg.closest('.home-visual-panel') : null;
  if (!svg || !panel) return;

  const updateState = (visible) => {
    const pause = !visible || prefersReducedMotion();
    svg.classList.toggle('is-paused', pause);
    panel.classList.toggle('is-paused', pause);
  };

  updateState(isViewVisible('view-home'));
  observeViewVisibility('view-home', updateState);

  if (REDUCED_MOTION_QUERY && typeof REDUCED_MOTION_QUERY.addEventListener === 'function') {
    REDUCED_MOTION_QUERY.addEventListener('change', () => {
      updateState(isViewVisible('view-home'));
    });
  }
}

/* ==========================================================================
   Animation 2: Interactive Round Robin Ready Queue Demo
   Processes: P1 (BT=5, AT=0), P2 (BT=3, AT=0), P3 (BT=1, AT=0), Q = 2
   Sequence:  P1(0-2) -> P2(2-4) -> P3(4-5) -> P1(5-7) -> P2(7-8) -> P1(8-9)
   ========================================================================== */
const EDU_BURSTS = Object.freeze({ P1: 5, P2: 3, P3: 1 });
const EDU_QUANTUM = 2;
const EDU_TOTAL_TIME = 9;
const EDU_PLAY_INTERVAL_MS = 1650;

/**
 * Every step preserves the exact invariant:
 *   sum(ready.rem) + (cpu ? cpu.rem : 0) === EDU_TOTAL_TIME - time
 */
const EDU_STEPS = Object.freeze([
  {
    time: 0,
    sliceIndex: 0,
    quantumUsed: 0,
    tag: 'Initial',
    tone: 'normal',
    ready: [
      { id: 'P2', rem: 3, tag: 'Next' },
      { id: 'P3', rem: 1 }
    ],
    cpu: { id: 'P1', rem: 5, tag: 'Running' },
    completed: [],
    transfer: null,
    message:
      'At t = 0, P1, P2, and P3 have arrived (AT = 0). P1 enters the CPU for its first turn (Q = 2), while P2 and P3 wait in the FIFO Ready Queue.'
  },
  {
    time: 1,
    sliceIndex: 0,
    quantumUsed: 1,
    tag: 'Running',
    tone: 'normal',
    ready: [
      { id: 'P2', rem: 3 },
      { id: 'P3', rem: 1 }
    ],
    cpu: { id: 'P1', rem: 4, tag: 'Run 1/2' },
    completed: [],
    transfer: null,
    message:
      'P1 executes during t = 0→1. Its remaining burst time decreases from 5 to 4 (1 of 2 quantum units used).'
  },
  {
    time: 2,
    sliceIndex: 0,
    quantumUsed: 2,
    tag: 'Preempted',
    tone: 'preempt',
    ready: [
      { id: 'P2', rem: 3, tag: 'Next' },
      { id: 'P3', rem: 1 },
      { id: 'P1', rem: 3, tag: 'Requeued', preempted: true }
    ],
    cpu: null,
    completed: [],
    transfer: { id: 'P1', from: 'cpu', to: 'ready' },
    message:
      'Time quantum expired at t = 2. P1 has 3 units remaining, so it returns to the rear of the Ready Queue. P2 is now next at the head.'
  },
  {
    time: 3,
    sliceIndex: 1,
    quantumUsed: 1,
    tag: 'Dispatch',
    tone: 'normal',
    ready: [
      { id: 'P3', rem: 1 },
      { id: 'P1', rem: 3 }
    ],
    cpu: { id: 'P2', rem: 2, tag: 'Run 1/2' },
    completed: [],
    transfer: { id: 'P2', from: 'ready', to: 'cpu' },
    message:
      'P2 is dispatched from the Ready Queue to the CPU and executes t = 2→3. Its remaining burst time drops from 3 to 2.'
  },
  {
    time: 4,
    sliceIndex: 1,
    quantumUsed: 2,
    tag: 'Preempted',
    tone: 'preempt',
    ready: [
      { id: 'P3', rem: 1, tag: 'Next' },
      { id: 'P1', rem: 3 },
      { id: 'P2', rem: 1, tag: 'Requeued', preempted: true }
    ],
    cpu: null,
    completed: [],
    transfer: { id: 'P2', from: 'cpu', to: 'ready' },
    message:
      'Time quantum expired at t = 4. P2 has 1 unit remaining, so it returns to the rear of the Ready Queue. P3 is next.'
  },
  {
    time: 5,
    sliceIndex: 2,
    quantumUsed: 1,
    tag: 'Running',
    tone: 'normal',
    ready: [
      { id: 'P1', rem: 3 },
      { id: 'P2', rem: 1 }
    ],
    cpu: { id: 'P3', rem: 0, tag: 'Burst = 0' },
    completed: [],
    transfer: { id: 'P3', from: 'ready', to: 'cpu' },
    message:
      'P3 enters the CPU and executes t = 4→5. Its remaining burst drops from 1 to 0 — finishing before the quantum expires!'
  },
  {
    time: 5,
    sliceIndex: 2,
    quantumUsed: 1,
    tag: 'Completed',
    tone: 'complete',
    ready: [
      { id: 'P1', rem: 3, tag: 'Next' },
      { id: 'P2', rem: 1 }
    ],
    cpu: null,
    completed: [{ id: 'P3', ct: 5 }],
    transfer: { id: 'P3', from: 'cpu', to: 'completed' },
    message:
      'P3 completed at t = 5 (Burst = 0) and moves to Completed — it is NOT requeued. P1 is highlighted next in the Ready Queue.'
  },
  {
    time: 6,
    sliceIndex: 3,
    quantumUsed: 1,
    tag: 'Dispatch',
    tone: 'normal',
    ready: [{ id: 'P2', rem: 1 }],
    cpu: { id: 'P1', rem: 2, tag: 'Run 1/2' },
    completed: [{ id: 'P3', ct: 5 }],
    transfer: { id: 'P1', from: 'ready', to: 'cpu' },
    message:
      'P1 is dispatched for its second turn and executes t = 5→6. Its remaining burst decreases from 3 to 2.'
  },
  {
    time: 7,
    sliceIndex: 3,
    quantumUsed: 2,
    tag: 'Preempted',
    tone: 'preempt',
    ready: [
      { id: 'P2', rem: 1, tag: 'Next' },
      { id: 'P1', rem: 1, tag: 'Requeued', preempted: true }
    ],
    cpu: null,
    completed: [{ id: 'P3', ct: 5 }],
    transfer: { id: 'P1', from: 'cpu', to: 'ready' },
    message:
      'Time quantum expired at t = 7. P1 has 1 unit remaining, so it moves to the rear of the Ready Queue. P2 is next.'
  },
  {
    time: 8,
    sliceIndex: 4,
    quantumUsed: 1,
    tag: 'Running',
    tone: 'normal',
    ready: [{ id: 'P1', rem: 1 }],
    cpu: { id: 'P2', rem: 0, tag: 'Burst = 0' },
    completed: [{ id: 'P3', ct: 5 }],
    transfer: { id: 'P2', from: 'ready', to: 'cpu' },
    message:
      'P2 enters the CPU for its final unit (t = 7→8). Remaining burst drops from 1 to 0 — before the quantum expires!'
  },
  {
    time: 8,
    sliceIndex: 4,
    quantumUsed: 1,
    tag: 'Completed',
    tone: 'complete',
    ready: [{ id: 'P1', rem: 1, tag: 'Next' }],
    cpu: null,
    completed: [
      { id: 'P3', ct: 5 },
      { id: 'P2', ct: 8 }
    ],
    transfer: { id: 'P2', from: 'cpu', to: 'completed' },
    message:
      'P2 completed at t = 8 (Burst = 0) and moves to Completed. Only P1 remains in the Ready Queue.'
  },
  {
    time: 9,
    sliceIndex: 5,
    quantumUsed: 1,
    tag: 'Running',
    tone: 'normal',
    ready: [],
    cpu: { id: 'P1', rem: 0, tag: 'Burst = 0' },
    completed: [
      { id: 'P3', ct: 5 },
      { id: 'P2', ct: 8 }
    ],
    transfer: { id: 'P1', from: 'ready', to: 'cpu' },
    message:
      'P1 enters the CPU for its final unit (t = 8→9). Remaining burst drops from 1 to 0.'
  },
  {
    time: 9,
    sliceIndex: 5,
    quantumUsed: 1,
    tag: 'All Done',
    tone: 'complete',
    ready: [],
    cpu: null,
    completed: [
      { id: 'P3', ct: 5 },
      { id: 'P2', ct: 8 },
      { id: 'P1', ct: 9 }
    ],
    transfer: { id: 'P1', from: 'cpu', to: 'completed' },
    message:
      'P1 completed at t = 9. All processes finished! Exact sequence: P1(0–2) → P2(2–4) → P3(4–5) → P1(5–7) → P2(7–8) → P1(8–9).'
  }
]);

function initReadyQueueDemo() {
  const readyEl = document.getElementById('rr-edu-ready');
  const cpuEl = document.getElementById('rr-edu-cpu');
  const completedEl = document.getElementById('rr-edu-completed');
  const clockEl = document.getElementById('rr-edu-clock');
  const quantumLabelEl = document.getElementById('rr-edu-quantum-label');
  const doneCountEl = document.getElementById('rr-edu-done-count');
  const statusEl = document.getElementById('rr-edu-status');
  const statusTagEl = document.getElementById('rr-edu-status-tag');
  const messageEl = document.getElementById('rr-edu-message');
  const stepCounterEl = document.getElementById('rr-edu-step-counter');
  const seqSlots = Array.from(document.querySelectorAll('#rr-edu-sequence .rr-seq-slot'));
  const cpuZone = cpuEl ? cpuEl.closest('.rr-edu-zone-cpu') : null;

  const btnStart = document.getElementById('rr-edu-start');
  const btnPause = document.getElementById('rr-edu-pause');
  const btnNext = document.getElementById('rr-edu-next');
  const btnRestart = document.getElementById('rr-edu-restart');

  if (!readyEl || !cpuEl || !completedEl || !btnStart || !btnPause || !btnNext || !btnRestart) {
    return;
  }

  let stepIndex = 0;
  let playTimer = null;
  let activeClone = null;

  function removeActiveClone() {
    if (activeClone && activeClone.parentNode) {
      activeClone.parentNode.removeChild(activeClone);
    }
    activeClone = null;
  }

  function createProcessToken(proc, variant) {
    const card = document.createElement('div');
    const pidClass = `pid-token-${proc.id.toLowerCase()}`;
    card.className = `rr-proc-token ${pidClass}`;
    card.dataset.pid = proc.id;

    if (variant === 'cpu') card.classList.add('is-in-cpu');
    if (variant === 'completed') card.classList.add('is-completed');
    if (proc.tag === 'Next' && variant === 'ready') card.classList.add('is-next');
    if (proc.preempted) card.classList.add('is-preempted');

    const top = document.createElement('div');
    top.className = 'rr-proc-top';

    const idSpan = document.createElement('span');
    idSpan.className = 'rr-proc-id';
    idSpan.textContent = proc.id;
    top.appendChild(idSpan);

    const badgeText = variant === 'completed' ? `CT=${proc.ct}` : proc.tag || '';
    if (badgeText) {
      const badge = document.createElement('span');
      badge.className = 'rr-proc-badge';
      badge.textContent = badgeText;
      top.appendChild(badge);
    }

    const total = EDU_BURSTS[proc.id] || 1;
    const rem = variant === 'completed' ? 0 : proc.rem;

    const remEl = document.createElement('div');
    remEl.className = 'rr-proc-rem';
    remEl.textContent = variant === 'completed' ? 'Done ✓' : `Rem: ${rem}/${total}`;

    const bar = document.createElement('div');
    bar.className = 'rr-proc-bar';
    const fill = document.createElement('div');
    fill.className = 'rr-proc-bar-fill';
    const pct = variant === 'completed' ? 100 : Math.max(0, Math.min(100, (rem / total) * 100));
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);

    card.appendChild(top);
    card.appendChild(remEl);
    card.appendChild(bar);
    return card;
  }

  function animateTransfer(pid, prevRect) {
    if (!prevRect || prefersReducedMotion()) return;
    if (prevRect.width === 0 || prevRect.height === 0) return;

    const dest = document.querySelector(`#rr-edu-stage .rr-proc-token[data-pid="${pid}"]`);
    if (!dest) return;
    const destRect = dest.getBoundingClientRect();
    if (destRect.width === 0 || destRect.height === 0) return;

    removeActiveClone();

    const clone = dest.cloneNode(true);
    clone.classList.add('rr-flying-clone');
    clone.setAttribute('aria-hidden', 'true');
    clone.style.left = `${prevRect.left}px`;
    clone.style.top = `${prevRect.top}px`;
    clone.style.width = `${prevRect.width}px`;
    clone.style.height = `${prevRect.height}px`;
    clone.style.transform = 'translate(0, 0) scale(1)';

    const prevVisibility = dest.style.visibility;
    dest.style.visibility = 'hidden';
    document.body.appendChild(clone);
    activeClone = clone;

    const dx = destRect.left - prevRect.left;
    const dy = destRect.top - prevRect.top;

    if (typeof clone.animate === 'function') {
      const anim = clone.animate(
        [
          { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 12}px) scale(1.06)`, opacity: 0.96 },
          { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 }
        ],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
      anim.onfinish = () => {
        dest.style.visibility = prevVisibility;
        removeActiveClone();
      };
      anim.oncancel = () => {
        dest.style.visibility = prevVisibility;
        removeActiveClone();
      };
    } else {
      dest.style.visibility = prevVisibility;
      removeActiveClone();
    }
  }

  function renderStep(animate = false) {
    const step = EDU_STEPS[stepIndex];

    // Capture source coordinates before DOM update for FLIP flight animation
    let prevRect = null;
    if (animate && step.transfer && !prefersReducedMotion()) {
      const source = document.querySelector(
        `#rr-edu-stage .rr-proc-token[data-pid="${step.transfer.id}"]`
      );
      if (source) prevRect = source.getBoundingClientRect();
    }

    // Ready Queue
    if (step.ready.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rr-edu-empty';
      empty.textContent = 'Queue empty';
      readyEl.replaceChildren(empty);
    } else {
      readyEl.replaceChildren(...step.ready.map((p) => createProcessToken(p, 'ready')));
    }

    // CPU
    if (!step.cpu) {
      const empty = document.createElement('div');
      empty.className = 'rr-edu-empty';
      empty.textContent = step.completed.length === 3 ? 'Idle (Done)' : 'Switching...';
      cpuEl.replaceChildren(empty);
      if (cpuZone) cpuZone.classList.remove('is-running');
    } else {
      cpuEl.replaceChildren(createProcessToken(step.cpu, 'cpu'));
      if (cpuZone) cpuZone.classList.add('is-running');
    }

    // Completed
    if (step.completed.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rr-edu-empty';
      empty.textContent = 'None yet';
      completedEl.replaceChildren(empty);
    } else {
      completedEl.replaceChildren(
        ...step.completed.map((p) => createProcessToken(p, 'completed'))
      );
    }

    // Sequence strip highlight
    seqSlots.forEach((slot, idx) => {
      slot.classList.toggle('is-active', idx === step.sliceIndex && step.tag !== 'All Done');
      slot.classList.toggle(
        'is-done',
        idx < step.sliceIndex || (step.tag === 'All Done' && idx <= step.sliceIndex)
      );
    });

    // Metadata labels
    if (clockEl) clockEl.textContent = `t = ${step.time} / ${EDU_TOTAL_TIME}`;
    if (quantumLabelEl) quantumLabelEl.textContent = `Q: ${step.quantumUsed} / ${EDU_QUANTUM}`;
    if (doneCountEl) doneCountEl.textContent = `${step.completed.length} / 3`;
    if (stepCounterEl) stepCounterEl.textContent = `Step ${stepIndex + 1} / ${EDU_STEPS.length}`;

    // Status message
    if (statusEl) {
      statusEl.classList.toggle('is-preempt', step.tone === 'preempt');
      statusEl.classList.toggle('is-complete', step.tone === 'complete');
    }
    if (statusTagEl) statusTagEl.textContent = step.tag;
    if (messageEl) messageEl.textContent = step.message;

    // Controls disabled states
    const isPlaying = playTimer !== null;
    const isAtEnd = stepIndex >= EDU_STEPS.length - 1;
    btnStart.disabled = isPlaying;
    btnPause.disabled = !isPlaying;
    btnNext.disabled = isAtEnd;
    btnStart.textContent = isAtEnd && !isPlaying ? 'Replay' : 'Start';

    if (animate && step.transfer) {
      animateTransfer(step.transfer.id, prevRect);
    }
  }

  function stopPlayback() {
    if (playTimer !== null) {
      window.clearInterval(playTimer);
      playTimer = null;
    }
    removeActiveClone();
    const isAtEnd = stepIndex >= EDU_STEPS.length - 1;
    btnStart.disabled = false;
    btnPause.disabled = true;
    btnStart.textContent = isAtEnd ? 'Replay' : 'Start';
  }

  function startPlayback() {
    if (playTimer !== null) return;
    if (stepIndex >= EDU_STEPS.length - 1) {
      stepIndex = 0;
      renderStep(false);
    }
    playTimer = window.setInterval(() => {
      if (stepIndex < EDU_STEPS.length - 1) {
        stepIndex += 1;
        renderStep(true);
      } else {
        stopPlayback();
      }
    }, EDU_PLAY_INTERVAL_MS);
    btnStart.disabled = true;
    btnPause.disabled = false;
    btnStart.textContent = 'Start';
  }

  function nextStep() {
    stopPlayback();
    if (stepIndex < EDU_STEPS.length - 1) {
      stepIndex += 1;
      renderStep(true);
    }
  }

  function restart() {
    stopPlayback();
    stepIndex = 0;
    renderStep(false);
  }

  btnStart.addEventListener('click', startPlayback);
  btnPause.addEventListener('click', stopPlayback);
  btnNext.addEventListener('click', nextStep);
  btnRestart.addEventListener('click', restart);

  observeViewVisibility('view-introduction', (visible) => {
    if (!visible) stopPlayback();
  });

  window.addEventListener('beforeunload', stopPlayback);
  renderStep(false);
}

/* ==========================================================================
   Animation 3: Time Quantum Countdown (Example: Q = 3 -> 2 -> 1 -> 0)
   ========================================================================== */
function initQuantumCountdown() {
  const card = document.getElementById('tq-countdown-card');
  const ringProgress = document.getElementById('tq-ring-progress');
  const ringValue = document.getElementById('tq-ring-value');
  const progressFill = document.getElementById('tq-progress-fill');
  const messageEl = document.getElementById('tq-message');
  const restartBtn = document.getElementById('tq-countdown-restart');
  const pills = Array.from(document.querySelectorAll('#tq-steps-row .tq-step-pill'));

  if (!card || !ringProgress || !ringValue || !progressFill || !messageEl || !restartBtn) {
    return;
  }

  const MAX_Q = 3;
  const CIRCUMFERENCE = 2 * Math.PI * 36;
  const TICK_MS = 950;
  let currentTick = MAX_Q;
  let timerId = null;
  let hasAutoStarted = false;

  ringProgress.style.strokeDasharray = `${CIRCUMFERENCE.toFixed(2)}`;

  function clearTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function renderCountdown(tick, pulse = false) {
    const ratio = tick / MAX_Q;
    const isExpired = tick === 0;

    card.classList.toggle('is-expired', isExpired);
    ringValue.textContent = String(tick);
    ringProgress.style.strokeDashoffset = `${(CIRCUMFERENCE * (1 - ratio)).toFixed(2)}`;
    progressFill.style.width = `${(ratio * 100).toFixed(1)}%`;

    if (pulse && !prefersReducedMotion()) {
      ringValue.classList.remove('is-ticking');
      // Force reflow so the tick animation restarts cleanly
      void ringValue.offsetWidth;
      ringValue.classList.add('is-ticking');
    }

    pills.forEach((pill) => {
      const pTick = Number(pill.dataset.tick);
      pill.classList.toggle('is-active', pTick === tick && !isExpired);
      pill.classList.toggle('is-passed', pTick > tick);
      pill.classList.toggle('is-expired-pill', pTick === 0 && isExpired);
    });

    const strong = document.createElement('strong');
    const detail = document.createElement('span');

    if (isExpired) {
      strong.textContent = 'Time Quantum Expired!';
      detail.textContent =
        'If the process is unfinished, it is preempted and moved to the rear of the ready queue.';
    } else if (tick === MAX_Q) {
      strong.textContent = 'Time Quantum = 3:';
      detail.textContent = 'Process begins its time slice. Counting down 3 → 2 → 1 → 0.';
    } else {
      strong.textContent = `${tick} unit${tick === 1 ? '' : 's'} left:`;
      detail.textContent = `CPU continues executing the active process (${MAX_Q - tick} of ${MAX_Q} used).`;
    }

    messageEl.replaceChildren(strong, detail);
  }

  function startCountdown() {
    clearTimer();
    currentTick = MAX_Q;
    renderCountdown(currentTick, false);

    if (prefersReducedMotion()) {
      currentTick = 0;
      renderCountdown(0, false);
      return;
    }

    timerId = window.setInterval(() => {
      currentTick -= 1;
      if (currentTick <= 0) {
        currentTick = 0;
        renderCountdown(0, true);
        clearTimer();
      } else {
        renderCountdown(currentTick, true);
      }
    }, TICK_MS);
  }

  restartBtn.addEventListener('click', () => {
    hasAutoStarted = true;
    startCountdown();
  });

  // Auto-start gently once when the user scrolls the countdown into view
  if (typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !hasAutoStarted && isViewVisible('view-introduction')) {
            hasAutoStarted = true;
            startCountdown();
            observer.disconnect();
          }
        }
      },
      { root: getScrollRoot(), threshold: 0.35 }
    );
    observer.observe(card);
  }

  observeViewVisibility('view-introduction', (visible) => {
    if (!visible) clearTimer();
  });

  window.addEventListener('beforeunload', clearTimer);
  renderCountdown(MAX_Q, false);
}

/* ==========================================================================
   Animation 4: Terminology Cards Viewport Fade-In
   ========================================================================== */
function initConceptCardsReveal() {
  const cards = Array.from(document.querySelectorAll('#intro-concepts .concept-card'));
  if (cards.length === 0) return;

  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
    cards.forEach((c) => c.classList.add('edu-reveal-visible'));
    return;
  }

  cards.forEach((card) => card.classList.add('edu-reveal-init'));
  const revealed = new Set();

  const observer = new IntersectionObserver(
    (entries) => {
      const incoming = entries
        .filter((e) => e.isIntersecting && !revealed.has(e.target))
        .map((e) => e.target);

      incoming.forEach((card, i) => {
        revealed.add(card);
        observer.unobserve(card);
        window.setTimeout(() => {
          card.classList.add('edu-reveal-visible');
          card.classList.remove('edu-reveal-init');
        }, i * 55);
      });
    },
    { root: getScrollRoot(), threshold: 0.12 }
  );

  cards.forEach((card) => observer.observe(card));
}

/* ==========================================================================
   Animation 5: Formula & Worked Example Progressive Scroll Reveal
   ========================================================================== */
function initFormulaReveal() {
  const formulasSection = document.getElementById('intro-formulas');
  const formulaGroups = Array.from(document.querySelectorAll('#intro-formulas .formula-steps'));
  const replayBtn = document.getElementById('formula-replay-btn');
  const exampleSection = document.getElementById('intro-example');

  let pendingTimers = [];
  let hasRevealedFormulas = false;

  function clearPendingTimers() {
    pendingTimers.forEach((id) => window.clearTimeout(id));
    pendingTimers = [];
  }

  function revealFormulasSequentially() {
    clearPendingTimers();
    if (prefersReducedMotion()) {
      formulaGroups.forEach((group) => {
        group.classList.remove('edu-awaiting');
        group.querySelectorAll('.formula-step').forEach((s) => s.classList.add('is-step-visible'));
        const card = group.closest('.formula-reveal-card');
        if (card) card.classList.add('is-revealed');
      });
      return;
    }

    formulaGroups.forEach((group, groupIndex) => {
      const card = group.closest('.formula-reveal-card');
      const steps = Array.from(group.querySelectorAll('.formula-step'));
      const baseDelay = groupIndex * 220;

      steps.forEach((step, stepIndex) => {
        const timerId = window.setTimeout(() => {
          step.classList.add('is-step-visible');
          if (stepIndex === steps.length - 1 && card) {
            card.classList.add('is-revealed');
          }
        }, baseDelay + stepIndex * 260);
        pendingTimers.push(timerId);
      });
    });
  }

  function resetFormulasForReplay() {
    clearPendingTimers();
    formulaGroups.forEach((group) => {
      group.classList.add('edu-awaiting');
      group.querySelectorAll('.formula-step').forEach((s) => s.classList.remove('is-step-visible'));
      const card = group.closest('.formula-reveal-card');
      if (card) card.classList.remove('is-revealed');
    });
  }

  if (formulaGroups.length > 0 && formulasSection) {
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      revealFormulasSequentially();
      hasRevealedFormulas = true;
    } else {
      resetFormulasForReplay();
      const formulaObserver = new IntersectionObserver(
        (entries) => {
          if (
            entries.some((e) => e.isIntersecting) &&
            !hasRevealedFormulas &&
            isViewVisible('view-introduction')
          ) {
            hasRevealedFormulas = true;
            revealFormulasSequentially();
            formulaObserver.disconnect();
          }
        },
        { root: getScrollRoot(), threshold: 0.2 }
      );
      formulaObserver.observe(formulasSection);
    }
  }

  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      hasRevealedFormulas = true;
      resetFormulasForReplay();
      // Slight frame pause so transitions visibly restart from opacity: 0
      const timerId = window.setTimeout(revealFormulasSequentially, 45);
      pendingTimers.push(timerId);
    });
  }

  // Worked example progressive reveal
  if (exampleSection) {
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      exampleSection.classList.add('edu-example-visible');
    } else {
      exampleSection.classList.add('edu-example-init');
      const exampleObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting) && isViewVisible('view-introduction')) {
            exampleSection.classList.add('edu-example-visible');
            exampleSection.classList.remove('edu-example-init');
            exampleObserver.disconnect();
          }
        },
        { root: getScrollRoot(), threshold: 0.2 }
      );
      exampleObserver.observe(exampleSection);
    }
  }

  window.addEventListener('beforeunload', clearPendingTimers);
}

/* ==========================================================================
   Bootstrap (safe for browser load)
   ========================================================================== */
function initEducationalAnimations() {
  initHomeLifecycleSync();
  initReadyQueueDemo();
  initQuantumCountdown();
  initConceptCardsReveal();
  initFormulaReveal();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEducationalAnimations, { once: true });
  } else {
    initEducationalAnimations();
  }
}

export { EDU_STEPS, EDU_BURSTS, EDU_QUANTUM, EDU_TOTAL_TIME };
