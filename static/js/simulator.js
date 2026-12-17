(function () {
  "use strict";

  window.WinTelemetry = window.WinTelemetry || {};

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function jitter(current, target, stepSize, min, max) {
    const pull = (target - current) * 0.22;
    const noise = (Math.random() - 0.5) * stepSize;
    return clamp(current + pull + noise, min, max);
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  const INITIAL_PROCESSES = [
    { pid: 4, name: "System", category: "System", publisher: "Microsoft Windows", path: "NT Kernel & System", baseCpu: 1.4, baseMem: 148, baseDisk: 1.8, baseNet: 0.1, threads: 184, handles: 4210, priority: "High", uptimeSec: 34820 },
    { pid: 1428, name: "dwm.exe", category: "System", publisher: "Microsoft Corporation", path: "C:\\Windows\\System32\\dwm.exe", baseCpu: 2.8, baseMem: 290, baseDisk: 0.0, baseNet: 0.0, threads: 22, handles: 980, priority: "High", uptimeSec: 34780 },
    { pid: 3120, name: "explorer.exe", category: "System", publisher: "Microsoft Corporation", path: "C:\\Windows\\explorer.exe", baseCpu: 1.6, baseMem: 245, baseDisk: 0.2, baseNet: 0.1, threads: 54, handles: 1890, priority: "Normal", uptimeSec: 34760 },
    { pid: 2284, name: "MsMpEng.exe", category: "Background", publisher: "Microsoft Defender", path: "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe", baseCpu: 2.4, baseMem: 412, baseDisk: 4.5, baseNet: 0.2, threads: 46, handles: 1420, priority: "Normal", uptimeSec: 34800 },
    { pid: 5412, name: "Code.exe", category: "Apps", publisher: "Microsoft Corporation", path: "C:\\Users\\Demo\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe", baseCpu: 6.5, baseMem: 1420, baseDisk: 2.4, baseNet: 1.2, threads: 68, handles: 2340, priority: "Normal", uptimeSec: 18420 },
    { pid: 6840, name: "msedge.exe", category: "Apps", publisher: "Microsoft Corporation", path: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", baseCpu: 5.2, baseMem: 1860, baseDisk: 1.1, baseNet: 14.6, threads: 72, handles: 2810, priority: "Normal", uptimeSec: 21500 },
    { pid: 7216, name: "vmmemWSL", category: "Background", publisher: "Microsoft WSL2", path: "Virtual Machine Worker Process", baseCpu: 4.1, baseMem: 3240, baseDisk: 3.6, baseNet: 2.8, threads: 28, handles: 512, priority: "Normal", uptimeSec: 15200 },
    { pid: 8104, name: "Docker Desktop.exe", category: "Apps", publisher: "Docker Inc.", path: "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe", baseCpu: 1.9, baseMem: 620, baseDisk: 0.8, baseNet: 0.6, threads: 38, handles: 1120, priority: "Normal", uptimeSec: 15190 },
    { pid: 4416, name: "svchost.exe", category: "System", publisher: "Microsoft Corporation", path: "C:\\Windows\\System32\\svchost.exe -k netsvcs", baseCpu: 0.9, baseMem: 164, baseDisk: 0.4, baseNet: 3.4, threads: 36, handles: 1540, priority: "Normal", uptimeSec: 34810 },
    { pid: 9320, name: "powershell.exe", category: "Apps", publisher: "Microsoft Corporation", path: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", baseCpu: 0.8, baseMem: 138, baseDisk: 0.2, baseNet: 0.0, threads: 14, handles: 620, priority: "Normal", uptimeSec: 6420 },
    { pid: 10448, name: "ms-teams.exe", category: "Apps", publisher: "Microsoft Corporation", path: "C:\\Program Files\\WindowsApps\\MSTeams\\ms-teams.exe", baseCpu: 2.2, baseMem: 785, baseDisk: 0.3, baseNet: 4.8, threads: 44, handles: 1680, priority: "Normal", uptimeSec: 12900 },
    { pid: 3812, name: "SearchHost.exe", category: "Background", publisher: "Microsoft Corporation", path: "C:\\Windows\\SystemApps\\MicrosoftWindows.Client.CBS\\SearchHost.exe", baseCpu: 0.4, baseMem: 182, baseDisk: 0.5, baseNet: 0.0, threads: 18, handles: 740, priority: "Below Normal", uptimeSec: 34700 },
    { pid: 2956, name: "nvcontainer.exe", category: "Background", publisher: "NVIDIA Corporation", path: "C:\\Program Files\\NVIDIA Corporation\\NvContainer\\nvcontainer.exe", baseCpu: 0.5, baseMem: 112, baseDisk: 0.1, baseNet: 0.0, threads: 16, handles: 510, priority: "Normal", uptimeSec: 34790 },
    { pid: 6188, name: "RuntimeBroker.exe", category: "System", publisher: "Microsoft Corporation", path: "C:\\Windows\\System32\\RuntimeBroker.exe", baseCpu: 0.2, baseMem: 64, baseDisk: 0.0, baseNet: 0.0, threads: 9, handles: 380, priority: "Normal", uptimeSec: 34100 },
    { pid: 11240, name: "audiodg.exe", category: "System", publisher: "Microsoft Corporation", path: "C:\\Windows\\System32\\audiodg.exe", baseCpu: 0.6, baseMem: 48, baseDisk: 0.0, baseNet: 0.0, threads: 8, handles: 290, priority: "Above Normal", uptimeSec: 34750 }
  ];

  const INITIAL_SOCKETS = [
    { proto: "TCP", process: "msedge.exe", local: "192.168.1.42:54120", remote: "198.51.100.24:443", state: "ESTABLISHED", baseKbps: 1240 },
    { proto: "TCP", process: "Code.exe", local: "192.168.1.42:54188", remote: "203.0.113.15:443", state: "ESTABLISHED", baseKbps: 310 },
    { proto: "TCP", process: "ms-teams.exe", local: "192.168.1.42:54302", remote: "198.51.100.88:443", state: "ESTABLISHED", baseKbps: 640 },
    { proto: "UDP", process: "svchost.exe", local: "0.0.0.0:5353", remote: "*:*", state: "LISTENING", baseKbps: 18 },
    { proto: "TCP", process: "vmmemWSL", local: "172.24.160.1:49210", remote: "172.24.168.12:8080", state: "ESTABLISHED", baseKbps: 420 },
    { proto: "TCP", process: "Docker Desktop.exe", local: "127.0.0.1:2375", remote: "0.0.0.0:0", state: "LISTENING", baseKbps: 4 },
    { proto: "TCP", process: "MsMpEng.exe", local: "192.168.1.42:53901", remote: "203.0.113.70:443", state: "TIME_WAIT", baseKbps: 12 },
    { proto: "UDP", process: "ms-teams.exe", local: "192.168.1.42:50012", remote: "198.51.100.90:3478", state: "ESTABLISHED", baseKbps: 520 }
  ];

  const SYSTEM_SPECS = [
    { label: "Host Name (Demo)", value: "WORKSTATION-DEMO" },
    { label: "OS Edition (Simulated)", value: "Windows 11 Pro 24H2 (Build 26100)" },
    { label: "Processor (Simulated)", value: "AMD Ryzen 7 7840HS (8C / 16T)" },
    { label: "Installed RAM", value: "32.0 GB DDR5-5600 Dual-Channel" },
    { label: "System Drive", value: "1 TB PCIe 4.0 NVMe SSD (NTFS)" },
    { label: "Secondary Volume", value: "2 TB PCIe 4.0 NVMe SSD (NTFS)" },
    { label: "Network Link", value: "Realtek PCIe 2.5GbE + Intel Wi-Fi 6E" },
    { label: "Telemetry Mode", value: "Simulated demo data (No local agent)" }
  ];

  class Simulator {
    constructor() {
      this.tickCount = 0;
      this.spikeRemaining = 0;
      this.cpu = 28;
      this.kernel = 6.5;
      this.ramUsedGb = 15.8;
      this.ramTotalGb = 32.0;
      this.ramModifiedGb = 1.4;
      this.ramStandbyGb = 7.2;
      this.diskActive = 11;
      this.diskReadMb = 34.5;
      this.diskWriteMb = 16.2;
      this.diskLatencyMs = 0.9;
      this.netRxMbps = 42.0;
      this.netTxMbps = 11.4;
      this.netLatencyMs = 15;
      this.cores = Array.from({ length: 16 }, (_, i) => 15 + ((i * 7) % 28));
      this.processes = INITIAL_PROCESSES.map((p) => ({
        ...p,
        cpu: p.baseCpu,
        memoryMb: p.baseMem,
        diskMb: p.baseDisk,
        netMbps: p.baseNet,
        suspended: false,
        status: "Running"
      }));
      this.sockets = INITIAL_SOCKETS.map((s) => ({ ...s, kbps: s.baseKbps }));
    }

    triggerSpike() {
      this.spikeRemaining = 8;
    }

    toggleProcessSuspend(pid) {
      const proc = this.processes.find((p) => p.pid === pid);
      if (!proc) return null;
      proc.suspended = !proc.suspended;
      proc.status = proc.suspended ? "Suspended" : "Running";
      if (proc.suspended) {
        proc.cpu = 0;
        proc.diskMb = 0;
        proc.netMbps = 0;
      }
      return proc;
    }

    step(intervalMs) {
      this.tickCount += 1;
      const elapsedSec = Math.max(1, Math.round((intervalMs || 1000) / 1000));
      const spiking = this.spikeRemaining > 0;
      if (spiking) {
        this.spikeRemaining -= 1;
      }

      const wave = Math.sin(this.tickCount * 0.25) * 6;
      const cpuTarget = spiking ? 93 : 29 + wave;
      this.cpu = round1(jitter(this.cpu, cpuTarget, spiking ? 9 : 7, 4, 99.4));
      this.kernel = round1(clamp(this.cpu * (0.21 + Math.random() * 0.08), 1.5, 34));

      this.cores = this.cores.map((c, idx) => {
        const bias = ((idx % 4) - 1.5) * 5;
        const target = clamp(this.cpu + bias + (Math.random() - 0.5) * 14, 2, 100);
        return Math.round(jitter(c, target, 12, 1, 100));
      });

      const ramTarget = spiking ? 29.2 : 16.4 + Math.sin(this.tickCount * 0.08) * 1.4;
      this.ramUsedGb = round2(jitter(this.ramUsedGb, ramTarget, 0.35, 8.2, 30.8));
      this.ramModifiedGb = round2(jitter(this.ramModifiedGb, 1.3 + (spiking ? 0.9 : 0), 0.18, 0.4, 3.2));
      const remainingGb = Math.max(0.4, this.ramTotalGb - this.ramUsedGb - this.ramModifiedGb);
      this.ramStandbyGb = round2(clamp(remainingGb * 0.55, 0.2, remainingGb));
      const ramFreeGb = round2(Math.max(0.1, this.ramTotalGb - this.ramUsedGb - this.ramModifiedGb - this.ramStandbyGb));
      const ramPct = round1((this.ramUsedGb / this.ramTotalGb) * 100);
      const commitGb = round2(this.ramUsedGb + this.ramModifiedGb + 2.8);

      const diskTarget = spiking ? 91 : 12 + Math.max(0, Math.sin(this.tickCount * 0.32) * 14);
      this.diskActive = round1(jitter(this.diskActive, diskTarget, 10, 0.5, 99));
      this.diskReadMb = round1(clamp(this.diskActive * (1.8 + Math.random() * 2.1), 0.2, 480));
      this.diskWriteMb = round1(clamp(this.diskActive * (0.9 + Math.random() * 1.4), 0.1, 310));
      this.diskLatencyMs = round1(clamp(0.4 + this.diskActive * (spiking ? 0.18 : 0.045), 0.3, 28));

      const rxTarget = spiking ? 210 : 38 + Math.sin(this.tickCount * 0.22) * 18;
      const txTarget = spiking ? 48 : 11 + Math.cos(this.tickCount * 0.2) * 5;
      this.netRxMbps = round1(jitter(this.netRxMbps, rxTarget, 16, 1.2, 480));
      this.netTxMbps = round1(jitter(this.netTxMbps, txTarget, 5, 0.4, 160));
      this.netLatencyMs = Math.round(jitter(this.netLatencyMs, spiking ? 96 : 15, spiking ? 18 : 4, 7, 180));

      // Update simulated processes proportionally so totals feel cohesive
      const loadFactor = this.cpu / 29;
      let totalThreads = 0;
      let totalHandles = 0;

      this.processes.forEach((p, idx) => {
        if (p.suspended) {
          p.status = "Suspended";
          p.cpu = 0;
          p.diskMb = 0;
          p.netMbps = 0;
          totalThreads += p.threads;
          totalHandles += p.handles;
          return;
        }
        p.uptimeSec += elapsedSec;
        const spikeBoost = spiking && idx === 4 ? 26 : spiking && idx === 6 ? 18 : 0;
        const targetCpu = p.baseCpu * loadFactor + spikeBoost;
        p.cpu = round1(jitter(p.cpu, targetCpu, 1.6, 0.1, 68));
        p.memoryMb = Math.round(jitter(p.memoryMb, p.baseMem + (spiking && idx === 4 ? 650 : 0), 14, 24, 6400));
        p.diskMb = round1(jitter(p.diskMb, p.baseDisk * (spiking ? 4.2 : 1), 0.7, 0, 140));
        p.netMbps = round1(jitter(p.netMbps, p.baseNet * (spiking ? 2.4 : 1), 1.4, 0, 180));
        p.status = p.cpu >= 15 ? "High Load" : "Running";
        totalThreads += p.threads;
        totalHandles += p.handles;
      });

      this.sockets.forEach((s) => {
        s.kbps = s.state === "LISTENING"
          ? Math.round(jitter(s.kbps, s.baseKbps, 6, 0, 40))
          : Math.round(jitter(s.kbps, s.baseKbps * (spiking ? 2.2 : 1), 140, 2, 12000));
      });

      const ghz = round2(clamp(3.2 + (this.cpu / 100) * 1.85, 2.4, 5.1));
      const contextSwitches = Math.round(18000 + this.cpu * 920 + Math.random() * 2400);

      return {
        source: "simulated_demo",
        timestamp: new Date().toISOString(),
        cpu: {
          totalPct: this.cpu,
          userPct: round1(Math.max(0, this.cpu - this.kernel)),
          kernelPct: this.kernel,
          ghz,
          threads: totalThreads,
          handles: totalHandles,
          contextSwitches,
          cores: this.cores.slice()
        },
        memory: {
          totalGb: this.ramTotalGb,
          usedGb: this.ramUsedGb,
          modifiedGb: this.ramModifiedGb,
          standbyGb: this.ramStandbyGb,
          freeGb: ramFreeGb,
          usedPct: ramPct,
          commitGb
        },
        disk: {
          activePct: this.diskActive,
          readMb: this.diskReadMb,
          writeMb: this.diskWriteMb,
          latencyMs: this.diskLatencyMs,
          volumes: [
            {
              drive: "C:\\",
              label: "Windows NVMe",
              fs: "NTFS",
              usedGb: 412,
              totalGb: 952,
              activePct: this.diskActive,
              readMb: this.diskReadMb,
              writeMb: this.diskWriteMb,
              latencyMs: this.diskLatencyMs
            },
            {
              drive: "D:\\",
              label: "Projects & Data",
              fs: "NTFS",
              usedGb: 684,
              totalGb: 1863,
              activePct: round1(clamp(this.diskActive * 0.35, 0.2, 75)),
              readMb: round1(this.diskReadMb * 0.28),
              writeMb: round1(this.diskWriteMb * 0.4),
              latencyMs: round1(clamp(this.diskLatencyMs * 0.8, 0.2, 18))
            }
          ]
        },
        network: {
          rxMbps: this.netRxMbps,
          txMbps: this.netTxMbps,
          totalMbps: round1(this.netRxMbps + this.netTxMbps),
          latencyMs: this.netLatencyMs,
          adapters: [
            {
              name: "Ethernet (Realtek PCIe 2.5GbE)",
              status: "Connected",
              linkSpeed: "2.5 Gbps Full Duplex",
              ipv4: "192.168.1.42",
              rxMbps: this.netRxMbps,
              txMbps: this.netTxMbps
            },
            {
              name: "Wi-Fi 6E (Intel AX211)",
              status: "Standby",
              linkSpeed: "1.2 Gbps",
              ipv4: "192.168.1.88",
              rxMbps: 0.2,
              txMbps: 0.1
            }
          ],
          sockets: this.sockets.map((s) => ({ ...s }))
        },
        processes: this.processes.map((p) => ({ ...p })),
        systemSpecs: SYSTEM_SPECS
      };
    }
  }

  function normalizeAgentPayload(raw, fallbackSnapshot) {
    // Maps a compliant /api/metrics JSON payload into the dashboard's internal snapshot contract
    const cpuPct = clamp(Number(raw.cpu?.totalPct ?? 0), 0, 100);
    const kernelPct = clamp(Number(raw.cpu?.kernelPct ?? cpuPct * 0.2), 0, cpuPct);
    const totalGb = Number(raw.memory?.totalGb ?? 16);
    const usedGb = clamp(Number(raw.memory?.usedGb ?? 0), 0, totalGb);
    const cachedGb = clamp(Number(raw.memory?.cachedGb ?? 0), 0, Math.max(0, totalGb - usedGb));
    const freeGb = round2(Math.max(0, totalGb - usedGb - cachedGb));
    const rxMbps = Number(raw.network?.rxMbps ?? 0);
    const txMbps = Number(raw.network?.txMbps ?? 0);

    return {
      ...fallbackSnapshot,
      source: "live_agent",
      timestamp: raw.timestamp || new Date().toISOString(),
      cpu: {
        ...fallbackSnapshot.cpu,
        totalPct: round1(cpuPct),
        kernelPct: round1(kernelPct),
        userPct: round1(Math.max(0, cpuPct - kernelPct)),
        ghz: Number(raw.cpu?.ghz ?? fallbackSnapshot.cpu.ghz),
        threads: Number(raw.cpu?.threads ?? fallbackSnapshot.cpu.threads),
        handles: Number(raw.cpu?.handles ?? fallbackSnapshot.cpu.handles),
        contextSwitches: Number(raw.cpu?.contextSwitches ?? fallbackSnapshot.cpu.contextSwitches),
        cores: Array.isArray(raw.cpu?.cores) && raw.cpu.cores.length ? raw.cpu.cores : fallbackSnapshot.cpu.cores
      },
      memory: {
        ...fallbackSnapshot.memory,
        totalGb,
        usedGb: round2(usedGb),
        standbyGb: round2(cachedGb),
        modifiedGb: round2(Number(raw.memory?.modifiedGb ?? 0)),
        freeGb,
        usedPct: round1(totalGb > 0 ? (usedGb / totalGb) * 100 : 0),
        commitGb: round2(Number(raw.memory?.commitGb ?? usedGb))
      },
      disk: {
        ...fallbackSnapshot.disk,
        activePct: round1(Number(raw.disk?.activePct ?? 0)),
        readMb: round1(Number(raw.disk?.readMb ?? 0)),
        writeMb: round1(Number(raw.disk?.writeMb ?? 0)),
        latencyMs: round1(Number(raw.disk?.latencyMs ?? 0)),
        volumes: Array.isArray(raw.disk?.volumes) && raw.disk.volumes.length ? raw.disk.volumes : fallbackSnapshot.disk.volumes
      },
      network: {
        ...fallbackSnapshot.network,
        rxMbps: round1(rxMbps),
        txMbps: round1(txMbps),
        totalMbps: round1(rxMbps + txMbps),
        latencyMs: Math.round(Number(raw.network?.latencyMs ?? 0)),
        adapters: Array.isArray(raw.network?.adapters) && raw.network.adapters.length ? raw.network.adapters : fallbackSnapshot.network.adapters,
        sockets: Array.isArray(raw.network?.sockets) ? raw.network.sockets : fallbackSnapshot.network.sockets
      },
      systemSpecs: Array.isArray(raw.systemSpecs) && raw.systemSpecs.length ? raw.systemSpecs : fallbackSnapshot.systemSpecs,
      processes: Array.isArray(raw.processes)
        ? raw.processes.map((p) => ({
            pid: Number(p.pid || 0),
            name: String(p.name || "unknown.exe"),
            category: String(p.category || "Apps"),
            publisher: String(p.publisher || "Local Agent"),
            path: String(p.path || p.name || ""),
            status: String(p.status || "Running"),
            cpu: round1(Number(p.cpu || 0)),
            memoryMb: Math.round(Number(p.memoryMb || 0)),
            diskMb: round1(Number(p.diskMb || 0)),
            netMbps: round1(Number(p.netMbps || 0)),
            threads: Number(p.threads || 1),
            handles: Number(p.handles || 0),
            priority: String(p.priority || "Normal"),
            uptimeSec: Number(p.uptimeSec || 0),
            suspended: false
          }))
        : fallbackSnapshot.processes
    };
  }

  const AgentClient = {
    async probe() {
      if (window.location.protocol === "file:") {
        return {
          ok: false,
          reason: "Opened via file:// — local /api/metrics requires an HTTP server + Windows telemetry agent."
        };
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 1600) : null;
      try {
        const res = await fetch("/api/metrics", {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller ? controller.signal : undefined
        });
        if (!res.ok) {
          return {
            ok: false,
            reason: `GET /api/metrics returned HTTP ${res.status}. Real monitoring requires a local Windows agent.`
          };
        }
        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          return {
            ok: false,
            reason: "/api/metrics did not return JSON. Showing Simulated demo data."
          };
        }
        const data = await res.json();
        if (!data || typeof data.cpu !== "object") {
          return {
            ok: false,
            reason: "/api/metrics JSON payload missing expected cpu telemetry fields."
          };
        }
        return { ok: true, data };
      } catch (err) {
        const isTimeout = err && err.name === "AbortError";
        return {
          ok: false,
          reason: isTimeout
            ? "Timed out connecting to /api/metrics. Real monitoring requires a local Windows agent."
            : "Local Windows agent unavailable at /api/metrics. Real monitoring requires a local Windows agent."
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  };

  window.WinTelemetry.Simulator = Simulator;
  window.WinTelemetry.AgentClient = AgentClient;
  window.WinTelemetry.normalizeAgentPayload = normalizeAgentPayload;
})();
