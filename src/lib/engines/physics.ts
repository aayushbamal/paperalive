export interface OscillatorResult {
  regime: "underdamped" | "critical" | "overdamped";
  zeta: number;
  omega0: number;
  points: Array<{ t: number; x: number; v: number }>;
}

export function simulateDampedOscillator(params: {
  mass: number;
  stiffness: number;
  damping: number;
  x0?: number;
  v0?: number;
  duration?: number;
  steps?: number;
}): OscillatorResult {
  const m = Math.max(0.1, params.mass);
  const k = Math.max(0.1, params.stiffness);
  const c = Math.max(0, params.damping);
  const duration = Math.min(40, Math.max(1, params.duration ?? 10));
  const steps = Math.min(600, Math.max(40, params.steps ?? 240));
  const dt = duration / steps;

  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(m * k));
  const regime =
    Math.abs(zeta - 1) < 0.04 ? "critical" : zeta < 1 ? "underdamped" : "overdamped";

  // RK4 integration for smooth, physically accurate trajectory
  let x = params.x0 ?? 1;
  let v = params.v0 ?? 0;
  const accel = (px: number, pv: number) => (-k * px - c * pv) / m;

  const points: Array<{ t: number; x: number; v: number }> = [{ t: 0, x, v }];
  for (let i = 1; i <= steps; i++) {
    const k1x = v;
    const k1v = accel(x, v);
    const k2x = v + 0.5 * dt * k1v;
    const k2v = accel(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v);
    const k3x = v + 0.5 * dt * k2v;
    const k3v = accel(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v);
    const k4x = v + dt * k3v;
    const k4v = accel(x + dt * k3x, v + dt * k3v);

    x = x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v = v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);

    if (!Number.isFinite(x) || !Number.isFinite(v)) break;
    points.push({ t: i * dt, x: Math.max(-5, Math.min(5, x)), v: Math.max(-25, Math.min(25, v)) });
  }

  return { regime, zeta, omega0, points };
}

export function simulateProjectile(params: {
  speed: number;
  angleDeg: number;
  gravity?: number;
  drag?: number;
}): { range: number; maxHeight: number; flightTime: number; points: Array<{ t: number; x: number; y: number }> } {
  const v0 = Math.max(1, Math.min(100, params.speed));
  const rad = (Math.max(5, Math.min(85, params.angleDeg)) * Math.PI) / 180;
  const g = Math.max(1, Math.min(30, params.gravity ?? 9.81));
  const drag = Math.max(0, Math.min(1, params.drag ?? 0));
  const dt = 0.04;
  let x = 0;
  let y = 0;
  let vx = v0 * Math.cos(rad);
  let vy = v0 * Math.sin(rad);
  let maxHeight = 0;
  let t = 0;
  const points: Array<{ t: number; x: number; y: number }> = [{ t: 0, x: 0, y: 0 }];

  for (let i = 0; i < 600; i++) {
    const spd = Math.hypot(vx, vy);
    vx += -drag * spd * vx * dt * 0.1;
    vy += (-g - drag * spd * vy * 0.1) * dt;
    x += vx * dt;
    y += vy * dt;
    t += dt;
    if (y > maxHeight) maxHeight = y;
    if (y < 0) {
      points.push({ t, x, y: 0 });
      break;
    }
    points.push({ t, x, y });
  }

  return {
    range: points[points.length - 1]?.x ?? 0,
    maxHeight,
    flightTime: t,
    points,
  };
}

export function simulateDiffusion1D(params: {
  diffusivity: number;
  steps?: number;
  bins?: number;
}): { profiles: number[][] } {
  const bins = Math.max(9, Math.min(51, params.bins ?? 25));
  const steps = Math.max(5, Math.min(80, params.steps ?? 30));
  const alpha = Math.max(0.01, Math.min(0.45, params.diffusivity));

  let curr = new Array(bins).fill(0);
  curr[Math.floor(bins / 2)] = 1;
  const profiles: number[][] = [[...curr]];

  for (let s = 0; s < steps; s++) {
    const next = new Array(bins).fill(0);
    for (let i = 0; i < bins; i++) {
      const left = i > 0 ? curr[i - 1] : curr[i];
      const right = i < bins - 1 ? curr[i + 1] : curr[i];
      next[i] = curr[i] + alpha * (left - 2 * curr[i] + right);
    }
    curr = next;
    profiles.push([...curr]);
  }
  return { profiles };
}
