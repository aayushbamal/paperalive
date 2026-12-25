import { describe, expect, it } from "vitest";
import { runAttentionSoftmax, runConv2d, runCosineSimilarity } from "@/lib/engines/matrix";
import { runBfsSteps, runDijkstraSteps, runPagerankSteps, runMarkovSteps } from "@/lib/engines/graph";
import { simulateDampedOscillator, simulateProjectile, simulateDiffusion1D } from "@/lib/engines/physics";
import {
  simulateSupplyDemand,
  simulateSirEpidemic,
  simulateQueueMm1,
  simulateCompoundGrowth,
} from "@/lib/engines/stock-flow";

describe("matrix engines", () => {
  it("softmax rows always sum to 1 and sharpen at lower temperature", () => {
    const raw = [
      [1, 3, 2],
      [0, 1, 0],
    ];
    const hot = runAttentionSoftmax(raw, 4.0);
    const cold = runAttentionSoftmax(raw, 0.25);
    expect(hot[0].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(cold[0].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(cold[0][1]).toBeGreaterThan(hot[0][1]);
  });

  it("computes conv2d and cosine similarity accurately", () => {
    const conv = runConv2d(
      [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ],
      [
        [1, 0],
        [0, 1],
      ],
    );
    expect(conv).toEqual([
      [6, 8],
      [12, 14],
    ]);
    const sim = runCosineSimilarity([
      [1, 0],
      [0, 1],
      [1, 0],
    ]);
    expect(sim[0][1]).toBeCloseTo(0, 5);
    expect(sim[0][2]).toBeCloseTo(1, 5);
  });
});

describe("graph engines", () => {
  const nodes = [
    { id: "A", label: "A", x: 0, y: 0 },
    { id: "B", label: "B", x: 1, y: 0 },
    { id: "C", label: "C", x: 2, y: 0 },
  ];
  const edges = [
    { from: "A", to: "B", weight: 2 },
    { from: "B", to: "C", weight: 3 },
    { from: "A", to: "C", weight: 10 },
  ];

  it("dijkstra finds shortest path A->B->C cost 5", () => {
    const steps = runDijkstraSteps(nodes, edges, "A");
    const last = steps[steps.length - 1];
    expect(last.distances.C).toBe(5);
    expect(runBfsSteps(nodes, edges, "A").length).toBeGreaterThanOrEqual(2);
  });

  it("pagerank and markov keep probabilities normalized to 1", () => {
    const pr = runPagerankSteps(nodes, edges, 0.85, 10);
    const prSum = Object.values(pr[pr.length - 1].scores).reduce((a, b) => a + b, 0);
    expect(prSum).toBeCloseTo(1, 4);

    const mk = runMarkovSteps(
      ["Sun", "Rain"],
      [
        [0.8, 0.2],
        [0.4, 0.6],
      ],
      [1, 0],
      8,
    );
    const mkSum = mk[mk.length - 1].dist.reduce((a, b) => a + b, 0);
    expect(mkSum).toBeCloseTo(1, 5);
  });
});

describe("physics engines", () => {
  it("damped oscillator distinguishes underdamped oscillation from overdamped decay", () => {
    const under = simulateDampedOscillator({ mass: 1, stiffness: 9, damping: 0.4, x0: 1, duration: 8, steps: 200 });
    const over = simulateDampedOscillator({ mass: 1, stiffness: 9, damping: 10, x0: 1, duration: 8, steps: 200 });
    expect(under.regime).toBe("underdamped");
    expect(over.regime).toBe("overdamped");
    expect(under.points.some((p) => p.x < -0.1)).toBe(true);
    expect(over.points.every((p) => p.x >= -0.001)).toBe(true);
    expect(under.points.every((p) => Number.isFinite(p.x))).toBe(true);
  });

  it("projectile and diffusion stay finite", () => {
    const proj = simulateProjectile({ speed: 20, angleDeg: 45, gravity: 9.81, drag: 0.05 });
    expect(proj.range).toBeGreaterThan(0);
    expect(proj.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);

    const diff = simulateDiffusion1D({ diffusivity: 0.2, steps: 25, bins: 21 });
    expect(diff.profiles.length).toBe(26);
    expect(diff.profiles[25].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
  });
});

describe("stock-flow engines", () => {
  it("SIR epidemic conserves total population S + I + R = 1", () => {
    const sir = simulateSirEpidemic({ beta: 0.45, gamma: 0.15, initialInfected: 0.01, days: 120 });
    expect(sir.r0).toBeCloseTo(3, 4);
    const last = sir.points[sir.points.length - 1];
    expect(last.s + last.i + last.r).toBeCloseTo(1, 4);
  });

  it("handles queue saturation cleanly without Infinity crashes", () => {
    const stable = simulateQueueMm1({ arrivalRate: 4, serviceRate: 8 });
    expect(stable.unstable).toBe(false);
    // W_q = rho / (mu*(1-rho)) = 0.5 / 4 = 0.125; W = 1 / (mu-lambda) = 0.25
    expect(stable.avgWait).toBeCloseTo(0.125, 4);
    expect(stable.avgSystemTime).toBeCloseTo(0.25, 4);

    const sat = simulateQueueMm1({ arrivalRate: 9, serviceRate: 8 });
    expect(sat.unstable).toBe(true);
    expect(Number.isFinite(sat.avgWait)).toBe(true);
  });

  it("computes supply-demand equilibrium and compound growth", () => {
    // 100 - 2Q = 10 + Q => Q* = 30, P* = 40
    const sd = simulateSupplyDemand({ demandIntercept: 100, demandSlope: 2, supplyIntercept: 10, supplySlope: 1 });
    expect(sd.eqQty).toBeCloseTo(30, 4);
    expect(sd.eqPrice).toBeCloseTo(40, 4);

    const cg = simulateCompoundGrowth({ principal: 1000, rate: 0.1, years: 10, compoundsPerYear: 1 });
    expect(cg.points[cg.points.length - 1].value).toBeCloseTo(2593.74, 1);
  });
});
