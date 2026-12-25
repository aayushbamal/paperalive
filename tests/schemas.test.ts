import { describe, expect, it } from "vitest";
import {
  SimulationSpecSchema,
  AnalyzeRequestSchema,
  NarrateRequestSchema,
} from "@/lib/schemas/simulation";

const validCurveSpec = {
  schemaVersion: "1.0",
  meta: {
    title: "Elasticity Test",
    domain: "econ_finance",
    summary: "Explores price elasticity of demand.",
    difficulty: "beginner",
    sourceTitle: "Test Paper",
  },
  fitsPrimitives: true,
  primitive: "curve_lab",
  anchors: [
    {
      id: "a1",
      page: 1,
      quote: "Demand falls as price increases along the linear curve.",
      shortLabel: "Demand equation",
    },
  ],
  parameters: [
    {
      id: "slope",
      label: "Price sensitivity",
      min: 0.2,
      max: 3,
      step: 0.1,
      defaultValue: 1.0,
      anchorIds: ["a1"],
      plainHelp: "Higher means buyers react faster to price hikes.",
    },
  ],
  scenarios: [
    {
      id: "balanced",
      label: "Balanced",
      description: "Moderate response to price.",
      values: { slope: 1.0 },
      anchorIds: ["a1"],
    },
  ],
  model: {
    kind: "curve_lab",
    xLabel: "Quantity",
    yLabel: "Price",
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 12,
    series: [
      { id: "demand", label: "Demand", expr: "10 - slope * x", color: "#0F766E" },
    ],
  },
  narrationRules: [
    {
      id: "r1",
      when: "slope > 2",
      captionTemplate: "Sensitivity is {{slope}}, making buyers very price-conscious.",
      spokenText: "Buyers are now highly sensitive to price changes.",
      anchorIds: ["a1"],
    },
  ],
  takeaways: [
    { text: "Steeper demand slopes shift revenue rapidly.", anchorIds: ["a1"] },
  ],
};

describe("SimulationSpecSchema", () => {
  it("accepts a valid curve_lab spec", () => {
    const parsed = SimulationSpecSchema.safeParse(validCurveSpec);
    expect(parsed.success).toBe(true);
  });

  it("rejects anchors referencing missing parameter ids or invalid pages", () => {
    const bad = {
      ...validCurveSpec,
      anchors: [{ id: "a1", page: 0, quote: "too short", shortLabel: "Bad" }],
    };
    expect(SimulationSpecSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects parameter defaults outside min/max bounds", () => {
    const bad = {
      ...validCurveSpec,
      parameters: [{ ...validCurveSpec.parameters[0], defaultValue: 99 }],
    };
    expect(SimulationSpecSchema.safeParse(bad).success).toBe(false);
  });

  it("accepts fitsPrimitives=false fallback specs without model payload breakage", () => {
    const parsed = SimulationSpecSchema.safeParse({
      ...validCurveSpec,
      fitsPrimitives: false,
      fallbackReason: "Requires 3D molecular lattice simulation.",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("API Request Schemas", () => {
  it("rejects invalid sha256 hashes in AnalyzeRequestSchema", () => {
    expect(
      AnalyzeRequestSchema.safeParse({
        pdfHash: "../etc/passwd",
        pageCount: 1,
        pages: [{ page: 1, text: "hello world content" }],
      }).success,
    ).toBe(false);
  });

  it("rejects narration text longer than 280 chars", () => {
    expect(
      NarrateRequestSchema.safeParse({
        text: "a".repeat(281),
      }).success,
    ).toBe(false);
  });
});
