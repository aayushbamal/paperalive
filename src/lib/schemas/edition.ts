import { z } from "zod";
import { DomainKindSchema, SimulationModelSchema, ParameterDefSchema } from "@/lib/schemas/simulation";

export const DepthModeSchema = z.enum(["intuition", "standard", "deep"]);
export type DepthMode = z.infer<typeof DepthModeSchema>;

export const GlossaryTermSchema = z.object({
  term: z.string().min(1).max(60),
  shortDef: z.string().min(1).max(240),
  analogy: z.string().max(200).optional(),
  page: z.number().int().min(1).max(500).optional(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const ProseBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("prose"),
  heading: z.string().max(120).optional(),
  dropCap: z.boolean().optional(),
  page: z.number().int().min(1).max(500).optional(),
  quote: z.string().max(260).optional(),
  depth: z.object({
    intuition: z.string().min(1).max(1600),
    standard: z.string().min(1).max(2000),
    deep: z.string().min(1).max(2400),
  }),
  sidenote: z.string().max(320).optional(),
});

export const ScrubVariableSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).max(32),
    label: z.string().min(1).max(40),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    defaultValue: z.number().finite(),
    unit: z.string().max(16).optional(),
  })
  .refine((v) => v.min < v.max);

export const ScrubbableProseBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("scrubbable_prose"),
  title: z.string().min(1).max(120),
  page: z.number().int().min(1).max(500).optional(),
  lead: z.string().min(1).max(240),
  variables: z.array(ScrubVariableSchema).min(1).max(4),
  outputs: z
    .array(
      z.object({
        id: z.string().min(1).max(32),
        label: z.string().min(1).max(64),
        expr: z.string().min(1).max(240),
        unit: z.string().max(16).optional(),
        format: z.enum(["int", "fixed1", "fixed2", "percent", "compact"]).optional(),
        highlight: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(5),
  insightTemplate: z.string().min(1).max(360),
});

export const SymbolEquationBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("symbol_equation"),
  label: z.string().min(1).max(100),
  latex: z.string().min(1).max(600),
  page: z.number().int().min(1).max(500).optional(),
  summary: z.string().min(1).max(320),
  symbols: z
    .array(
      z.object({
        symbol: z.string().min(1).max(48),
        latex: z.string().min(1).max(80).optional(),
        name: z.string().min(1).max(64),
        meaning: z.string().min(1).max(260),
        shapeOrUnit: z.string().max(64).optional(),
        whyItMatters: z.string().max(240).optional(),
      }),
    )
    .min(1)
    .max(10),
});

export const StepWalkthroughBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("step_walkthrough"),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(220).optional(),
  page: z.number().int().min(1).max(500).optional(),
  steps: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        tag: z.string().min(1).max(32),
        title: z.string().min(1).max(100),
        explanation: z.string().min(1).max(600),
        latex: z.string().max(320).optional(),
        exampleIO: z.string().max(240).optional(),
        whyNeeded: z.string().max(280),
      }),
    )
    .min(2)
    .max(8),
});

export const ConceptDiagramBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("concept_diagram"),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(220).optional(),
  page: z.number().int().min(1).max(500).optional(),
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().min(1).max(48),
        role: z.string().min(1).max(40),
        input: z.string().max(120),
        transform: z.string().max(260),
        output: z.string().max(120),
        ifRemoved: z.string().max(240),
        lane: z.enum(["primary", "compare"]).default("primary"),
      }),
    )
    .min(2)
    .max(8),
});

export const TableExplorerBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("table_explorer"),
  title: z.string().min(1).max(120),
  caption: z.string().min(1).max(260),
  page: z.number().int().min(1).max(500).optional(),
  metricLabel: z.string().min(1).max(64),
  metricUnit: z.string().max(24).optional(),
  higherIsBetter: z.boolean().default(true),
  columns: z.array(z.string().min(1).max(40)).min(1).max(5),
  rows: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().min(1).max(80),
        values: z.array(z.string().max(40)).min(1).max(5),
        numericScore: z.number().finite().optional(),
        note: z.string().max(280),
        highlight: z.boolean().optional(),
        tag: z.string().max(32).optional(),
      }),
    )
    .min(2)
    .max(12),
});

export const PredictCheckBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("predict_check"),
  prompt: z.string().min(1).max(260),
  page: z.number().int().min(1).max(500).optional(),
  options: z
    .array(
      z.object({
        id: z.string().min(1).max(24),
        label: z.string().min(1).max(160),
        isBest: z.boolean(),
        feedback: z.string().min(1).max(320),
      }),
    )
    .min(2)
    .max(4),
});

export const EmbeddedSimBlockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.literal("embedded_sim"),
  title: z.string().min(1).max(120),
  prompt: z.string().min(1).max(240),
  page: z.number().int().min(1).max(500).optional(),
  parameters: z.array(ParameterDefSchema).min(1).max(4),
  model: SimulationModelSchema,
  callout: z.string().max(240).optional(),
});

export const InteractiveBlockSchema = z.discriminatedUnion("type", [
  ProseBlockSchema,
  ScrubbableProseBlockSchema,
  SymbolEquationBlockSchema,
  StepWalkthroughBlockSchema,
  ConceptDiagramBlockSchema,
  TableExplorerBlockSchema,
  PredictCheckBlockSchema,
  EmbeddedSimBlockSchema,
]);
export type InteractiveBlock = z.infer<typeof InteractiveBlockSchema>;

export const EditionSectionSchema = z.object({
  id: z.string().min(1).max(64),
  number: z.string().min(1).max(12),
  title: z.string().min(1).max(120),
  kicker: z.string().max(64).optional(),
  pageStart: z.number().int().min(1).max(500),
  pageEnd: z.number().int().min(1).max(500),
  summary: z.string().min(1).max(300),
  readMinutes: z.number().int().min(1).max(20).default(2),
  blocks: z.array(InteractiveBlockSchema).default([]),
});
export type EditionSection = z.infer<typeof EditionSectionSchema>;

export const EditionOutlineSchema = z.object({
  schemaVersion: z.literal("2.0"),
  arxivId: z.string().optional(),
  meta: z.object({
    title: z.string().min(1).max(160),
    subtitle: z.string().max(240).optional(),
    authors: z.string().max(260),
    venueOrYear: z.string().max(80),
    domain: DomainKindSchema,
    domainLabel: z.string().min(1).max(40),
    pageCount: z.number().int().min(1).max(500),
    abstractHook: z.string().min(1).max(420),
    keyContribution: z.string().min(1).max(280),
    licenseNote: z.string().max(180).optional(),
  }),
  glossary: z.array(GlossaryTermSchema).max(20).default([]),
  sections: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        number: z.string().min(1).max(12),
        title: z.string().min(1).max(120),
        kicker: z.string().max(64).optional(),
        pageStart: z.number().int().min(1).max(500),
        pageEnd: z.number().int().min(1).max(500),
        summary: z.string().min(1).max(300),
        readMinutes: z.number().int().min(1).max(20).default(2),
      }),
    )
    .min(2)
    .max(14),
});
export type EditionOutline = z.infer<typeof EditionOutlineSchema>;

export const InteractiveEditionSchema = z.object({
  schemaVersion: z.literal("2.0"),
  id: z.string().min(1).max(64),
  arxivId: z.string().optional(),
  meta: EditionOutlineSchema.shape.meta,
  glossary: z.array(GlossaryTermSchema).default([]),
  sections: z.array(EditionSectionSchema).min(1).max(14),
});
export type InteractiveEdition = z.infer<typeof InteractiveEditionSchema>;

export const SectionGenerationResponseSchema = z.object({
  sectionId: z.string().min(1).max(64),
  blocks: z.array(InteractiveBlockSchema).min(1).max(10),
});
export type SectionGenerationResponse = z.infer<typeof SectionGenerationResponseSchema>;
