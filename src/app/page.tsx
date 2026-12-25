import Link from "next/link";
import { SHOWCASE_PAPERS, type ShowcaseEntry } from "@/data/showcase";
import { UploadCard } from "@/components/upload/UploadCard";
import { ArrowUpRight } from "lucide-react";

function MiniPreview({ kind }: { kind: ShowcaseEntry["previewKind"] }) {
  if (kind === "attention") {
    return (
      <svg viewBox="0 0 180 68" className="h-16 w-full">
        {[0, 1, 2, 3, 4].map((r) =>
          [0, 1, 2, 3, 4].map((c) => {
            const w = r === c ? 0.9 : Math.max(0.08, 1 - Math.abs(r - c) * 0.34);
            return (
              <rect
                key={`${r}-${c}`}
                x={30 + c * 24}
                y={8 + r * 10.5}
                width={20}
                height={8}
                rx={2}
                fill="#0F766E"
                fillOpacity={w * 0.78}
              />
            );
          }),
        )}
      </svg>
    );
  }
  if (kind === "descent") {
    return (
      <svg viewBox="0 0 180 68" className="h-16 w-full">
        <ellipse cx="90" cy="34" rx="68" ry="26" fill="none" stroke="#E4E4E7" strokeWidth="1.2" />
        <ellipse cx="90" cy="34" rx="46" ry="18" fill="none" stroke="#D4D4D8" strokeWidth="1.2" />
        <ellipse cx="90" cy="34" rx="24" ry="9" fill="#0F766E" fillOpacity="0.1" stroke="#0F766E" strokeOpacity="0.35" strokeWidth="1.2" />
        <path d="M 32 18 L 56 44 L 74 26 L 86 35 L 90 34" fill="none" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="18" r="3.5" fill="#D97706" />
        <circle cx="90" cy="34" r="3.5" fill="#0F766E" />
      </svg>
    );
  }
  if (kind === "oscillator") {
    return (
      <svg viewBox="0 0 180 68" className="h-16 w-full">
        <line x1="12" y1="34" x2="168" y2="34" stroke="#E4E4E7" strokeWidth="1" strokeDasharray="3 3" />
        <path
          d="M 12 10 Q 26 62, 40 34 T 68 34 T 96 34 T 124 34 T 152 34 L 168 34"
          fill="none"
          stroke="#0F766E"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M 12 10 Q 34 26, 62 31 T 168 34"
          fill="none"
          stroke="#D97706"
          strokeWidth="1.6"
          strokeOpacity="0.7"
          strokeDasharray="4 3"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 68" className="h-16 w-full">
      <line x1="14" y1="58" x2="166" y2="58" stroke="#E4E4E7" strokeWidth="1" />
      <path d="M 14 14 C 55 16, 75 46, 166 52" fill="none" stroke="#52525B" strokeWidth="1.6" strokeOpacity="0.6" />
      <path d="M 14 55 C 50 54, 65 14, 88 18 C 110 22, 128 52, 166 57" fill="none" stroke="#D97706" strokeWidth="2" />
      <path d="M 14 57 C 60 56, 86 24, 166 16" fill="none" stroke="#0F766E" strokeWidth="2" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-6 pb-20 pt-6">
      {/* Zone 1: Minimal Header */}
      <header className="flex h-12 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
          <span className="text-sm font-semibold tracking-tight text-[#18181B]">
            PaperAlive
          </span>
        </div>
        <a
          href="#examples"
          className="text-xs font-medium text-[#52525B] transition hover:text-[#18181B]"
        >
          Live papers
        </a>
      </header>

      {/* Zone 2: Clean Hero + Dropzone */}
      <section className="mx-auto mt-14 max-w-2xl text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-[#18181B] sm:text-5xl">
          Turn dense papers into live simulations.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#52525B] sm:text-base">
          Play with the actual math behind CS/ML, physics, and dynamics PDFs — every control glows straight back to the source line.
        </p>
      </section>

      <section className="mt-9">
        <UploadCard />
      </section>

      {/* Zone 3: 2x2 Showcase Grid */}
      <section id="examples" className="mt-16">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#18181B]">
            Try a real published paper
          </h2>
          <span className="text-xs text-[#52525B]">No API key required</span>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {SHOWCASE_PAPERS.map((paper) => (
            <Link
              key={paper.id}
              href={`/lab/${paper.id}`}
              className="group flex flex-col rounded-xl border border-[#E4E4E7] bg-white p-5 transition hover:border-[#0F766E]"
            >
              <div className="mb-4 rounded-lg bg-[#FAF9F6] px-3 py-3">
                <MiniPreview kind={paper.previewKind} />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
                  {paper.domainLabel}
                </span>
                <span className="font-mono-num text-[11px] text-[#71717A]">
                  arXiv:{paper.arxivId}
                </span>
              </div>

              <h3 className="mt-3 flex items-center justify-between text-base font-semibold tracking-tight text-[#18181B]">
                <span>{paper.spec.meta.title}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#A1A1AA] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0F766E]" />
              </h3>

              <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">
                {paper.tagline}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
