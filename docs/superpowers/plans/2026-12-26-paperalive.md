# PaperAlive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native, approved — building directly together) or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **PaperAlive**, a clean paper-editorial split-screen Next.js 16 web app that turns real published CS/ML, STEM, and economics/dynamics PDFs into interactive Distill.pub-style simulations with bidirectional PDF highlighting, optional reactive ElevenLabs narration, free-tier LLM analysis, and a guarded Experimental Custom Sim fallback.

**Architecture:** Approach C — a deterministic primary engine of 6 reusable primitives (`curve_lab` and `optimization_surface` via hardened `mathjs >= 15.2.0`; `matrix_heatmap`, `graph_stepper`, `particle_canvas`, and `stock_flow_sim` via a typed catalog of built-in TypeScript engines) bound by exact `SourceAnchor` page/quote links to `pdfjs-dist` text-layer highlight overlays, plus a strictly sandboxed `<iframe sandbox="allow-scripts">` fallback for papers outside the primitives. Showcase cards reference real published arXiv papers fetched live via an SSRF-safe `/api/fetch-arxiv` proxy and cached locally (respecting arXiv licenses instead of committing third-party PDFs to git).

**Tech Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS, Zod, `pdfjs-dist` (local worker in `public/`), `mathjs >= 15.2.0`, HTML5 Canvas 2D + SVG, `lucide-react`, `idb-keyval`, `@google/genai` (`gemini-2.5-flash`), native `fetch` for Groq / OpenRouter / ElevenLabs (`eleven_flash_v2_5`), Vitest.

**Spec:** [docs/superpowers/specs/2026-12-26-paperalive-design.md](../specs/2026-12-26-paperalive-design.md) + companion docs (`PRD.md`, `SRS.md`, `ARCHITECTURE.md`, `API_SPECIFICATION.md`, `DATABASE_SCHEMA.md`, `SECURITY.md`, `THREAT_MODEL.md`, `UI_DESIGN.md`).

## Global Constraints
- Zero paid APIs required: free-tier `Gemini` primary -> `Groq` / `OpenRouter` fallbacks -> bundled real-arXiv showcase specs.
- Max 1 sponsor: **ElevenLabs** (`eleven_flash_v2_5`), split into `captionText` (live numbers, instant, $0) vs `spokenText` (regime-bucketed, `<= 280` chars, cached).
- Pin **`mathjs >= 15.2.0`** (patches CVE-2026-40897 & CVE-2026-41139); disable `import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative`; enforce AST node allowlist (no `AccessorNode`, `AssignmentNode`, `FunctionAssignmentNode`, `ObjectNode`, `BlockNode`, `RangeNode`).
- Zero `eval()`, `new Function()`, or `dangerouslySetInnerHTML` in React components.
- Custom Sim strictly inside `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`), strict CSP `connect-src 'none'`, max `64 KB` HTML, validated `postMessage`.
- `/api/fetch-arxiv` strictly validates arXiv ID regex, constructs `https://arxiv.org/pdf/{id}.pdf` server-side, manual redirect host allowlist (`arxiv.org`, `export.arxiv.org`), `15 MB` cap, `15 s` timeout, `%PDF-` magic bytes.
- Never redistribute third-party `NONEXCLUSIVE-DISTRIB 1.0` arXiv PDFs in git; fetch on demand via `/api/fetch-arxiv` into local cache / IndexedDB.
- Light paper-editorial visual system (`UI_DESIGN.md`): `#FAF9F6` canvas, `#18181B` ink, `#0F766E` teal accent, `#FDE68A` citation highlight.
- Per-IP sliding-window limits + global daily caps (`DAILY_ANALYZE_CAP=40`, `DAILY_NARRATE_CAP=60`) + optional `PUBLIC_DEMO_MODE` / `DEMO_ACCESS_PIN`.
- No secrets in client bundles, logs, or chat; `.env.local` and `.cache/` gitignored.

## Review Focus
1. **Multi-column LaTeX PDF quote matching:** arXiv PDFs split words across lines with hyphens, ligatures (`fi`, `fl`), and fragmented math spans — `quote-matcher.ts` must normalize ligatures/de-hyphenate and gracefully return `{ approxPageOnly: true }` when confidence falls below threshold rather than highlighting wrong text.
2. **Continuous slider numerical blowup:** Extreme inputs (e.g., high learning rate, zero damping, division by zero, `exp(1000)`) must render a clean `"Diverged"` / clamped state with zero `NaN` / `Infinity` canvas crashes.
3. **arXiv fetch offline / blocked / redirect failure:** Showcase lab must still render the full interactive simulation + takeaways even if `arxiv.org` is slow/unreachable, with a clean retry button to load the PDF pane.
4. **LLM JSON drift & missing API keys:** Missing keys return `503 NO_PROVIDER_CONFIGURED` cleanly without crashing showcase browsing; malformed JSON triggers 1 repair retry before returning `422 SCHEMA_INVALID`.
5. **ElevenLabs cache & quota exhaustion:** Rapid slider drags must never spam `/api/narrate`; only explicit `Explain Change` clicks or debounced (`>= 1200 ms`) regime changes call `/api/narrate` using `spokenText`, falling back silently to Web Speech API / caption on `429` or `503`.

---

## File Structure Map

- `src/app/layout.tsx`, `src/app/globals.css` — paper-editorial tokens, fonts (`Inter`, `JetBrains Mono`), `pdf_viewer.css`
- `src/app/page.tsx` — clean 3-zone Landing Gallery (dropzone, arXiv ID input, 4 showcase cards)
- `src/app/lab/[id]/page.tsx` — Showcase Lab route
- `src/app/lab/local/page.tsx` — Uploaded / arXiv Custom Lab route
- `src/app/api/health/route.ts` — safe provider readiness booleans
- `src/app/api/fetch-arxiv/route.ts` — SSRF-guarded arXiv PDF proxy
- `src/app/api/analyze/route.ts` — cached free-tier provider chain + Zod repair
- `src/app/api/narrate/route.ts` — ElevenLabs `eleven_flash_v2_5` + cache + daily cap
- `src/app/api/custom-sim/route.ts` — CSP-hardened Custom Sim fallback
- `src/lib/schemas/simulation.ts` — Zod single source of truth (`SourceAnchor`, 6 primitive discriminated unions, `SimulationSpec`, API envelopes)
- `src/lib/math/safe-eval.ts` — restricted `mathjs >= 15.2.0` + AST allowlist + expression validator
- `src/lib/pdf/quote-matcher.ts` — ligature/hyphen-normalized fuzzy span matcher
- `src/lib/pdf/extract.ts` — client-side `pdfjs-dist` extractor + core-section prioritizer + SHA-256 hash
- `src/lib/cache/server-cache.ts` — path-traversal-guarded `.cache/` store
- `src/lib/cache/idb.ts` — IndexedDB local cache helper (`idb-keyval`)
- `src/lib/security/rate-limit.ts` — per-IP + global daily cap + `PUBLIC_DEMO_MODE` PIN check
- `src/lib/security/arxiv.ts` — arXiv ID regex + safe URL/redirect allowlist verifier
- `src/lib/ai/providers.ts` — Gemini (`@google/genai`) -> Groq -> OpenRouter JSON adapter chain
- `src/lib/ai/prompts.ts` — prompt-injection-framed extraction & repair prompts
- `src/lib/voice/narration.ts` — deterministic `captionText` / `spokenText` rule evaluator
- `src/lib/engines/` — built-in deterministic TS engines for `matrix_heatmap`, `graph_stepper`, `particle_canvas`, `stock_flow_sim`
- `src/data/showcase/index.ts` — 4 curated real arXiv showcase specs (`1706.03762`, `1609.04747`, `2301.08222`, `2104.12029`) + metadata
- `src/components/pdf/PDFViewer.tsx` — client-only `pdfjs-dist` Canvas + `.textLayer` + highlight overlays + floating page pill
- `src/components/sim/SimulationShell.tsx` — canvas stage, scenario pills, `Controls | Key Ideas` drawer, bidirectional anchor callbacks
- `src/components/sim/primitives/` — 6 visual renderers (`CurveLab.tsx`, `MatrixHeatmap.tsx`, `GraphStepper.tsx`, `OptimizationSurface.tsx`, `ParticleCanvas.tsx`, `StockFlowSim.tsx`)
- `src/components/sim/CustomSimSandbox.tsx` — `<iframe sandbox="allow-scripts">` + `postMessage` guard + error fallback
- `src/components/voice/NarrationBar.tsx` — ElevenLabs MP3 -> Web Speech API -> live caption strip
- `src/components/upload/UploadCard.tsx` — drag-drop PDF validator + arXiv input + privacy notice
- `tests/` — Vitest unit/integration/security tests matching each module

---

### Task 1: Project Scaffold, Config & `/api/health`
**Files:** `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`, `.env.example`, `public/pdf.worker.min.mjs`, `src/app/api/health/route.ts`
- [ ] Verify `node -v`, `npm -v`, `git --version` after `winget` completes.
- [ ] Initialize Git repo and scaffold Next.js 16 (App Router, TS strict, Tailwind) without overwriting existing docs.
- [ ] Install `mathjs@latest` (verify `>= 15.2.0`), `zod`, `pdfjs-dist`, `lucide-react`, `idb-keyval`, `@google/genai`, devDeps `vitest`, `@types/node`.
- [ ] Copy `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` to `public/pdf.worker.min.mjs`.
- [ ] Configure security headers in `next.config.ts`, `.gitignore` (including `.env.local`, `.cache/`), `.env.example`, `vitest.config.ts`.
- [ ] Add `GET /api/health` returning provider booleans (never secrets!) + unit test.
- [ ] Verify `npm run build` + `npx vitest run` pass. Commit.

### Task 2: Zod Schemas, Hardened Math Evaluator & Quote Matcher (TDD)
**Files:** `src/lib/schemas/simulation.ts`, `src/lib/math/safe-eval.ts`, `src/lib/pdf/quote-matcher.ts`, `src/lib/cache/server-cache.ts`, `src/lib/security/rate-limit.ts`, `src/lib/security/arxiv.ts`
**Tests:** `tests/schemas.test.ts`, `tests/safe-eval.test.ts`, `tests/quote-matcher.test.ts`, `tests/security.test.ts`
- [ ] Write failing tests covering: valid/invalid `SimulationSpec`, `mathjs` CVE-class escape payloads (`import`, `evaluate`, `createUnit`, `constructor.prototype`, `1:10000000`), ligature/hyphenated multi-column LaTeX PDF quote matching + approx fallback, `../` cache path traversal rejection, arXiv ID regex & SSRF host allowlist, global daily cap + per-IP limiter + `PUBLIC_DEMO_MODE` PIN check.
- [ ] Run `npx vitest run` -> confirm failures.
- [ ] Implement each module cleanly with minimal, strict TypeScript.
- [ ] Run `npx vitest run` -> confirm all PASS. Commit.

### Task 3: Built-In Engines (4 Parameterized Catalogs) & Narration Rule Engine (TDD)
**Files:** `src/lib/engines/matrix.ts`, `src/lib/engines/graph.ts`, `src/lib/engines/physics.ts`, `src/lib/engines/stock-flow.ts`, `src/lib/voice/narration.ts`
**Tests:** `tests/engines.test.ts`, `tests/narration.test.ts`
- [ ] Write failing tests covering: `attention_softmax` row sums = 1 + high/low temp behavior, `conv2d` & `cosine_similarity`, `dijkstra`/`bfs`/`pagerank`/`markov` step sequences, `damped_oscillator` (under/critically/overdamped finite values), `projectile` & `diffusion_1d`, `supply_demand`/`sir_epidemic`/`queue_mm1`/`compound_growth` conservation & stability, `narration.ts` exact `captionText` interpolation vs regime-bucketed `spokenText` with safe escaping and `<= 280` char clamping.
- [ ] Run -> confirm FAIL -> implement -> run -> confirm PASS. Commit.

### Task 4: PDF Viewer + Simulation Shell + All 6 Visual Primitives
**Files:** `src/components/pdf/PDFViewer.tsx`, `src/components/sim/SimulationShell.tsx`, `src/components/sim/primitives/*.tsx`, `src/components/voice/NarrationBar.tsx`, `src/lib/pdf/extract.ts`, `src/lib/cache/idb.ts`
- [ ] Implement `PDFViewer` (`"use client"`, `dynamic` SSR-off, Canvas + `.textLayer`, fuzzy highlight overlay rectangles, click-back to control, floating page/zoom pill, graceful offline PDF-unavailable card with Retry).
- [ ] Implement `SimulationShell` following `UI_DESIGN.md` strictly (slim layout, scenario pills, `Controls | Key Ideas` drawer, responsive tabs `< 1024px`).
- [ ] Implement all 6 high-craft Canvas/SVG primitives with zero `NaN` crashes and distinct Distill.pub-style visual polish:
  1. `MatrixHeatmap.tsx` (glowing token-to-token attention arcs + interactive cell matrix)
  2. `OptimizationSurface.tsx` (smooth contour field + animated ball/momentum trajectory + divergence banner)
  3. `ParticleCanvas.tsx` (60fps oscillator/projectile/diffusion motion + synchronized displacement chart)
  4. `CurveLab.tsx` (multi-series curves, intersections, shaded regions, hover crosshair)
  5. `GraphStepper.tsx` (force/layered SVG nodes, animated edge pulses, play/pause/step)
  6. `StockFlowSim.tsx` (live stocks/flows diagram + crisp time-series / equilibrium plot)
- [ ] Implement `NarrationBar.tsx` (MP3 playback + Web Speech API fallback + caption strip + `"Powered by ElevenLabs"` attribution).
- [ ] Verify `npm run build` + `npx tsc --noEmit`. Commit.

### Task 5: 4 Real Published arXiv Showcases + Gallery & Lab Routes
**Files:** `src/data/showcase/index.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/lab/[id]/page.tsx`, `src/app/lab/local/page.tsx`, `src/components/upload/UploadCard.tsx`
- [ ] Curate 4 verified arXiv showcase specs with real verbatim quotes verified against fetched PDF text:
  1. `1706.03762` — *Attention Is All You Need* (`matrix_heatmap`: `attention_softmax`)
  2. `1609.04747` — *An Overview of Gradient Descent Optimization Algorithms* (`optimization_surface`)
  3. `2301.08222` — *Damped Harmonic Oscillator Revisited* (`particle_canvas`: `damped_oscillator`)
  4. `2104.12029` — *The SIR Model of an Epidemic* (`stock_flow_sim`: `sir_epidemic`)
  *(Note: Verify exact arXiv PDF availability & verbatim anchor text programmatically during build via `/api/fetch-arxiv`! Also verify `curve_lab` and `graph_stepper` with dedicated tests + optional demo routes.)*
- [ ] Build clean 3-zone Landing Gallery (`/`) with inline SVG mini-previews, dropzone, arXiv ID input, privacy banner.
- [ ] Build `/lab/[id]` (auto-fetches real arXiv PDF via proxy & caches in IndexedDB; renders simulation immediately even if offline!) and `/lab/local`.
- [ ] Verify `npm run build` & `npx vitest run`. Commit.

### Task 6: Backend API Routes (arXiv Proxy, Free-Tier LLM Chain, ElevenLabs, Custom Sim)
**Files:** `src/lib/ai/prompts.ts`, `src/lib/ai/providers.ts`, `src/app/api/fetch-arxiv/route.ts`, `src/app/api/analyze/route.ts`, `src/app/api/narrate/route.ts`, `src/app/api/custom-sim/route.ts`, `src/components/sim/CustomSimSandbox.tsx`
**Tests:** `tests/api-routes.test.ts`
- [ ] Write failing integration tests mocking `fetch` for: arXiv SSRF/redirect/size/%PDF- guards, analyze cache hit + Gemini->Groq->OpenRouter failover + 1-shot Zod repair + missing keys `503` + `429` daily cap, narrate `<= 280` chars + cache hit + `503` fallback, custom-sim CSP injection + `64 KB` cap.
- [ ] Implement all routes + `CustomSimSandbox.tsx` (`<iframe sandbox="allow-scripts">` + strict `postMessage` validation + error fallback).
- [ ] Run `npx vitest run`, `npx tsc --noEmit`, `npm run build`. Commit.

### Task 7: Live Visual QA, Quote-Grounding Verification & Deferred Docs
- [ ] Start dev server, inspect `/` and all 4 real-arXiv `/lab/[id]` routes using `browser` / `chrome-devtools`: verify real PDFs render, highlight overlays match real text, sliders animate smoothly, scenario pills change state, mobile responsive tab works, and **zero console errors**.
- [ ] Run security grep check (zero secrets, zero `eval`, zero `dangerouslySetInnerHTML`, zero `allow-same-origin` on custom iframe).
- [ ] Update `TASKS.md`, `KNOWN_ISSUES.md`, `CHANGELOG.md` with honest verified results.
