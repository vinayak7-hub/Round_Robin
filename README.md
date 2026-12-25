<div align="center">

<img src="assets/rr-scheduler-icon.svg" alt="Round Robin Scheduler icon" width="56" height="56">

# Round Robin CPU Scheduling Simulator

An interactive educational web application that visualizes Round Robin CPU scheduling through step-by-step execution, synchronized Gantt charts, live ready queue tracking, and multi-quantum performance analysis.

[![HTML5](https://img.shields.io/badge/HTML5-49363C?style=flat-square&logo=html5&logoColor=F7F0EF)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-B66D7B?style=flat-square&logo=css3&logoColor=F7F0EF)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript ES6+](https://img.shields.io/badge/JavaScript-ES6%2B-49363C?style=flat-square&logo=javascript&logoColor=DDA5AC)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![SVG Charts](https://img.shields.io/badge/Visuals-Native%20SVG-B66D7B?style=flat-square)](https://developer.mozilla.org/en-US/docs/Web/SVG)
[![Node.js Tests](https://img.shields.io/badge/Tests-Node.js-49363C?style=flat-square&logo=nodedotjs&logoColor=F7F0EF)](#running-tests)

[Screenshots](#screenshots) · [Features](#key-features) · [How It Works](#how-round-robin-works) · [Getting Started](#getting-started) · [Running Tests](#running-tests)

</div>

---

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="screenshots/home.png" alt="Home view featuring the Round Robin scheduling lifecycle diagram" width="100%">
      <br><sub><b>Home</b> — Overview and animated scheduling lifecycle cycle</sub>
    </td>
    <td width="50%" align="center">
      <img src="screenshots/introduction.png" alt="Introduction view covering scheduling fundamentals and Round Robin concepts" width="100%">
      <br><sub><b>Introduction</b> — Theory, concepts, formulas, and interactive demos</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="screenshots/simulator.png" alt="Simulator view with workload configuration, live execution arena, and Gantt chart" width="100%">
      <br><sub><b>Simulator</b> — Configuration, live arena, and synchronized Gantt chart</sub>
    </td>
    <td width="50%" align="center">
      <img src="screenshots/analysis.png" alt="Analysis view showing simulation metrics and process-by-process breakdowns" width="100%">
      <br><sub><b>Analysis</b> — Per-process breakdown and quantum sensitivity suite</sub>
    </td>
  </tr>
</table>

---

## About the Project

**Round Robin (RR)** is a preemptive CPU scheduling algorithm designed for time-sharing operating systems. Every ready process sits in a First-In, First-Out (FIFO) ready queue and receives at most one fixed **time quantum ($Q$)** per CPU turn before either finishing or returning to the rear of the queue.

This project models that scheduling behavior in the browser with a pure, deterministic ES6+ engine (`js/scheduler.js`) decoupled from the UI (`js/app.js`) and native SVG visualization layer (`js/charts.js`). It is organized into four focused views:

- **Home** — High-level entry point with an animated SVG lifecycle diagram and laboratory workflow.
- **Introduction** — Self-contained learning module covering fundamentals, key concepts, formulas, trade-offs, a worked example (`Q = 2 ms`), an interactive ready queue demo, and a time quantum countdown.
- **Simulator** — Interactive workspace for configuring workloads, stepping tick-by-tick through snapshots, watching the Gantt timeline advance, and inspecting the chronological event trace.
- **Analysis** — Deep-dive dashboard presenting active-run metrics, clickable process-by-process and Gantt analysis, quantum sensitivity comparisons (`Q = 1..6` and `FCFS Equivalent`), five SVG charts, and data-backed insights.

No frontend frameworks, external charting libraries, or backend services are used. The entire application runs client-side as a static site suitable for static hosting platforms such as Netlify.

---

## Key Features

### Simulation & Scheduling Engine
- **Deterministic Round Robin Engine** — Tick-by-tick simulation producing independent deep snapshots, contiguous Gantt intervals (including `IDLE` periods), and structured event logs.
- **Configurable Workloads** — Add or remove processes, edit Process IDs, arrival times, and burst times, and adjust the integer time quantum with inline validation.
- **Predefined Test Scenarios** — Four built-in presets with contextual explanations:
  - `Standard` — Simultaneous arrivals at `t = 0` (`Q = 2`)
  - `Staggered` — Arrivals at `t = 0, 1, 2, 4` (`Q = 2`)
  - `CPU Idle` — Arrival gaps producing CPU idle intervals (`Q = 2`)
  - `Small Quantum` — Frequent preemption demonstration (`Q = 1`)
- **Explicit Tie-Breaking** — Deterministic ordering by arrival time, then Process ID; when a quantum expires at tick $T$, simultaneous new arrivals enqueue before the preempted process is requeued.

### Interactive Visualization & Playback
- **Live Execution Arena** — Four-lane snapshot view tracking `Not Arrived`, FIFO `Ready Queue`, `Active CPU` (with slice usage and execution progress bar), and `Completed` processes.
- **Playback Controls** — `Play`, `Pause`, `Previous`, `Next`, and `Restart` controls with selectable playback speeds (`0.5x`, `1x`, `2x`, `4x`).
- **Interactive Gantt Charts** — Live SVG timeline synced to the playback cursor with hover tooltips in the Simulator, plus clickable Gantt blocks in Analysis that cross-highlight the corresponding process breakdown card.
- **Step-by-Step Execution Trace** — Scrollable chronological event log tagging arrivals, CPU allocations, quantum expirations, preemptions, completions, and CPU idle periods.
- **Interactive Learning Modules** — Standalone educational animations on the Home and Introduction pages, including a step-through Ready Queue demo (`P1: 5, P2: 3, P3: 1, Q = 2`) and a quantum countdown (`Q = 3 → 0`).

### Performance Analysis
- **Per-Process & Aggregate Metrics** — Completion Time (`CT`), Turnaround Time (`TAT`), Waiting Time (`WT`), Response Time (`RT`), averages, CPU Utilization, Throughput, and Context Switches.
- **Quantum Sensitivity Analysis** — Runs the actual scheduling engine across `Q = 1` through `Q = 6` plus an **FCFS Equivalent** baseline (`Q = Σ burst times`), preserving and highlighting tied optimal values.
- **Five Dynamic Native SVG Charts** — Average Waiting Time, Average Turnaround Time, Average Response Time, Context Switches, and CPU Utilization vs. Time Quantum, each with clickable bars and accessible labels.
- **Cross-View Synchronization** — Apply any compared quantum directly back to the Simulator; a stale-analysis banner prompts recalculation whenever Simulator inputs change without re-running.
- **Responsive Interface** — Adapts across desktop, tablet, and mobile viewports and honors `prefers-reduced-motion`.

---

## How Round Robin Works

1. Processes enter the FIFO ready queue according to their arrival time (ties broken by Process ID).
2. The scheduler dispatches the process at the head of the ready queue to the CPU.
3. The running process executes for at most one time quantum ($Q$).
4. If its remaining burst reaches `0`, the process finishes and moves to the completed state.
5. If remaining burst is still greater than `0` when the quantum expires, any processes arriving at that exact tick enqueue first, and the preempted process returns to the rear of the ready queue.
6. The cycle repeats (recording idle time whenever the ready queue is empty while unarrived processes remain) until all processes complete.

```mermaid
flowchart TD
    A["Process Arrives (AT = t)"] --> B["Enqueue at Rear of FIFO Ready Queue"]
    B --> C{"Ready Queue Empty?"}
    C -- Yes --> D["CPU Idle (Advance 1 Tick)"]
    D --> A
    C -- No --> E["Dispatch Head Process to CPU"]
    E --> F["Execute for up to Time Quantum Q"]
    F --> G{"Remaining Burst == 0?"}
    G -- Yes --> H["Mark Process Completed (Compute CT, TAT, WT, RT)"]
    G -- No --> I{"Quantum Expired?"}
    I -- No --> F
    I -- Yes --> J["Enqueue New Arrivals at Tick t"]
    J --> K["Preempt & Requeue at Rear of Ready Queue"]
    K --> C
    H --> L{"All Processes Completed?"}
    L -- No --> C
    L -- Yes --> M["Simulation Complete & Metrics Calculated"]
```

---

## Performance Metrics

All metrics are computed directly from the simulated schedule in `js/scheduler.js` (`calculateMetrics` and `runRoundRobin`).

| Metric | Formula | Explanation |
| :--- | :--- | :--- |
| **Turnaround Time (TAT)** | $\text{CT} - \text{AT}$ | Total elapsed time from a process's arrival to its completion. |
| **Waiting Time (WT)** | $\text{TAT} - \text{BT}$ | Total time a process spent waiting in the FIFO ready queue. |
| **Response Time (RT)** | $\text{First Start Time} - \text{AT}$ | Delay from arrival until the process first receives the CPU. |
| **Average Waiting Time** | $\dfrac{\sum \text{WT}}{n}$ | Mean queue waiting time across all $n$ processes. |
| **Average Turnaround Time** | $\dfrac{\sum \text{TAT}}{n}$ | Mean total time spent in the system across all $n$ processes. |
| **Average Response Time** | $\dfrac{\sum \text{RT}}{n}$ | Mean initial responsiveness delay across all $n$ processes. |
| **CPU Utilization** | $\dfrac{\text{CPU Busy Time}}{\text{Total Elapsed Time}} \times 100\%$ | Percentage of elapsed time spent actively executing processes. |
| **Throughput** | $\dfrac{n}{\text{Total Elapsed Time}}$ | Completed processes per unit of elapsed time (`proc/ms`). |
| **Context Switches** | Count of process switches | Transitions from one process to a different process without an intervening idle gap. |

---

## Technology Stack

| Technology | Role |
| :--- | :--- |
| **HTML5** | Semantic single-page multi-view markup (`Home`, `Introduction`, `Simulator`, `Analysis`) with accessible ARIA labels and live regions. |
| **CSS3** | Custom-property design system inspired by a Dusty Rose (`#B66D7B`), Charcoal (`#49363C`), Soft Rose (`#DDA5AC`), and Off-white (`#F7F0EF`) palette, with Grid/Flexbox layouts and responsive media queries. |
| **JavaScript (ES6+)** | Native ES modules implementing the decoupled scheduling engine, state/playback controller, DOM rendering, and standalone educational animations with zero framework dependencies. |
| **SVG** | Handcrafted app icon, animated lifecycle diagram, live playback Gantt chart, and five interactive comparison charts rendered via `document.createElementNS`. |
| **Node.js** | Test runner environment for the automated ES module verification scripts in `tests/` (not required to run the web app). |

---

## Project Structure

```text
round-robin-simulator/
├── index.html                        # Four-view application markup (Home, Intro, Simulator, Analysis)
├── css/
│   └── style.css                     # Design tokens, component styles, and responsive layouts
├── js/
│   ├── scheduler.js                  # Pure ES6+ Round Robin engine, metrics, & sensitivity analyzer
│   ├── charts.js                     # Native SVG bar chart renderer for quantum comparisons
│   ├── app.js                        # View routing, config, playback controller, & DOM integration
│   └── educational-animations.js     # Standalone animations for Home and Introduction views
├── assets/
│   └── rr-scheduler-icon.svg         # Application favicon and brand mark
├── screenshots/
│   ├── home.png                      # Home view screenshot
│   ├── introduction.png              # Introduction view screenshot
│   ├── simulator.png                 # Simulator view screenshot
│   └── analysis.png                  # Analysis view screenshot
├── tests/
│   ├── test_scheduler.mjs            # Core engine invariants, presets, & edge-case tests
│   ├── test_quantum_analyzer.mjs     # Quantum sensitivity & tie-preservation tests
│   ├── test_app_integration.mjs      # DOM integration, navigation, & stale-state tests
│   └── test_step7_3_verification.mjs # Multi-scenario end-to-end verification across 5 SVG charts
├── .gitattributes                    # Text/binary line-ending rules
├── .gitignore                        # Ignored OS, editor, log, and temp files
└── README.md                         # Project documentation
```

---

## Getting Started

Because the simulator uses native ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` directly via `file://`.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/vinayak7-hub/Round_Robin.git
   ```

2. **Open the project folder:**
   ```bash
   cd Round_Robin
   ```

3. **Start a local HTTP server:**
   ```bash
   python -m http.server 5500
   ```
   > **Note:** Python is only used here as a convenient local static server — the application itself has no Python dependency and can be served with any static file server (e.g., VS Code Live Server) or deployed directly to Netlify.

4. **Open in your browser:**
   ```text
   http://localhost:5500
   ```

---

## Running Tests

The automated test suite in `tests/` verifies scheduling invariants, quantum sensitivity calculations, UI integration, and SVG chart consistency without requiring any external packages or `npm install`.

**Prerequisite:** Node.js with ES module and top-level `await` support (verified on Node.js `v26.13.1`).

Run each script from the repository root:

```bash
node tests/test_scheduler.mjs
node tests/test_quantum_analyzer.mjs
node tests/test_app_integration.mjs
node tests/test_step7_3_verification.mjs
```

| Test File | What It Verifies | Expected Output Indicator |
| :--- | :--- | :--- |
| `tests/test_scheduler.mjs` | All 4 presets, Gantt coverage, metric equations, snapshot independence, tie-breaking, and validation errors | JSON output with `"status": "ALL_TESTS_PASSED"` (exit code `0`) |
| `tests/test_quantum_analyzer.mjs` | `Q = 1..6` and `FCFS Equivalent` accuracy, immutability, tie preservation, and invalid input rejection | JSON output with `"status": "QUANTUM_ANALYZER_ALL_PASSED"` (exit code `0`) |
| `tests/test_app_integration.mjs` | 4-view navigation, Introduction content, CSS contrast rules, Gantt click highlighting, and stale-analysis refresh | `STEP7_2_ALL_VERIFIED` (exit code `0`) |
| `tests/test_step7_3_verification.mjs` | 6 preset and custom scenarios verifying overview cards, tables, all 5 SVG charts, and `Apply to Simulator` | JSON output with `"status": "STEP7_3_SIX_SCENARIOS_PASSED"` (exit code `0`) |

---

## Browser Compatibility

Built on standard web platform APIs (`ES Modules`, `CSS Custom Properties`, `Grid`/`Flexbox`, `aspect-ratio`, inline `SVG`, `IntersectionObserver`, `MutationObserver`, and `matchMedia`), the application targets modern evergreen browsers:

- **Google Chrome** / **Microsoft Edge** (Chromium)
- **Mozilla Firefox**
- **Apple Safari**

The stylesheet defines responsive breakpoints at `1200px`, `960px`, `720px`, `600px`, `480px`, and `380px`, adapting multi-column layouts, tables, Gantt tracks, and charts for smaller screens. Users with `prefers-reduced-motion: reduce` enabled automatically get paused/non-animated transitions.

---

## Project Learning Outcomes

This project demonstrates practical application of:

- **CPU Scheduling** — Translating Round Robin scheduling rules into deterministic tick-level logic.
- **Preemptive Scheduling** — Handling time-slice expiration, interruption, and arrival/requeue tie-breaking.
- **FIFO Queues** — Managing process arrival, dispatch from head, and requeueing at tail.
- **Process Management** — Tracking lifecycle states (`Not Arrived`, `Ready`, `Running`, `Completed`), remaining burst times, and context switches.
- **Performance Evaluation** — Computing standard OS metrics and empirically analyzing quantum-size trade-offs against FCFS.
- **JavaScript-Based Simulation** — Structuring decoupled ES6+ simulation logic, immutable snapshots, native SVG rendering, and Node.js automated tests.

---

## Future Enhancements

The following are potential ideas for future iterations (not currently implemented):

- **Additional Scheduling Algorithms** — Side-by-side comparison with SJF, SRTF, and Priority Scheduling.
- **Configurable Context-Switch Overhead** — Optionally factor a non-zero dispatch penalty into elapsed time and CPU utilization.
- **Export & Shareable Results** — Download simulation tables, traces, or Gantt charts as CSV/SVG/JSON.
- **Custom Quantum Range** — Allow analyzing user-defined quantum sets beyond `Q = 1..6` and `FCFS Equivalent`.
- **Keyboard Playback Shortcuts** — Bind shortcuts such as `Space` (play/pause) and arrow keys (step forward/backward) in the Simulator.

---

## Author
## Author

- **Author:** Vinayak Dombarakoppa
- **GitHub:** [vinayak7-hub](https://github.com/vinayak7-hub)
- **Course / Context:** Operating Systems Laboratory

## License

No license has been specified for this repository yet.
