"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, FlaskConical, Loader2 } from "lucide-react";
import { CustomSimMessageSchema } from "@/lib/schemas/simulation";

export interface CustomSimSandboxProps {
  html: string;
  title: string;
  summary: string;
  keyEquations?: string[];
  onAnchorFocus?: (anchorId: string) => void;
  loadTimeoutMs?: number;
}

const DEFAULT_LOAD_TIMEOUT_MS = 8_000;

function CustomSimSandboxInner({
  html,
  title,
  summary,
  keyEquations = [],
  onAnchorFocus,
  loadTimeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
}: CustomSimSandboxProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        !iframeRef.current?.contentWindow ||
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }

      const parsed = CustomSimMessageSchema.safeParse(event.data);
      if (!parsed.success) return;

      if (parsed.data.type === "sim_error") {
        setFailureMessage(parsed.data.message || "Simulation encountered a runtime error.");
      } else if (parsed.data.type === "anchor_focus") {
        onAnchorFocus?.(parsed.data.anchorId);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onAnchorFocus]);

  useEffect(() => {
    if (loaded || failureMessage) return;
    const timer = window.setTimeout(() => {
      setFailureMessage("Custom simulation took too long to load inside the sandbox.");
    }, loadTimeoutMs);
    return () => window.clearTimeout(timer);
  }, [loaded, failureMessage, loadTimeoutMs]);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[#E4E4E7] bg-white">
      <div className="flex items-center justify-between border-b border-[#E4E4E7] bg-[#FAF9F6] px-4 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-[#18181B]">{title}</h3>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
          <FlaskConical className="h-3 w-3" />
          Experimental Custom Sim
        </span>
      </div>

      {failureMessage ? (
        <div className="flex flex-1 flex-col gap-4 p-6">
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#18181B]">
                Interactive view unavailable
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                {failureMessage}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#E4E4E7] bg-[#FAF9F6] p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
              Paper Summary
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-[#18181B]">{summary}</p>
          </div>

          {keyEquations.length > 0 && (
            <div className="rounded-lg border border-[#E4E4E7] bg-white p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
                Key Equations
              </h4>
              <ul className="mt-2 space-y-2">
                {keyEquations.map((eq, idx) => (
                  <li
                    key={`${idx}-${eq}`}
                    className="rounded-md bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#18181B]"
                  >
                    {eq}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="relative flex-1 bg-[#FAF9F6]">
          {!loaded && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#FAF9F6]/80">
              <div className="flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs text-[#52525B] shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                Loading sandboxed simulation...
              </div>
            </div>
          )}
          <iframe
            ref={iframeRef}
            sandbox="allow-scripts"
            srcDoc={html}
            title={`Experimental simulation: ${title}`}
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            className="h-full min-h-[420px] w-full border-0 bg-white"
          />
        </div>
      )}
    </div>
  );
}

export function CustomSimSandbox(props: CustomSimSandboxProps) {
  return <CustomSimSandboxInner key={props.html} {...props} />;
}
