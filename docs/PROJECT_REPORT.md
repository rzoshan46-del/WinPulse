# Project Report: WinPulse — Windows OS Resource Monitoring Dashboard

## 1. Abstract

**WinPulse** is a responsive, browser-based Windows resource monitoring dashboard built entirely with **HTML5, CSS3, and vanilla JavaScript**. Designed in a dark Windows instrument-panel aesthetic, it visualizes real-time telemetry across five dedicated views—**Overview**, **Performance**, **Processes**, **Network**, and **System**—with interactive HTML5 Canvas charts, a sortable and searchable process table, configurable threshold alerts, stream controls (pause/resume, refresh, sampling rate), and JSON snapshot export.

Because standard web browsers execute inside a strict security sandbox and cannot directly query Windows kernel counters, WMI, or Task Manager APIs, the **current implementation operates as a frontend-only simulated demo** labeled clearly as **"Simulated demo data."** It also includes a built-in `GET /api/metrics` adapter so the same user interface can seamlessly transition to live telemetry when paired with a future local backend such as **Python Flask + `psutil`**.

---

## 2. Problem Statement

Built-in operating system utilities such as Windows Task Manager and Resource Monitor provide deep system visibility, but they are desktop-bound, lack custom threshold alert logs, and do not export structured JSON snapshots for quick analysis or classroom demonstrations. Conversely, web-based monitoring dashboards are portable and easy to inspect, yet beginners often face two hurdles:

1. **Browser Sandbox Restriction**: A standalone HTML/JS web page cannot read host CPU, memory, disk, network, or process metrics directly from Windows.
2. **Backend Setup Friction**: Requiring Python, Flask, or external charting libraries makes quick UI prototyping and static deployment harder.

There is a need for a lightweight, zero-dependency frontend dashboard that demonstrates Windows telemetry workflows honestly using realistic simulation today while remaining architecturally ready for a local Flask/`psutil` agent tomorrow.

---

## 3. Objectives

- Build a zero-dependency Windows resource monitoring UI using only **HTML, CSS, and vanilla JavaScript** (`file://` and static HTTP compatible).
- Provide five functional views: **Overview**, **Performance**, **Processes**, **Network**, and **System**.
- Implement live-updating HTML5 Canvas sparklines and multi-series time-series charts with hover/touch inspection.
- Support process searching, category/status filtering, column sorting, and row inspection.
- Provide configurable Warning/Critical threshold alerts, pause/resume/refresh controls, and JSON snapshot export.
- Maintain strict transparency by labeling simulated metrics as **"Simulated demo data"** and exposing a `/api/metrics` connection diagnostic flow.
- Follow modern web accessibility (ARIA landmarks, `aria-sort`, `aria-live`, keyboard focus management, `prefers-reduced-motion`) and responsive mobile layout practices.

---

## 4. Proposed System

The proposed system separates **presentation and visualization** (current frontend scope) from **OS telemetry collection** (optional/future local backend):

1. **Current Implementation (Frontend-Only Simulated Demo)**:
   - Runs directly in any modern browser without a server or package installation.
   - Uses a deterministic-plus-jitter telemetry engine (`Simulator`) to model Windows CPU cores, RAM composition (In Use, Modified, Standby, Free), NTFS disk throughput, network adapters/sockets, and 15 representative Windows processes.
   - Evaluates threshold rules locally and renders live Canvas charts, alerts, and JSON exports.
   - Explicitly badges every view and exported file as **Simulated demo data**.

2. **Future Extension (Flask + `psutil` Local Agent)**:
   - A lightweight Python Flask service running locally on the Windows host queries real hardware and process counters via `psutil` (and optionally WMI) and serves them at `GET /api/metrics`.
   - Clicking **Connect `/api/metrics`** (or loading with `?live=1`) switches the existing dashboard from `Simulator` to `AgentClient` without changing the UI layer.

---

## 5. System Architecture

```text
+-------------------------------------------------------------------+
|                   Browser Presentation Layer                      |
|  index.html + static/css/styles.css (Dark Instrument Panel UI)    |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                Application Controller (app.js)                    |
|  - 5-View Router (Overview, Performance, Processes, Net, System)  |
|  - Threshold Alert Engine & Rolling 60-Sample History Buffer      |
|  - Process Search / Filter / Sort & JSON Snapshot Exporter        |
+----------------+---------------------------------+----------------+
                 |                                 |
                 v                                 v
+---------------------------------+   +-----------------------------+
|   Canvas Chart Engine           |   | Telemetry Source Adapter    |
|   (charts.js)                   |   | (simulator.js)              |
|  - SparklineChart               |   | - Simulator (Current Demo)  |
|  - TimeSeriesChart + Tooltip    |   | - AgentClient (/api/metrics)|
+---------------------------------+   +--------------+--------------+
                                                     |
                                                     | HTTP JSON (Optional / Future)
                                                     v
                                      +-----------------------------+
                                      | Future Local Windows Agent  |
                                      | (e.g., Flask + psutil)      |
                                      | Queries real Windows OS     |
                                      +-----------------------------+
```

### Current Scope vs. Future Flask/`psutil` Scope

| Aspect | Current Implementation (Frontend Demo) | Future Flask + `psutil` Implementation |
| :--- | :--- | :--- |
| **Runtime** | Browser only (`file://` or static server) | Local Python Flask server + browser UI |
| **Dependencies** | None (HTML, CSS, vanilla JS) | Python 3, `flask`, `psutil` |
| **Data Source** | In-browser `Simulator` class | Real Windows counters via `psutil` |
| **UI Labeling** | "Simulated demo data" | "Live Windows Agent (`/api/metrics`)" |
| **Process Control** | Simulated Suspend/Resume toggle | Read-only or OS-privileged process actions |

---

## 6. Module Descriptions

### 6.1 Markup Shell (`index.html`)
Defines the responsive two-region layout (sticky navigation rail + main workspace), mobile drawer controls, top telemetry toolbar, agent transparency banner, and the five `<section class="dashboard-view">` views with ARIA attributes (`aria-current`, `aria-sort`, `aria-live`).

### 6.2 Styling & Accessibility Layer (`static/css/styles.css`)
Implements the dark Windows instrument-panel palette (`#0B0F14` canvas, `#121821` panels, cyan/teal/amber/coral telemetry accents), tabular monospace alignment (`font-variant-numeric: tabular-nums`), `:focus-visible` keyboard focus rings, responsive breakpoints (`1180px`, `900px`, `600px`), and `@media (prefers-reduced-motion: reduce)`.

### 6.3 Telemetry Simulator & Agent Adapter (`static/js/simulator.js`)
- **`Simulator`**: Generates cohesive Windows telemetry snapshots across 16 logical CPU cores, 32 GB RAM partitions, `C:\` and `D:\` NTFS volumes, network adapters/sockets, and 15 processes, plus a `triggerSpike()` helper for alert testing.
- **`AgentClient`**: Probes `GET /api/metrics` with timeout and content-type validation, returning clear diagnostic messages when unavailable (including `file://` detection).
- **`normalizeAgentPayload()`**: Maps external `/api/metrics` JSON responses into the dashboard's internal snapshot structure.

### 6.4 Canvas Visualization Engine (`static/js/charts.js`)
- **`SparklineChart`**: High-DPI area sparklines for the Overview KPI cards.
- **`TimeSeriesChart`**: Multi-series line/area charts with Y-axis gridlines, timestamp labels, subtle source watermarks, `ResizeObserver` responsiveness, and mouse/touch crosshair tooltips.

### 6.5 Application Controller (`static/js/app.js`)
Manages view routing, sampling intervals (`1s`, `2s`, `5s`), pause/resume/refresh controls (`R` shortcut), threshold evaluation (`warn` / `crit`), focus-preserving process table sorting/filtering, row inspection, mobile drawer focus management, and downloadable JSON snapshot export.

---

## 7. Software & Hardware Requirements

### Software Requirements (Current Frontend Demo)
- **Operating System**: Windows 10 / Windows 11 (or any OS with a modern browser)
- **Browser**: Microsoft Edge, Google Chrome, or Mozilla Firefox (current versions)
- **Optional Static Server**: Python 3 (`python -m http.server`) or VS Code Live Server if testing over `http://localhost`
- **External Libraries / Databases**: None required

### Software Requirements (For Future Live Backend Extension)
- **Python**: 3.10+
- **Libraries**: `Flask`, `psutil`

### Hardware Requirements
- **Processor**: Any dual-core x64/ARM64 CPU (1.5 GHz or higher)
- **RAM**: 2 GB minimum (4 GB+ recommended for modern browsers)
- **Display**: 360px mobile width up to desktop monitors (1280x720+ recommended)

---

## 8. Advantages

1. **Zero Setup & Portable**: Runs immediately by opening `index.html` with no package managers, build steps, or backend installation.
2. **Honest & Educational**: Clearly distinguishes simulated preview metrics from actual OS readings and explains the browser security boundary.
3. **Backend-Ready Contract**: Already speaks a clean `GET /api/metrics` JSON schema, allowing drop-in integration with a future Flask/`psutil` service.
4. **Accessible & Responsive**: Built with keyboard navigation, screen-reader announcements, reduced-motion support, and mobile drawer navigation.
5. **Lightweight Visualization**: Custom Canvas 2D charts avoid heavy third-party charting bundles while remaining sharp on high-DPI displays.

---

## 9. Limitations

1. **No Direct Hardware Access**: As a browser-only frontend, it cannot read real Windows CPU, RAM, disk, network, or process counters without an external local agent.
2. **Ephemeral Session State**: The 60-sample rolling history, alert log, and edited alert thresholds are stored in memory and reset on page reload.
3. **Simulated Process Actions**: Suspending/resuming a process or triggering a load spike in demo mode affects only in-browser simulation state, not real Windows processes.
4. **Single-Host Assumption**: The `/api/metrics` adapter targets a single local endpoint rather than multi-node fleet aggregation.

---

## 10. Future Work

1. **Flask + `psutil` Local Agent**: Implement a small Python backend (`app.py`) exposing `/api/metrics` using `psutil.cpu_percent(percpu=True)`, `psutil.virtual_memory()`, `psutil.disk_io_counters()`, `psutil.net_io_counters()`, and `psutil.process_iter()` to feed real Windows telemetry into the existing UI.
2. **Persistent Storage**: Save custom threshold settings and historical alert logs in `localStorage` or SQLite (when paired with a backend).
3. **GPU & Thermal Telemetry**: Extend `/api/metrics` and the Performance view with GPU utilization, VRAM, and CPU package temperature sensors.
4. **Optional Authentication & CORS Controls**: Secure `/api/metrics` with localhost binding or token headers if exposed beyond `127.0.0.1`.

---

## 11. Conclusion

WinPulse demonstrates how a clean, accessible, dark Windows instrument-panel interface can be engineered with pure HTML, CSS, and vanilla JavaScript. By combining high-DPI Canvas telemetry charts, responsive multi-view navigation, process sorting/inspection, threshold alerts, and JSON snapshot export—while remaining transparent about browser sandbox limits—the project serves both as an immediate interactive demonstration and as a ready-made frontend for a future Flask and `psutil` local monitoring agent.
