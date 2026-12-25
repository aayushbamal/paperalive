"use client";

import React, { useId, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { z } from "zod";
import type { EmbeddedSimBlockSchema } from "@/lib/schemas/edition";
import { MatrixHeatmap } from "@/components/sim/primitives/MatrixHeatmap";
import { OptimizationSurface } from "@/components/sim/primitives/OptimizationSurface";
import { ParticleCanvas } from "@/components/sim/primitives/ParticleCanvas";
import { CurveLab } from "@/components/sim/primitives/CurveLab";
import { GraphStepper } from "@/components/sim/primitives/GraphStepper";
import { StockFlowSim } from "@/components/sim/primitives/StockFlowSim";

type EmbeddedSimBlockData = z.infer<typeof EmbeddedSimBlockSchema>;

interface EmbeddedSimBlockProps {
  block: EmbeddedSimBlockData;
  onOpenPage?: (page: number) => void;
}

export function EmbeddedSimBlock({
  block,
  onOpenPage,
}: EmbeddedSimBlockProps) {
  const idPrefix = useId();

  const initialValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of block.parameters) {
      map[p.id] = p.defaultValue;
    }
    return map;
  }, [block.parameters]);

  const [values, setValues] = useState<Record<string, number>>(initialValues);

  const isDirty = useMemo(
    () =>
      block.parameters.some(
        (p) =>
          Math.abs((values[p.id] ?? p.defaultValue) - p.defaultValue) > 1e-9,
      ),
    [block.parameters, values],
  );

  function renderPrimitive() {
    switch (block.model.kind) {
      case "matrix_heatmap":
        return <MatrixHeatmap model={block.model} values={values} />;
      case "optimization_surface":
        return <OptimizationSurface model={block.model} values={values} />;
      case "particle_canvas":
        return <ParticleCanvas model={block.model} values={values} />;
      case "curve_lab":
        return <CurveLab model={block.model} values={values} />;
      case "graph_stepper":
        return <GraphStepper model={block.model} values={values} />;
      case "stock_flow_sim":
        return <StockFlowSim model={block.model} values={values} />;
    }
  }

  return (
    <figure className="space-y-5 border-t border-b border-[#E7E3DA] py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
          Interactive figure
        </span>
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
              aria-label={`Open figure source on page ${block.page}`}
              className="font-mono-num border-b border-transparent text-[10.5px] text-[#71717A] transition hover:border-[#D97706] hover:text-[#B45309]"
            >
              p.{block.page} ↗
            </button>
          )}
        </div>
      </div>

      {/* Inset editorial simulation stage */}
      <div className="min-h-[260px] rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] p-4 sm:p-5 pa-paper-shadow">
        {renderPrimitive()}
      </div>

      {/* Delicate serif caption */}
      <figcaption className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-editorial text-[19px] font-medium leading-snug text-[#18181B]">
            {block.title}
          </p>
          {block.model.equationLabel && (
            <span className="font-mono-num text-[11px] text-[#71717A]">
              {block.model.equationLabel}
            </span>
          )}
        </div>
        <p className="max-w-[66ch] text-[13.5px] leading-relaxed text-[#52525B]">
          {block.prompt}
        </p>
        {block.callout && (
          <p className="max-w-[64ch] border-l-2 border-[#D97706]/55 pl-3 font-editorial text-[13.5px] italic text-[#52525B]">
            {block.callout}
          </p>
        )}
      </figcaption>

      {/* Concise parameter sliders underneath */}
      {block.parameters.length > 0 && (
        <div className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-[#E7E3DA] pt-4 sm:grid-cols-2">
          {block.parameters.map((param) => {
            const val = values[param.id] ?? param.defaultValue;
            const inputId = `${idPrefix}-${param.id}`;
            return (
              <div key={param.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor={inputId}
                    className="text-[12px] font-medium text-[#27272A]"
                  >
                    {param.label}
                  </label>
                  <span className="font-mono-num text-[12px] font-semibold text-[#0F766E]">
                    {Number.isInteger(param.step) ? val : val.toFixed(2)}
                    {param.unit ? ` ${param.unit}` : ""}
                  </span>
                </div>
                <input
                  id={inputId}
                  type="range"
                  className="pa-slider w-full"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={val}
                  aria-valuemin={param.min}
                  aria-valuemax={param.max}
                  aria-valuenow={val}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num)) {
                      setValues((prev) => ({ ...prev, [param.id]: num }));
                    }
                  }}
                />
                <p className="text-[11px] leading-snug text-[#71717A]">
                  {param.plainHelp}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </figure>
  );
}
