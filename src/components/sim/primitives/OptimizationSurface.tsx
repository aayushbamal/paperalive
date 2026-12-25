"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { z } from "zod";
import { safeEvalNumber } from "@/lib/math/safe-eval";
import type { OptimizationSurfaceModelSchema } from "@/lib/schemas/simulation";

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

type OptimizationSurfaceModel = z.infer<typeof OptimizationSurfaceModelSchema>;

interface TrailPoint {
  x: number;
  y: number;
  loss: number;
  clipped?: boolean;
}

interface TrajectoryResult {
  points: TrailPoint[];
  diverged: boolean;
  stepsRun: number;
  finalLoss: number;
}

const GRID_W = 54;
const GRID_H = 40;
const CONTOUR_LEVELS = 11;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

// Calm paper-editorial topographic palette: soft teal valley -> warm paper -> light stone ridge
function lossColor(normT: number): [number, number, number] {
  const t = clamp(normT, 0, 1);
  if (t < 0.28) return lerpColor([153, 246, 228], [218, 245, 239], t / 0.28);
  if (t < 0.62) return lerpColor([218, 245, 239], [248, 247, 242], (t - 0.28) / 0.34);
  return lerpColor([248, 247, 242], [228, 222, 211], (t - 0.62) / 0.38);
}

function buildContourKey(model: OptimizationSurfaceModel, values: Record<string, number>): string {
  const tokens = new Set(model.lossExpr.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) ?? []);
  const relevant: Record<string, number> = {};
  for (const [k, v] of Object.entries(values)) {
    if (tokens.has(k) && Number.isFinite(v)) {
      relevant[k] = v;
    }
  }
  return JSON.stringify({
    e: model.lossExpr,
    bounds: [model.xMin, model.xMax, model.yMin, model.yMax],
    r: relevant,
  });
}

function renderContourField(
  lossExpr: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  scopeValues: Record<string, number>,
): { canvas: HTMLCanvasElement; valid: boolean } | null {
  if (typeof document === "undefined") return null;

  const field = new Float64Array(GRID_W * GRID_H);
  let minV = Infinity;
  let maxV = -Infinity;
  let validCount = 0;

  for (let iy = 0; iy < GRID_H; iy++) {
    const y = yMax - (iy / (GRID_H - 1)) * (yMax - yMin);
    for (let ix = 0; ix < GRID_W; ix++) {
      const x = xMin + (ix / (GRID_W - 1)) * (xMax - xMin);
      const val = safeEvalNumber(lossExpr, { ...scopeValues, x, y });
      const idx = iy * GRID_W + ix;
      if (val === null || !Number.isFinite(val)) {
        field[idx] = Number.NaN;
      } else {
        field[idx] = val;
        validCount += 1;
        if (val < minV) minV = val;
        if (val > maxV) maxV = val;
      }
    }
  }

  if (validCount === 0 || !Number.isFinite(minV)) {
    return null;
  }

  const span = Math.max(1e-6, maxV - minV);
  const scale = span * 0.08;
  const norm = new Float64Array(GRID_W * GRID_H);
  let maxLog = 0;
  for (let i = 0; i < field.length; i++) {
    const v = field[i];
    if (Number.isNaN(v)) {
      norm[i] = 1;
    } else {
      const lv = Math.log1p(Math.max(0, v - minV) / scale);
      norm[i] = lv;
      if (lv > maxLog) maxLog = lv;
    }
  }
  const invMaxLog = maxLog > 1e-9 ? 1 / maxLog : 0;
  for (let i = 0; i < norm.length; i++) {
    norm[i] = clamp(norm[i] * invMaxLog, 0, 1);
  }

  const outW = 324;
  const outH = 240;
  const off = document.createElement("canvas");
  off.width = outW;
  off.height = outH;
  const octx = off.getContext("2d");
  if (!octx) return null;

  const img = octx.createImageData(outW, outH);
  const data = img.data;

  // Bilinearly interpolated fill
  for (let py = 0; py < outH; py++) {
    const gy = (py / (outH - 1)) * (GRID_H - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(GRID_H - 1, y0 + 1);
    const fy = gy - y0;
    for (let px = 0; px < outW; px++) {
      const gx = (px / (outW - 1)) * (GRID_W - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(GRID_W - 1, x0 + 1);
      const fx = gx - x0;

      const v00 = norm[y0 * GRID_W + x0];
      const v10 = norm[y0 * GRID_W + x1];
      const v01 = norm[y1 * GRID_W + x0];
      const v11 = norm[y1 * GRID_W + x1];
      const t =
        (v00 * (1 - fx) + v10 * fx) * (1 - fy) +
        (v01 * (1 - fx) + v11 * fx) * fy;

      const [r, g, b] = lossColor(t);
      const pIdx = (py * outW + px) * 4;
      data[pIdx] = r;
      data[pIdx + 1] = g;
      data[pIdx + 2] = b;
      data[pIdx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);

  // Crisp marching-squares iso-contour lines
  const sx = outW / (GRID_W - 1);
  const sy = outH / (GRID_H - 1);

  const interp = (a: number, b: number, level: number) => {
    const d = b - a;
    if (Math.abs(d) < 1e-9) return 0.5;
    return clamp((level - a) / d, 0, 1);
  };

  for (let lv = 1; lv < CONTOUR_LEVELS; lv++) {
    const level = lv / CONTOUR_LEVELS;
    octx.beginPath();
    octx.strokeStyle =
      lv <= 4 ? "rgba(15, 118, 110, 0.24)" : "rgba(82, 82, 91, 0.14)";
    octx.lineWidth = lv === 1 || lv === 3 ? 1.1 : 0.8;

    for (let gy = 0; gy < GRID_H - 1; gy++) {
      for (let gx = 0; gx < GRID_W - 1; gx++) {
        const tl = norm[gy * GRID_W + gx];
        const tr = norm[gy * GRID_W + gx + 1];
        const br = norm[(gy + 1) * GRID_W + gx + 1];
        const bl = norm[(gy + 1) * GRID_W + gx];

        const pts: Array<[number, number]> = [];
        if ((tl < level) !== (tr < level)) {
          pts.push([(gx + interp(tl, tr, level)) * sx, gy * sy]);
        }
        if ((tr < level) !== (br < level)) {
          pts.push([(gx + 1) * sx, (gy + interp(tr, br, level)) * sy]);
        }
        if ((br < level) !== (bl < level)) {
          pts.push([(gx + interp(bl, br, level)) * sx, (gy + 1) * sy]);
        }
        if ((bl < level) !== (tl < level)) {
          pts.push([gx * sx, (gy + interp(tl, bl, level)) * sy]);
        }

        if (pts.length >= 2) {
          octx.moveTo(pts[0][0], pts[0][1]);
          octx.lineTo(pts[1][0], pts[1][1]);
          if (pts.length === 4) {
            octx.moveTo(pts[2][0], pts[2][1]);
            octx.lineTo(pts[3][0], pts[3][1]);
          }
        }
      }
    }
    octx.stroke();
  }

  return { canvas: off, valid: true };
}

function runGradientDescent(
  model: OptimizationSurfaceModel,
  values: Record<string, number>,
): TrajectoryResult {
  const lr = Math.max(0, Number.isFinite(values.learningRate ?? values.lr) ? (values.learningRate ?? values.lr ?? 0.15) : 0.15);
  const momentum = clamp(
    Number.isFinite(values.momentum) ? (values.momentum ?? 0) : 0,
    0,
    0.99,
  );
  const steps = clamp(Math.round(model.steps ?? 40), 5, 120);

  const xSpan = Math.max(1e-3, model.xMax - model.xMin);
  const ySpan = Math.max(1e-3, model.yMax - model.yMin);
  const eps = Math.max(1e-4, Math.min(xSpan, ySpan) * 1e-4);
  const marginX = xSpan * 0.7;
  const marginY = ySpan * 0.7;

  const evalLoss = (x: number, y: number) =>
    safeEvalNumber(model.lossExpr, { ...values, x, y });

  const startLoss = evalLoss(model.startX, model.startY);
  if (startLoss === null || !Number.isFinite(startLoss)) {
    return {
      points: [{ x: model.startX, y: model.startY, loss: Number.NaN }],
      diverged: true,
      stepsRun: 0,
      finalLoss: Number.NaN,
    };
  }

  const points: TrailPoint[] = [
    { x: model.startX, y: model.startY, loss: startLoss },
  ];
  let x = model.startX;
  let y = model.startY;
  let vx = 0;
  let vy = 0;
  let diverged = false;
  let lastLoss = startLoss;
  const divergeThreshold = Math.max(1e5, Math.abs(startLoss) * 500);

  for (let s = 0; s < steps; s++) {
    const fxP = evalLoss(x + eps, y);
    const fxM = evalLoss(x - eps, y);
    const fyP = evalLoss(x, y + eps);
    const fyM = evalLoss(x, y - eps);

    if (fxP === null || fxM === null || fyP === null || fyM === null) {
      diverged = true;
      break;
    }

    const gx = (fxP - fxM) / (2 * eps);
    const gy = (fyP - fyM) / (2 * eps);
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) {
      diverged = true;
      break;
    }

    vx = momentum * vx - lr * gx;
    vy = momentum * vy - lr * gy;
    const nx = x + vx;
    const ny = y + vy;

    if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
      diverged = true;
      break;
    }

    const outOfBounds =
      nx < model.xMin - marginX ||
      nx > model.xMax + marginX ||
      ny < model.yMin - marginY ||
      ny > model.yMax + marginY;

    const nextLoss = outOfBounds ? null : evalLoss(nx, ny);
    const blewUp =
      outOfBounds ||
      nextLoss === null ||
      !Number.isFinite(nextLoss) ||
      Math.abs(nextLoss) > divergeThreshold;

    if (blewUp) {
      const clampedX = clamp(nx, model.xMin - xSpan * 0.04, model.xMax + xSpan * 0.04);
      const clampedY = clamp(ny, model.yMin - ySpan * 0.04, model.yMax + ySpan * 0.04);
      if (nextLoss !== null && Number.isFinite(nextLoss)) {
        lastLoss = nextLoss;
      }
      points.push({ x: clampedX, y: clampedY, loss: lastLoss, clipped: true });
      diverged = true;
      break;
    }

    x = nx;
    y = ny;
    lastLoss = nextLoss;
    points.push({ x, y, loss: lastLoss });
  }

  return {
    points,
    diverged,
    stepsRun: Math.max(0, points.length - 1),
    finalLoss: lastLoss,
  };
}

function formatLoss(v: number): string {
  if (!Number.isFinite(v)) return "∞";
  const abs = Math.abs(v);
  if (abs >= 1000 || (abs > 0 && abs < 0.001)) return v.toExponential(2);
  return v.toFixed(abs >= 10 ? 2 : 3);
}

export function OptimizationSurface({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<OptimizationSurfaceModel>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 560, h: 320 });

  const lr = values.learningRate ?? values.lr ?? 0.15;
  const momentum = values.momentum ?? 0;

  const contourKey = useMemo(() => buildContourKey(model, values), [model, values]);
  const trajectory = useMemo(
    () => runGradientDescent(model, values),
    [model, values],
  );

  // Measure container cleanly for crisp DPR canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(220, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Playback state: auto-play once on mount; on slider edits snap cleanly to final trail for instant feedback
  const maxIdx = Math.max(0, trajectory.points.length - 1);
  const [progress, setProgress] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const mountedRef = useRef(false);
  const progressRef = useRef(0);
  const lastParamsKeyRef = useRef("");
  const hoverCoordRef = useRef<{ x: number; y: number; loss: number | null } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; loss: number | null } | null>(null);

  const trajKey = useMemo(
    () => JSON.stringify({ expr: model.lossExpr, lr, momentum, steps: model.steps, sx: model.startX, sy: model.startY, b: [model.xMin, model.xMax, model.yMin, model.yMax] }),
    [model.lossExpr, model.steps, model.startX, model.startY, model.xMin, model.xMax, model.yMin, model.yMax, lr, momentum],
  );

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      lastParamsKeyRef.current = trajKey;
      return;
    }
    if (trajKey !== lastParamsKeyRef.current) {
      lastParamsKeyRef.current = trajKey;
      // Show full updated trajectory immediately when user drags sliders
      const timer = window.setTimeout(() => {
        setIsPlaying(false);
        setProgress(maxIdx);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [trajKey, maxIdx]);

  // Smooth RAF animation when playing
  useEffect(() => {
    if (!isPlaying || maxIdx <= 0) return;
    let rafId = 0;
    let lastTs = 0;
    const stepsPerSec = clamp(maxIdx / 3.8, 6, 18);

    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const next = progressRef.current + dt * stepsPerSec;
      if (next >= maxIdx) {
        progressRef.current = maxIdx;
        setProgress(maxIdx);
        setIsPlaying(false);
        return;
      }
      progressRef.current = next;
      setProgress(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, maxIdx]);

  // Metrics emission (safe ref guard to prevent parent loop)
  const displayedIdx = clamp(Math.floor(progress), 0, maxIdx);
  const currentPt = trajectory.points[displayedIdx] ?? trajectory.points[0];
  const showingDiverged = trajectory.diverged && displayedIdx >= maxIdx;

  const cbRef = useRef(onMetricChange);
  useEffect(() => {
    cbRef.current = onMetricChange;
  }, [onMetricChange]);
  const lastMetricRef = useRef("");

  useEffect(() => {
    const safeLoss = Number.isFinite(currentPt?.loss ?? Number.NaN)
      ? Number((currentPt.loss).toFixed(4))
      : 0;
    const payload = {
      loss: safeLoss,
      stepsRun: trajectory.stepsRun,
      diverged: (trajectory.diverged ? 1 : 0) as 0 | 1,
    };
    const key = JSON.stringify(payload);
    if (key === lastMetricRef.current) return;
    lastMetricRef.current = key;
    cbRef.current?.(payload);
  }, [currentPt?.loss, trajectory.stepsRun, trajectory.diverged]);

  // Build or reuse cached offscreen contour canvas
  useEffect(() => {
    if (offscreenRef.current?.key === contourKey) return;
    const rendered = renderContourField(
      model.lossExpr,
      model.xMin,
      model.xMax,
      model.yMin,
      model.yMax,
      values,
    );
    if (rendered) {
      offscreenRef.current = { key: contourKey, canvas: rendered.canvas };
    } else {
      offscreenRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contourKey, model.lossExpr, model.xMin, model.xMax, model.yMin, model.yMax]);

  // Plot padding shared between draw & hover readout
  const pad = useMemo(() => ({ top: 14, right: 18, bottom: 32, left: 44 }), []);

  // Main Canvas draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear with clean surface
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size.w, size.h);

    const plotW = Math.max(80, size.w - pad.left - pad.right);
    const plotH = Math.max(80, size.h - pad.top - pad.bottom);

    const toPxX = (x: number) =>
      pad.left + ((x - model.xMin) / Math.max(1e-6, model.xMax - model.xMin)) * plotW;
    const toPxY = (y: number) =>
      pad.top + (1 - (y - model.yMin) / Math.max(1e-6, model.yMax - model.yMin)) * plotH;

    // Contour backdrop
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    if (offscreenRef.current?.key === contourKey) {
      ctx.drawImage(offscreenRef.current.canvas, pad.left, pad.top, plotW, plotH);
    } else {
      ctx.fillStyle = "#FAF9F6";
      ctx.fillRect(pad.left, pad.top, plotW, plotH);
    }

    // Subtle optimum crosshair
    const ox = toPxX(model.optimumX);
    const oy = toPxY(model.optimumY);
    ctx.strokeStyle = "rgba(15, 118, 110, 0.55)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ox - 12, oy);
    ctx.lineTo(ox + 12, oy);
    ctx.moveTo(ox, oy - 12);
    ctx.lineTo(ox, oy + 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ox, oy, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0F766E";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle faint full path guide while animating
    const pts = trajectory.points;
    if (pts.length > 1 && progress < maxIdx) {
      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = trajectory.diverged
        ? "rgba(220, 38, 38, 0.25)"
        : "rgba(15, 118, 110, 0.22)";
      ctx.lineWidth = 1.4;
      pts.forEach((p, idx) => {
        const px = toPxX(p.x);
        const py = toPxY(p.y);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active trail segments with white halo for crisp readability
    if (pts.length > 0) {
      const whole = clamp(Math.floor(progress), 0, maxIdx);
      const frac = clamp(progress - whole, 0, 1);

      const drawTrail = (color: string, width: number) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.moveTo(toPxX(pts[0].x), toPxY(pts[0].y));
        for (let i = 1; i <= whole; i++) {
          ctx.lineTo(toPxX(pts[i].x), toPxY(pts[i].y));
        }
        if (whole < maxIdx && frac > 0) {
          const a = pts[whole];
          const b = pts[whole + 1];
          ctx.lineTo(
            toPxX(a.x + (b.x - a.x) * frac),
            toPxY(a.y + (b.y - a.y) * frac),
          );
        }
        ctx.stroke();
      };

      drawTrail("rgba(255,255,255,0.75)", 4.2);
      drawTrail(trajectory.diverged && whole >= maxIdx - 1 ? "#DC2626" : "#0F766E", 2.2);

      // Step dots
      for (let i = 1; i <= whole; i++) {
        ctx.beginPath();
        ctx.arc(toPxX(pts[i].x), toPxY(pts[i].y), 2.1, 0, Math.PI * 2);
        ctx.fillStyle = pts[i].clipped ? "#DC2626" : "#0F766E";
        ctx.fill();
      }

      // Start anchor marker
      const sx = toPxX(pts[0].x);
      const sy = toPxY(pts[0].y);
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#52525B";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Animated current ball
      let bx = pts[whole].x;
      let by = pts[whole].y;
      if (whole < maxIdx && frac > 0) {
        bx += (pts[whole + 1].x - bx) * frac;
        by += (pts[whole + 1].y - by) * frac;
      }
      const bpx = toPxX(bx);
      const bpy = toPxY(by);
      const ballColor = showingDiverged ? "#DC2626" : "#D97706";

      ctx.beginPath();
      ctx.arc(bpx, bpy, 10, 0, Math.PI * 2);
      ctx.fillStyle = showingDiverged
        ? "rgba(220, 38, 38, 0.16)"
        : "rgba(217, 119, 6, 0.18)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bpx, bpy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = ballColor;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Hover crosshair
    if (hoverCoordRef.current) {
      const hx = toPxX(hoverCoordRef.current.x);
      const hy = toPxY(hoverCoordRef.current.y);
      ctx.strokeStyle = "rgba(24, 24, 27, 0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.moveTo(pad.left, hy);
      ctx.lineTo(pad.left + plotW, hy);
      ctx.stroke();
    }

    ctx.restore();

    // Crisp hairline plot frame
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left + 0.5, pad.top + 0.5, plotW - 1, plotH - 1);

    // Axis ticks & labels
    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const xTicks = 4;
    for (let i = 0; i <= xTicks; i++) {
      const xv = model.xMin + (i / xTicks) * (model.xMax - model.xMin);
      const px = toPxX(xv);
      ctx.fillText(xv.toFixed(1), px, pad.top + plotH + 5);
    }

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const yv = model.yMin + (i / yTicks) * (model.yMax - model.yMin);
      const py = toPxY(yv);
      ctx.fillText(yv.toFixed(1), pad.left - 6, py);
    }

    // Axis titles
    ctx.fillStyle = "#52525B";
    ctx.font = "500 10.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(model.xLabel, pad.left + plotW / 2, size.h - 2);

    ctx.save();
    ctx.translate(12, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(model.yLabel, 0, 0);
    ctx.restore();
  }, [
    size,
    contourKey,
    model,
    trajectory,
    progress,
    maxIdx,
    pad,
    showingDiverged,
    hoverInfo,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const plotW = Math.max(80, size.w - pad.left - pad.right);
    const plotH = Math.max(80, size.h - pad.top - pad.bottom);
    if (
      px < pad.left ||
      px > pad.left + plotW ||
      py < pad.top ||
      py > pad.top + plotH
    ) {
      hoverCoordRef.current = null;
      setHoverInfo(null);
      return;
    }
    const x = model.xMin + ((px - pad.left) / plotW) * (model.xMax - model.xMin);
    const y = model.yMax - ((py - pad.top) / plotH) * (model.yMax - model.yMin);
    const loss = safeEvalNumber(model.lossExpr, { ...values, x, y });
    const info = { x, y, loss };
    hoverCoordRef.current = info;
    setHoverInfo(info);
  };

  const handlePlayToggle = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (progress >= maxIdx - 0.05) {
        progressRef.current = 0;
        setProgress(0);
      }
      setIsPlaying(true);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    progressRef.current = 0;
    setProgress(0);
  };

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            Loss Landscape
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
          {trajectory.diverged && (
            <span className="inline-flex items-center rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-medium text-[#DC2626]">
              Diverged — step overshot the valley
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            loss{" "}
            <strong
              className={`font-mono-num font-medium ${
                trajectory.diverged ? "text-[#DC2626]" : "text-[#0F766E]"
              }`}
            >
              {formatLoss(currentPt?.loss ?? Number.NaN)}
            </strong>
          </span>
          <span>
            step{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {displayedIdx}/{trajectory.stepsRun}
            </strong>
          </span>
        </div>
      </div>

      {/* Canvas Stage */}
      <div
        ref={containerRef}
        className="relative min-h-[220px] w-full flex-1 overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#FAF9F6]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full cursor-crosshair"
          style={{ width: size.w, height: size.h }}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            hoverCoordRef.current = null;
            setHoverInfo(null);
          }}
        />
        {hoverInfo && (
          <div className="font-mono-num pointer-events-none absolute right-2.5 top-2.5 rounded-md border border-[#E4E4E7] bg-white/95 px-2 py-1 text-[10px] text-[#52525B]">
            ({hoverInfo.x.toFixed(2)}, {hoverInfo.y.toFixed(2)}) · L=
            {hoverInfo.loss === null ? "—" : formatLoss(hoverInfo.loss)}
          </div>
        )}
      </div>

      {/* Controls & legend footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePlayToggle}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] px-3 text-xs font-medium text-[#18181B] transition hover:border-[#0F766E] hover:text-[#0F766E]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                {progress >= maxIdx - 0.05 ? "Replay" : "Play"}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset optimization trail"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#0F766E] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#52525B]">
          <span className="font-mono-num">
            lr {lr.toFixed(2)} · β {momentum.toFixed(2)}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full border border-[#52525B] bg-white" />
            start
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full border border-[#0F766E] bg-[#CCFBF1]" />
            optimum
          </span>
        </div>
      </div>
    </div>
  );
}

export default OptimizationSurface;
