"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Maximize2, Minimize2, Sparkles } from "lucide-react";
import type { InteractiveVisualBlock } from "@/lib/schemas/edition";
import { CustomSimMessageSchema } from "@/lib/schemas/simulation";

interface InteractiveVisualBlockProps {
  block: InteractiveVisualBlock;
  onOpenPage?: (page: number) => void;
}

export function InteractiveVisualBlockView({
  block,
  onOpenPage,
}: InteractiveVisualBlockProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setRuntimeError(null), 0);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const parsed = CustomSimMessageSchema.safeParse(event.data);
      if (!parsed.success) return;
      if (parsed.data.type === "sim_error") {
        setRuntimeError(parsed.data.message);
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("message", onMessage);
    };
  }, [block.html]);

  const heightPx = expanded ? Math.min(680, block.height + 180) : block.height;

  return (
    <figure className="pa-paper-shadow overflow-hidden rounded-xl border border-[#E7E3DA] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E3DA] px-5 py-3.5 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0F766E]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Interactive Diagram</span>
          </div>
          <h3 className="font-editorial mt-0.5 text-[20px] font-medium leading-snug text-[#18181B]">
            {block.title}
          </h3>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? "Shrink diagram" : "Expand diagram"}
            className="rounded-full border border-[#E7E3DA] p-1.5 text-[#52525B] transition hover:border-[#18181B] hover:text-[#18181B]"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          {block.page && onOpenPage && (
            <button
              type="button"
              onClick={() => onOpenPage(block.page!)}
              className="font-mono-num rounded-full border border-[#E7E3DA] px-2.5 py-1 text-[10.5px] text-[#52525B] transition hover:border-[#D97706] hover:text-[#B45309]"
            >
              p.{block.page} ↗
            </button>
          )}
        </div>
      </div>

      {runtimeError ? (
        <div className="flex flex-col items-center justify-center gap-2 bg-[#FFFBEB] px-6 py-10 text-center">
          <AlertTriangle className="h-5 w-5 text-[#D97706]" />
          <p className="text-xs font-medium text-[#92400E]">
            Interactive diagram hit a rendering error
          </p>
          <p className="max-w-md text-[11px] text-[#78350F]">{runtimeError}</p>
        </div>
      ) : (
        <iframe
          ref={iframeRef}
          title={block.title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={block.html}
          className="block w-full border-0 bg-[#FAF9F6] transition-[height] duration-200"
          style={{ height: `${heightPx}px` }}
        />
      )}

      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E3DA] bg-[#FAF9F6] px-5 py-2.5 text-[11.5px] text-[#52525B]">
        <span className="leading-relaxed">{block.caption}</span>
        {block.interactionHint && (
          <span className="shrink-0 font-medium text-[#0F766E]">
            {block.interactionHint}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
