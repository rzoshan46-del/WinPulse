(function () {
  "use strict";

  window.WinTelemetry = window.WinTelemetry || {};

  function setupCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height };
  }

  function niceCeil(value) {
    if (value <= 10) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(value)));
    const frac = value / exp;
    let nice;
    if (frac <= 1.2) nice = 1.2;
    else if (frac <= 1.6) nice = 1.6;
    else if (frac <= 2) nice = 2;
    else if (frac <= 2.4) nice = 2.4;
    else if (frac <= 3.2) nice = 3.2;
    else if (frac <= 4) nice = 4;
    else if (frac <= 6) nice = 6;
    else if (frac <= 8) nice = 8;
    else nice = 10;
    return Math.ceil(nice * exp);
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  class SparklineChart {
    constructor(canvas, color) {
      this.canvas = canvas;
      this.color = color;
      this.values = [];
      this.maxValue = 100;
    }

    draw(values, maxValue) {
      this.values = values || this.values;
      if (typeof maxValue === "number") this.maxValue = maxValue;
      const surface = setupCanvas(this.canvas);
      if (!surface || this.values.length < 2) return;

      const { ctx, width, height } = surface;
      ctx.clearRect(0, 0, width, height);

      const padY = 5;
      const usableH = height - padY * 2;
      const max = Math.max(this.maxValue, 1);
      const count = this.values.length;

      ctx.beginPath();
      this.values.forEach((v, i) => {
        const x = (i / Math.max(1, count - 1)) * width;
        const norm = Math.min(1, Math.max(0, v / max));
        const y = height - padY - norm * usableH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      ctx.strokeStyle = this.color;
      ctx.lineWidth = 1.75;
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, hexToRgba(this.color, 0.28));
      grad.addColorStop(1, hexToRgba(this.color, 0.02));
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  class TimeSeriesChart {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.options = Object.assign(
        {
          min: 0,
          max: 100,
          autoScale: false,
          unit: "%",
          series: []
        },
        options
      );
      this.data = [];
      this.hoverIndex = -1;
      this.sourceLabel = "Simulated demo data";

      if (this.canvas) {
        this.canvas.addEventListener("mousemove", (e) => this.handlePointerMove(e.clientX));
        this.canvas.addEventListener("mouseleave", () => {
          this.hoverIndex = -1;
          this.render();
        });
        this.canvas.addEventListener("touchstart", (e) => {
          if (e.touches && e.touches[0]) this.handlePointerMove(e.touches[0].clientX);
        }, { passive: true });
        this.canvas.addEventListener("touchmove", (e) => {
          if (e.touches && e.touches[0]) this.handlePointerMove(e.touches[0].clientX);
        }, { passive: true });
        this.canvas.addEventListener("touchend", () => {
          this.hoverIndex = -1;
          this.render();
        });
        if (typeof ResizeObserver !== "undefined") {
          this._ro = new ResizeObserver(() => this.render());
          this._ro.observe(this.canvas);
        }
      }
    }

    handlePointerMove(clientX) {
      if (!this.data.length) return;
      const rect = this.canvas.getBoundingClientRect();
      const padLeft = 44;
      const padRight = 14;
      const plotW = Math.max(1, rect.width - padLeft - padRight);
      const relX = clientX - rect.left - padLeft;
      if (relX < 0 || relX > plotW) {
        this.hoverIndex = -1;
      } else {
        const ratio = relX / plotW;
        this.hoverIndex = Math.round(ratio * (this.data.length - 1));
      }
      this.render();
    }

    update(history, sourceLabel) {
      this.data = history || [];
      if (sourceLabel) this.sourceLabel = sourceLabel;
      this.render();
    }

    render() {
      const surface = setupCanvas(this.canvas);
      if (!surface) return;

      const { ctx, width, height } = surface;
      ctx.clearRect(0, 0, width, height);

      const pad = { top: 18, right: 14, bottom: 26, left: 44 };
      const plotW = Math.max(20, width - pad.left - pad.right);
      const plotH = Math.max(20, height - pad.top - pad.bottom);

      let yMax = this.options.max;
      if (this.options.autoScale && this.data.length) {
        let peak = 10;
        this.data.forEach((pt) => {
          this.options.series.forEach((s) => {
            const val = Number(pt[s.key] || 0);
            if (val > peak) peak = val;
          });
        });
        yMax = niceCeil(peak * 1.15);
      }
      const yMin = this.options.min;
      const span = Math.max(1, yMax - yMin);

      // Grid lines & Y-axis ticks
      const ticks = 4;
      ctx.font = '11px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      for (let i = 0; i <= ticks; i++) {
        const frac = i / ticks;
        const y = pad.top + plotH - frac * plotH;
        const val = Math.round(yMin + frac * span);

        ctx.beginPath();
        ctx.strokeStyle = i === 0 ? "#2d3b4f" : "#1b2432";
        ctx.lineWidth = 1;
        ctx.moveTo(pad.left, Math.round(y) + 0.5);
        ctx.lineTo(pad.left + plotW, Math.round(y) + 0.5);
        ctx.stroke();

        ctx.fillStyle = "#7d90a9";
        ctx.fillText(`${val}`, pad.left - 8, y);
      }

      // Vertical reference lines
      for (let g = 1; g < 6; g++) {
        const gx = pad.left + (g / 6) * plotW;
        ctx.beginPath();
        ctx.strokeStyle = "#161f2c";
        ctx.moveTo(Math.round(gx) + 0.5, pad.top);
        ctx.lineTo(Math.round(gx) + 0.5, pad.top + plotH);
        ctx.stroke();
      }

      if (this.data.length < 2) return;

      const count = this.data.length;
      const getX = (idx) => pad.left + (idx / Math.max(1, count - 1)) * plotW;
      const getY = (val) => {
        const norm = Math.min(1, Math.max(0, (val - yMin) / span));
        return pad.top + plotH - norm * plotH;
      };

      // Draw each series
      this.options.series.forEach((s) => {
        ctx.beginPath();
        this.data.forEach((pt, idx) => {
          const x = getX(idx);
          const y = getY(Number(pt[s.key] || 0));
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.stroke();

        // Subtle area fill
        ctx.lineTo(getX(count - 1), pad.top + plotH);
        ctx.lineTo(getX(0), pad.top + plotH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
        grad.addColorStop(0, hexToRgba(s.color, 0.16));
        grad.addColorStop(1, hexToRgba(s.color, 0.01));
        ctx.fillStyle = grad;
        ctx.fill();
      });

      // X-axis timestamps (oldest, mid, latest)
      ctx.fillStyle = "#7d90a9";
      ctx.textBaseline = "top";
      const firstLabel = this.data[0].label || "";
      const midLabel = this.data[Math.floor((count - 1) / 2)].label || "";
      const lastLabel = this.data[count - 1].label || "";

      ctx.textAlign = "left";
      ctx.fillText(firstLabel, pad.left, pad.top + plotH + 7);
      ctx.textAlign = "center";
      ctx.fillText(midLabel, pad.left + plotW / 2, pad.top + plotH + 7);
      ctx.textAlign = "right";
      ctx.fillText(lastLabel, pad.left + plotW, pad.top + plotH + 7);

      // Subtle watermark inside chart canvas for unmistakable transparency
      ctx.save();
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(159, 176, 199, 0.48)";
      ctx.fillText(this.sourceLabel, pad.left + plotW - 4, pad.top + 3);
      ctx.restore();

      // Interactive hover crosshair & tooltip
      if (this.hoverIndex >= 0 && this.hoverIndex < count) {
        const pt = this.data[this.hoverIndex];
        const hx = getX(this.hoverIndex);

        ctx.beginPath();
        ctx.strokeStyle = "rgba(238, 243, 249, 0.35)";
        ctx.setLineDash([4, 3]);
        ctx.moveTo(hx, pad.top);
        ctx.lineTo(hx, pad.top + plotH);
        ctx.stroke();
        ctx.setLineDash([]);

        this.options.series.forEach((s) => {
          const hy = getY(Number(pt[s.key] || 0));
          ctx.beginPath();
          ctx.arc(hx, hy, 4, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.fill();
          ctx.strokeStyle = "#0b0f14";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });

        // Tooltip box
        const lines = [pt.label || ""];
        this.options.series.forEach((s) => {
          const val = Number(pt[s.key] || 0).toFixed(1);
          lines.push(`${s.label}: ${val}${s.unit || this.options.unit}`);
        });

        ctx.font = '11px "Cascadia Mono", Consolas, monospace';
        const maxTextW = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const boxW = maxTextW + 18;
        const boxH = lines.length * 16 + 10;
        let boxX = hx + 10;
        if (boxX + boxW > pad.left + plotW) boxX = hx - boxW - 10;
        const boxY = pad.top + 8;

        ctx.fillStyle = "rgba(18, 24, 33, 0.94)";
        ctx.strokeStyle = "#34445c";
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 6);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        lines.forEach((line, idx) => {
          ctx.fillStyle = idx === 0 ? "#9fb0c7" : "#eef3f9";
          ctx.fillText(line, boxX + 9, boxY + 6 + idx * 16);
        });
      }
    }
  }

  window.WinTelemetry.SparklineChart = SparklineChart;
  window.WinTelemetry.TimeSeriesChart = TimeSeriesChart;
})();
