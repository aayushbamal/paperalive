"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Volume2, RotateCcw, Pin, BookOpen, SlidersHorizontal } from "lucide-react";
import type { SimulationSpec } from "@/lib/schemas/simulation";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";
import { evaluateNarration } from "@/lib/voice/narration";
import { NarrationBar } from "@/components/voice/NarrationBar";
import { MatrixHeatmap } from "@/components/sim/primitives/MatrixHeatmap";
import { OptimizationSurface } from "@/components/sim/primitives/OptimizationSurface";
import { ParticleCanvas } from "@/components/sim/primitives/ParticleCanvas";
import { CurveLab } from "@/components/sim/primitives/CurveLab";
import { GraphStepper } from "@/components/sim/primitives/GraphStepper";
import { StockFlowSim } from "@/components/sim/primitives/StockFlowSim";
import { CustomSimSandbox } from "@/components/sim/CustomSimSandbox";

const PDFViewer = dynamic(
  () => import("@/components/pdf/PDFViewer").then((m) => m.PDFViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-[#F4F3EF] text-xs text-[#52525B]">
        Preparing PDF viewer…
      </div>
    ),
  },
);

interface SimulationShellProps {
  spec: SimulationSpec;
  pdfBytes: ArrayBuffer | null;
  isLoadingPdf?: boolean;
  pdfError?: string | null;
  onRetryPdf?: () => void;
  customSimHtml?: string;
  showcaseKey?: string;
}

export function SimulationShell({
  spec,
  pdfBytes,
  isLoadingPdf,
  pdfError,
  onRetryPdf,
  customSimHtml,
  showcaseKey,
}: SimulationShellProps) {
  const initialValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of spec.parameters) map[p.id] = p.defaultValue;
    return map;
  }, [spec.parameters]);

  const [values, setValues] = useState<Record<string, number>>(initialValues);
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    spec.scenarios[0]?.id ?? null,
  );
  const [activeAnchorIds, setActiveAnchorIds] = useState<string[]>(
    spec.anchors[0] ? [spec.anchors[0].id] : [],
  );
  const [drawerTab, setDrawerTab] = useState<"controls" | "ideas">("controls");
  const [mobileTab, setMobileTab] = useState<"sim" | "paper">("sim");
  const [showNarration, setShowNarration] = useState(false);
  const [narrateSeq, setNarrateSeq] = useState(0);

  const scope = useMemo(() => ({ ...values, ...metrics }), [values, metrics]);

  const narration = useMemo(
    () =>
      evaluateNarration(
        spec.narrationRules,
        scope,
        spec.meta.summary,
        spec.meta.summary,
      ),
    [spec.narrationRules, scope, spec.meta.summary],
  );

  function applyScenario(id: string) {
    const s = spec.scenarios.find((x) => x.id === id);
    if (!s) return;
    setValues((prev) => ({ ...prev, ...s.values }));
    setActiveScenarioId(id);
    if (s.anchorIds.length) setActiveAnchorIds(s.anchorIds);
    if (showNarration) setNarrateSeq((n) => n + 1);
  }

  function handleReset() {
    setValues(initialValues);
    setActiveScenarioId(spec.scenarios[0]?.id ?? null);
    setActiveAnchorIds(spec.anchors[0] ? [spec.anchors[0].id] : []);
  }

  function handleHighlightClick(anchorId: string) {
    setActiveAnchorIds([anchorId]);
    setDrawerTab("controls");
  }

  function renderPrimitive() {
    if (!spec.fitsPrimitives && customSimHtml) {
      return (
        <CustomSimSandbox
          html={customSimHtml}
          title={spec.meta.title}
          summary={spec.meta.summary}
          keyEquations={spec.takeaways.map((t) => t.text)}
          onAnchorFocus={(id) => setActiveAnchorIds([id])}
        />
      );
    }

    switch (spec.model.kind) {
      case "matrix_heatmap":
        return (
          <MatrixHeatmap
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
      case "optimization_surface":
        return (
          <OptimizationSurface
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
      case "particle_canvas":
        return (
          <ParticleCanvas
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
      case "curve_lab":
        return (
          <CurveLab
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
      case "graph_stepper":
        return (
          <GraphStepper
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
      case "stock_flow_sim":
        return (
          <StockFlowSim
            model={spec.model}
            values={values}
            onMetricChange={setMetrics}
          />
        );
    }
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-[#FAF9F6]">
      {/* Slim 48px header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#E4E4E7] bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#52525B] transition hover:bg-[#FAF9F6] hover:text-[#18181B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <PaperAliveLogo size={20} />
            <span className="hidden sm:inline">Gallery</span>
          </Link>
          <span className="h-4 w-px shrink-0 bg-[#E4E4E7]" />
          <h1 className="truncate text-sm font-semibold tracking-tight text-[#18181B]">
            {spec.meta.title}
          </h1>
          {spec.arxivId && (
            <span className="font-mono-num hidden rounded bg-[#F4F3EF] px-1.5 py-0.5 text-[10px] text-[#52525B] md:inline">
              arXiv:{spec.arxivId}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            title="Reset parameters"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNarration(true);
              setNarrateSeq((n) => n + 1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              showNarration
                ? "bg-[#0F766E] text-white"
                : "border border-[#0F766E]/30 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#0F766E] hover:text-white"
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Explain Change</span>
          </button>
        </div>
      </header>

      {/* Responsive mobile tab bar */}
      <div className="flex border-b border-[#E4E4E7] bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("sim")}
          className={`flex-1 py-2 text-xs font-medium ${
            mobileTab === "sim"
              ? "border-b-2 border-[#0F766E] text-[#0F766E]"
              : "text-[#52525B]"
          }`}
        >
          Simulation
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("paper")}
          className={`flex-1 py-2 text-xs font-medium ${
            mobileTab === "paper"
              ? "border-b-2 border-[#0F766E] text-[#0F766E]"
              : "text-[#52525B]"
          }`}
        >
          Paper PDF
        </button>
      </div>

      {/* Main split-screen body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left pane: PDF viewer (45%) */}
        <section
          aria-label="Original Paper PDF"
          className={`min-h-0 border-r border-[#E4E4E7] lg:block lg:w-[45%] ${
            mobileTab === "paper" ? "block w-full" : "hidden"
          }`}
        >
          <PDFViewer
            pdfBytes={pdfBytes}
            isLoadingPdf={isLoadingPdf}
            pdfError={pdfError}
            onRetryPdf={onRetryPdf}
            sourceLabel={spec.meta.sourceTitle}
            anchors={spec.anchors}
            activeAnchorIds={activeAnchorIds}
            onHighlightClick={handleHighlightClick}
          />
        </section>

        {/* Right pane: Interactive simulation + calm tabbed drawer (55%) */}
        <section
          aria-label="Interactive Simulation Lab"
          className={`flex min-h-0 flex-col bg-white lg:flex lg:w-[55%] ${
            mobileTab === "sim" ? "flex w-full" : "hidden"
          }`}
        >
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* Stage */}
            <div className="flex min-h-[290px] flex-col rounded-xl border border-[#E4E4E7] bg-[#FAF9F6] p-4">
              {renderPrimitive()}
            </div>

            {/* Scenario pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {spec.scenarios.map((s) => {
                const active = activeScenarioId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={s.description}
                    onClick={() => applyScenario(s.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-[#18181B] text-white"
                        : "border border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#0F766E] hover:text-[#0F766E]"
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {/* Tabbed Controls | Key Ideas drawer (anti-clutter progressive disclosure) */}
            <div className="mt-5">
              <div className="flex items-center gap-4 border-b border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setDrawerTab("controls")}
                  className={`inline-flex items-center gap-1.5 pb-2 text-xs font-medium transition ${
                    drawerTab === "controls"
                      ? "border-b-2 border-[#0F766E] text-[#18181B]"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Controls
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab("ideas")}
                  className={`inline-flex items-center gap-1.5 pb-2 text-xs font-medium transition ${
                    drawerTab === "ideas"
                      ? "border-b-2 border-[#0F766E] text-[#18181B]"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Key Ideas
                </button>
              </div>

              {drawerTab === "controls" ? (
                <div className="mt-4 space-y-4">
                  {spec.parameters.map((param) => {
                    const isAnchored = param.anchorIds.some((id) =>
                      activeAnchorIds.includes(id),
                    );
                    const val = values[param.id] ?? param.defaultValue;
                    return (
                      <div
                        key={param.id}
                        className={`rounded-lg border p-3 transition ${
                          isAnchored
                            ? "border-[#F59E0B]/60 bg-[#FFFBEB]/50"
                            : "border-transparent bg-[#FAF9F6]/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`param-${param.id}`}
                            className="text-xs font-medium text-[#18181B]"
                          >
                            {param.label}
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-semibold text-[#0F766E]">
                              {Number.isInteger(param.step) ? val : val.toFixed(2)}
                              {param.unit ? ` ${param.unit}` : ""}
                            </span>
                            {param.anchorIds.length > 0 && (
                              <button
                                type="button"
                                aria-label={`Highlight ${param.label} in paper`}
                                title="Highlight in paper"
                                onClick={() => {
                                  setActiveAnchorIds(param.anchorIds);
                                  setMobileTab("paper");
                                }}
                                className="rounded p-1 text-[#52525B] hover:bg-white hover:text-[#D97706]"
                              >
                                <Pin className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          id={`param-${param.id}`}
                          type="range"
                          className="pa-slider mt-2 w-full"
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          value={val}
                          aria-valuemin={param.min}
                          aria-valuemax={param.max}
                          aria-valuenow={val}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            setValues((prev) => ({ ...prev, [param.id]: num }));
                            setActiveScenarioId(null);
                            if (param.anchorIds.length) {
                              setActiveAnchorIds(param.anchorIds);
                            }
                          }}
                        />
                        <p className="mt-1 text-[11px] text-[#52525B]">
                          {param.plainHelp}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-xs leading-relaxed text-[#52525B]">
                    {spec.meta.summary}
                  </p>
                  {spec.model.equationLabel && (
                    <div className="font-mono-num rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] px-3.5 py-2 text-xs text-[#18181B]">
                      {spec.model.equationLabel}
                    </div>
                  )}
                  <ul className="space-y-2">
                    {spec.takeaways.map((t, i) => (
                      <li
                        key={i}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs text-[#18181B]"
                      >
                        <span className="leading-relaxed">{t.text}</span>
                        {t.anchorIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAnchorIds(t.anchorIds);
                              setMobileTab("paper");
                            }}
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#D97706] hover:bg-[#FEF3C7]"
                          >
                            Source
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-[#71717A]">
                    {spec.meta.sourceTitle}
                    {spec.meta.licenseNote ? ` · ${spec.meta.licenseNote}` : ""}
                  </p>
                </div>
              )}
            </div>
          </div>

          <NarrationBar
            visible={showNarration}
            captionText={narration.captionText}
            spokenText={narration.spokenText}
            showcaseKey={showcaseKey ? `${showcaseKey}-${narration.ruleId}` : undefined}
            autoTriggerKey={String(narrateSeq)}
            onClose={() => setShowNarration(false)}
          />
        </section>
      </div>
    </div>
  );
}
