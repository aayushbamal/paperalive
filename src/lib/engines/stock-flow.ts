export function simulateSupplyDemand(params: {
  demandIntercept: number;
  demandSlope: number;
  supplyIntercept: number;
  supplySlope: number;
}): {
  eqQty: number;
  eqPrice: number;
  consumerSurplus: number;
  producerSurplus: number;
  points: Array<{ q: number; demandPrice: number; supplyPrice: number }>;
} {
  const a = params.demandIntercept;
  const b = Math.max(0.1, params.demandSlope);
  const c = params.supplyIntercept;
  const d = Math.max(0.1, params.supplySlope);

  const eqQty = Math.max(0, (a - c) / (b + d));
  const eqPrice = Math.max(0, a - b * eqQty);
  const consumerSurplus = Math.max(0, 0.5 * eqQty * (a - eqPrice));
  const producerSurplus = Math.max(0, 0.5 * eqQty * (eqPrice - c));

  const maxQ = Math.max(20, eqQty * 1.8);
  const points: Array<{ q: number; demandPrice: number; supplyPrice: number }> = [];
  for (let i = 0; i <= 40; i++) {
    const q = (maxQ * i) / 40;
    points.push({
      q,
      demandPrice: Math.max(0, a - b * q),
      supplyPrice: Math.max(0, c + d * q),
    });
  }
  return { eqQty, eqPrice, consumerSurplus, producerSurplus, points };
}

export function simulateSirEpidemic(params: {
  beta: number;
  gamma: number;
  initialInfected?: number;
  days?: number;
}): {
  r0: number;
  peakInfected: number;
  peakDay: number;
  points: Array<{ day: number; s: number; i: number; r: number }>;
} {
  const beta = Math.max(0, Math.min(2, params.beta));
  const gamma = Math.max(0.01, Math.min(1, params.gamma));
  const days = Math.max(20, Math.min(365, params.days ?? 120));
  const i0 = Math.max(0.001, Math.min(0.3, params.initialInfected ?? 0.01));

  let s = 1 - i0;
  let inf = i0;
  let r = 0;
  const substeps = 4;
  const dt = 1 / substeps;
  let peakInfected = inf;
  let peakDay = 0;
  const points: Array<{ day: number; s: number; i: number; r: number }> = [
    { day: 0, s, i: inf, r },
  ];

  for (let d = 1; d <= days; d++) {
    for (let k = 0; k < substeps; k++) {
      const ds = -beta * s * inf;
      const di = beta * s * inf - gamma * inf;
      const dr = gamma * inf;
      s = Math.max(0, s + ds * dt);
      inf = Math.max(0, inf + di * dt);
      r = Math.max(0, r + dr * dt);
      const sum = s + inf + r || 1;
      s /= sum;
      inf /= sum;
      r /= sum;
    }
    if (inf > peakInfected) {
      peakInfected = inf;
      peakDay = d;
    }
    points.push({ day: d, s, i: inf, r });
  }

  return { r0: beta / gamma, peakInfected, peakDay, points };
}

export function simulateQueueMm1(params: {
  arrivalRate: number;
  serviceRate: number;
}): {
  utilization: number;
  unstable: boolean;
  avgQueueLen: number;
  avgWait: number;
  avgSystemTime: number;
  series: Array<{ rho: number; wait: number }>;
} {
  const lambda = Math.max(0.01, params.arrivalRate);
  const mu = Math.max(0.1, params.serviceRate);
  const rhoRaw = lambda / mu;
  const unstable = rhoRaw >= 1;
  const rhoEff = Math.min(0.98, rhoRaw);
  const avgQueueLen = (rhoEff * rhoEff) / (1 - rhoEff);
  const avgWait = rhoEff / (mu * (1 - rhoEff));
  const avgSystemTime = 1 / (mu * (1 - rhoEff));

  const series: Array<{ rho: number; wait: number }> = [];
  for (let i = 1; i <= 48; i++) {
    const r = (i / 50) * 0.96;
    series.push({ rho: r, wait: r / (mu * (1 - r)) });
  }
  return { utilization: rhoRaw, unstable, avgQueueLen, avgWait, avgSystemTime, series };
}

export function simulateCompoundGrowth(params: {
  principal: number;
  rate: number;
  years: number;
  compoundsPerYear?: number;
}): { points: Array<{ year: number; value: number; simpleValue: number }> } {
  const p = Math.max(1, params.principal);
  const r = Math.max(-0.5, Math.min(1, params.rate));
  const years = Math.max(1, Math.min(60, Math.round(params.years)));
  const n = Math.max(1, Math.min(365, params.compoundsPerYear ?? 1));
  const points: Array<{ year: number; value: number; simpleValue: number }> = [];
  for (let t = 0; t <= years; t++) {
    points.push({
      year: t,
      value: p * Math.pow(1 + r / n, n * t),
      simpleValue: p * (1 + r * t),
    });
  }
  return { points };
}
