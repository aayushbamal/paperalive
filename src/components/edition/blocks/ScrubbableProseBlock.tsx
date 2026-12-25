"use client";

import React, { useId, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { z } from "zod";
import { safeEvalNumber } from "@/lib/math/safe-eval";
import type { ScrubbableProseBlockSchema } from "@/lib/schemas/edition";

type ScrubbableProseBlockData = z.infer<typeof ScrubbableProseBlockSchema>;
type OutputFormat = "int" | "fixed1" | "fixed2" | "percent" | "compact";

interface ScrubbableProseBlockProps {
  block: ScrubbableProseBlockData;
  onOpenPage?: (page: number) => void;
}

function formatNumberValue(
  value: number | null,
  format?: OutputFormat,
  unit?: string,
): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const unitSuffix = unit ? (unit === "%" ? "%" : ` ${unit}`) : "";

  switch (format) {
    case "int":
      return `${Math.round(value).toLocaleString("en-US")}${unitSuffix}`;
    case "fixed1":
      return `${value.toLocaleString("en-US", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}${unitSuffix}`;
    case "fixed2":
      return `${value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}${unitSuffix}`;
    case "percent": {
      if (unit === "%") {
        const pct = Math.abs(value) < 10 ? value.toFixed(1) : Math.round(value).toString();
        return `${pct}%`;
      }
      const scaled = Math.abs(value) <= 1 ? value * 100 : value;
      const pct = Math.abs(scaled) < 10 ? scaled.toFixed(1) : Math.round(scaled).toString();
      return `${pct}%`;
    }
    case "compact": {
      const abs = Math.abs(value);
      let numStr: string;
      if (abs >= 1_000_000_000) numStr = `${(value / 1_000_000_000).toFixed(2)}B`;
      else if (abs >= 1_000_000) numStr = `${(value / 1_000_000).toFixed(2)}M`;
      else if (abs >= 10_000) numStr = `${(value / 1_000).toFixed(0)}k`;
      else if (abs >= 1_000) numStr = `${(value / 1_000).toFixed(1)}k`;
      else if (abs >= 10) numStr = value.toFixed(1);
      else numStr = value.toFixed(2);
      return `${numStr}${unitSuffix}`;
    }
    default: {
      const abs = Math.abs(value);
      const numStr = Number.isInteger(value)
        ? value.toLocaleString("en-US")
        : abs >= 100
          ? Math.round(value).toLocaleString("en-US")
          : abs >= 10
            ? value.toFixed(1)
            : value.toFixed(2);
      return `${numStr}${unitSuffix}`;
    }
  }
}

function formatVarValue(val: number, step: number, unit?: string): string {
  const numStr = Number.isInteger(step)
    ? Math.round(val).toLocaleString("en-US")
    : step >= 0.1
      ? val.toFixed(1)
      : val.toFixed(2);
  if (!unit) return numStr;
  return unit === "%" ? `${numStr}%` : `${numStr} ${unit}`;
}

export function ScrubbableProseBlock({
  block,
  onOpenPage,
}: ScrubbableProseBlockProps) {
  const idPrefix = useId();

  const initialValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of block.variables) {
      map[v.id] = v.defaultValue;
    }
    return map;
  }, [block.variables]);

  const [values, setValues] = useState<Record<string, number>>(initialValues);

  const isDirty = useMemo(
    () =>
      block.variables.some(
        (v) => Math.abs((values[v.id] ?? v.defaultValue) - v.defaultValue) > 1e-9,
      ),
    [block.variables, values],
  );

  const computed = useMemo(() => {
    const evalScope: Record<string, number> = { ...values };
    const map: Record<string, number | null> = {};
    for (const out of block.outputs) {
      const res = safeEvalNumber(out.expr, evalScope);
      map[out.id] = res;
      if (res !== null && !(out.id in values)) {
        evalScope[out.id] = res;
      }
    }
    return map;
  }, [block.outputs, values]);

  const outputLookup = useMemo(() => {
    const map = new Map<string, ScrubbableProseBlockData["outputs"][number]>();
    for (const o of block.outputs) map.set(o.id, o);
    return map;
  }, [block.outputs]);

  const varLookup = useMemo(() => {
    const map = new Map<string, ScrubbableProseBlockData["variables"][number]>();
    for (const v of block.variables) map.set(v.id, v);
    return map;
  }, [block.variables]);

  const interpolatedInsight = useMemo(() => {
    const parts: React.ReactNode[] = [];
    const regex = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let key = 0;

    while ((match = regex.exec(block.insightTemplate)) !== null) {
      if (match.index > lastIndex) {
        parts.push(block.insightTemplate.slice(lastIndex, match.index));
      }
      const token = match[1];
      const out = outputLookup.get(token);
      const variable = varLookup.get(token);
      if (out) {
        parts.push(
          <span
            key={key++}
            className="font-mono-num border-b border-[#0F766E]/55 px-0.5 font-semibold text-[#0F766E]"
          >
            {formatNumberValue(computed[out.id] ?? null, out.format, out.unit)}
          </span>,
        );
      } else if (variable) {
        const val = values[variable.id] ?? variable.defaultValue;
        parts.push(
          <span
            key={key++}
            className="font-mono-num border-b border-[#D97706]/55 px-0.5 font-medium text-[#B45309]"
          >
            {formatVarValue(val, variable.step, variable.unit)}
          </span>,
        );
      } else {
        parts.push(match[0]);
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < block.insightTemplate.length) {
      parts.push(block.insightTemplate.slice(lastIndex));
    }
    return parts;
  }, [block.insightTemplate, computed, outputLookup, values, varLookup]);

  function updateVar(
    variable: ScrubbableProseBlockData["variables"][number],
    raw: number,
  ) {
    if (!Number.isFinite(raw)) return;
    const clamped = Math.min(variable.max, Math.max(variable.min, raw));
    setValues((prev) => ({ ...prev, [variable.id]: clamped }));
  }

  return (
    <section className="border-t-2 border-b border-[#E7E3DA] border-t-[#0F766E]/55 bg-[#FFFFFF] px-5 py-6 sm:px-7 sm:py-7 pa-paper-shadow">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
            Interactive calculation
          </p>
          <h3 className="font-editorial mt-1 text-[22px] font-medium leading-snug tracking-[-0.015em] text-[#18181B]">
            {block.title}
          </h3>
        </div>

        <div className="flex items-center gap-3">
          {isDirty && (
            <button
              type="button"
              onClick={() => setValues(initialValues)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A] transition hover:text-[#18181B]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
          {block.page && onOpenPage && (
            <button
              type="button"
              onClick={() => onOpenPage(block.page!)}
              aria-label={`Open source page ${block.page}`}
              className="font-mono-num border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
            >
              p.{block.page} ↗
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 max-w-[64ch] text-[14.5px] leading-relaxed text-[#52525B]">
        {block.lead}
      </p>

      {/* Scrubbable variables */}
      <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
        {block.variables.map((v) => {
          const val = values[v.id] ?? v.defaultValue;
          const inputId = `${idPrefix}-${v.id}`;
          return (
            <div key={v.id} className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <label
                  htmlFor={inputId}
                  className="text-[12.5px] font-medium text-[#27272A]"
                >
                  {v.label}
                </label>
                <div className="flex items-baseline gap-1 border-b-2 border-[#0F766E]/60 pb-0.5 transition focus-within:border-[#0F766E]">
                  <input
                    type="number"
                    aria-label={`${v.label} numeric value`}
                    min={v.min}
                    max={v.max}
                    step={v.step}
                    value={val}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      if (e.target.value !== "" && Number.isFinite(next)) {
                        updateVar(v, next);
                      }
                    }}
                    className="font-mono-num w-16 bg-transparent text-right text-[13.5px] font-semibold text-[#0F766E] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  {v.unit && (
                    <span className="font-mono-num text-[11px] text-[#71717A]">
                      {v.unit}
                    </span>
                  )}
                </div>
              </div>

              <input
                id={inputId}
                type="range"
                className="pa-slider w-full"
                min={v.min}
                max={v.max}
                step={v.step}
                value={val}
                aria-valuemin={v.min}
                aria-valuemax={v.max}
                aria-valuenow={val}
                onChange={(e) => updateVar(v, Number(e.target.value))}
              />

              <div className="font-mono-num flex justify-between text-[10px] text-[#71717A]">
                <span>{formatVarValue(v.min, v.step, v.unit)}</span>
                <span>{formatVarValue(v.max, v.step, v.unit)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live computed outputs ledger */}
      <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#E7E3DA] pt-5 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-10">
        {block.outputs.map((out) => {
          const val = computed[out.id] ?? null;
          return (
            <div key={out.id} className="min-w-[110px]">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                {out.label}
              </p>
              <p
                className={`font-mono-num mt-1 tracking-tight ${
                  out.highlight
                    ? "text-[26px] font-semibold text-[#0F766E]"
                    : "text-[20px] font-medium text-[#18181B]"
                }`}
              >
                {formatNumberValue(val, out.format, out.unit)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Live interpolated insight */}
      <div className="mt-6 border-l-2 border-[#0F766E]/55 bg-[#F4F1EA]/65 px-4 py-3 text-[14px] leading-relaxed text-[#27272A]">
        {interpolatedInsight}
      </div>
    </section>
  );
}
