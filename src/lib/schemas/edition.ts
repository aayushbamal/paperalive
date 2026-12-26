import { z } from "zod";
import { DomainKindSchema, SimulationModelSchema, ParameterDefSchema } from "@/lib/schemas/simulation";

export const DepthModeSchema = z.enum(["intuition", "standard", "deep"]);
export type DepthMode = z.infer<typeof DepthModeSchema>;

export const GlossaryTermSchema = z.object({
  term: z.string().min(1).max(80),
  shortDef: z.string().min(1).max(320),
  analogy: z.string().max(260).optional(),
  page: z.number().int().min(1).max(500).optional(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const ProseBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("prose"),
  heading: z.string().max(160).optional(),
  dropCap: z.boolean().optional(),
  page: z.number().int().min(1).max(500).optional(),
  quote: z.string().max(360).optional(),
  depth: z.object({
    intuition: z.string().min(1).max(4000),
    standard: z.string().min(1).max(5000),
    deep: z.string().min(1).max(6000),
  }),
  sidenote: z.string().max(480).optional(),
});

export const ScrubVariableSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).max(32),
    label: z.string().min(1).max(56),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    defaultValue: z.number().finite(),
    unit: z.string().max(20).optional(),
  })
  .refine((v) => v.min < v.max);

export const ScrubbableProseBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("scrubbable_prose"),
  title: z.string().min(1).max(160),
  page: z.number().int().min(1).max(500).optional(),
  lead: z.string().min(1).max(360),
  variables: z.array(ScrubVariableSchema).min(1).max(5),
  outputs: z
    .array(
      z.object({
        id: z.string().min(1).max(32),
        label: z.string().min(1).max(80),
        expr: z.string().min(1).max(240),
        unit: z.string().max(20).optional(),
        format: z.enum(["int", "fixed1", "fixed2", "percent", "compact"]).optional(),
        highlight: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(6),
  insightTemplate: z.string().min(1).max(480),
});

export const SymbolEquationBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("symbol_equation"),
  label: z.string().min(1).max(140),
  latex: z.string().min(1).max(900),
  page: z.number().int().min(1).max(500).optional(),
  summary: z.string().min(1).max(480),
  symbols: z
    .array(
      z.object({
        symbol: z.string().min(1).max(64),
        latex: z.string().min(1).max(100).optional(),
        name: z.string().min(1).max(80),
        meaning: z.string().min(1).max(360),
        shapeOrUnit: z.string().max(80).optional(),
        whyItMatters: z.string().max(320).optional(),
      }),
    )
    .min(1)
    .max(12),
});

export const StepWalkthroughBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("step_walkthrough"),
  title: z.string().min(1).max(160),
  subtitle: z.string().max(300).optional(),
  page: z.number().int().min(1).max(500).optional(),
  steps: z
    .array(
      z.object({
        id: z.string().min(1).max(48),
        tag: z.string().min(1).max(40),
        title: z.string().min(1).max(120),
        explanation: z.string().min(1).max(900),
        latex: z.string().max(420).optional(),
        exampleIO: z.string().max(320).optional(),
        whyNeeded: z.string().max(420),
      }),
    )
    .min(2)
    .max(12),
});

export const ConceptDiagramBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("concept_diagram"),
  title: z.string().min(1).max(160),
  subtitle: z.string().max(300).optional(),
  page: z.number().int().min(1).max(500).optional(),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(48),
        label: z.string().min(1).max(64),
        role: z.string().min(1).max(48),
        input: z.string().max(180),
        transform: z.string().max(360),
        output: z.string().max(180),
        ifRemoved: z.string().max(320),
        lane: z.enum(["primary", "compare"]).default("primary"),
      }),
    )
    .min(2)
    .max(12),
});

export const FlowchartNodeSchema = z.object({
  id: z.string().min(1).max(48),
  label: z.string().min(1).max(80),
  kind: z.enum(["start", "process", "decision", "data", "end"]).default("process"),
  layer: z.number().int().min(0).max(8).optional(),
  summary: z.string().min(1).max(360),
  details: z.string().max(700).optional(),
  example: z.string().max(260).optional(),
  caveat: z.string().max(260).optional(),
});

export const FlowchartEdgeSchema = z.object({
  from: z.string().min(1).max(48),
  to: z.string().min(1).max(48),
  label: z.string().max(48).optional(),
  dashed: z.boolean().optional(),
});

export const FlowchartBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("flowchart"),
  title: z.string().min(1).max(160),
  subtitle: z.string().max(300).optional(),
  page: z.number().int().min(1).max(500).optional(),
  direction: z.enum(["LR", "TB"]).default("TB"),
  nodes: z.array(FlowchartNodeSchema).min(3).max(14),
  edges: z.array(FlowchartEdgeSchema).min(2).max(24),
});
export type FlowchartBlock = z.infer<typeof FlowchartBlockSchema>;

export interface TaxonomyNodeData {
  id: string;
  label: string;
  tag?: string;
  summary: string;
  details?: string;
  examples?: string[];
  pros?: string;
  cons?: string;
  children?: TaxonomyNodeData[];
}

export const TaxonomyNodeSchema: z.ZodType<TaxonomyNodeData> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(48),
    label: z.string().min(1).max(80),
    tag: z.string().max(36).optional(),
    summary: z.string().min(1).max(360),
    details: z.string().max(600).optional(),
    examples: z.array(z.string().max(80)).max(8).optional(),
    pros: z.string().max(240).optional(),
    cons: z.string().max(240).optional(),
    children: z.array(TaxonomyNodeSchema).max(10).optional(),
  }),
);

export const TaxonomyTreeBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("taxonomy_tree"),
  title: z.string().min(1).max(160),
  subtitle: z.string().max(300).optional(),
  page: z.number().int().min(1).max(500).optional(),
  root: TaxonomyNodeSchema,
});
export type TaxonomyTreeBlock = z.infer<typeof TaxonomyTreeBlockSchema>;

export const InteractiveVisualBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("interactive_visual"),
  title: z.string().min(1).max(160),
  caption: z.string().min(1).max(360),
  interactionHint: z.string().max(200).optional(),
  height: z.number().int().min(220).max(640).default(380),
  page: z.number().int().min(1).max(500).optional(),
  html: z.string().min(40).max(65_536),
});
export type InteractiveVisualBlock = z.infer<typeof InteractiveVisualBlockSchema>;

export const TableExplorerBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("table_explorer"),
  title: z.string().min(1).max(160),
  caption: z.string().min(1).max(360),
  page: z.number().int().min(1).max(500).optional(),
  metricLabel: z.string().min(1).max(80),
  metricUnit: z.string().max(32).optional(),
  higherIsBetter: z.boolean().default(true),
  columns: z.array(z.string().min(1).max(48)).min(1).max(8),
  rows: z
    .array(
      z.object({
        id: z.string().min(1).max(48),
        label: z.string().min(1).max(100),
        values: z.array(z.string().max(80)).min(1).max(8),
        numericScore: z.number().finite().optional(),
        note: z.string().max(480),
        highlight: z.boolean().optional(),
        tag: z.string().max(36).optional(),
      }),
    )
    .min(2)
    .max(24),
});

export const PredictCheckBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("predict_check"),
  prompt: z.string().min(1).max(360),
  page: z.number().int().min(1).max(500).optional(),
  options: z
    .array(
      z.object({
        id: z.string().min(1).max(24),
        label: z.string().min(1).max(220),
        isBest: z.boolean(),
        feedback: z.string().min(1).max(420),
      }),
    )
    .min(2)
    .max(4),
});

export const EmbeddedSimBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("embedded_sim"),
  title: z.string().min(1).max(160),
  prompt: z.string().min(1).max(320),
  page: z.number().int().min(1).max(500).optional(),
  parameters: z.array(ParameterDefSchema).min(1).max(4),
  model: SimulationModelSchema,
  callout: z.string().max(320).optional(),
});

export const InteractiveBlockSchema = z.discriminatedUnion("type", [
  ProseBlockSchema,
  ScrubbableProseBlockSchema,
  SymbolEquationBlockSchema,
  StepWalkthroughBlockSchema,
  ConceptDiagramBlockSchema,
  FlowchartBlockSchema,
  TaxonomyTreeBlockSchema,
  InteractiveVisualBlockSchema,
  TableExplorerBlockSchema,
  PredictCheckBlockSchema,
  EmbeddedSimBlockSchema,
]);
export type InteractiveBlock = z.infer<typeof InteractiveBlockSchema>;

export const EditionSectionSchema = z.object({
  id: z.string().min(1).max(64),
  number: z.string().min(1).max(16),
  title: z.string().min(1).max(140),
  kicker: z.string().max(72).optional(),
  pageStart: z.number().int().min(1).max(500),
  pageEnd: z.number().int().min(1).max(500),
  summary: z.string().min(1).max(360),
  readMinutes: z.number().int().min(1).max(25).default(3),
  blocks: z.array(InteractiveBlockSchema).default([]),
});
export type EditionSection = z.infer<typeof EditionSectionSchema>;

export const EditionOutlineSchema = z.object({
  schemaVersion: z.literal("2.0"),
  arxivId: z.string().optional(),
  meta: z.object({
    title: z.string().min(1).max(180),
    subtitle: z.string().max(280).optional(),
    authors: z.string().max(300),
    venueOrYear: z.string().max(100),
    domain: DomainKindSchema,
    domainLabel: z.string().min(1).max(48),
    pageCount: z.number().int().min(1).max(500),
    abstractHook: z.string().min(1).max(520),
    keyContribution: z.string().min(1).max(360),
    licenseNote: z.string().max(200).optional(),
  }),
  glossary: z.array(GlossaryTermSchema).max(24).default([]),
  sections: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        number: z.string().min(1).max(16),
        title: z.string().min(1).max(140),
        kicker: z.string().max(72).optional(),
        pageStart: z.number().int().min(1).max(500),
        pageEnd: z.number().int().min(1).max(500),
        summary: z.string().min(1).max(360),
        readMinutes: z.number().int().min(1).max(25).default(3),
      }),
    )
    .min(2)
    .max(24),
});
export type EditionOutline = z.infer<typeof EditionOutlineSchema>;

export const InteractiveEditionSchema = z.object({
  schemaVersion: z.literal("2.0"),
  id: z.string().min(1).max(64),
  arxivId: z.string().optional(),
  meta: EditionOutlineSchema.shape.meta,
  glossary: z.array(GlossaryTermSchema).default([]),
  sections: z.array(EditionSectionSchema).min(1).max(24),
});
export type InteractiveEdition = z.infer<typeof InteractiveEditionSchema>;

export const SectionGenerationResponseSchema = z.object({
  sectionId: z.string().min(1).max(64),
  blocks: z.array(InteractiveBlockSchema).min(1).max(20),
});
export type SectionGenerationResponse = z.infer<typeof SectionGenerationResponseSchema>;
