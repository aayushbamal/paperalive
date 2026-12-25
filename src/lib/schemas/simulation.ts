import { z } from "zod";

export const PrimitiveKindSchema = z.enum([
  "curve_lab",
  "matrix_heatmap",
  "graph_stepper",
  "optimization_surface",
  "particle_canvas",
  "stock_flow_sim",
]);
export type PrimitiveKind = z.infer<typeof PrimitiveKindSchema>;

export const DomainKindSchema = z.enum([
  "cs_ml",
  "stem",
  "econ_finance",
  "other",
]);
export type DomainKind = z.infer<typeof DomainKindSchema>;

export const SourceAnchorSchema = z.object({
  id: z.string().min(1).max(64),
  page: z.number().int().min(1).max(200),
  quote: z.string().min(12).max(320),
  shortLabel: z.string().min(1).max(80),
});
export type SourceAnchor = z.infer<typeof SourceAnchorSchema>;

export const ParameterDefSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).max(40),
    label: z.string().min(1).max(64),
    unit: z.string().max(16).optional(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    defaultValue: z.number().finite(),
    anchorIds: z.array(z.string()).default([]),
    plainHelp: z.string().min(1).max(180),
  })
  .refine((p) => p.min < p.max, { message: "min must be less than max" })
  .refine((p) => p.defaultValue >= p.min && p.defaultValue <= p.max, {
    message: "defaultValue must lie within [min, max]",
  });
export type ParameterDef = z.infer<typeof ParameterDefSchema>;

export const ScenarioPresetSchema = z.object({
  id: z.string().min(1).max(48),
  label: z.string().min(1).max(40),
  badge: z.string().max(24).optional(),
  description: z.string().min(1).max(180),
  values: z.record(z.string(), z.number().finite()),
  anchorIds: z.array(z.string()).default([]),
});
export type ScenarioPreset = z.infer<typeof ScenarioPresetSchema>;

export const NarrationRuleSchema = z.object({
  id: z.string().min(1).max(48),
  when: z.string().min(1).max(180),
  captionTemplate: z.string().min(1).max(280),
  spokenText: z.string().min(1).max(280),
  anchorIds: z.array(z.string()).default([]),
});
export type NarrationRule = z.infer<typeof NarrationRuleSchema>;

export const TakeawaySchema = z.object({
  text: z.string().min(1).max(280),
  anchorIds: z.array(z.string()).default([]),
});
export type Takeaway = z.infer<typeof TakeawaySchema>;

export const CurveLabModelSchema = z.object({
  kind: z.literal("curve_lab"),
  xLabel: z.string().min(1).max(48),
  yLabel: z.string().min(1).max(48),
  xMin: z.number().finite(),
  xMax: z.number().finite(),
  yMin: z.number().finite(),
  yMax: z.number().finite(),
  series: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().min(1).max(48),
        expr: z.string().min(1).max(240),
        color: z.string().min(4).max(24),
        dashed: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(5),
  shadeBetween: z.tuple([z.string(), z.string()]).optional(),
  equationLabel: z.string().max(120).optional(),
});

export const OptimizationSurfaceModelSchema = z.object({
  kind: z.literal("optimization_surface"),
  xLabel: z.string().min(1).max(48),
  yLabel: z.string().min(1).max(48),
  xMin: z.number().finite(),
  xMax: z.number().finite(),
  yMin: z.number().finite(),
  yMax: z.number().finite(),
  lossExpr: z.string().min(1).max(240),
  startX: z.number().finite(),
  startY: z.number().finite(),
  optimumX: z.number().finite(),
  optimumY: z.number().finite(),
  steps: z.number().int().min(5).max(120).default(40),
  equationLabel: z.string().max(120).optional(),
});

export const MatrixHeatmapModelSchema = z.discriminatedUnion("engine", [
  z.object({
    kind: z.literal("matrix_heatmap"),
    engine: z.literal("attention_softmax"),
    tokens: z.array(z.string().min(1).max(24)).min(2).max(10),
    baseScores: z.array(z.array(z.number().finite())).min(2).max(10),
    temperatureParam: z.string().default("temperature"),
    focusParam: z.string().optional(),
    equationLabel: z.string().max(120).optional(),
  }),
  z.object({
    kind: z.literal("matrix_heatmap"),
    engine: z.literal("conv2d"),
    rowLabels: z.array(z.string()).max(10).optional(),
    grid: z.array(z.array(z.number().finite())).min(3).max(8),
    kernel: z.array(z.array(z.number().finite())).min(2).max(3),
    gainParam: z.string().default("gain"),
    equationLabel: z.string().max(120).optional(),
  }),
  z.object({
    kind: z.literal("matrix_heatmap"),
    engine: z.literal("cosine_similarity"),
    labels: z.array(z.string().min(1).max(24)).min(2).max(8),
    vectors: z.array(z.array(z.number().finite())).min(2).max(8),
    scaleParam: z.string().default("sharpness"),
    equationLabel: z.string().max(120).optional(),
  }),
]);

export const GraphNodeSchema = z.object({
  id: z.string().min(1).max(24),
  label: z.string().min(1).max(32),
  x: z.number().finite(),
  y: z.number().finite(),
});
export const GraphEdgeSchema = z.object({
  from: z.string().min(1).max(24),
  to: z.string().min(1).max(24),
  weight: z.number().finite().positive().default(1),
});

export const GraphStepperModelSchema = z.object({
  kind: z.literal("graph_stepper"),
  engine: z.enum(["dijkstra", "bfs", "pagerank", "markov"]),
  nodes: z.array(GraphNodeSchema).min(2).max(12),
  edges: z.array(GraphEdgeSchema).min(1).max(30),
  startId: z.string().min(1).max(24),
  dampingParam: z.string().optional(),
  iterations: z.number().int().min(2).max(20).optional(),
  equationLabel: z.string().max(120).optional(),
});

export const ParticleCanvasModelSchema = z.object({
  kind: z.literal("particle_canvas"),
  engine: z.enum(["damped_oscillator", "projectile", "diffusion_1d"]),
  duration: z.number().finite().positive().max(60).default(10),
  equationLabel: z.string().max(120).optional(),
});

export const StockFlowModelSchema = z.object({
  kind: z.literal("stock_flow_sim"),
  engine: z.enum(["supply_demand", "sir_epidemic", "queue_mm1", "compound_growth"]),
  horizon: z.number().finite().positive().max(365).default(120),
  equationLabel: z.string().max(120).optional(),
});

export const SimulationModelSchema = z.discriminatedUnion("kind", [
  CurveLabModelSchema,
  OptimizationSurfaceModelSchema,
  MatrixHeatmapModelSchema,
  GraphStepperModelSchema,
  ParticleCanvasModelSchema,
  StockFlowModelSchema,
]);
export type SimulationModel = z.infer<typeof SimulationModelSchema>;

export const SimulationSpecSchema = z.object({
  schemaVersion: z.literal("1.0"),
  arxivId: z.string().optional(),
  meta: z.object({
    title: z.string().min(1).max(140),
    domain: DomainKindSchema,
    summary: z.string().min(1).max(360),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
    sourceTitle: z.string().min(1).max(160),
    authors: z.string().max(200).optional(),
    year: z.number().int().min(1900).max(2100).optional(),
    licenseNote: z.string().max(160).optional(),
  }),
  fitsPrimitives: z.boolean(),
  primitive: PrimitiveKindSchema,
  anchors: z.array(SourceAnchorSchema).min(1).max(20),
  parameters: z.array(ParameterDefSchema).min(1).max(6),
  scenarios: z.array(ScenarioPresetSchema).min(1).max(5),
  model: SimulationModelSchema,
  narrationRules: z.array(NarrationRuleSchema).max(8).default([]),
  takeaways: z.array(TakeawaySchema).min(1).max(6),
  fallbackReason: z.string().max(240).optional(),
});
export type SimulationSpec = z.infer<typeof SimulationSpecSchema>;

export const AnalyzeRequestSchema = z.object({
  pdfHash: z.string().regex(/^[a-f0-9]{64}$/),
  title: z.string().max(200).optional(),
  pageCount: z.number().int().min(1).max(500),
  pages: z
    .array(
      z.object({
        page: z.number().int().min(1).max(500),
        text: z.string().max(20_000),
      }),
    )
    .min(1)
    .max(40),
  preferredPrimitive: PrimitiveKindSchema.optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const NarrateRequestSchema = z.object({
  text: z.string().trim().min(1).max(280),
  voiceId: z.string().regex(/^[a-zA-Z0-9]{10,40}$/).optional(),
  showcaseKey: z.string().regex(/^[a-z0-9_-]{1,64}$/).optional(),
});
export type NarrateRequest = z.infer<typeof NarrateRequestSchema>;

export const CustomSimRequestSchema = z.object({
  pdfHash: z.string().regex(/^[a-f0-9]{64}$/),
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(500),
  keyEquations: z.array(z.string().max(240)).max(8).default([]),
  pages: z
    .array(
      z.object({
        page: z.number().int().min(1).max(500),
        text: z.string().max(12_000),
      }),
    )
    .min(1)
    .max(12),
});
export type CustomSimRequest = z.infer<typeof CustomSimRequestSchema>;

export const CustomSimMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("anchor_focus"),
    anchorId: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal("sim_error"),
    message: z.string().max(240),
  }),
]);
