# WinPulse — Automatic OS Resource Monitoring Dashboard for Windows

A responsive browser dashboard that brings CPU, memory, disk, network, process, and system information together through resource cards, charts, and alert indicators.

The current frontend demo uses clearly labeled simulated telemetry. Real Windows readings require a future local collector, such as a Flask API backed by psutil.

> **Important Transparency Note**
> Web browsers run inside a security sandbox and **cannot** read real Windows CPU, memory, disk, network, or process metrics directly. WinPulse starts in **Simulated demo data** mode (with an option to connect to `/api/metrics`, or `?live=1` to auto-probe on load) and clearly labels all preview cards, charts, and tables as **"Simulated demo data."**

---

## Project Structure

```text
os-resource-monitor/
├── index.html
├── README.md
├── docs/
│   └── PROJECT_REPORT.md
└── static/
    ├── css/
    │   └── styles.css
    └── js/
        ├── simulator.js   # Realistic telemetry generator + /api/metrics probe
        ├── charts.js      # High-DPI HTML5 Canvas sparklines & time-series charts
        └── app.js         # Views, alerts, process sorting/filtering, JSON export
```

---

## How to Run

### Option 1: Open directly in your browser (simplest)
1. Open the `os-resource-monitor/` folder in File Explorer.
2. Double-click `index.html` to open it in Microsoft Edge, Chrome, or Firefox.
3. Because the app uses standard `<script defer>` files instead of restricted ES modules, everything works directly over `file://` in Simulated Demo mode.

### Option 2: Serve over a local HTTP server (recommended if testing `/api/metrics`)
From inside `os-resource-monitor/`, run any static file server you already have installed—for example, with Python 3:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

---

## Features

- **5 Interactive Views**:
  - **Overview**: CPU, Memory, Disk, and Network KPI cards with sparklines, two 60-sample rolling charts, active threshold alerts, and top 5 processes.
  - **Performance**: CPU Total vs. Kernel execution chart, 16 logical processor meters, Memory composition bar (`In Use`, `Modified`, `Standby`, `Free`), and NTFS storage volumes.
  - **Processes**: Searchable (name, PID, or publisher), filterable (category and status), and sortable process table with a row inspector and a demo Suspend/Resume toggle.
  - **Network**: Download/Upload throughput chart, network adapter cards, and filterable active TCP/UDP sockets table.
  - **System**: `/api/metrics` local agent connection diagnostics, customizable Warning/Critical alert thresholds, and simulated Windows host specifications.
- **Controls**:
  - Sampling interval selector (`1s`, `2s`, `5s`)
  - **Pause / Resume** streaming toggle
  - **Refresh** immediate sample button (or press `R`)
  - **Trigger spike** button to test threshold alerts
  - **Export JSON** button to download a timestamped snapshot (including data-source disclaimer, thresholds, alerts, current metrics, and history)
- **Accessibility & Responsive Design**:
  - Keyboard focus indicators, semantic landmarks, `aria-sort` table headers, `aria-live` announcements, `prefers-reduced-motion` support, and a slide-over mobile navigation drawer.

---

## Limitations & Connecting a Real Local Windows Agent

1. **Why simulated data is shown by default**: Browsers intentionally block web pages from accessing Windows Task Manager APIs, WMI, ETW, or Performance Counters.
2. **Real monitoring setup**: To stream real metrics from your PC, run a local Windows agent (for example, a PowerShell, Python, Go, or Rust HTTP service on the same origin) that responds to `GET /api/metrics` with `Content-Type: application/json` in this shape:

```json
{
  "source": "windows-agent",
  "timestamp": "2026-12-17T08:30:00Z",
  "cpu": { "totalPct": 24.5, "kernelPct": 6.1, "ghz": 4.12, "cores": [18, 32] },
  "memory": { "totalGb": 32, "usedGb": 16.8, "cachedGb": 6.4, "commitGb": 19.2 },
  "disk": { "activePct": 4.2, "readMb": 42.1, "writeMb": 18.4, "latencyMs": 0.8 },
  "network": { "rxMbps": 124.5, "txMbps": 18.2, "latencyMs": 14 },
  "processes": [
    { "pid": 4120, "name": "Code.exe", "cpu": 4.2, "memoryMb": 812 }
  ]
}
```

3. Click **Connect /api/metrics** in the banner, sidebar, or System view at any time to retry connecting.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for the full terms.
