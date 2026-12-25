import { describe, expect, it } from "vitest";
import { evaluateNarration } from "@/lib/voice/narration";

describe("narration rule evaluator", () => {
  const rules = [
    {
      id: "overshoot",
      when: "lr > 1.0",
      captionTemplate: "Learning rate {{lr}} overshoots the valley (loss {{loss}}).",
      spokenText: "At this high learning rate, steps overshoot the minimum and oscillate.",
      anchorIds: ["a-lr"],
    },
    {
      id: "smooth",
      when: "lr <= 1.0",
      captionTemplate: "Smooth descent at learning rate {{lr}} (loss {{loss}}).",
      spokenText: "The step size sits in the stable range and descends smoothly.",
      anchorIds: ["a-lr"],
    },
  ];

  it("separates exact live captionText from regime-bucketed spokenText", () => {
    const res1 = evaluateNarration(rules, { lr: 1.45, loss: 3.21 }, "Fallback", "Fallback");
    const res2 = evaluateNarration(rules, { lr: 1.72, loss: 4.88 }, "Fallback", "Fallback");
    expect(res1.captionText).toContain("1.45");
    expect(res2.captionText).toContain("1.72");
    // Exact same regime-level spokenText guarantees high ElevenLabs cache hit rate!
    expect(res1.spokenText).toBe(res2.spokenText);
    expect(res1.ruleId).toBe("overshoot");
  });

  it("clamps spokenText to <= 280 chars", () => {
    const longRule = [
      {
        id: "long",
        when: "lr >= 0",
        captionTemplate: "ok",
        spokenText: "x".repeat(400),
        anchorIds: [],
      },
    ];
    const res = evaluateNarration(longRule, { lr: 0.1 }, "F", "F");
    expect(res.spokenText.length).toBeLessThanOrEqual(280);
  });
});
