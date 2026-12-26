import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen } from "lucide-react";
import { SHOWCASE_PAPERS } from "@/data/showcase";
import { UploadCard } from "@/components/upload/UploadCard";
import { AuthStatusLink } from "@/components/auth/AuthStatusLink";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";

export default function HomePage() {
  const quickLabs = SHOWCASE_PAPERS.filter((p) => p.id !== "attention");

  return (
    <main className="mx-auto max-w-6xl px-6 pb-24 pt-7 sm:px-10">
      {/* Minimal Editorial Masthead */}
      <header className="flex items-center justify-between border-b border-[#E7E3DA] pb-5">
        <div className="flex items-center gap-2.5">
          <PaperAliveLogo size={28} />
          <div className="flex items-baseline gap-3">
            <span className="font-editorial text-xl font-medium tracking-[-0.02em] text-[#18181B]">
              PaperAlive
            </span>
            <span className="hidden text-[11px] uppercase tracking-[0.16em] text-[#71717A] sm:inline">
              Interactive Editions
            </span>
          </div>
        </div>

        <nav className="flex items-center gap-5 text-xs font-medium text-[#52525B]">
          <Link href="/read/attention" className="hidden transition hover:text-[#18181B] sm:inline">
            Featured Edition
          </Link>
          <a href="#labs" className="hidden transition hover:text-[#18181B] sm:inline">
            Live Labs
          </a>
          <AuthStatusLink />
        </nav>
      </header>

      {/* Hero Frontispiece */}
      <section className="mx-auto mt-16 max-w-3xl text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#0F766E]">
          CS · Physics · Mathematics · Engineering
        </p>
        <h1 className="font-editorial mt-5 text-5xl font-medium leading-[1.06] tracking-[-0.025em] text-[#18181B] sm:text-[64px]">
          Research papers, <br />
          <span className="italic text-[#0F766E]">alive</span> on the page.
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-[#52525B]">
          Read the entire paper the way it should have been published — every equation explorable, every proof step-by-step, every experiment interactive, and every source page one click away.
        </p>
      </section>

      <section className="mt-10">
        <UploadCard />
      </section>

      {/* Featured FULL Interactive Edition Plate */}
      <section className="mt-20">
        <div className="mb-4 flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-[#71717A]">
          <span>Featured Full Edition</span>
          <span className="font-mono-num lowercase tracking-normal">
            arXiv:1706.03762
          </span>
        </div>

        <Link
          href="/read/attention"
          className="pa-paper-shadow group block overflow-hidden rounded-2xl border border-[#E7E3DA] bg-white transition hover:border-[#0F766E]"
        >
          <div className="grid gap-8 p-8 sm:p-10 lg:grid-cols-[1.35fr_0.65fr] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] uppercase tracking-[0.14em] text-[#0F766E]">
                <span>Complete 9-Chapter Edition</span>
                <span className="text-[#C7C2B6]">·</span>
                <span className="text-[#71717A]">NeurIPS 2017</span>
              </div>

              <h2 className="font-editorial mt-4 text-3xl font-medium tracking-[-0.02em] text-[#18181B] sm:text-4xl">
                Attention Is All You Need
              </h2>
              <p className="font-editorial mt-2 text-lg italic text-[#52525B]">
                Every core section transformed — from parallel self-attention to positional waves and real Table 1–3 ablations.
              </p>

              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#E7E3DA] pt-5 text-xs text-[#52525B]">
                <span>Interactive KaTeX equations</span>
                <span>·</span>
                <span>3 reading depths</span>
                <span>·</span>
                <span>Tufte margin glossary</span>
                <span>·</span>
                <span>Source PDF peek</span>
              </div>

              <span className="mt-7 inline-flex items-center gap-2 text-sm font-medium text-[#0F766E] transition group-hover:gap-3">
                <BookOpen className="h-4 w-4" />
                Open Interactive Edition
                <ArrowRight className="h-4 w-4" />
              </span>
            </div>

            {/* Clean editorial preview plate */}
            <div className="rounded-xl border border-[#E7E3DA] bg-[#F4F1EA]/80 p-5">
              <p className="font-mono-num text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                § 3 · Scaled Dot-Product
              </p>
              <p className="font-editorial mt-3 text-center text-lg italic text-[#18181B]">
                softmax( QKᵀ / √dₖ ) · V
              </p>
              <svg viewBox="0 0 220 82" className="mt-4 h-20 w-full">
                {[0, 1, 2, 3, 4, 5].map((r) =>
                  [0, 1, 2, 3, 4, 5].map((c) => {
                    const w =
                      r === c
                        ? 0.92
                        : r === 4 && c === 1
                          ? 0.85
                          : Math.max(0.08, 1 - Math.abs(r - c) * 0.36);
                    return (
                      <rect
                        key={`${r}-${c}`}
                        x={20 + c * 31}
                        y={6 + r * 12}
                        width={25}
                        height={9}
                        rx={2}
                        fill="#0F766E"
                        fillOpacity={w * 0.8}
                      />
                    );
                  }),
                )}
              </svg>
              <div className="mt-3 flex items-center justify-between border-t border-[#DFDACE] pt-2.5 text-[10px] text-[#52525B]">
                <span className="font-mono-num">Chapter 0 – 8</span>
                <span>15 original pages</span>
              </div>
            </div>
          </div>
        </Link>
      </section>

      {/* Secondary Quiet Shelf: Quick Interactive Mechanism Labs */}
      <section id="labs" className="mt-20">
        <div className="mb-6 flex items-baseline justify-between border-b border-[#E7E3DA] pb-3">
          <h2 className="font-editorial text-2xl font-medium text-[#18181B]">
            Focused Mechanism Labs
          </h2>
          <span className="text-xs text-[#71717A]">
            Instant split-screen experiments
          </span>
        </div>

        <div className="divide-y divide-[#E7E3DA]">
          {quickLabs.map((paper, i) => (
            <Link
              key={paper.id}
              href={`/lab/${paper.id}`}
              className="group grid items-baseline gap-4 py-6 transition sm:grid-cols-[64px_1.2fr_1.4fr_auto]"
            >
              <span className="font-mono-num text-xs text-[#71717A]">
                0{i + 1}
              </span>
              <div>
                <h3 className="font-editorial text-xl font-medium text-[#18181B] transition group-hover:text-[#0F766E]">
                  {paper.spec.meta.title}
                </h3>
                <p className="font-mono-num mt-0.5 text-[11px] text-[#71717A]">
                  {paper.domainLabel} · arXiv:{paper.arxivId}
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[#52525B]">
                {paper.tagline}
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] transition group-hover:text-[#0F766E]">
                Open lab
                <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
