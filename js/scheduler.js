/**
 * Round Robin CPU Scheduling Engine
 *
 * Pure ES6+ scheduling simulation module independent of DOM and UI.
 * Provides input validation, deterministic Round Robin simulation,
 * tick-by-tick snapshot generation, Gantt segment construction,
 * structured event logging, and scheduling performance metrics.
 */

export const SCHEDULER_MODULE = Object.freeze({
  name: 'scheduler',
  ready: true,
  implemented: true
});

/**
 * Structured event types emitted during simulation for execution tracing
 * and future step-by-step educational explanations.
 */
export const EVENT_TYPES = Object.freeze({
  PROCESS_ARRIVAL: 'PROCESS_ARRIVAL',
  CPU_ALLOCATION: 'CPU_ALLOCATION',
  QUANTUM_EXPIRATION: 'QUANTUM_EXPIRATION',
  PREEMPTION: 'PREEMPTION',
  PROCESS_COMPLETION: 'PROCESS_COMPLETION',
  CPU_IDLE: 'CPU_IDLE'
});

/**
 * Reports module status for application health checks.
 * @returns {{ status: string }}
 */
export function getSchedulerStatus() {
  return {
    status: 'ready'
  };
}

/**
 * Compares two processes deterministically by Arrival Time, then Process ID.
 * @param {{ processId: string, arrivalTime: number }} a
 * @param {{ processId: string, arrivalTime: number }} b
 * @returns {number}
 */
function compareProcessesByArrivalAndId(a, b) {
  if (a.arrivalTime !== b.arrivalTime) {
    return a.arrivalTime - b.arrivalTime;
  }
  return a.processId.localeCompare(b.processId, undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

/**
 * Normalizes a raw process object without mutating the caller's object.
 * @param {object} rawProcess
 * @returns {{ processId: string, arrivalTime: number, burstTime: number } | null}
 */
function extractProcessFields(rawProcess) {
  if (!rawProcess || typeof rawProcess !== 'object') {
    return null;
  }

  const rawId = rawProcess.processId !== undefined ? rawProcess.processId : rawProcess.id;
  const processId = typeof rawId === 'string' ? rawId.trim() : '';

  return {
    processId,
    arrivalTime: rawProcess.arrivalTime,
    burstTime: rawProcess.burstTime
  };
}

/**
 * Validates process list and Time Quantum without mutating inputs.
 *
 * @param {Array<{ id?: string, processId?: string, arrivalTime: number, burstTime: number }>} processes
 * @param {number} timeQuantum
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateInput(processes, timeQuantum) {
  const errors = [];

  if (!Array.isArray(processes) || processes.length === 0) {
    errors.push('At least one process must be provided.');
  }

  if (!Number.isInteger(timeQuantum) || timeQuantum <= 0) {
    errors.push('Time Quantum must be a positive integer.');
  }

  if (Array.isArray(processes) && processes.length > 0) {
    const seenIds = new Set();

    processes.forEach((rawProcess, index) => {
      const label = `Process at index ${index}`;
      const normalized = extractProcessFields(rawProcess);

      if (!normalized) {
        errors.push(`${label} must be a valid object.`);
        return;
      }

      if (!normalized.processId) {
        errors.push(`${label} is missing a valid Process ID.`);
      } else if (normalized.processId.toUpperCase() === 'IDLE') {
        errors.push(`${label} cannot use reserved Process ID "IDLE".`);
      } else if (seenIds.has(normalized.processId)) {
        errors.push(`Duplicate Process ID "${normalized.processId}" found. Process IDs must be unique.`);
      } else {
        seenIds.add(normalized.processId);
      }

      if (!Number.isInteger(normalized.arrivalTime) || normalized.arrivalTime < 0) {
        const pidLabel = normalized.processId || label;
        errors.push(`Process "${pidLabel}" must have a non-negative integer Arrival Time.`);
      }

      if (!Number.isInteger(normalized.burstTime) || normalized.burstTime <= 0) {
        const pidLabel = normalized.processId || label;
        errors.push(`Process "${pidLabel}" must have a positive integer Burst Time.`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Creates a deep, independent snapshot of the simulation state at a given tick.
 *
 * @param {object} state
 * @returns {object}
 */
export function createSnapshot(state) {
  const remainingBurst = {};
  for (const [pid, rem] of Object.entries(state.remainingBurst)) {
    remainingBurst[pid] = rem;
  }

  return {
    time: state.time,
    runningProcess: state.runningProcess,
    remainingBurst,
    quantumUsed: state.quantumUsed,
    timeQuantum: state.timeQuantum,
    notArrived: [...state.notArrived],
    readyQueue: [...state.readyQueue],
    completed: [...state.completed],
    ganttSegments: state.ganttSegments.map((segment) => ({ ...segment })),
    contextSwitches: state.contextSwitches,
    eventLog: state.eventLog.map((event) => ({
      ...event,
      details: event.details ? { ...event.details } : {}
    }))
  };
}

/**
 * Calculates per-process and aggregate scheduling metrics.
 * Can be called standalone with an array of process results, or with
 * explicit timeline summary totals from runRoundRobin.
 *
 * @param {Array<object>} results
 * @param {{ totalElapsedTime?: number, cpuBusyTime?: number, cpuIdleTime?: number, contextSwitches?: number }} [summary]
 * @returns {{
 *   averageWaitingTime: number,
 *   averageTurnaroundTime: number,
 *   averageResponseTime: number,
 *   cpuUtilization: number,
 *   throughput: number,
 *   contextSwitches: number,
 *   totalElapsedTime: number,
 *   cpuBusyTime: number,
 *   cpuIdleTime: number
 * }}
 */
export function calculateMetrics(results, summary = {}) {
  if (!Array.isArray(results) || results.length === 0) {
    return {
      averageWaitingTime: 0,
      averageTurnaroundTime: 0,
      averageResponseTime: 0,
      cpuUtilization: 0,
      throughput: 0,
      contextSwitches: summary.contextSwitches ?? 0,
      totalElapsedTime: summary.totalElapsedTime ?? 0,
      cpuBusyTime: summary.cpuBusyTime ?? 0,
      cpuIdleTime: summary.cpuIdleTime ?? 0
    };
  }

  let totalWaiting = 0;
  let totalTurnaround = 0;
  let totalResponse = 0;
  let inferredBusyTime = 0;
  let inferredMaxCompletion = 0;

  for (const proc of results) {
    const turnaroundTime = proc.completionTime - proc.arrivalTime;
    const waitingTime = turnaroundTime - proc.burstTime;
    const responseTime = proc.firstAllocationTime - proc.arrivalTime;

    totalTurnaround += turnaroundTime;
    totalWaiting += waitingTime;
    totalResponse += responseTime;
    inferredBusyTime += proc.burstTime;

    if (proc.completionTime > inferredMaxCompletion) {
      inferredMaxCompletion = proc.completionTime;
    }
  }

  const count = results.length;
  const totalElapsedTime = summary.totalElapsedTime ?? inferredMaxCompletion;
  const cpuBusyTime = summary.cpuBusyTime ?? inferredBusyTime;
  const cpuIdleTime = summary.cpuIdleTime ?? Math.max(0, totalElapsedTime - cpuBusyTime);
  const contextSwitches = summary.contextSwitches ?? 0;

  const cpuUtilization = totalElapsedTime > 0 ? (cpuBusyTime / totalElapsedTime) * 100 : 0;
  const throughput = totalElapsedTime > 0 ? count / totalElapsedTime : 0;

  return {
    averageWaitingTime: totalWaiting / count,
    averageTurnaroundTime: totalTurnaround / count,
    averageResponseTime: totalResponse / count,
    cpuUtilization,
    throughput,
    contextSwitches,
    totalElapsedTime,
    cpuBusyTime,
    cpuIdleTime
  };
}

/**
 * Executes a deterministic Round Robin CPU scheduling simulation.
 *
 * Tie-breaking rule when quantum expires at time T:
 * 1. Identify all processes arriving at time T.
 * 2. Enqueue newly arrived processes in Arrival Time, then Process ID order.
 * 3. Requeue the preempted process after those arrivals if burst remains.
 *
 * @param {Array<{ id?: string, processId?: string, arrivalTime: number, burstTime: number }>} processes
 * @param {number} timeQuantum
 * @returns {object} Complete simulation output
 */
export function runRoundRobin(processes, timeQuantum) {
  const validation = validateInput(processes, timeQuantum);
  if (!validation.valid) {
    throw new Error(`Invalid simulation input: ${validation.errors.join(' ')}`);
  }

  const simProcesses = processes
    .map((raw) => {
      const normalized = extractProcessFields(raw);
      return {
        processId: normalized.processId,
        arrivalTime: normalized.arrivalTime,
        burstTime: normalized.burstTime,
        remainingBurst: normalized.burstTime,
        firstAllocationTime: null,
        completionTime: null
      };
    })
    .sort(compareProcessesByArrivalAndId);

  const notArrived = [...simProcesses];
  const readyQueue = [];
  const completed = [];
  const ganttSegments = [];
  const eventLog = [];
  const snapshots = [];

  let running = null;
  let quantumUsed = 0;
  let contextSwitches = 0;
  let cpuBusyTime = 0;
  let cpuIdleTime = 0;
  let time = 0;

  // Tracks the last process that held the CPU without an intervening IDLE period.
  let lastActiveProcessId = null;
  // Identifies each distinct CPU dispatch slice so Gantt blocks never merge across preemption.
  let dispatchId = 0;
  let lastSegmentDispatchId = null;
  let nextEventId = 1;
  let inIdlePeriod = false;

  function recordEvent(type, processId, message, details = {}) {
    eventLog.push({
      id: nextEventId++,
      time,
      type,
      processId,
      message,
      details
    });
  }

  function enqueueArrivalsAtCurrentTime() {
    while (notArrived.length > 0 && notArrived[0].arrivalTime === time) {
      const arriving = notArrived.shift();
      readyQueue.push(arriving);
      recordEvent(
        EVENT_TYPES.PROCESS_ARRIVAL,
        arriving.processId,
        `${arriving.processId} arrived at t=${time} (Burst=${arriving.burstTime}) and joined the Ready Queue.`,
        {
          arrivalTime: arriving.arrivalTime,
          burstTime: arriving.burstTime,
          readyQueue: readyQueue.map((p) => p.processId)
        }
      );
    }
  }

  function captureCurrentSnapshot() {
    const remainingBurst = {};
    for (const proc of simProcesses) {
      remainingBurst[proc.processId] = proc.remainingBurst;
    }

    snapshots.push(
      createSnapshot({
        time,
        runningProcess: running ? running.processId : null,
        remainingBurst,
        quantumUsed,
        timeQuantum,
        notArrived: notArrived.map((p) => p.processId),
        readyQueue: readyQueue.map((p) => p.processId),
        completed: completed.map((p) => p.processId),
        ganttSegments,
        contextSwitches,
        eventLog
      })
    );
  }

  while (true) {
    let arrivalsProcessedThisTick = false;

    if (running !== null) {
      if (running.remainingBurst === 0) {
        const finished = running;
        finished.completionTime = time;
        completed.push(finished);

        const turnaroundTime = finished.completionTime - finished.arrivalTime;
        const waitingTime = turnaroundTime - finished.burstTime;
        const responseTime = finished.firstAllocationTime - finished.arrivalTime;

        recordEvent(
          EVENT_TYPES.PROCESS_COMPLETION,
          finished.processId,
          `${finished.processId} completed at t=${time} (CT=${finished.completionTime}, TAT=${turnaroundTime}, WT=${waitingTime}, RT=${responseTime}).`,
          {
            arrivalTime: finished.arrivalTime,
            burstTime: finished.burstTime,
            firstAllocationTime: finished.firstAllocationTime,
            completionTime: finished.completionTime,
            turnaroundTime,
            waitingTime,
            responseTime
          }
        );

        running = null;
        quantumUsed = 0;
      } else if (quantumUsed === timeQuantum) {
        const expiredProcess = running;
        recordEvent(
          EVENT_TYPES.QUANTUM_EXPIRATION,
          expiredProcess.processId,
          `${expiredProcess.processId} time quantum (${timeQuantum}) expired at t=${time} with ${expiredProcess.remainingBurst} remaining.`,
          {
            quantumUsed,
            timeQuantum,
            remainingBurst: expiredProcess.remainingBurst
          }
        );

        // Rule: 1 & 2. Enqueue all arrivals at time T first in AT, then PID order.
        enqueueArrivalsAtCurrentTime();
        arrivalsProcessedThisTick = true;

        // Rule: 3. Requeue the previously running process after newly arrived processes.
        readyQueue.push(expiredProcess);
        recordEvent(
          EVENT_TYPES.PREEMPTION,
          expiredProcess.processId,
          `${expiredProcess.processId} preempted at t=${time} and requeued at tail of Ready Queue.`,
          {
            remainingBurst: expiredProcess.remainingBurst,
            readyQueue: readyQueue.map((p) => p.processId)
          }
        );

        running = null;
        quantumUsed = 0;
      }
    }

    if (!arrivalsProcessedThisTick) {
      enqueueArrivalsAtCurrentTime();
    }

    if (completed.length === simProcesses.length) {
      captureCurrentSnapshot();
      break;
    }

    if (running === null) {
      if (readyQueue.length > 0) {
        inIdlePeriod = false;
        const nextProcess = readyQueue.shift();
        dispatchId += 1;

        const isContextSwitch =
          lastActiveProcessId !== null && lastActiveProcessId !== nextProcess.processId;

        if (isContextSwitch) {
          contextSwitches += 1;
        }

        const isFirstAllocation = nextProcess.firstAllocationTime === null;
        if (isFirstAllocation) {
          nextProcess.firstAllocationTime = time;
        }

        const previousProcessId = lastActiveProcessId;
        running = nextProcess;
        quantumUsed = 0;
        lastActiveProcessId = nextProcess.processId;

        recordEvent(
          EVENT_TYPES.CPU_ALLOCATION,
          nextProcess.processId,
          `${nextProcess.processId} dispatched to CPU at t=${time} (Remaining=${nextProcess.remainingBurst}, Quantum=${timeQuantum}${isContextSwitch ? ', Context Switch' : ''}).`,
          {
            remainingBurst: nextProcess.remainingBurst,
            timeQuantum,
            isFirstAllocation,
            isContextSwitch,
            previousProcessId,
            readyQueue: readyQueue.map((p) => p.processId)
          }
        );
      } else {
        lastActiveProcessId = null;

        if (!inIdlePeriod) {
          inIdlePeriod = true;
          const nextArrivalTime = notArrived.length > 0 ? notArrived[0].arrivalTime : time;
          recordEvent(
            EVENT_TYPES.CPU_IDLE,
            null,
            `CPU idle starting at t=${time} until next arrival at t=${nextArrivalTime}.`,
            {
              idleStartTime: time,
              nextArrivalTime,
              expectedIdleDuration: nextArrivalTime - time
            }
          );
        }
      }
    }

    captureCurrentSnapshot();

    // Advance one simulation tick [time, time + 1)
    if (running !== null) {
      running.remainingBurst -= 1;
      quantumUsed += 1;
      cpuBusyTime += 1;

      const lastSegment = ganttSegments[ganttSegments.length - 1];
      if (
        lastSegment &&
        lastSegment.type === 'PROCESS' &&
        lastSegmentDispatchId === dispatchId
      ) {
        lastSegment.endTime = time + 1;
        lastSegment.duration += 1;
      } else {
        ganttSegments.push({
          processId: running.processId,
          startTime: time,
          endTime: time + 1,
          duration: 1,
          type: 'PROCESS'
        });
        lastSegmentDispatchId = dispatchId;
      }
    } else {
      cpuIdleTime += 1;

      const lastSegment = ganttSegments[ganttSegments.length - 1];
      if (lastSegment && lastSegment.type === 'IDLE') {
        lastSegment.endTime = time + 1;
        lastSegment.duration += 1;
      } else {
        ganttSegments.push({
          processId: 'IDLE',
          startTime: time,
          endTime: time + 1,
          duration: 1,
          type: 'IDLE'
        });
        lastSegmentDispatchId = null;
      }
    }

    time += 1;
  }

  const totalElapsedTime = time;

  const processResults = simProcesses.map((proc) => {
    const turnaroundTime = proc.completionTime - proc.arrivalTime;
    const waitingTime = turnaroundTime - proc.burstTime;
    const responseTime = proc.firstAllocationTime - proc.arrivalTime;

    return {
      processId: proc.processId,
      arrivalTime: proc.arrivalTime,
      burstTime: proc.burstTime,
      completionTime: proc.completionTime,
      turnaroundTime,
      waitingTime,
      responseTime,
      firstAllocationTime: proc.firstAllocationTime
    };
  });

  const metrics = calculateMetrics(processResults, {
    totalElapsedTime,
    cpuBusyTime,
    cpuIdleTime,
    contextSwitches
  });

  return {
    timeQuantum,
    processResults,
    ganttSegments,
    snapshots,
    metrics,
    contextSwitches,
    totalElapsedTime,
    cpuBusyTime,
    cpuIdleTime,
    eventLog
  };
}

const QUANTUM_ANALYSIS_VALUES = Object.freeze([1, 2, 3, 4, 5, 6]);
const FLOAT_EPSILON = 1e-9;

/**
 * Formats numeric values cleanly for data-backed educational insight messages.
 * @param {number} value
 * @returns {string}
 */
function formatMetricNumber(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/**
 * Finds all comparisons tied for the minimum value of a given metric selector.
 *
 * @param {Array<object>} comparisons
 * @param {(comparison: object) => number} selector
 * @returns {{ value: number, quantums: number[], labels: string[], isTied: boolean }}
 */
function findBestMinimum(comparisons, selector) {
  let minValue = Infinity;

  for (const comparison of comparisons) {
    const val = selector(comparison);
    if (val < minValue - FLOAT_EPSILON) {
      minValue = val;
    }
  }

  const matches = comparisons.filter(
    (comparison) => Math.abs(selector(comparison) - minValue) <= FLOAT_EPSILON
  );

  return {
    value: minValue,
    quantums: matches.map((c) => c.quantum),
    labels: matches.map((c) => c.label),
    isTied: matches.length > 1
  };
}

/**
 * Generates data-supported educational insights strictly from observed comparison results.
 *
 * @param {Array<object>} comparisons
 * @param {{
 *   bestAverageWaitingTime: object,
 *   bestAverageTurnaroundTime: object,
 *   bestAverageResponseTime: object,
 *   fewestContextSwitches: object
 * }} optima
 * @returns {string[]}
 */
function buildSensitivityInsights(comparisons, optima) {
  const insights = [];
  const q1 = comparisons.find((c) => c.quantum === 1 && !c.isFcfsEquivalent);
  const q6 = comparisons.find((c) => c.quantum === 6 && !c.isFcfsEquivalent);
  const fcfs = comparisons.find((c) => c.isFcfsEquivalent);

  if (q1 && q6) {
    if (q1.contextSwitches > q6.contextSwitches) {
      insights.push(
        `Smaller quantums increased preemption overhead: Q = 1 caused ${q1.contextSwitches} context switches compared to ${q6.contextSwitches} at Q = 6.`
      );
    } else if (q1.contextSwitches === q6.contextSwitches && q1.contextSwitches === fcfs?.contextSwitches) {
      insights.push(
        `Context switches remained constant (${q1.contextSwitches}) across all tested quantums because no process required quantum-based preemption.`
      );
    }
  }

  if (fcfs) {
    const fcfsMatches = comparisons.filter(
      (c) =>
        !c.isFcfsEquivalent &&
        c.contextSwitches === fcfs.contextSwitches &&
        Math.abs(c.metrics.averageWaitingTime - fcfs.metrics.averageWaitingTime) <= FLOAT_EPSILON &&
        Math.abs(c.metrics.averageTurnaroundTime - fcfs.metrics.averageTurnaroundTime) <= FLOAT_EPSILON &&
        Math.abs(c.metrics.averageResponseTime - fcfs.metrics.averageResponseTime) <= FLOAT_EPSILON
    );

    if (fcfsMatches.length > 0) {
      insights.push(
        `${fcfsMatches.map((c) => c.label).join(', ')} produced identical results to FCFS Equivalent (Avg WT = ${formatMetricNumber(fcfs.metrics.averageWaitingTime)}, Context Switches = ${fcfs.contextSwitches}) because no remaining burst exceeded the quantum.`
      );
    } else if (q6) {
      insights.push(
        `At Q = 6 (${q6.contextSwitches} context switches, Avg WT = ${formatMetricNumber(q6.metrics.averageWaitingTime)}), Round Robin still preempted longer bursts and differed from FCFS Equivalent (${fcfs.contextSwitches} context switches, Avg WT = ${formatMetricNumber(fcfs.metrics.averageWaitingTime)}).`
      );
    }

    if (q1 && q1.metrics.averageResponseTime < fcfs.metrics.averageResponseTime - FLOAT_EPSILON) {
      insights.push(
        `Shorter time slices improved initial responsiveness: Q = 1 achieved an Average Response Time of ${formatMetricNumber(q1.metrics.averageResponseTime)} versus ${formatMetricNumber(fcfs.metrics.averageResponseTime)} under FCFS Equivalent.`
      );
    }
  }

  const sharedWtAndCs = optima.bestAverageWaitingTime.labels.filter((label) =>
    optima.fewestContextSwitches.labels.includes(label)
  );

  if (sharedWtAndCs.length === 0) {
    insights.push(
      `The lowest Average Waiting Time (${optima.bestAverageWaitingTime.labels.join(', ')}: ${formatMetricNumber(optima.bestAverageWaitingTime.value)}) did not coincide with the fewest context switches (${optima.fewestContextSwitches.labels.join(', ')}: ${optima.fewestContextSwitches.value}), showing the trade-off between responsiveness and switching overhead.`
    );
  } else {
    insights.push(
      `For this specific workload, ${sharedWtAndCs.join(', ')} achieved both the lowest Average Waiting Time (${formatMetricNumber(optima.bestAverageWaitingTime.value)}) and the fewest context switches (${optima.fewestContextSwitches.value}).`
    );
  }

  if (optima.bestAverageWaitingTime.isTied) {
    insights.push(
      `Multiple quantums (${optima.bestAverageWaitingTime.labels.join(', ')}) tied for the lowest Average Waiting Time (${formatMetricNumber(optima.bestAverageWaitingTime.value)}), demonstrating that different quantums can yield equivalent waiting times depending on burst and arrival alignment.`
    );
  }

  return insights;
}

/**
 * Runs Quantum Sensitivity Analysis across Q = 1..6 and FCFS Equivalent
 * using the actual runRoundRobin simulation engine for every comparison.
 *
 * @param {Array<{ id?: string, processId?: string, arrivalTime: number, burstTime: number }>} processes
 * @returns {{
 *   comparisons: Array<{
 *     quantum: number,
 *     label: string,
 *     isFcfsEquivalent: boolean,
 *     metrics: object,
 *     contextSwitches: number,
 *     totalElapsedTime: number,
 *     cpuBusyTime: number,
 *     cpuIdleTime: number
 *   }>,
 *   bestAverageWaitingTime: { value: number, quantums: number[], labels: string[], isTied: boolean },
 *   bestAverageTurnaroundTime: { value: number, quantums: number[], labels: string[], isTied: boolean },
 *   bestAverageResponseTime: { value: number, quantums: number[], labels: string[], isTied: boolean },
 *   fewestContextSwitches: { value: number, quantums: number[], labels: string[], isTied: boolean },
 *   insights: string[]
 * }}
 */
export function analyzeQuantumSensitivity(processes) {
  const validation = validateInput(processes, 1);
  if (!validation.valid) {
    throw new Error(`Invalid simulation input: ${validation.errors.join(' ')}`);
  }

  const totalBurstTime = processes.reduce((sum, proc) => sum + proc.burstTime, 0);

  const scenarios = [
    ...QUANTUM_ANALYSIS_VALUES.map((q) => ({
      quantum: q,
      label: `Q = ${q}`,
      isFcfsEquivalent: false
    })),
    {
      quantum: totalBurstTime,
      label: 'FCFS Equivalent',
      isFcfsEquivalent: true
    }
  ];

  const comparisons = scenarios.map(({ quantum, label, isFcfsEquivalent }) => {
    const result = runRoundRobin(processes, quantum);
    return {
      quantum,
      label,
      isFcfsEquivalent,
      metrics: { ...result.metrics },
      contextSwitches: result.contextSwitches,
      totalElapsedTime: result.totalElapsedTime,
      cpuBusyTime: result.cpuBusyTime,
      cpuIdleTime: result.cpuIdleTime
    };
  });

  const bestAverageWaitingTime = findBestMinimum(
    comparisons,
    (c) => c.metrics.averageWaitingTime
  );
  const bestAverageTurnaroundTime = findBestMinimum(
    comparisons,
    (c) => c.metrics.averageTurnaroundTime
  );
  const bestAverageResponseTime = findBestMinimum(
    comparisons,
    (c) => c.metrics.averageResponseTime
  );
  const fewestContextSwitches = findBestMinimum(
    comparisons,
    (c) => c.contextSwitches
  );

  const insights = buildSensitivityInsights(comparisons, {
    bestAverageWaitingTime,
    bestAverageTurnaroundTime,
    bestAverageResponseTime,
    fewestContextSwitches
  });

  return {
    comparisons,
    bestAverageWaitingTime,
    bestAverageTurnaroundTime,
    bestAverageResponseTime,
    fewestContextSwitches,
    insights
  };
}
