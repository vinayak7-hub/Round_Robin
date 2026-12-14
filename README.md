# Round Robin CPU Scheduling Simulator

An interactive, pure client-side **Operating Systems Laboratory** web application for learning, visualizing, and analyzing the **Round Robin (RR)** CPU scheduling algorithm. Built with **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)**, and **Native SVG**, it runs directly as a static website with zero external frameworks, build tools, or backend dependencies.

---

## Project Preview

### Home Page
![Home Page](screenshots/home.png)

### Introduction & Theory Page
![Introduction Page](screenshots/introduction.png)

### Simulator Page
![Simulator Page](screenshots/simulator.png)

### Scheduling Performance Analysis Page
![Analysis Page](screenshots/analysis.png)

---

## Key Features

- **Interactive Round Robin CPU Scheduling Simulation:** Deterministic tick-by-tick simulation engine with snapshot replay.
- **Dynamic Process Configuration:** Add, remove, and edit Process IDs, Arrival Times, and Burst Times with inline input validation and an adjustable Time Quantum (`Q`).
- **Four Built-in Presets:** Standard (`Q = 2`), Staggered Arrivals (`Q = 2`), CPU Idle (`Q = 2`), and Small Quantum (`Q = 1`), each paired with a live educational explanation.
- **Live Execution Arena:** Real-time visualization of **Not Arrived**, **FIFO Ready Queue**, **Active CPU** (remaining burst and quantum progress), and **Completed** processes.
- **Dynamic Native SVG Gantt Chart:** Color-coded process blocks, CPU `IDLE` intervals, timeline ruler ticks, and a synchronized playback cursor.
- **Scrollable Execution Trace:** Chronological dark-console event log distinguishing Arrival, CPU Allocation, Quantum Expiration, Preemption, Completion, and CPU Idle events.
- **Playback Controls:** Play, Pause, Previous Step, Next Step, Restart, and adjustable playback speed (`0.5x`, `1x`, `2x`, `4x`).
- **Performance Metrics & Process Results:** Average Waiting Time, Average Turnaround Time, Average Response Time, CPU Utilization, Throughput, Context Switches, and a per-process breakdown table.
- **Quantum Sensitivity Analysis:** Compares `Q = 1` through `Q = 6` and `FCFS Equivalent` on the active dataset across **five native SVG charts**, a comparison table, tied-optimal highlights, and dynamic insights, with one-click **Apply to Simulator**.
- **Educational Introduction:** Structured study guide covering CPU scheduling fundamentals, Round Robin mechanics, key concepts, formulas, trade-offs, and a worked numerical example.
- **Responsive Interface & Theme:** Styled with the **Dusty Rose + Charcoal** engineering palette and tested across desktop, laptop, tablet, and mobile viewports.

---

## Technology Stack

- **HTML5** — Semantic multi-view application structure
- **CSS3** — CSS custom properties, Flexbox, CSS Grid, and responsive breakpoints
- **Vanilla JavaScript (ES6+)** — Native ES Modules (`<script type="module">`)
- **Native SVG** — Custom brand icon/favicon, lifecycle diagrams, Gantt timeline, and Quantum Sensitivity charts

> This project does **not** use React, Vue, Angular, TypeScript, Tailwind CSS, Bootstrap, jQuery, Chart.js, D3.js, bundlers, or any backend service.

---

## Project Architecture

```text
round-robin-simulator/
├── index.html
├── README.md
├── .gitignore
├── .gitattributes
├── assets/
│   └── rr-scheduler-icon.svg
├── css/
│   └── style.css
├── js/
│   ├── scheduler.js
│   ├── charts.js
│   └── app.js
├── screenshots/
│   ├── home.png
│   ├── introduction.png
│   ├── simulator.png
│   └── analysis.png
└── tests/
    ├── test_scheduler.mjs
    ├── test_quantum_analyzer.mjs
    ├── test_app_integration.mjs
    └── test_step7_3_verification.mjs
```

| File | Responsibility |
|---|---|
| `index.html` | Semantic markup for the 4-view SPA (`Home`, `Introduction`, `Simulator`, `Analysis`), SVG diagrams, and module entry point |
| `css/style.css` | Dusty Rose + Charcoal design tokens, Bento card styling, dark Execution Trace console, and responsive breakpoints |
| `js/scheduler.js` | Pure Round Robin scheduling engine (`validateInput`, `runRoundRobin`, `createSnapshot`, `calculateMetrics`, `analyzeQuantumSensitivity`) |
| `js/charts.js` | Native SVG chart rendering (`createSvgElement`, `renderQuantumMetricChart`, `renderAllQuantumCharts`) |
| `js/app.js` | Centralized application state, SPA navigation, DOM rendering, SVG Gantt chart, playback loop, and analysis integration |
| `assets/rr-scheduler-icon.svg` | Custom geometric Round Robin CPU icon used for both the browser favicon and top navbar logo |
| `tests/*.mjs` | Automated Node.js unit, analyzer, integration, and 6-scenario verification suites |

### Module Interaction

1. **`js/scheduler.js`** is UI-independent. Given `(processes, timeQuantum)`, it validates inputs, runs the deterministic tick-by-tick Round Robin loop, emits structured events and independent snapshots, computes metrics, and runs multi-quantum sensitivity comparisons.
2. **`js/charts.js`** consumes comparison results from `analyzeQuantumSensitivity()` and renders five uniform native SVG bar charts with optimal and selected quantum highlights.
3. **`js/app.js`** coordinates user input, invokes `scheduler.js` and `charts.js`, manages playback timers over precomputed snapshots, and updates all four views without duplicating scheduling logic.

---

## How the Round Robin Algorithm Works

- **Arrival Time (AT):** Time at which a process enters the system and becomes eligible for the Ready Queue.
- **Burst Time (BT):** Total CPU execution time required by a process.
- **Time Quantum (Q):** Fixed maximum CPU time slice allocated per dispatch.
- **Ready Queue:** First-In, First-Out (FIFO) queue holding arrived processes waiting for the CPU.
- **Preemption:** Interrupting a running process when its time quantum expires while remaining burst time is greater than zero.

### Execution Steps & Deterministic Tie-Breaking

1. At simulation start, processes with `AT = 0` enter the FIFO Ready Queue (ordered by Arrival Time, then Process ID).
2. If the Ready Queue is empty and unfinished processes remain, the CPU records an `IDLE` interval until the next arrival.
3. The process at the head of the Ready Queue is dispatched to the CPU and runs for up to `Q` ticks.
4. At each tick where new processes arrive, those arrivals are appended to the Ready Queue **before** any preempted process is requeued.
5. If remaining burst reaches `0`, the process moves to **Completed** immediately; otherwise, once `Q` ticks elapse, it is preempted and appended to the tail of the Ready Queue.

```mermaid
flowchart TD
    A[Start Simulation] --> B[Enqueue Processes with AT = Current Time]
    B --> C{All Processes Completed?}
    C -- Yes --> D[Compute CT, TAT, WT, RT & Summary Metrics]
    C -- No --> E{Ready Queue Empty?}
    E -- Yes --> F[Record CPU IDLE & Advance Clock to Next Arrival]
    F --> B
    E -- No --> G[Dispatch Head Process from Ready Queue]
    G --> H[Execute 1 Tick; Increment Quantum Used & Decrement Remaining Burst]
    H --> I[Enqueue Any Processes Arriving at New Clock Time]
    I --> J{Remaining Burst == 0?}
    J -- Yes --> K[Mark Process Completed]
    K --> C
    J -- No --> L{Quantum Used == Q?}
    L -- Yes --> M[Preempt & Requeue Process at Tail]
    M --> C
    L -- No --> H
```

---

## Performance Metrics

- **Completion Time (`CT`):** Timestamp when a process finishes execution.
- **Turnaround Time (`TAT`):** `TAT = CT - AT`
- **Waiting Time (`WT`):** `WT = TAT - BT`
- **Response Time (`RT`):** `RT = First CPU Allocation Time - AT`
- **Average Waiting Time:** `Average WT = Sum of WT / Number of processes`
- **Average Turnaround Time:** `Average TAT = Sum of TAT / Number of processes`
- **Average Response Time:** `Average RT = Sum of RT / Number of processes`
- **CPU Utilization:** `CPU Utilization = (CPU Busy Time / Total Elapsed Time) × 100`
- **Throughput:** `Throughput = Number of completed processes / Total Elapsed Time`
- **Context Switches:** Counted only when the CPU switches from one process to a **different** process (excludes initial CPU dispatch, dispatch after an `IDLE` period, and re-dispatching the same process without another process running in between).

---

## Installation and Setup

No package manager, bundler, or backend is required.

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd round-robin-simulator
   ```
2. Start a local static HTTP server:
   ```bash
   python -m http.server 8000
   ```
3. Open the application in your browser:
   ```text
   http://localhost:8000
   ```

> **Note:** Opening `index.html` directly via `file://` may fail to load ES modules (`js/app.js`, `js/scheduler.js`, `js/charts.js`) due to browser CORS restrictions. Always serve the directory over HTTP/HTTPS. The folder can also be deployed directly as a static site (for example, via Netlify drag-and-drop).

---

## Running Tests

All automated tests run with **Node.js** (tested on Node.js v26.13.1) from the repository root:

```bash
node tests/test_scheduler.mjs
node tests/test_quantum_analyzer.mjs
node tests/test_app_integration.mjs
node tests/test_step7_3_verification.mjs
```

| Test Script | Purpose |
|---|---|
| `tests/test_scheduler.mjs` | Verifies Round Robin execution, FIFO tie-breaking, CPU idle intervals, metrics, Gantt segments, snapshots, and validation |
| `tests/test_quantum_analyzer.mjs` | Verifies `analyzeQuantumSensitivity()` across `Q = 1..6` and `FCFS Equivalent`, tie preservation, and dynamic insights |
| `tests/test_app_integration.mjs` | Verifies DOM integration, 4-tab navigation, presets, playback controls, and simulation-specific Analysis |
| `tests/test_step7_3_verification.mjs` | Verifies all 6 workload scenarios, uniform 5-chart SVG layout, comparison table, and stale-analysis detection |

---

## Browser and Responsive Compatibility

Verified in headless **Google Chrome** (via Chrome DevTools Protocol) across all four views (`Home`, `Introduction`, `Simulator`, `Analysis`) with zero console errors, zero failed requests, and zero horizontal overflow at:

- **Desktop:** `1440 × 900`
- **Laptop:** `1366 × 768`
- **Tablet:** `768 × 1024`
- **Mobile:** `390 × 844`

Compatible in principle with modern Chromium-based browsers, Firefox, and Safari supporting HTML5, CSS Grid/Flexbox, ES6 Modules, and inline SVG (other browsers were not directly executed during automated testing).

---

## Design System

The interface uses the **Dusty Rose + Charcoal** theme defined in `css/style.css`:

| Purpose | Hex Code |
|---|---|
| Main Page Background | `#F7F0EF` |
| Card & Panel Surface | `#FFFFFF` |
| Primary Dark (Charcoal-Plum) | `#49363C` |
| Main Accent (Dusty Rose) | `#B66D7B` |
| Secondary Accent (Soft Rose) | `#DDA5AC` |
| Main Text | `#31292C` |

---

## Future Improvements

Possible future enhancements (not currently implemented):

- Export simulation Gantt timelines and metric tables as CSV or PNG/SVG reports.
- Side-by-side comparison mode with other CPU scheduling algorithms (FCFS, SJF, Priority).
- Configurable context-switch overhead time (`CS > 0`) in simulation calculations.

---

## Author & Project Information

- **Author:** `<Your Name>`
- **GitHub:** `<https://github.com/your-username>`
- **Course / Context:** `<Operating Systems Laboratory>`
- **Date:** `<YYYY-MM-DD>`

---

## License

No `LICENSE` file is currently included in this repository. Add a `LICENSE` file (for example, MIT) before publishing if you intend to grant open-source usage rights.
