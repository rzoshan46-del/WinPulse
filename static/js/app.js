(function () {
  "use strict";

  const { Simulator, AgentClient, normalizeAgentPayload, SparklineChart, TimeSeriesChart } = window.WinTelemetry;

  const VIEW_TITLES = {
    overview: "Overview",
    performance: "Performance",
    processes: "Processes",
    network: "Network",
    system: "System"
  };

  const DEFAULT_THRESHOLDS = {
    cpuWarn: 75,
    cpuCrit: 90,
    ramWarn: 75,
    ramCrit: 90,
    diskWarn: 70,
    diskCrit: 88,
    netWarn: 45,
    netCrit: 90
  };

  const state = {
    activeView: "overview",
    paused: false,
    intervalMs: 1000,
    timerId: null,
    mode: "simulated", // "simulated" | "live"
    agentNote: "Not connected. Click 'Connect /api/metrics' when a local Windows agent is running.",
    lastProbeAt: null,
    history: [],
    maxHistory: 60,
    latest: null,
    cpuPeak: 0,
    alerts: [],
    lastAlertLevels: { cpu: "ok", ram: "ok", disk: "ok", net: "ok" },
    thresholds: { ...DEFAULT_THRESHOLDS },
    processSort: { key: "cpu", dir: "desc" },
    processSearch: "",
    processCategory: "all",
    processStatus: "all",
    selectedPid: null,
    socketStateFilter: "all"
  };

  const sim = new Simulator();

  // Charts initialized on DOMContentLoaded
  let charts = {};

  function $(id) {
    return document.getElementById(id);
  }

  function formatTime(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    return d.toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function formatUptime(totalSec) {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function announce(msg) {
    const el = $("live-announcer");
    if (el) el.textContent = msg;
  }

  function getSourceBadgeText() {
    return state.mode === "live" ? "Live Windows Agent (/api/metrics)" : "Simulated demo data";
  }

  function updateSourceBranding() {
    const isLive = state.mode === "live";
    const text = getSourceBadgeText();

    const modeBadge = $("source-mode-badge");
    if (modeBadge) {
      modeBadge.textContent = text;
      modeBadge.classList.toggle("is-live", isLive);
    }

    document.querySelectorAll("[data-source-chip]").forEach((el) => {
      el.textContent = isLive ? "Live agent" : "Simulated demo";
      el.classList.toggle("is-live", isLive);
    });

    document.querySelectorAll("[data-source-inline]").forEach((el) => {
      el.textContent = text;
    });

    const sidebarLabel = $("sidebar-source-label");
    const sidebarDot = $("sidebar-source-dot");
    if (sidebarLabel) sidebarLabel.textContent = isLive ? "Connected (/api/metrics)" : "Simulated demo data";
    if (sidebarDot) {
      sidebarDot.className = isLive ? "led led-live" : "led led-amber";
    }

    const banner = $("agent-banner");
    const bannerTitle = $("agent-banner-title");
    const bannerDetail = $("agent-banner-detail");
    if (banner && bannerTitle && bannerDetail) {
      banner.classList.toggle("is-connected", isLive);
      if (isLive) {
        bannerTitle.innerHTML = 'Connected to local Windows agent at <code>/api/metrics</code> — live telemetry';
        bannerDetail.textContent = "Receiving system metrics from your local Windows agent.";
      } else {
        bannerTitle.innerHTML = 'Simulated demo data — no local agent at <code>/api/metrics</code>';
        bannerDetail.textContent = `${state.agentNote}`;
      }
    }

    const sysPill = $("sys-agent-pill");
    const sysMsg = $("sys-agent-message");
    const sysProbe = $("sys-probe-status");
    if (sysPill) {
      sysPill.textContent = isLive ? "Agent Connected" : "Agent Offline (Demo Mode)";
      sysPill.className = `status-pill ${isLive ? "status-ok" : "status-warn"}`;
    }
    if (sysMsg) {
      sysMsg.innerHTML = isLive
        ? 'Connected to local Windows agent at <code>/api/metrics</code>. Charts and tables are updating from live agent payloads.'
        : 'No local Windows agent responded at <code>/api/metrics</code>. Standard web browsers run inside a sandbox and cannot query Windows Performance Counters, WMI, or Task Manager APIs directly. Until a local agent serves <code>/api/metrics</code>, all gauges, charts, and process rows remain <strong>Simulated demo data</strong>.';
    }
    if (sysProbe) {
      sysProbe.textContent = `Last check: ${state.lastProbeAt ? formatTime(state.lastProbeAt) : "not checked"} (${state.agentNote})`;
    }
  }

  async function tryConnectAgent(userInitiated) {
    if (userInitiated) {
      announce("Checking local Windows agent at /api/metrics");
    }
    const result = await AgentClient.probe();
    state.lastProbeAt = new Date();
    if (result.ok) {
      state.mode = "live";
      state.agentNote = "Connected to /api/metrics";
      const normalized = normalizeAgentPayload(result.data, state.latest || sim.step(state.intervalMs));
      ingestSnapshot(normalized);
      announce("Connected to local Windows agent at /api/metrics");
    } else {
      state.mode = "simulated";
      state.agentNote = result.reason;
      if (userInitiated) {
        announce("Local agent unavailable. Showing Simulated demo data.");
      }
    }
    updateSourceBranding();
  }

  function evaluateThreshold(val, warn, crit) {
    if (val >= crit) return "crit";
    if (val >= warn) return "warn";
    return "ok";
  }

  function applyStatusPill(el, level, okText, warnText, critText) {
    if (!el) return;
    el.className = level === "ok" ? "status-pill is-quiet" : `status-pill status-${level}`;
    el.textContent = level === "crit" ? critText : level === "warn" ? warnText : okText;
  }

  function checkAlerts(snap) {
    const t = state.thresholds;
    const checks = [
      { id: "cpu", label: "CPU Utilization", val: snap.cpu.totalPct, unit: "%", warn: t.cpuWarn, crit: t.cpuCrit },
      { id: "ram", label: "Memory Usage", val: snap.memory.usedPct, unit: "%", warn: t.ramWarn, crit: t.ramCrit },
      { id: "disk", label: "Disk C: Active Time", val: snap.disk.activePct, unit: "%", warn: t.diskWarn, crit: t.diskCrit },
      { id: "net", label: "Network Latency", val: snap.network.latencyMs, unit: " ms", warn: t.netWarn, crit: t.netCrit }
    ];

    let activeCount = 0;
    const timeStr = formatTime(snap.timestamp);

    checks.forEach((c) => {
      const level = evaluateThreshold(c.val, c.warn, c.crit);
      if (level !== "ok") activeCount += 1;

      const prev = state.lastAlertLevels[c.id];
      if (level !== "ok" && level !== prev) {
        const prefix = state.mode === "live" ? "Live" : "Simulated";
        state.alerts.unshift({
          id: `${c.id}-${Date.now()}`,
          metric: c.label,
          level,
          valueText: `${c.val}${c.unit}`,
          thresholdText: `${level === "crit" ? c.crit : c.warn}${c.unit}`,
          time: timeStr,
          sourceText: prefix
        });
        if (state.alerts.length > 25) state.alerts.pop();
      }
      state.lastAlertLevels[c.id] = level;
    });

    const pill = $("sidebar-alert-pill");
    const summary = $("sidebar-alert-summary");
    if (pill) {
      pill.textContent = `${activeCount} active`;
      const hasCrit = Object.values(state.lastAlertLevels).includes("crit");
      pill.className = `status-pill ${activeCount === 0 ? "status-ok" : hasCrit ? "status-crit" : "status-warn"}`;
    }
    if (summary) {
      summary.textContent = activeCount === 0
        ? `All ${state.mode === "live" ? "agent" : "simulated"} metrics within limits.`
        : `${activeCount} metric${activeCount > 1 ? "s" : ""} above threshold.`;
    }
  }

  function ingestSnapshot(snap) {
    state.latest = snap;
    if (snap.cpu.totalPct > state.cpuPeak) {
      state.cpuPeak = snap.cpu.totalPct;
    }

    state.history.push({
      label: formatTime(snap.timestamp),
      cpu: snap.cpu.totalPct,
      kernel: snap.cpu.kernelPct,
      ram: snap.memory.usedPct,
      diskMb: Number((snap.disk.readMb + snap.disk.writeMb).toFixed(1)),
      diskActive: snap.disk.activePct,
      netMbps: snap.network.totalMbps,
      rxMbps: snap.network.rxMbps,
      txMbps: snap.network.txMbps
    });
    if (state.history.length > state.maxHistory) {
      state.history.shift();
    }

    checkAlerts(snap);
    renderAll();
  }

  async function sampleTick() {
    if (state.mode === "live") {
      const res = await AgentClient.probe();
      state.lastProbeAt = new Date();
      if (res.ok) {
        ingestSnapshot(normalizeAgentPayload(res.data, state.latest || sim.step(state.intervalMs)));
        return;
      }
      state.mode = "simulated";
      state.agentNote = `${res.reason} Switched back to Simulated demo data.`;
      updateSourceBranding();
    }
    const snap = sim.step(state.intervalMs);
    ingestSnapshot(snap);
  }

  function seedInitialHistory() {
    for (let i = 0; i < 20; i++) {
      const snap = sim.step(state.intervalMs);
      const backdated = new Date(Date.now() - (20 - i) * state.intervalMs);
      snap.timestamp = backdated.toISOString();
      state.latest = snap;
      if (snap.cpu.totalPct > state.cpuPeak) state.cpuPeak = snap.cpu.totalPct;
      state.history.push({
        label: formatTime(snap.timestamp),
        cpu: snap.cpu.totalPct,
        kernel: snap.cpu.kernelPct,
        ram: snap.memory.usedPct,
        diskMb: Number((snap.disk.readMb + snap.disk.writeMb).toFixed(1)),
        diskActive: snap.disk.activePct,
        netMbps: snap.network.totalMbps,
        rxMbps: snap.network.rxMbps,
        txMbps: snap.network.txMbps
      });
    }
    checkAlerts(state.latest);
  }

  function renderOverview() {
    const s = state.latest;
    if (!s) return;
    const t = state.thresholds;

    $("kpi-cpu-val").textContent = `${s.cpu.totalPct.toFixed(1)}%`;
    $("kpi-cpu-sub").textContent = `${s.cpu.ghz.toFixed(2)} GHz · ${s.cpu.threads} threads`;
    $("kpi-cpu-peak").textContent = `Peak ${state.cpuPeak.toFixed(1)}%`;
    applyStatusPill($("kpi-cpu-status"), evaluateThreshold(s.cpu.totalPct, t.cpuWarn, t.cpuCrit), "Normal", "Warning", "Critical");

    $("kpi-ram-val").textContent = `${s.memory.usedPct.toFixed(1)}%`;
    $("kpi-ram-sub").textContent = `${s.memory.usedGb.toFixed(1)} / ${s.memory.totalGb.toFixed(1)} GB`;
    $("kpi-ram-cached").textContent = `Cached ${s.memory.standbyGb.toFixed(1)} GB`;
    $("kpi-ram-commit").textContent = `Commit ${s.memory.commitGb.toFixed(1)} GB`;
    applyStatusPill($("kpi-ram-status"), evaluateThreshold(s.memory.usedPct, t.ramWarn, t.ramCrit), "Normal", "Warning", "Critical");

    $("kpi-disk-val").textContent = `${s.disk.activePct.toFixed(1)}%`;
    $("kpi-disk-sub").textContent = `R ${s.disk.readMb.toFixed(1)} · W ${s.disk.writeMb.toFixed(1)} MB/s`;
    $("kpi-disk-latency").textContent = `Lat ${s.disk.latencyMs.toFixed(1)} ms`;
    applyStatusPill($("kpi-disk-status"), evaluateThreshold(s.disk.activePct, t.diskWarn, t.diskCrit), "Normal", "Warning", "Critical");

    $("kpi-net-val").textContent = `${s.network.totalMbps.toFixed(1)} Mbps`;
    $("kpi-net-sub").textContent = `Down ${s.network.rxMbps.toFixed(1)} · Up ${s.network.txMbps.toFixed(1)}`;
    $("kpi-net-ping").textContent = `Ping ${s.network.latencyMs} ms`;
    applyStatusPill($("kpi-net-status"), evaluateThreshold(s.network.latencyMs, t.netWarn, t.netCrit), "Normal", "High Ping", "Critical");

    charts.sparkCpu.draw(state.history.map((h) => h.cpu), 100);
    charts.sparkRam.draw(state.history.map((h) => h.ram), 100);
    charts.sparkDisk.draw(state.history.map((h) => h.diskActive), 100);
    charts.sparkNet.draw(state.history.map((h) => h.netMbps), Math.max(50, ...state.history.map((h) => h.netMbps)));

    const chartSource = getSourceBadgeText();
    charts.overviewCompute.update(state.history, chartSource);
    charts.overviewIo.update(state.history, chartSource);

    // Alerts feed
    const alertsBox = $("overview-alerts-list");
    alertsBox.innerHTML = "";
    if (!state.alerts.length) {
      const empty = document.createElement("div");
      empty.className = "alert-empty";
      empty.textContent = "No alerts recorded. Click \"Trigger spike\" to simulate a high-load threshold breach.";
      alertsBox.appendChild(empty);
    } else {
      state.alerts.slice(0, 8).forEach((al) => {
        const item = document.createElement("div");
        item.className = `alert-item ${al.level === "crit" ? "is-critical" : ""}`;

        const left = document.createElement("div");
        const title = document.createElement("p");
        title.className = "alert-item-title";
        title.textContent = `${al.metric} ${al.level === "crit" ? "Critical" : "Warning"}: ${al.valueText}`;
        const meta = document.createElement("p");
        meta.className = "alert-item-meta";
        meta.textContent = `${al.sourceText} · Threshold >= ${al.thresholdText} · ${al.time}`;
        left.append(title, meta);

        const badge = document.createElement("span");
        badge.className = `status-pill ${al.level === "crit" ? "status-crit" : "status-warn"}`;
        badge.textContent = al.level === "crit" ? "CRITICAL" : "WARNING";

        item.append(left, badge);
        alertsBox.appendChild(item);
      });
    }

    // Top 5 processes
    const topBody = $("overview-top-processes");
    topBody.innerHTML = "";
    const topFive = s.processes.slice().sort((a, b) => b.cpu - a.cpu).slice(0, 5);
    topFive.forEach((p) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong></strong></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
      `;
      tr.children[0].querySelector("strong").textContent = p.name;
      tr.children[1].textContent = String(p.pid);
      tr.children[2].textContent = `${p.cpu.toFixed(1)}%`;
      tr.children[3].textContent = `${p.memoryMb} MB`;
      topBody.appendChild(tr);
    });
  }

  function renderPerformance() {
    const s = state.latest;
    if (!s) return;

    charts.perfCpu.update(state.history, getSourceBadgeText());
    $("perf-cpu-user").textContent = `${s.cpu.userPct.toFixed(1)}%`;
    $("perf-cpu-kernel").textContent = `${s.cpu.kernelPct.toFixed(1)}%`;
    $("perf-cpu-ctx").textContent = `${s.cpu.contextSwitches.toLocaleString()}/s`;
    $("perf-cpu-handles").textContent = s.cpu.handles.toLocaleString();
    $("perf-cores-title").textContent = `Logical Processors (${s.cpu.cores.length} Threads)`;
    $("perf-mem-subtitle").innerHTML = `${s.memory.totalGb.toFixed(1)} GB Memory · <span data-source-inline>${getSourceBadgeText()}</span>`;

    const coreGrid = $("core-grid");
    coreGrid.innerHTML = "";
    s.cpu.cores.forEach((val, idx) => {
      const cell = document.createElement("div");
      cell.className = "core-cell";

      const head = document.createElement("div");
      head.className = "core-head";
      head.innerHTML = `<span>CPU ${idx}</span><span class="mono-text">${val}%</span>`;

      const track = document.createElement("div");
      track.className = "core-bar-bg";
      const fill = document.createElement("div");
      fill.className = `core-bar-fill ${val >= 90 ? "is-crit" : val >= 75 ? "is-high" : ""}`;
      fill.style.width = `${val}%`;
      track.appendChild(fill);

      cell.append(head, track);
      coreGrid.appendChild(cell);
    });

    const totalMem = Math.max(1, s.memory.totalGb);
    $("mem-seg-inuse").style.width = `${(s.memory.usedGb / totalMem) * 100}%`;
    $("mem-seg-modified").style.width = `${(s.memory.modifiedGb / totalMem) * 100}%`;
    $("mem-seg-standby").style.width = `${(s.memory.standbyGb / totalMem) * 100}%`;
    $("mem-seg-free").style.width = `${(s.memory.freeGb / totalMem) * 100}%`;

    $("perf-mem-inuse").textContent = `${s.memory.usedGb.toFixed(2)} GB`;
    $("perf-mem-modified").textContent = `${s.memory.modifiedGb.toFixed(2)} GB`;
    $("perf-mem-standby").textContent = `${s.memory.standbyGb.toFixed(2)} GB`;
    $("perf-mem-free").textContent = `${s.memory.freeGb.toFixed(2)} GB`;

    const volList = $("volumes-list");
    volList.innerHTML = "";
    s.disk.volumes.forEach((v) => {
      const total = Math.max(1, Number(v.totalGb || 1));
      const used = Number(v.usedGb || 0);
      const usedPct = Math.round((used / total) * 100);
      const card = document.createElement("div");
      card.className = "volume-card";

      const head = document.createElement("div");
      head.className = "volume-head";
      const title = document.createElement("strong");
      title.textContent = `${v.drive} (${v.label})`;
      const cap = document.createElement("span");
      cap.className = "mono-text";
      cap.textContent = `${used} / ${total} GB (${usedPct}%)`;
      head.append(title, cap);

      const track = document.createElement("div");
      track.className = "volume-track";
      const fill = document.createElement("div");
      fill.className = "volume-fill";
      fill.style.width = `${usedPct}%`;
      track.appendChild(fill);

      const meta = document.createElement("div");
      meta.className = "volume-meta mono-text";
      const metrics = [
        `Active: ${Number(v.activePct || 0).toFixed(1)}%`,
        `Read: ${Number(v.readMb || 0).toFixed(1)} MB/s`,
        `Write: ${Number(v.writeMb || 0).toFixed(1)} MB/s`,
        `Latency: ${Number(v.latencyMs || 0).toFixed(1)} ms`
      ];
      metrics.forEach((m) => {
        const sp = document.createElement("span");
        sp.textContent = m;
        meta.appendChild(sp);
      });

      card.append(head, track, meta);
      volList.appendChild(card);
    });
  }

  function getFilteredSortedProcesses() {
    const s = state.latest;
    if (!s) return [];
    const q = state.processSearch.trim().toLowerCase();

    const filtered = s.processes.filter((p) => {
      if (state.processCategory !== "all" && p.category !== state.processCategory) return false;
      if (state.processStatus !== "all" && p.status !== state.processStatus) return false;
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          String(p.pid).includes(q) ||
          p.publisher.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const { key, dir } = state.processSort;
    const mul = dir === "asc" ? 1 : -1;

    filtered.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === "string") {
        return av.localeCompare(bv) * mul;
      }
      return (av - bv) * mul;
    });

    return filtered;
  }

  function renderProcessInspector(proc) {
    const panel = $("proc-inspector");
    if (!proc) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    $("insp-name").textContent = `${proc.name} (${proc.status})`;
    $("insp-path").textContent = proc.path;
    $("insp-pid").textContent = String(proc.pid);
    $("insp-pub").textContent = proc.publisher;
    $("insp-priority").textContent = proc.priority;
    $("insp-handles").textContent = proc.handles.toLocaleString();
    $("insp-uptime").textContent = formatUptime(proc.uptimeSec);
    $("insp-toggle-state-btn").textContent = proc.suspended ? "Resume Process (Demo)" : "Suspend Process (Demo)";
    $("insp-toggle-state-btn").disabled = state.mode === "live";
  }

  function renderProcesses() {
    const s = state.latest;
    if (!s) return;

    const activeRow = document.activeElement && document.activeElement.closest
      ? document.activeElement.closest("#process-table-body tr[data-pid]")
      : null;
    const focusedPid = activeRow ? activeRow.dataset.pid : null;

    $("nav-proc-count").textContent = String(s.processes.length);
    const list = getFilteredSortedProcesses();
    const tbody = $("process-table-body");
    tbody.innerHTML = "";

    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 9;
      td.textContent = "No processes match the current search or filter.";
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      list.forEach((p) => {
        const tr = document.createElement("tr");
        tr.dataset.pid = String(p.pid);
        tr.tabIndex = 0;
        if (state.selectedPid === p.pid) tr.classList.add("is-selected");

        const statusClass = p.status === "High Load" ? "status-crit" : p.status === "Suspended" ? "status-warn" : "status-ok";

        const tdName = document.createElement("td");
        tdName.innerHTML = `
          <div class="proc-name-cell">
            <span class="proc-glyph" aria-hidden="true">${p.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <div><strong></strong></div>
              <div class="proc-meta-sub"></div>
            </div>
          </div>
        `;
        tdName.querySelector("strong").textContent = p.name;
        tdName.querySelector(".proc-meta-sub").textContent = p.publisher;

        const tdPid = document.createElement("td");
        tdPid.className = "num";
        tdPid.textContent = String(p.pid);

        const tdCat = document.createElement("td");
        tdCat.textContent = p.category;

        const tdStatus = document.createElement("td");
        const pill = document.createElement("span");
        pill.className = `status-pill ${statusClass}`;
        pill.textContent = p.status;
        tdStatus.appendChild(pill);

        const tdCpu = document.createElement("td");
        tdCpu.className = "num";
        tdCpu.textContent = `${p.cpu.toFixed(1)}%`;

        const tdMem = document.createElement("td");
        tdMem.className = "num";
        tdMem.textContent = `${p.memoryMb} MB`;

        const tdDisk = document.createElement("td");
        tdDisk.className = "num";
        tdDisk.textContent = `${p.diskMb.toFixed(1)} MB/s`;

        const tdNet = document.createElement("td");
        tdNet.className = "num";
        tdNet.textContent = `${p.netMbps.toFixed(1)} Mbps`;

        const tdThreads = document.createElement("td");
        tdThreads.className = "num";
        tdThreads.textContent = String(p.threads);

        tr.append(tdName, tdPid, tdCat, tdStatus, tdCpu, tdMem, tdDisk, tdNet, tdThreads);
        tr.addEventListener("click", () => {
          state.selectedPid = p.pid;
          renderProcesses();
        });
        tr.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            state.selectedPid = p.pid;
            renderProcesses();
          }
        });

        tbody.appendChild(tr);
      });
    }

    $("proc-showing-count").textContent = `Showing ${list.length} of ${s.processes.length} processes (${getSourceBadgeText()})`;

    if (focusedPid) {
      const rowToFocus = tbody.querySelector(`tr[data-pid="${focusedPid}"]`);
      if (rowToFocus) rowToFocus.focus({ preventScroll: true });
    }

    if (state.selectedPid !== null) {
      const selected = s.processes.find((p) => p.pid === state.selectedPid);
      renderProcessInspector(selected || null);
    } else {
      renderProcessInspector(null);
    }
  }

  function renderNetwork() {
    const s = state.latest;
    if (!s) return;

    charts.netThroughput.update(state.history, getSourceBadgeText());

    const adaptersBox = $("network-adapters-list");
    adaptersBox.innerHTML = "";
    s.network.adapters.forEach((a) => {
      const card = document.createElement("div");
      card.className = "adapter-card";
      const isUp = a.status === "Connected";

      const head = document.createElement("div");
      head.className = "adapter-head";
      const nameEl = document.createElement("strong");
      nameEl.textContent = a.name;
      const statusEl = document.createElement("span");
      statusEl.className = `status-pill ${isUp ? "status-ok" : "status-warn"}`;
      statusEl.textContent = a.status;
      head.append(nameEl, statusEl);

      const meta = document.createElement("div");
      meta.className = "adapter-meta mono-text";
      [
        `Link: ${a.linkSpeed}`,
        `IPv4: ${a.ipv4}`,
        `RX: ${Number(a.rxMbps || 0).toFixed(1)} Mbps`,
        `TX: ${Number(a.txMbps || 0).toFixed(1)} Mbps`
      ].forEach((txt) => {
        const sp = document.createElement("span");
        sp.textContent = txt;
        meta.appendChild(sp);
      });

      card.append(head, meta);
      adaptersBox.appendChild(card);
    });

    const tbody = $("sockets-table-body");
    tbody.innerHTML = "";
    const filteredSockets = s.network.sockets.filter(
      (sock) => state.socketStateFilter === "all" || sock.state === state.socketStateFilter
    );

    filteredSockets.forEach((sock) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="mono-text"></td>
        <td><strong></strong></td>
        <td class="mono-text"></td>
        <td class="mono-text"></td>
        <td><span class="status-pill ${sock.state === "ESTABLISHED" ? "status-ok" : "status-warn"}"></span></td>
        <td class="num"></td>
      `;
      tr.children[0].textContent = sock.proto;
      tr.children[1].querySelector("strong").textContent = sock.process;
      tr.children[2].textContent = sock.local;
      tr.children[3].textContent = sock.remote;
      tr.children[4].querySelector("span").textContent = sock.state;
      tr.children[5].textContent = `${sock.kbps} KB/s`;
      tbody.appendChild(tr);
    });
  }

  function renderSystem() {
    const s = state.latest;
    if (!s) return;

    const specsEl = $("system-specs-list");
    specsEl.innerHTML = "";
    s.systemSpecs.forEach((item) => {
      const wrap = document.createElement("div");
      wrap.className = "spec-item";
      const dt = document.createElement("dt");
      dt.textContent = item.label;
      const dd = document.createElement("dd");
      dd.textContent = item.value;
      if (item.label === "Telemetry Mode") {
        dd.textContent = getSourceBadgeText();
      }
      wrap.append(dt, dd);
      specsEl.appendChild(wrap);
    });
  }

  function renderAll() {
    if (!state.latest) return;
    $("last-updated").textContent = `Updated ${formatTime(state.latest.timestamp)}`;
    $("nav-proc-count").textContent = String(state.latest.processes.length);

    if (state.activeView === "overview") renderOverview();
    else if (state.activeView === "performance") renderPerformance();
    else if (state.activeView === "processes") renderProcesses();
    else if (state.activeView === "network") renderNetwork();
    else if (state.activeView === "system") renderSystem();
  }

  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    state.activeView = viewName;

    $("view-title").textContent = VIEW_TITLES[viewName];

    document.querySelectorAll(".nav-item[data-nav]").forEach((btn) => {
      const active = btn.dataset.nav === viewName;
      btn.classList.toggle("is-active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    document.querySelectorAll(".dashboard-view").forEach((sec) => {
      const active = sec.dataset.view === viewName;
      sec.hidden = !active;
      sec.classList.toggle("is-active", active);
    });

    const wasDrawerOpen = $("sidebar").classList.contains("is-open");
    closeMobileNav(false);
    renderAll();
    if (wasDrawerOpen) {
      $("main-content").focus();
    }
    announce(`Switched to ${VIEW_TITLES[viewName]} view`);
  }

  function openMobileNav() {
    $("sidebar").classList.add("is-open");
    $("nav-backdrop").hidden = false;
    $("mobile-menu-btn").setAttribute("aria-expanded", "true");
    $("sidebar-close-btn").focus();
  }

  function closeMobileNav(restoreFocus) {
    const sidebar = $("sidebar");
    if (!sidebar.classList.contains("is-open")) return;
    sidebar.classList.remove("is-open");
    $("nav-backdrop").hidden = true;
    $("mobile-menu-btn").setAttribute("aria-expanded", "false");
    if (restoreFocus !== false) {
      $("mobile-menu-btn").focus();
    }
  }

  function restartPollingTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
    if (!state.paused) {
      state.timerId = setInterval(() => {
        sampleTick();
      }, state.intervalMs);
    }
  }

  function togglePause() {
    state.paused = !state.paused;
    const btn = $("pause-resume-btn");
    const label = $("pause-resume-label");
    const led = $("stream-led");
    btn.setAttribute("aria-pressed", String(state.paused));
    label.textContent = state.paused ? "Resume" : "Pause";
    led.className = `led ${state.paused ? "led-paused" : "led-live"}`;
    restartPollingTimer();
    announce(state.paused ? "Telemetry stream paused" : "Telemetry stream resumed");
  }

  function exportJsonSnapshot() {
    if (!state.latest) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      application: "WinPulse Windows Resource Monitor",
      dataSource: state.mode === "live" ? "live_windows_agent" : "simulated_demo_data",
      disclaimer: state.mode === "live"
        ? "Live metrics captured from local /api/metrics Windows agent."
        : "Simulated demo data — browser cannot directly read Windows OS metrics without a local agent.",
      thresholds: state.thresholds,
      activeAlerts: state.alerts,
      snapshot: state.latest,
      recentHistory: state.history
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    a.href = url;
    a.download = `winpulse-snapshot-${state.mode}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    announce("JSON telemetry snapshot downloaded");
  }

  function bindSortHeaders() {
    document.querySelectorAll("#process-table .sort-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.sort;
        if (state.processSort.key === key) {
          state.processSort.dir = state.processSort.dir === "asc" ? "desc" : "asc";
        } else {
          state.processSort.key = key;
          state.processSort.dir = key === "name" || key === "category" || key === "status" ? "asc" : "desc";
        }

        document.querySelectorAll("#process-table thead th").forEach((th) => {
          th.setAttribute("aria-sort", "none");
          const ind = th.querySelector(".sort-ind");
          if (ind) ind.textContent = "";
        });

        const activeTh = btn.closest("th");
        const dirWord = state.processSort.dir === "asc" ? "ascending" : "descending";
        activeTh.setAttribute("aria-sort", dirWord);
        btn.querySelector(".sort-ind").textContent = state.processSort.dir === "asc" ? "↑" : "↓";

        renderProcesses();
      });
    });
  }

  function bindThresholdInputs() {
    const map = [
      ["thr-cpu-warn", "cpuWarn"],
      ["thr-cpu-crit", "cpuCrit"],
      ["thr-ram-warn", "ramWarn"],
      ["thr-ram-crit", "ramCrit"],
      ["thr-disk-warn", "diskWarn"],
      ["thr-disk-crit", "diskCrit"],
      ["thr-net-warn", "netWarn"],
      ["thr-net-crit", "netCrit"]
    ];

    const pairs = [
      ["cpuWarn", "cpuCrit", "thr-cpu-warn", "thr-cpu-crit"],
      ["ramWarn", "ramCrit", "thr-ram-warn", "thr-ram-crit"],
      ["diskWarn", "diskCrit", "thr-disk-warn", "thr-disk-crit"],
      ["netWarn", "netCrit", "thr-net-warn", "thr-net-crit"]
    ];

    map.forEach(([id, key]) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("change", () => {
        const min = Number(el.min) || 1;
        const max = Number(el.max) || 1000;
        const parsed = Number(el.value);
        const clamped = Number.isNaN(parsed) ? state.thresholds[key] : Math.min(max, Math.max(min, Math.round(parsed)));
        state.thresholds[key] = clamped;
        el.value = String(clamped);

        pairs.forEach(([wKey, cKey, wId, cId]) => {
          if (state.thresholds[wKey] >= state.thresholds[cKey]) {
            if (key === wKey) {
              state.thresholds[cKey] = Math.min(Number($(cId).max) || 1000, state.thresholds[wKey] + 5);
              $(cId).value = String(state.thresholds[cKey]);
            } else if (key === cKey) {
              state.thresholds[wKey] = Math.max(Number($(wId).min) || 1, state.thresholds[cKey] - 5);
              $(wId).value = String(state.thresholds[wKey]);
            }
          }
        });

        if (state.latest) checkAlerts(state.latest);
        renderAll();
      });
    });

    $("reset-thresholds-btn").addEventListener("click", () => {
      state.thresholds = { ...DEFAULT_THRESHOLDS };
      map.forEach(([id, key]) => {
        $(id).value = String(state.thresholds[key]);
      });
      if (state.latest) checkAlerts(state.latest);
      renderAll();
      announce("Alert thresholds reset to defaults");
    });
  }

  function initCharts() {
    charts = {
      sparkCpu: new SparklineChart($("spark-cpu"), "#38bdf8"),
      sparkRam: new SparklineChart($("spark-ram"), "#2dd4bf"),
      sparkDisk: new SparklineChart($("spark-disk"), "#fbbf24"),
      sparkNet: new SparklineChart($("spark-net"), "#818cf8"),
      overviewCompute: new TimeSeriesChart($("chart-overview-compute"), {
        min: 0,
        max: 100,
        unit: "%",
        series: [
          { key: "cpu", label: "CPU", color: "#38bdf8", unit: "%" },
          { key: "ram", label: "RAM", color: "#2dd4bf", unit: "%" }
        ]
      }),
      overviewIo: new TimeSeriesChart($("chart-overview-io"), {
        min: 0,
        max: 100,
        autoScale: true,
        unit: "",
        series: [
          { key: "diskMb", label: "Disk", color: "#fbbf24", unit: " MB/s" },
          { key: "netMbps", label: "Net", color: "#818cf8", unit: " Mbps" }
        ]
      }),
      perfCpu: new TimeSeriesChart($("chart-perf-cpu"), {
        min: 0,
        max: 100,
        unit: "%",
        series: [
          { key: "cpu", label: "Total", color: "#38bdf8", unit: "%" },
          { key: "kernel", label: "Kernel", color: "#fb7185", unit: "%" }
        ]
      }),
      netThroughput: new TimeSeriesChart($("chart-net-throughput"), {
        min: 0,
        max: 100,
        autoScale: true,
        unit: " Mbps",
        series: [
          { key: "rxMbps", label: "Download", color: "#2dd4bf", unit: " Mbps" },
          { key: "txMbps", label: "Upload", color: "#818cf8", unit: " Mbps" }
        ]
      })
    };
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.nav));
    });

    $("mobile-menu-btn").addEventListener("click", openMobileNav);
    $("sidebar-close-btn").addEventListener("click", closeMobileNav);
    $("nav-backdrop").addEventListener("click", closeMobileNav);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeMobileNav(true);
        return;
      }
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "select" || tag === "textarea" || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        sampleTick();
        announce("Telemetry refreshed");
      }
    });

    $("pause-resume-btn").addEventListener("click", togglePause);
    $("refresh-btn").addEventListener("click", () => {
      sampleTick();
      announce("Telemetry refreshed");
    });
    $("export-btn").addEventListener("click", exportJsonSnapshot);

    $("interval-select").addEventListener("change", (e) => {
      state.intervalMs = Number(e.target.value) || 1000;
      restartPollingTimer();
      announce(`Sampling interval set to ${state.intervalMs / 1000} seconds`);
    });

    $("sidebar-connect-btn").addEventListener("click", () => tryConnectAgent(true));
    $("banner-retry-btn").addEventListener("click", () => tryConnectAgent(true));
    $("sys-connect-btn").addEventListener("click", () => tryConnectAgent(true));
    $("banner-system-btn").addEventListener("click", () => switchView("system"));

    $("sys-sim-btn").addEventListener("click", () => {
      state.mode = "simulated";
      state.agentNote = "Manually switched to Simulated demo data.";
      updateSourceBranding();
      renderAll();
      announce("Switched to Simulated demo data");
    });

    $("simulate-spike-btn").addEventListener("click", () => {
      if (state.mode === "live") {
        announce("Demo spike is disabled while connected to a live agent.");
        return;
      }
      sim.triggerSpike();
      sampleTick();
      announce("Simulated resource spike triggered");
    });

    $("clear-alerts-btn").addEventListener("click", () => {
      state.alerts = [];
      state.lastAlertLevels = { cpu: "ok", ram: "ok", disk: "ok", net: "ok" };
      if (state.latest) checkAlerts(state.latest);
      renderAll();
      announce("Alert log cleared");
    });

    $("goto-processes-btn").addEventListener("click", () => switchView("processes"));

    $("proc-search").addEventListener("input", (e) => {
      state.processSearch = e.target.value;
      renderProcesses();
    });
    $("proc-category-filter").addEventListener("change", (e) => {
      state.processCategory = e.target.value;
      renderProcesses();
    });
    $("proc-status-filter").addEventListener("change", (e) => {
      state.processStatus = e.target.value;
      renderProcesses();
    });

    $("insp-close-btn").addEventListener("click", () => {
      state.selectedPid = null;
      renderProcesses();
    });

    $("insp-toggle-state-btn").addEventListener("click", () => {
      if (state.selectedPid === null || state.mode === "live") return;
      sim.toggleProcessSuspend(state.selectedPid);
      state.latest.processes = sim.processes.map((p) => ({ ...p }));
      renderProcesses();
    });

    $("socket-state-filter").addEventListener("change", (e) => {
      state.socketStateFilter = e.target.value;
      renderNetwork();
    });

    bindSortHeaders();
    bindThresholdInputs();

    window.addEventListener("resize", () => {
      renderAll();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initCharts();
    seedInitialHistory();
    bindEvents();
    updateSourceBranding();
    renderAll();
    restartPollingTimer();

    // Probe /api/metrics automatically only when explicitly requested via ?live=1 to avoid startup 404 console noise
    if (window.location.search.includes("live=1")) {
      tryConnectAgent(false);
    }
  });
})();
