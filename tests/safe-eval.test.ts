import { describe, expect, it } from "vitest";
import {
  validateExpression,
  safeEvalNumber,
  safeEvalBoolean,
} from "@/lib/math/safe-eval";

describe("safe-eval hardening", () => {
  it("evaluates valid mathematical expressions cleanly", () => {
    expect(validateExpression("10 - slope * x + sin(x)", ["slope", "x"])).toEqual({ ok: true });
    const val = safeEvalNumber("a * x^2 + exp(-x)", { a: 2, x: 0 });
    expect(val).toBeCloseTo(1, 5);
  });

  it("supports boolean regime rules safely", () => {
    expect(safeEvalBoolean("lr > 1.2 and damping < 0.5", { lr: 1.5, damping: 0.2 })).toBe(true);
    expect(safeEvalBoolean("lr > 1.2 and damping < 0.5", { lr: 0.5, damping: 0.2 })).toBe(false);
  });

  it("blocks CVE-class dangerous functions (import, evaluate, createUnit, parse)", () => {
    for (const expr of [
      'import("fs")',
      'evaluate("1+1")',
      'createUnit("foo")',
      'parse("2+2")',
      'simplify("x+x")',
      'derivative("x^2", "x")',
    ]) {
      expect(validateExpression(expr, ["x"]).ok).toBe(false);
      expect(safeEvalNumber(expr, { x: 1 })).toBeNull();
    }
  });

  it("blocks AccessorNode, AssignmentNode, RangeNode, and ObjectNode", () => {
    for (const expr of [
      "x.constructor.prototype",
      "a = 5",
      "1:10000000",
      "{a: 1}",
      "f(x) = x + 1",
    ]) {
      expect(validateExpression(expr, ["x", "a"]).ok).toBe(false);
      expect(safeEvalNumber(expr, { x: 1, a: 2 })).toBeNull();
    }
  });

  it("returns null on undeclared symbols, excessive length, or non-finite outputs", () => {
    expect(validateExpression("unknownVar + 1", ["x"]).ok).toBe(false);
    expect(validateExpression("x + ".repeat(80) + "x", ["x"]).ok).toBe(false);
    expect(safeEvalNumber("1 / x", { x: 0 })).toBeNull();
    expect(safeEvalNumber("exp(1000)", {})).toBeNull();
  });
});
