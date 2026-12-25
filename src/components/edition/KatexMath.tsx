"use client";

import React, { useEffect, useRef } from "react";
import katex from "katex";

interface KatexMathProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function KatexMath({
  latex,
  displayMode = false,
  className = "",
  ariaLabel,
}: KatexMathProps) {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.textContent = "";
    const expr = latex.trim();
    if (!expr) return;
    katex.render(expr, el, {
      throwOnError: false,
      displayMode,
      strict: "ignore",
      trust: false,
    });
  }, [latex, displayMode]);

  return (
    <span
      ref={ref}
      aria-label={ariaLabel ?? latex}
      className={
        displayMode
          ? `block w-full overflow-x-auto text-center ${className}`
          : `inline-block align-baseline ${className}`
      }
    />
  );
}
