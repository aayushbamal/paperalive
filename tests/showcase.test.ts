import { describe, expect, it } from "vitest";
import { SHOWCASE_PAPERS } from "@/data/showcase";
import { SimulationSpecSchema } from "@/lib/schemas/simulation";
import { validateExpression } from "@/lib/math/safe-eval";

describe("SHOWCASE_PAPERS integrity", () => {
  it("validates all 4 real arXiv showcase specs against SimulationSpecSchema and safe-eval", () => {
    expect(SHOWCASE_PAPERS.length).toBe(4);
    for (const paper of SHOWCASE_PAPERS) {
      const parsed = SimulationSpecSchema.safeParse(paper.spec);
      expect(parsed.success, `${paper.id} schema failed`).toBe(true);
      expect(paper.spec.primitive).toBe(paper.spec.model.kind);

      const paramIds = paper.spec.parameters.map((p) => p.id);
      if (paper.spec.model.kind === "optimization_surface") {
        expect(
          validateExpression(paper.spec.model.lossExpr, ["x", "y", ...paramIds]).ok,
          `${paper.id} lossExpr invalid`,
        ).toBe(true);
      }
      if (paper.spec.model.kind === "curve_lab") {
        for (const s of paper.spec.model.series) {
          expect(
            validateExpression(s.expr, ["x", ...paramIds]).ok,
            `${paper.id} series ${s.id} invalid`,
          ).toBe(true);
        }
      }
      // Metric keys referenced by narration rules are allowed at runtime alongside parameter ids
      const metricSymbols = [
        "loss",
        "stepsRun",
        "diverged",
        "maxWeight",
        "entropy",
        "zeta",
        "omega0",
        "regimeCode",
        "r0",
        "peakInfected",
        "peakDay",
        "utilization",
        "avgWait",
        "unstable",
      ];
      for (const rule of paper.spec.narrationRules) {
        expect(
          validateExpression(rule.when, [...paramIds, ...metricSymbols]).ok,
          `${paper.id} rule ${rule.id} invalid`,
        ).toBe(true);
      }
    }
  });
});
