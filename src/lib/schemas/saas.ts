import { z } from "zod";
import {
  DepthModeSchema,
  EditionOutlineSchema,
  InteractiveBlockSchema,
} from "@/lib/schemas/edition";

export const SaveLibraryEditionSchema = z.object({
  arxivId: z.string().min(1).max(64).optional(),
  pdfHash: z.string().regex(/^[a-f0-9]{64}$/),
  outline: EditionOutlineSchema,
  storagePath: z.string().max(300).optional(),
  sections: z
    .array(
      z.object({
        sectionId: z.string().min(1).max(64),
        blocks: z.array(InteractiveBlockSchema).max(20),
      }),
    )
    .max(24)
    .default([]),
});

export const SaveSectionToCloudSchema = z.object({
  editionId: z.string().uuid(),
  sectionId: z.string().min(1).max(64),
  blocks: z.array(InteractiveBlockSchema).max(20),
});

export const UpdatePaperVisibilitySchema = z.object({
  visibility: z.enum(["private", "unlisted", "public"]),
});

export const UpdateProgressSchema = z.object({
  editionId: z.string().uuid(),
  activeSectionId: z.string().max(64).default(""),
  completedSections: z.array(z.string().max(64)).max(40).default([]),
  scrollPct: z.number().int().min(0).max(100).default(0),
  depthMode: DepthModeSchema.default("standard"),
});

export const CreateMarginNoteSchema = z.object({
  editionId: z.string().uuid(),
  sectionId: z.string().min(1).max(64),
  blockId: z.string().max(64).optional(),
  page: z.number().int().min(1).max(2000).optional(),
  noteText: z.string().trim().min(1).max(2000),
});

export const CreateTransformJobSchema = z.object({
  editionId: z.string().uuid(),
  sectionIds: z.array(z.string().min(1).max(64)).min(1).max(24),
});

export const TickTransformJobSchema = z.object({
  sectionId: z.string().min(1).max(64),
  outcome: z.enum(["completed", "failed"]),
  blocks: z.array(InteractiveBlockSchema).max(20).optional(),
});

export const UpdateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
});
