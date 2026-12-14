import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const schedulerPath = new URL('../js/scheduler.js', import.meta.url).href;

const {
  SCHEDULER_MODULE,
  EVENT_TYPES,
  getSchedulerStatus,
  validateInput,
  calculateMetrics,
  runRoundRobin
} = await import(schedulerPath);

function assertTimelineInvariants(result, inputProcesses) {
  const totalBurst = inputProcesses.reduce((sum, p) => sum + p.burstTime, 0);
  const pids = inputProcesses.map((p) => p.id ?? p.processId);

  // 1. Gantt coverage: contiguous, no gaps, no overlaps
  let cursor = 0;
  let busy = 0;
  let idle = 0;
  for (const seg of result.ganttSegments) {
    assert.equal(seg.startTime, cursor, `Expected segment start ${cursor}, got ${seg.startTime}`);
    assert.equal(seg.duration, seg.endTime - seg.startTime);
    assert.ok(seg.duration > 0);
    if (seg.type === 'PROCESS') {
      busy += seg.duration;
    } else if (seg.type === 'IDLE') {
      idle += seg.duration;
    } else {
      assert.fail(`Unexpected segment type: ${seg.type}`);
    }
    cursor = seg.endTime;
  }
  assert.equal(cursor, result.totalElapsedTime);
  assert.equal(busy, totalBurst);
  assert.equal(busy, result.cpuBusyTime);
  assert.equal(idle, result.cpuIdleTime);
  assert.equal(busy + idle, result.totalElapsedTime);

  // 2. Every process completed exactly once & received exact burst time
  assert.equal(result.processResults.length, inputProcesses.length);
  const execTotals = Object.fromEntries(pids.map((id) => [id, 0]));
  for (const seg of result.ganttSegments) {
    if (seg.type === 'PROCESS') {
      execTotals[seg.processId] += seg.duration;
    }
  }
  for (const p of inputProcesses) {
    const id = p.id ?? p.processId;
    assert.equal(execTotals[id], p.burstTime, `Burst mismatch for ${id}`);
  }

  // 3. Mathematical metric equations
  for (const pr of result.processResults) {
    assert.equal(pr.turnaroundTime, pr.completionTime - pr.arrivalTime);
    assert.equal(pr.waitingTime, pr.turnaroundTime - pr.burstTime);
    assert.equal(pr.responseTime, pr.firstAllocationTime - pr.arrivalTime);
    assert.ok(pr.waitingTime >= 0);
    assert.ok(pr.responseTime >= 0);
  }

  // 4. Snapshot invariants across every tick
  assert.equal(result.snapshots.length, result.totalElapsedTime + 1);
  for (let t = 0; t < result.snapshots.length; t++) {
    const snap = result.snapshots[t];
    assert.equal(snap.time, t);

    const ganttDurationUpToT = snap.ganttSegments.reduce((s, seg) => s + seg.duration, 0);
    assert.equal(ganttDurationUpToT, t, `Snapshot t=${t} gantt duration mismatch`);

    const active = snap.runningProcess ? [snap.runningProcess] : [];
    const allSeen = [...snap.notArrived, ...snap.readyQueue, ...active, ...snap.completed];
    assert.equal(allSeen.length, pids.length, `Process count mismatch at t=${t}`);
    assert.equal(new Set(allSeen).size, pids.length, `Duplicate/missing process at t=${t}`);
  }

  // Final snapshot state
  const finalSnap = result.snapshots[result.snapshots.length - 1];
  assert.equal(finalSnap.runningProcess, null);
  assert.deepEqual(finalSnap.notArrived, []);
  assert.deepEqual(finalSnap.readyQueue, []);
  assert.equal(finalSnap.completed.length, pids.length);
}

function summarize(name, result) {
  return {
    name,
    totalElapsedTime: result.totalElapsedTime,
    cpuBusyTime: result.cpuBusyTime,
    cpuIdleTime: result.cpuIdleTime,
    contextSwitches: result.contextSwitches,
    metrics: {
      avgWT: Number(result.metrics.averageWaitingTime.toFixed(4)),
      avgTAT: Number(result.metrics.averageTurnaroundTime.toFixed(4)),
      avgRT: Number(result.metrics.averageResponseTime.toFixed(4)),
      cpuUtil: Number(result.metrics.cpuUtilization.toFixed(4)),
      throughput: Number(result.metrics.throughput.toFixed(4))
    },
    gantt: result.ganttSegments.map((s) => `${s.processId}:${s.startTime}-${s.endTime}`),
    processes: result.processResults.map((p) => ({
      id: p.processId,
      AT: p.arrivalTime,
      BT: p.burstTime,
      CT: p.completionTime,
      TAT: p.turnaroundTime,
      WT: p.waitingTime,
      RT: p.responseTime
    }))
  };
}

// Module metadata
assert.equal(SCHEDULER_MODULE.implemented, true);
assert.equal(getSchedulerStatus().status, 'ready');
assert.ok(EVENT_TYPES.PROCESS_ARRIVAL);

// Test 1 — Standard
const t1Input = [
  { id: 'P1', arrivalTime: 0, burstTime: 5 },
  { id: 'P2', arrivalTime: 0, burstTime: 4 },
  { id: 'P3', arrivalTime: 0, burstTime: 2 }
];
const t1 = runRoundRobin(t1Input, 2);
assertTimelineInvariants(t1, t1Input);
assert.equal(t1.contextSwitches, 5);
assert.equal(t1.totalElapsedTime, 11);
assert.deepEqual(
  t1.ganttSegments.map((s) => [s.processId, s.startTime, s.endTime]),
  [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 8], ['P2', 8, 10], ['P1', 10, 11]]
);
assert.deepEqual(
  t1.processResults.map((p) => [p.processId, p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime]),
  [['P1', 11, 11, 6, 0], ['P2', 10, 10, 6, 2], ['P3', 6, 6, 4, 4]]
);

// Test 2 — Staggered Arrivals
const t2Input = [
  { id: 'P1', arrivalTime: 0, burstTime: 5 },
  { id: 'P2', arrivalTime: 1, burstTime: 3 },
  { id: 'P3', arrivalTime: 2, burstTime: 4 },
  { id: 'P4', arrivalTime: 4, burstTime: 2 }
];
const t2 = runRoundRobin(t2Input, 2);
assertTimelineInvariants(t2, t2Input);
assert.equal(t2.contextSwitches, 7);
assert.equal(t2.totalElapsedTime, 14);
assert.deepEqual(
  t2.ganttSegments.map((s) => [s.processId, s.startTime, s.endTime]),
  [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 8], ['P4', 8, 10], ['P2', 10, 11], ['P3', 11, 13], ['P1', 13, 14]]
);
assert.deepEqual(
  t2.processResults.map((p) => [p.processId, p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime]),
  [['P1', 14, 14, 9, 0], ['P2', 11, 10, 7, 1], ['P3', 13, 11, 7, 2], ['P4', 10, 6, 4, 4]]
);

// Test 3 — CPU Idle
const t3Input = [
  { id: 'P1', arrivalTime: 0, burstTime: 3 },
  { id: 'P2', arrivalTime: 7, burstTime: 4 },
  { id: 'P3', arrivalTime: 10, burstTime: 2 }
];
const t3 = runRoundRobin(t3Input, 2);
assertTimelineInvariants(t3, t3Input);
assert.equal(t3.contextSwitches, 1);
assert.equal(t3.cpuBusyTime, 9);
assert.equal(t3.cpuIdleTime, 4);
assert.equal(t3.totalElapsedTime, 13);
assert.deepEqual(
  t3.ganttSegments.map((s) => [s.processId, s.startTime, s.endTime, s.type]),
  [
    ['P1', 0, 2, 'PROCESS'],
    ['P1', 2, 3, 'PROCESS'],
    ['IDLE', 3, 7, 'IDLE'],
    ['P2', 7, 9, 'PROCESS'],
    ['P2', 9, 11, 'PROCESS'],
    ['P3', 11, 13, 'PROCESS']
  ]
);
assert.deepEqual(
  t3.processResults.map((p) => [p.processId, p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime]),
  [['P1', 3, 3, 0, 0], ['P2', 11, 4, 0, 0], ['P3', 13, 3, 1, 1]]
);

// Test 4 — Small Quantum
const t4Input = [
  { id: 'P1', arrivalTime: 0, burstTime: 6 },
  { id: 'P2', arrivalTime: 0, burstTime: 5 },
  { id: 'P3', arrivalTime: 0, burstTime: 4 }
];
const t4 = runRoundRobin(t4Input, 1);
assertTimelineInvariants(t4, t4Input);
assert.equal(t4.contextSwitches, 14);
assert.equal(t4.totalElapsedTime, 15);
assert.deepEqual(
  t4.processResults.map((p) => [p.processId, p.completionTime, p.turnaroundTime, p.waitingTime, p.responseTime]),
  [['P1', 15, 15, 9, 0], ['P2', 14, 14, 9, 1], ['P3', 12, 12, 8, 2]]
);

// Edge Case 1: Single process & input immutability
const singleInput = Object.freeze([Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 5 })]);
const singleRes = runRoundRobin(singleInput, 2);
assertTimelineInvariants(singleRes, singleInput);
assert.equal(singleRes.contextSwitches, 0);
assert.equal(singleRes.processResults[0].waitingTime, 0);

// Edge Case 2: All arriving simultaneously (unsorted) after initial idle
const simInput = [
  { id: 'P3', arrivalTime: 2, burstTime: 3 },
  { id: 'P1', arrivalTime: 2, burstTime: 3 },
  { id: 'P2', arrivalTime: 2, burstTime: 3 }
];
const simRes = runRoundRobin(simInput, 2);
assertTimelineInvariants(simRes, simInput);
assert.equal(simRes.ganttSegments[0].type, 'IDLE');
assert.equal(simRes.ganttSegments[0].duration, 2);
assert.equal(simRes.ganttSegments[1].processId, 'P1');
assert.equal(simRes.ganttSegments[2].processId, 'P2');
assert.equal(simRes.ganttSegments[3].processId, 'P3');

// Edge Case 3: Two processes arriving at exact moment quantum expires
const tieInput = [
  { id: 'P1', arrivalTime: 0, burstTime: 5 },
  { id: 'P3', arrivalTime: 2, burstTime: 2 },
  { id: 'P2', arrivalTime: 2, burstTime: 2 }
];
const tieRes = runRoundRobin(tieInput, 2);
assertTimelineInvariants(tieRes, tieInput);
// At t=2, P2 and P3 arrive (sorted P2, P3) BEFORE P1 is requeued -> P2 runs [2,4), P3 runs [4,6), P1 runs [6,9)
assert.deepEqual(
  tieRes.ganttSegments.map((s) => [s.processId, s.startTime, s.endTime]),
  [['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 8], ['P1', 8, 9]]
);

// Edge Case 4: Process completing before quantum expires & burst < quantum
const earlyInput = [
  { id: 'P1', arrivalTime: 0, burstTime: 1 },
  { id: 'P2', arrivalTime: 0, burstTime: 3 }
];
const earlyRes = runRoundRobin(earlyInput, 5);
assertTimelineInvariants(earlyRes, earlyInput);
assert.deepEqual(
  earlyRes.ganttSegments.map((s) => [s.processId, s.startTime, s.endTime]),
  [['P1', 0, 1], ['P2', 1, 4]]
);

// Edge Case 5: Snapshot independence
const snapCopyCheck = runRoundRobin(t2Input, 2);
const beforeReady = [...snapCopyCheck.snapshots[3].readyQueue];
snapCopyCheck.snapshots[4].readyQueue.push('MUTATED');
snapCopyCheck.snapshots[4].remainingBurst.P1 = 999;
snapCopyCheck.snapshots[4].ganttSegments[0].duration = 999;
assert.deepEqual(snapCopyCheck.snapshots[3].readyQueue, beforeReady);
assert.notEqual(snapCopyCheck.snapshots[5].remainingBurst.P1, 999);
assert.notEqual(snapCopyCheck.ganttSegments[0].duration, 999);

// Edge Case 6: Standalone calculateMetrics
const standaloneMetrics = calculateMetrics(t1.processResults);
assert.equal(standaloneMetrics.averageWaitingTime, t1.metrics.averageWaitingTime);
assert.equal(standaloneMetrics.averageTurnaroundTime, t1.metrics.averageTurnaroundTime);
assert.equal(standaloneMetrics.averageResponseTime, t1.metrics.averageResponseTime);

// Edge Case 7: Input validation errors
assert.equal(validateInput([], 2).valid, false);
assert.equal(validateInput(null, 2).valid, false);
assert.equal(validateInput([{ id: 'P1', arrivalTime: 0, burstTime: 2 }], 0).valid, false);
assert.equal(validateInput([{ id: 'P1', arrivalTime: 0, burstTime: 2 }], 1.5).valid, false);
assert.equal(validateInput([{ id: 'P1', arrivalTime: -1, burstTime: 2 }], 2).valid, false);
assert.equal(validateInput([{ id: 'P1', arrivalTime: 0, burstTime: 0 }], 2).valid, false);
assert.equal(validateInput([
  { id: 'P1', arrivalTime: 0, burstTime: 2 },
  { id: 'P1', arrivalTime: 1, burstTime: 3 }
], 2).valid, false);
assert.throws(() => runRoundRobin([{ id: '', arrivalTime: 0, burstTime: 2 }], 2));

console.log(JSON.stringify({
  status: 'ALL_TESTS_PASSED',
  results: [
    summarize('Test 1 - Standard (Q=2)', t1),
    summarize('Test 2 - Staggered Arrivals (Q=2)', t2),
    summarize('Test 3 - CPU Idle (Q=2)', t3),
    summarize('Test 4 - Small Quantum (Q=1)', t4)
  ]
}, null, 2));
