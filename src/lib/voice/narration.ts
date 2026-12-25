import { safeEvalBoolean } from "@/lib/math/safe-eval";
import type { NarrationRule } from "@/lib/schemas/simulation";

export interface NarrationOutput {
  captionText: string;
  spokenText: string;
  ruleId: string;
  anchorIds: string[];
}

function interpolateTemplate(template: string, scope: Record<string, number>): string {
  return template.replace(/\{\{([a-zA-Z_][a-zA-Z0-9_]*)\}\}/g, (_, key: string) => {
    const val = scope[key];
    if (typeof val !== "number" || !Number.isFinite(val)) return "?";
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  });
}

function clampSpeech(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length <= 280 ? clean : clean.slice(0, 277) + "...";
}

export function evaluateNarration(
  rules: NarrationRule[],
  scope: Record<string, number>,
  fallbackCaption: string,
  fallbackSpoken: string,
): NarrationOutput {
  for (const rule of rules) {
    if (safeEvalBoolean(rule.when, scope)) {
      return {
        captionText: interpolateTemplate(rule.captionTemplate, scope),
        spokenText: clampSpeech(rule.spokenText),
        ruleId: rule.id,
        anchorIds: rule.anchorIds,
      };
    }
  }
  return {
    captionText: interpolateTemplate(fallbackCaption, scope),
    spokenText: clampSpeech(fallbackSpoken),
    ruleId: "default",
    anchorIds: [],
  };
}
