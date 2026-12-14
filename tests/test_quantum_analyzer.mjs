import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const schedulerPath = new URL('../js/scheduler.js', import.meta.url).href;

const {
  runRoundRobin,
  analyzeQuantumSensitivity
} = await import(schedulerPath);

function verifyAnalyzerResult(name, processes, expectedTotalBurst) {
  const snapshotBefore = JSON.stringify(processes);
  const analysis = analyzeQuantumSensitivity(processes);

  // Input immutability
  assert.equal(JSON.stringify(processes), snapshotBefore);

  // Exactly 7 comparisons: Q=1..6 + FCFS Equivalent
  assert.equal(analysis.comparisons.length, 7);
  assert.deepEqual(
    analysis.comparisons.map((c) => c.label),
    ['Q = 1', 'Q = 2', 'Q = 3', 'Q = 4', 'Q = 5', 'Q = 6', 'FCFS Equivalent']
  );

  // FCFS Equivalent uses sum of bursts
  const fcfs = analysis.comparisons[6];
  assert.equal(fcfs.quantum, expectedTotalBurst);
  assert.equal(fcfs.isFcfsEquivalent, true);

  // Every comparison must match direct runRoundRobin(processes, comparison.quantum)
  for (const comp of analysis.comparisons) {
    const direct = runRoundRobin(processes, comp.quantum);
    assert.deepEqual(comp.metrics, direct.metrics);
    assert.equal(comp.contextSwitches, direct.contextSwitches);
    assert.equal(comp.totalElapsedTime, direct.totalElapsedTime);
    assert.equal(comp.cpuBusyTime, direct.cpuBusyTime);
    assert.equal(comp.cpuIdleTime, direct.cpuIdleTime);
  }

  // Optimal objects valid & tied lists non-empty
  for (const key of [
    'bestAverageWaitingTime',
    'bestAverageTurnaroundTime',
    'bestAverageResponseTime',
    'fewestContextSwitches'
  ]) {
    assert.ok(analysis[key].labels.length >= 1, `${name}: ${key} missing labels`);
    assert.equal(analysis[key].isTied, analysis[key].labels.length > 1);
  }

  assert.ok(Array.isArray(analysis.insights) && analysis.insights.length >= 2);

  return {
    dataset: name,
    comparisons: analysis.comparisons.map((c) => ({
      label: c.label,
      quantum: c.quantum,
      avgWT: Number(c.metrics.averageWaitingTime.toFixed(4)),
      avgTAT: Number(c.metrics.averageTurnaroundTime.toFixed(4)),
      avgRT: Number(c.metrics.averageResponseTime.toFixed(4)),
      contextSwitches: c.contextSwitches,
      cpuUtil: Number(c.metrics.cpuUtilization.toFixed(2)),
      throughput: Number(c.metrics.throughput.toFixed(4)),
      totalElapsedTime: c.totalElapsedTime
    })),
    bestAverageWaitingTime: analysis.bestAverageWaitingTime,
    bestAverageTurnaroundTime: analysis.bestAverageTurnaroundTime,
    bestAverageResponseTime: analysis.bestAverageResponseTime,
    fewestContextSwitches: analysis.fewestContextSwitches,
    insights: analysis.insights
  };
}

// 4 Step-3 datasets (frozen to enforce immutability)
const d1 = Object.freeze([
  Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 5 }),
  Object.freeze({ id: 'P2', arrivalTime: 0, burstTime: 4 }),
  Object.freeze({ id: 'P3', arrivalTime: 0, burstTime: 2 })
]);

const d2 = Object.freeze([
  Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 5 }),
  Object.freeze({ id: 'P2', arrivalTime: 1, burstTime: 3 }),
  Object.freeze({ id: 'P3', arrivalTime: 2, burstTime: 4 }),
  Object.freeze({ id: 'P4', arrivalTime: 4, burstTime: 2 })
]);

const d3 = Object.freeze([
  Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 3 }),
  Object.freeze({ id: 'P2', arrivalTime: 7, burstTime: 4 }),
  Object.freeze({ id: 'P3', arrivalTime: 10, burstTime: 2 })
]);

const d4 = Object.freeze([
  Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 6 }),
  Object.freeze({ id: 'P2', arrivalTime: 0, burstTime: 5 }),
  Object.freeze({ id: 'P3', arrivalTime: 0, burstTime: 4 })
]);

// Tied dataset: max burst = 4, so Q=4, Q=5, Q=6, and FCFS Equivalent all produce identical results!
const dTied = Object.freeze([
  Object.freeze({ id: 'P1', arrivalTime: 0, burstTime: 4 }),
  Object.freeze({ id: 'P2', arrivalTime: 0, burstTime: 3 }),
  Object.freeze({ id: 'P3', arrivalTime: 0, burstTime: 2 })
]);

const r1 = verifyAnalyzerResult('Test 1 — Standard', d1, 11);
const r2 = verifyAnalyzerResult('Test 2 — Staggered Arrivals', d2, 14);
const r3 = verifyAnalyzerResult('Test 3 — CPU Idle', d3, 9);
const r4 = verifyAnalyzerResult('Test 4 — Small Quantum', d4, 15);
const rTied = verifyAnalyzerResult('Tied Workload (Max BT=4)', dTied, 9);

// Verify tie preservation explicitly on dTied
assert.equal(rTied.bestAverageWaitingTime.isTied, true);
assert.deepEqual(
  rTied.bestAverageWaitingTime.labels,
  ['Q = 4', 'Q = 5', 'Q = 6', 'FCFS Equivalent']
);
assert.deepEqual(
  rTied.fewestContextSwitches.labels,
  ['Q = 4', 'Q = 5', 'Q = 6', 'FCFS Equivalent']
);

// Verify invalid input rejection
assert.throws(() => analyzeQuantumSensitivity([]));

console.log(JSON.stringify({
  status: 'QUANTUM_ANALYZER_ALL_PASSED',
  datasets: [r1, r2, r3, r4, rTied]
}, null, 2));
