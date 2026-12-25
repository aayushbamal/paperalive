"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { z } from "zod";
import {
  simulateDampedOscillator,
  simulateDiffusion1D,
  simulateProjectile,
} from "@/lib/engines/physics";
import type { ParticleCanvasModelSchema } from "@/lib/schemas/simulation";

export interface PrimitiveComponentProps<M> {
  model: M;
  values: Record<string, number>;
  onMetricChange?: (metrics: Record<string, number>) => void;
}

type ParticleCanvasModel = z.infer<typeof ParticleCanvasModelSchema>;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function useContainerSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 560, h: 320 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(220, Math.floor(rect.width));
      const h = Math.max(210, Math.floor(rect.height));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

function useEmitMetrics(
  onMetricChange: ((metrics: Record<string, number>) => void) | undefined,
  metrics: Record<string, number>,
) {
  const cbRef = useRef(onMetricChange);
  useEffect(() => {
    cbRef.current = onMetricChange;
  }, [onMetricChange]);
  const key = useMemo(() => JSON.stringify(metrics), [metrics]);
  const lastRef = useRef("");
  useEffect(() => {
    if (key === lastRef.current) return;
    lastRef.current = key;
    cbRef.current?.(JSON.parse(key) as Record<string, number>);
  }, [key]);
}

function mixHex(a: [number, number, number], b: [number, number, number], t: number): string {
  const k = clamp(t, 0, 1);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)}, ${Math.round(
    a[1] + (b[1] - a[1]) * k,
  )}, ${Math.round(a[2] + (b[2] - a[2]) * k)})`;
}

function DampedOscillatorView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<ParticleCanvasModel>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = useContainerSize(containerRef);

  const mass = values.mass ?? 1;
  const stiffness = values.stiffness ?? 9;
  const damping = values.damping ?? 0.8;
  const x0 = values.x0 ?? 1.2;
  const duration = clamp(model.duration ?? 10, 1, 40);

  const sim = useMemo(
    () =>
      simulateDampedOscillator({
        mass,
        stiffness,
        damping,
        x0,
        v0: 0,
        duration,
        steps: 320,
      }),
    [mass, stiffness, damping, x0, duration],
  );

  const regimeCode =
    sim.regime === "underdamped" ? 0 : sim.regime === "critical" ? 1 : 2;
  const regimeLabel =
    sim.regime === "underdamped"
      ? "Underdamped"
      : sim.regime === "critical"
        ? "Critical"
        : "Overdamped";

  useEmitMetrics(onMetricChange, {
    zeta: Number(sim.zeta.toFixed(4)),
    omega0: Number(sim.omega0.toFixed(4)),
    regimeCode,
  });

  const [simTime, setSimTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const timeRef = useRef(0);

  useEffect(() => {
    timeRef.current = simTime;
  }, [simTime]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = 0;
    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const next = timeRef.current + dt;
      if (next >= duration) {
        timeRef.current = duration;
        setSimTime(duration);
        setIsPlaying(false);
        return;
      }
      timeRef.current = next;
      setSimTime(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, duration]);

  // Sample x(t) smoothly via linear interpolation
  const currentSample = useMemo(() => {
    const pts = sim.points;
    if (pts.length === 0) return { t: 0, x: 0, v: 0 };
    const frac = clamp(simTime / duration, 0, 1) * (pts.length - 1);
    const i0 = Math.floor(frac);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const f = frac - i0;
    const a = pts[i0];
    const b = pts[i1];
    return {
      t: a.t + (b.t - a.t) * f,
      x: a.x + (b.x - a.x) * f,
      v: a.v + (b.v - a.v) * f,
    };
  }, [sim.points, simTime, duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size.w, size.h);

    const splitY = Math.round(size.h * 0.44);

    // ----- Top pane: Spring-Mass-Damper apparatus -----
    const wallX = 44;
    const midY = Math.round(splitY * 0.52);
    const maxAmp = Math.max(1.2, Math.abs(x0) * 1.25, ...sim.points.map((p) => Math.abs(p.x)));
    const eqX = wallX + (size.w - wallX - 48) * 0.52;
    const pxPerUnit = Math.min((size.w - wallX - 110) * 0.36, 92) / maxAmp;
    const bobW = clamp(32 + Math.pow(Math.max(0.2, mass), 0.35) * 14, 34, 58);
    const bobH = bobW * 0.78;
    const bobCenterX = eqX + currentSample.x * pxPerUnit;
    const bobLeftX = bobCenterX - bobW / 2;

    // Subtle paper stage background for apparatus
    ctx.fillStyle = "#FAF9F6";
    ctx.fillRect(0, 0, size.w, splitY);

    // Equilibrium hairline
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(eqX, 16);
    ctx.lineTo(eqX, splitY - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText("x=0", eqX, splitY - 8);

    // Fixed wall with subtle diagonal blueprint hatching
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = 1.2;
    for (let hy = 18; hy < splitY - 16; hy += 9) {
      ctx.beginPath();
      ctx.moveTo(wallX - 10, hy + 7);
      ctx.lineTo(wallX, hy - 1);
      ctx.stroke();
    }
    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wallX, 16);
    ctx.lineTo(wallX, splitY - 18);
    ctx.stroke();

    // Spring coil running along top half when damper is visible
    const springY = damping > 0.01 ? midY - 10 : midY;
    const lead = 16;
    const coilStart = wallX + lead;
    const coilEnd = Math.max(coilStart + 18, bobLeftX - lead);
    const coils = 9;
    const coilAmp = 9;

    ctx.strokeStyle = "#3F3F46";
    ctx.lineWidth = clamp(1.3 + (stiffness / 30) * 1.1, 1.3, 2.3);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(wallX, springY);
    ctx.lineTo(coilStart, springY);
    const segments = coils * 2;
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const sx = coilStart + t * (coilEnd - coilStart);
      const sy = springY + (i % 2 === 1 ? -coilAmp : coilAmp);
      ctx.lineTo(sx, sy);
    }
    ctx.lineTo(coilEnd, springY);
    ctx.lineTo(bobLeftX, springY);
    ctx.stroke();

    // Minimal dashpot damper below spring when damping > 0
    if (damping > 0.01) {
      const dy = midY + 14;
      const cylLeft = wallX + (eqX - wallX) * 0.25;
      const cylW = Math.max(24, (eqX - wallX) * 0.34);
      const pistonX = clamp(bobLeftX - 28, cylLeft + 6, cylLeft + cylW + 22);

      ctx.strokeStyle = "#A1A1AA";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      // Left rod to cylinder housing
      ctx.moveTo(wallX, dy);
      ctx.lineTo(cylLeft, dy);
      // U-shaped cylinder housing
      ctx.moveTo(cylLeft + cylW, dy - 7);
      ctx.lineTo(cylLeft, dy - 7);
      ctx.lineTo(cylLeft, dy + 7);
      ctx.lineTo(cylLeft + cylW, dy + 7);
      // Right rod + piston head
      ctx.moveTo(bobLeftX, dy);
      ctx.lineTo(pistonX, dy);
      ctx.moveTo(pistonX, dy - 4.5);
      ctx.lineTo(pistonX, dy + 4.5);
      ctx.stroke();
    }

    // Displacement indicator arrow above bob
    if (Math.abs(currentSample.x) > 0.03) {
      const arrowY = midY - bobH / 2 - 12;
      ctx.strokeStyle = "#D97706";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(eqX, arrowY);
      ctx.lineTo(bobCenterX, arrowY);
      ctx.stroke();
      const dir = currentSample.x >= 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(bobCenterX - dir * 5, arrowY - 3.5);
      ctx.lineTo(bobCenterX, arrowY);
      ctx.lineTo(bobCenterX - dir * 5, arrowY + 3.5);
      ctx.stroke();
    }

    // Mass bob block
    const bobTop = midY - bobH / 2;
    ctx.beginPath();
    ctx.roundRect(bobLeftX, bobTop, bobW, bobH, 8);
    ctx.fillStyle = "#0F766E";
    ctx.fill();
    ctx.strokeStyle = "#115E59";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${mass.toFixed(1)}kg`, bobCenterX, midY);

    // Hairline divider
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, splitY + 0.5);
    ctx.lineTo(size.w, splitY + 0.5);
    ctx.stroke();

    // ----- Bottom pane: Live x(t) displacement trace -----
    const padL = 44;
    const padR = 20;
    const padT = splitY + 18;
    const padB = 28;
    const plotW = Math.max(80, size.w - padL - padR);
    const plotH = Math.max(60, size.h - padT - padB);
    const toX = (t: number) => padL + (t / duration) * plotW;
    const toY = (x: number) => padT + (0.5 - x / (2 * maxAmp)) * plotH;

    // Horizontal grid hairlines
    ctx.strokeStyle = "#F4F4F5";
    ctx.lineWidth = 1;
    for (const frac of [-0.5, 0.5]) {
      const y = toY(frac * maxAmp * 1.6);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    // Zero line
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#CBD5E1";
    ctx.beginPath();
    ctx.moveTo(padL, toY(0));
    ctx.lineTo(padL + plotW, toY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    // Underdamped exponential envelope guide
    if (sim.regime === "underdamped" && sim.zeta > 0.01 && Math.abs(x0) > 0.05) {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(217, 119, 6, 0.42)";
      ctx.lineWidth = 1.1;
      for (const sgn of [1, -1]) {
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const t = (i / 80) * duration;
          const env = sgn * Math.abs(x0) * Math.exp(-sim.zeta * sim.omega0 * t);
          const px = toX(t);
          const py = toY(clamp(env, -maxAmp, maxAmp));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Faint full waveform preview
    ctx.beginPath();
    ctx.strokeStyle = "rgba(15, 118, 110, 0.18)";
    ctx.lineWidth = 1.5;
    sim.points.forEach((p, idx) => {
      const px = toX(p.t);
      const py = toY(p.x);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Active traced waveform up to simTime
    ctx.beginPath();
    ctx.strokeStyle = "#0F766E";
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    let moved = false;
    for (const p of sim.points) {
      if (p.t > simTime) break;
      const px = toX(p.t);
      const py = toY(p.x);
      if (!moved) {
        ctx.moveTo(px, py);
        moved = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    const dotX = toX(currentSample.t);
    const dotY = toY(currentSample.x);
    if (moved) ctx.lineTo(dotX, dotY);
    else ctx.moveTo(dotX, dotY);
    ctx.stroke();

    // Playhead vertical hairline
    ctx.strokeStyle = "rgba(217, 119, 6, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dotX, padT);
    ctx.lineTo(dotX, padT + plotH);
    ctx.stroke();

    // Active marker dot
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#D97706";
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Axes frame + ticks
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`+${maxAmp.toFixed(1)}`, padL - 6, toY(maxAmp * 0.92));
    ctx.fillText("0.0", padL - 6, toY(0));
    ctx.fillText(`−${maxAmp.toFixed(1)}`, padL - 6, toY(-maxAmp * 0.92));

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i <= 4; i++) {
      const tVal = (i / 4) * duration;
      ctx.fillText(`${tVal.toFixed(1)}s`, toX(tVal), padT + plotH + 6);
    }

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#52525B";
    ctx.font = "500 10px system-ui, -apple-system, sans-serif";
    ctx.fillText("x(t)", padL + 6, padT - 12);
  }, [size, sim, currentSample, simTime, duration, mass, stiffness, damping, x0]);

  const badgeClasses =
    sim.regime === "underdamped"
      ? "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
      : sim.regime === "critical"
        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
        : "border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B]";

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            Damped Oscillator
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeClasses}`}
          >
            {regimeLabel}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            ζ{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {sim.zeta.toFixed(2)}
            </strong>
          </span>
          <span>
            ω₀{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {sim.omega0.toFixed(2)}
            </strong>
          </span>
          <span>
            x{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {currentSample.x.toFixed(2)}
            </strong>
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative min-h-[240px] w-full flex-1 overflow-hidden rounded-lg border border-[#E4E4E7] bg-white"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ width: size.w, height: size.h }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                if (simTime >= duration - 0.05) {
                  timeRef.current = 0;
                  setSimTime(0);
                }
                setIsPlaying(true);
              }
            }}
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
                {simTime >= duration - 0.05 ? "Replay" : "Play"}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              timeRef.current = 0;
              setSimTime(0);
            }}
            aria-label="Reset oscillator"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#0F766E] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span className="font-mono-num">t = {currentSample.t.toFixed(2)}s</span>
          {sim.regime === "underdamped" && sim.zeta > 0.01 && (
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-3 border-t border-dashed border-[#D97706]" />
              envelope
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ProjectileView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<ParticleCanvasModel>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = useContainerSize(containerRef);

  const speed = values.speed ?? 22;
  const angleDeg = values.angle ?? values.angleDeg ?? 45;
  const gravity = values.gravity ?? 9.81;
  const drag = values.drag ?? 0.05;

  const sim = useMemo(
    () => simulateProjectile({ speed, angleDeg, gravity, drag }),
    [speed, angleDeg, gravity, drag],
  );

  const compareLabel = drag > 0.005 ? "no drag" : "45° ideal";
  const compSim = useMemo(
    () =>
      drag > 0.005
        ? simulateProjectile({ speed, angleDeg, gravity, drag: 0 })
        : simulateProjectile({ speed, angleDeg: 45, gravity, drag: 0 }),
    [speed, angleDeg, gravity, drag],
  );

  useEmitMetrics(onMetricChange, {
    range: Number(sim.range.toFixed(3)),
    maxHeight: Number(sim.maxHeight.toFixed(3)),
  });

  const [simTime, setSimTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const timeRef = useRef(0);
  const flight = Math.max(0.2, sim.flightTime);

  useEffect(() => {
    timeRef.current = simTime;
  }, [simTime]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = 0;
    const speedFactor = clamp(flight / 2.6, 0.7, 2.2);
    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const next = timeRef.current + dt * speedFactor;
      if (next >= flight) {
        timeRef.current = flight;
        setSimTime(flight);
        setIsPlaying(false);
        return;
      }
      timeRef.current = next;
      setSimTime(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, flight]);

  const clampedTime = clamp(simTime, 0, flight);
  const activePt = useMemo(() => {
    const pts = sim.points;
    if (pts.length === 0) return { t: 0, x: 0, y: 0 };
    if (clampedTime >= flight) return pts[pts.length - 1];
    let idx = 0;
    while (idx < pts.length - 2 && pts[idx + 1].t < clampedTime) idx++;
    const a = pts[idx];
    const b = pts[idx + 1] ?? a;
    const f = b.t > a.t ? clamp((clampedTime - a.t) / (b.t - a.t), 0, 1) : 0;
    return {
      t: a.t + (b.t - a.t) * f,
      x: a.x + (b.x - a.x) * f,
      y: Math.max(0, a.y + (b.y - a.y) * f),
    };
  }, [sim.points, clampedTime, flight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#FAF9F6";
    ctx.fillRect(0, 0, size.w, size.h);

    const padL = 48;
    const padR = 26;
    const padT = 26;
    const padB = 34;
    const plotW = Math.max(100, size.w - padL - padR);
    const plotH = Math.max(100, size.h - padT - padB);

    const maxX = Math.max(10, sim.range, compSim.range) * 1.1;
    const maxY = Math.max(6, sim.maxHeight, compSim.maxHeight) * 1.24;
    const toX = (x: number) => padL + (x / maxX) * plotW;
    const toY = (y: number) => padT + plotH - (y / maxY) * plotH;

    // Subtle horizontal gridlines
    ctx.strokeStyle = "#ECECE8";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const yVal = (i / 4) * maxY;
      const py = toY(yVal);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
    }

    // Ground hatching
    const groundY = toY(0);
    ctx.strokeStyle = "#E4E4E7";
    ctx.lineWidth = 1;
    for (let gx = padL; gx < padL + plotW; gx += 10) {
      ctx.beginPath();
      ctx.moveTo(gx, groundY);
      ctx.lineTo(gx - 6, groundY + 7);
      ctx.stroke();
    }
    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, groundY);
    ctx.lineTo(padL + plotW, groundY);
    ctx.stroke();

    // Dashed comparison arc (no drag or 45° ideal)
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(217, 119, 6, 0.65)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    compSim.points.forEach((p, idx) => {
      const px = toX(p.x);
      const py = toY(p.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    // Faint preview arc of active trajectory
    ctx.beginPath();
    ctx.strokeStyle = "rgba(15, 118, 110, 0.18)";
    ctx.lineWidth = 1.6;
    sim.points.forEach((p, idx) => {
      const px = toX(p.x);
      const py = toY(p.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Launch angle indicator arc
    const rad = (clamp(angleDeg, 5, 85) * Math.PI) / 180;
    ctx.strokeStyle = "rgba(15, 118, 110, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(padL, groundY, 24, -rad, 0);
    ctx.stroke();
    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${Math.round(angleDeg)}°`, padL + 28, groundY - 6);

    // Peak height drop line
    const apexPt = sim.points.reduce(
      (best, p) => (p.y > best.y ? p : best),
      sim.points[0] ?? { t: 0, x: 0, y: 0 },
    );
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(82, 82, 91, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toX(apexPt.x), toY(apexPt.y));
    ctx.lineTo(toX(apexPt.x), groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`H=${sim.maxHeight.toFixed(1)}m`, toX(apexPt.x), toY(apexPt.y) - 6);

    // Active traced arc
    ctx.beginPath();
    ctx.strokeStyle = "#0F766E";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    let moved = false;
    for (const p of sim.points) {
      if (p.t > clampedTime) break;
      const px = toX(p.x);
      const py = toY(p.y);
      if (!moved) {
        ctx.moveTo(px, py);
        moved = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    const ballX = toX(activePt.x);
    const ballY = toY(activePt.y);
    if (moved) ctx.lineTo(ballX, ballY);
    else ctx.moveTo(ballX, ballY);
    ctx.stroke();

    // Landing marker tick
    const landX = toX(sim.range);
    ctx.beginPath();
    ctx.arc(landX, groundY, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#0F766E";
    ctx.fill();

    // Moving projectile sphere
    ctx.beginPath();
    ctx.arc(ballX, ballY, 9, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 118, 110, 0.16)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ballX, ballY, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#0F766E";
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Axis ticks
    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i <= 4; i++) {
      const xv = (i / 4) * maxX;
      ctx.fillText(`${xv.toFixed(0)}m`, toX(xv), groundY + 12);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const yv = (i / 4) * maxY;
      ctx.fillText(`${yv.toFixed(0)}m`, padL - 7, toY(yv));
    }
  }, [size, sim, compSim, activePt, clampedTime, angleDeg]);

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            Projectile Motion
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            range{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {sim.range.toFixed(1)}m
            </strong>
          </span>
          <span>
            height{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {sim.maxHeight.toFixed(1)}m
            </strong>
          </span>
          <span>
            flight{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {sim.flightTime.toFixed(2)}s
            </strong>
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative min-h-[240px] w-full flex-1 overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#FAF9F6]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ width: size.w, height: size.h }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                if (simTime >= flight - 0.05) {
                  timeRef.current = 0;
                  setSimTime(0);
                }
                setIsPlaying(true);
              }
            }}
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
                {simTime >= flight - 0.05 ? "Replay" : "Play"}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              timeRef.current = 0;
              setSimTime(0);
            }}
            aria-label="Reset projectile"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#0F766E] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 border-t-2 border-[#0F766E]" />
            active
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 border-t-2 border-dashed border-[#D97706]" />
            {compareLabel}
          </span>
        </div>
      </div>
    </div>
  );
}

function Diffusion1DView({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<ParticleCanvasModel>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = useContainerSize(containerRef);

  const diffusivity = values.diffusivity ?? 0.2;
  const totalSteps = 48;
  const bins = 25;

  const { profiles } = useMemo(
    () => simulateDiffusion1D({ diffusivity, steps: totalSteps, bins }),
    [diffusivity],
  );

  const maxStep = Math.max(0, profiles.length - 1);
  const [stepPos, setStepPos] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const posRef = useRef(0);

  useEffect(() => {
    posRef.current = stepPos;
  }, [stepPos]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = 0;
    const stepsPerSec = 10;
    const tick = (ts: number) => {
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const next = posRef.current + dt * stepsPerSec;
      if (next >= maxStep) {
        posRef.current = maxStep;
        setStepPos(maxStep);
        setIsPlaying(false);
        return;
      }
      posRef.current = next;
      setStepPos(next);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, maxStep]);

  const currentProfile = useMemo(() => {
    const i0 = clamp(Math.floor(stepPos), 0, maxStep);
    const i1 = Math.min(maxStep, i0 + 1);
    const f = clamp(stepPos - i0, 0, 1);
    const a = profiles[i0] ?? [];
    const b = profiles[i1] ?? a;
    return a.map((v, idx) => v + ((b[idx] ?? v) - v) * f);
  }, [profiles, stepPos, maxStep]);

  const peak = useMemo(
    () => currentProfile.reduce((m, v) => Math.max(m, v), 0),
    [currentProfile],
  );
  const totalHeat = useMemo(
    () => currentProfile.reduce((a, b) => a + b, 0),
    [currentProfile],
  );

  useEmitMetrics(onMetricChange, {
    peak: Number(peak.toFixed(4)),
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#FAF9F6";
    ctx.fillRect(0, 0, size.w, size.h);

    const padL = 44;
    const padR = 20;
    const padT = 24;
    const padB = 34;
    const plotW = Math.max(100, size.w - padL - padR);
    const plotH = Math.max(100, size.h - padT - padB);
    const maxY = 1.04;
    const toY = (v: number) => padT + plotH - (clamp(v, 0, maxY) / maxY) * plotH;

    // Subtle horizontal gridlines
    ctx.strokeStyle = "#ECECE8";
    ctx.lineWidth = 1;
    for (const tick of [0.25, 0.5, 0.75, 1.0]) {
      const py = toY(tick);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
    }

    const gap = 3;
    const barW = Math.max(3, (plotW - gap * (bins - 1)) / bins);
    const centerIdx = Math.floor(bins / 2);

    // Subtle initial impulse marker at center bin
    const initX = padL + centerIdx * (barW + gap) + barW / 2;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(217, 119, 6, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(initX, padT);
    ctx.lineTo(initX, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    // Teal heat bars
    currentProfile.forEach((val, i) => {
      const x = padL + i * (barW + gap);
      const y = toY(val);
      const h = Math.max(1, padT + plotH - y);
      const norm = clamp(val / Math.max(0.08, peak), 0, 1);

      ctx.beginPath();
      ctx.roundRect(x, y, barW, h, [4, 4, 0, 0]);
      ctx.fillStyle = mixHex([204, 251, 241], [15, 118, 110], Math.pow(norm, 0.72));
      ctx.fill();
      ctx.strokeStyle =
        norm > 0.85 ? "rgba(17, 94, 89, 0.45)" : "rgba(15, 118, 110, 0.22)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    });

    // Smooth curve linking bar centers
    ctx.beginPath();
    ctx.strokeStyle = "#115E59";
    ctx.lineWidth = 1.8;
    currentProfile.forEach((val, i) => {
      const cx = padL + i * (barW + gap) + barW / 2;
      const cy = toY(val);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    // Baseline axis
    ctx.strokeStyle = "#18181B";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // Y ticks
    ctx.fillStyle = "#52525B";
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const tick of [0, 0.25, 0.5, 0.75, 1.0]) {
      ctx.fillText(tick.toFixed(2), padL - 7, toY(tick));
    }

    // X label
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("position (bin)", padL + plotW / 2, padT + plotH + 12);
    ctx.fillText("0", padL + barW / 2, padT + plotH + 12);
    ctx.fillText(
      `${bins - 1}`,
      padL + (bins - 1) * (barW + gap) + barW / 2,
      padT + plotH + 12,
    );
  }, [size, currentProfile, peak]);

  return (
    <div className="flex h-full w-full flex-col gap-3 rounded-xl border border-[#E4E4E7] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium tracking-tight text-[#18181B]">
            1D Heat Diffusion
          </span>
          {model.equationLabel && (
            <span className="font-mono-num rounded-md border border-[#E4E4E7] bg-[#FAF9F6] px-2 py-0.5 text-[11px] text-[#52525B]">
              {model.equationLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span>
            peak{" "}
            <strong className="font-mono-num font-medium text-[#0F766E]">
              {peak.toFixed(3)}
            </strong>
          </span>
          <span>
            Σu{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {totalHeat.toFixed(2)}
            </strong>
          </span>
          <span>
            step{" "}
            <strong className="font-mono-num font-medium text-[#18181B]">
              {Math.round(stepPos)}/{maxStep}
            </strong>
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative min-h-[240px] w-full flex-1 overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#FAF9F6]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ width: size.w, height: size.h }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                if (stepPos >= maxStep - 0.1) {
                  posRef.current = 0;
                  setStepPos(0);
                }
                setIsPlaying(true);
              }
            }}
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
                {stepPos >= maxStep - 0.1 ? "Replay" : "Play"}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              posRef.current = 0;
              setStepPos(0);
            }}
            aria-label="Reset diffusion"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-[#52525B] transition hover:border-[#0F766E] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#52525B]">
          <span className="font-mono-num">
            α = {clamp(diffusivity, 0.01, 0.45).toFixed(2)}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-3 border-t border-dashed border-[#D97706]" />
            initial pulse
          </span>
        </div>
      </div>
    </div>
  );
}

export function ParticleCanvas({
  model,
  values,
  onMetricChange,
}: PrimitiveComponentProps<ParticleCanvasModel>) {
  if (model.engine === "damped_oscillator") {
    return (
      <DampedOscillatorView
        model={model}
        values={values}
        onMetricChange={onMetricChange}
      />
    );
  }
  if (model.engine === "projectile") {
    return (
      <ProjectileView
        model={model}
        values={values}
        onMetricChange={onMetricChange}
      />
    );
  }
  return (
    <Diffusion1DView
      model={model}
      values={values}
      onMetricChange={onMetricChange}
    />
  );
}

export default ParticleCanvas;
