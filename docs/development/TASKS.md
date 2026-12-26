# TASKS — PaperAlive Progress Tracker

**Last Updated:** 2026-12-26  
**Overall Status:** `v0.1.0` MVP Complete & Verified (56/56 tests, clean `tsc`, clean `next build`, live browser QA passed)

## Legend
- `[ ]` Pending · `[~]` In Progress · `[x]` Completed · `[!]` Blocked

## Phase 0 — Initialization & Planning
- [x] T0.1 Understand project goals, non-goals, anti-goals, and hackathon rules (`PRD.md`)
- [x] T0.2 Competitive research & free-tier API verification (`TECHNICAL_RESEARCH.md`)
- [x] T0.3 Scan local environment, CLI tools, plugins, MCPs, and env vars (names only)
- [x] T0.4 Establish shared `CAPABILITY_REGISTRY.md`
- [x] T0.5 Write initial documentation pack + `docs/superpowers/specs/2026-12-26-paperalive-design.md` + `UI_DESIGN.md`
- [x] T0.6 Run independent builder check on design doc & resolve all 5 gaps
- [x] T0.7 User approval of architecture, roadmap, visual direction, and `Node.js LTS` + `Git` install

## Phase 1 — Environment Setup & Skeleton
- [x] T1.1 Install `OpenJS.NodeJS.LTS` (`v26.15.1`) and `Git.Git` (`2.56.1.2`) via `winget` & verify versions
- [x] T1.2 Initialize Git repo + Next.js 16.5.3 (TS strict, Tailwind v4 `@tailwindcss/turbopack`) + `.gitignore` + `.env.example` + security headers
- [x] T1.3 Install deps (`mathjs ^15.3.0`, `zod`, `pdfjs-dist`, `lucide-react`, `idb-keyval`, `@google/genai`, `vitest`) + copy `pdf.worker.min.mjs`
- [x] T1.4 Implement `GET /api/health` & verify `npm run build` + `vitest run`

## Phase 2 — Contracts, Safe Math & Quote Matcher
- [x] T2.1 Zod `SimulationSpec` & API schemas + unit tests
- [x] T2.2 Hardened `mathjs` safe evaluator + AST allowlist + adversarial tests
- [x] T2.3 Fuzzy PDF quote-to-span matcher + unit tests
- [x] T2.4 SHA-256 disk cache helper (path-traversal guard) + IndexedDB wrapper + tests

## Phase 3 — PDF Viewer & 6 Simulation Primitives
- [x] T3.1 `PDFViewer` with Canvas, `.textLayer`, highlight overlays, click-back emitter, approx-page fallback
- [x] T3.2 `SimulationShell` (scenario pills, `Controls | Key Ideas` drawer, responsive tabs)
- [x] T3.3 `matrix_heatmap` primitive
- [x] T3.4 `optimization_surface` primitive
- [x] T3.5 `particle_canvas` primitive
- [x] T3.6 `curve_lab` primitive
- [x] T3.7 `graph_stepper` primitive
- [x] T3.8 `stock_flow_sim` primitive

## Phase 4 — Real arXiv Showcase Gallery
- [x] T4.1 4 curated real published arXiv showcase specs (`1706.03762`, `1609.04747`, `2301.08222`, `2104.12029`) + schema validation test
- [x] T4.2 Landing Gallery (`/`) with upload dropzone, arXiv input, privacy note, and 2×2 showcase grid
- [x] T4.3 Lab routes (`/lab/[id]` & `/lab/local`) wiring full bidirectional sync

## Phase 5 — Upload Pipeline, Free-Tier Providers & arXiv
- [x] T5.1 Client PDF validation & core-section extractor
- [x] T5.2 `POST /api/analyze` (Gemini -> Groq -> OpenRouter + 1-shot Zod repair + rate limit + global cap + `PUBLIC_DEMO_MODE`)
- [x] T5.3 `GET /api/fetch-arxiv` (SSRF-safe allowlist proxy + tests)

## Phase 6 — Reactive ElevenLabs Narration
- [x] T6.1 Deterministic state-diff narration composer (`captionText` vs `spokenText`) + tests
- [x] T6.2 `POST /api/narrate` (`eleven_flash_v2_5` + SHA-256 MP3 cache + rate limit + global cap)
- [x] T6.3 `NarrationBar` UI (ElevenLabs -> Web Speech -> live caption + attribution)

## Phase 7 — Experimental Custom Sim Fallback
- [x] T7.1 `POST /api/custom-sim` (CSP injection + `64 KB` cap + rate limit)
- [x] T7.2 `CustomSimSandbox` (`sandbox="allow-scripts"`, `postMessage` guard, error fallback)

## Phase 8 — QA, Polish & Release Docs
- [x] T8.1 Full unit + integration + API + security test suite green (9/9 suites, 56/56 tests)
- [x] T8.2 Live browser QA verified across `/`, `/lab/attention`, `/lab/gradient-descent`, `/lab/oscillator`, `/lab/sir-epidemic` (fixed `@tailwindcss/turbopack` + `β` step)
- [x] T8.3 Created `KNOWN_ISSUES.md` & `CHANGELOG.md` (`DEPLOYMENT.md` & `CONTRIBUTING.md` deferred until hosting target chosen)

## Phase 9 — Full-Depth Interactive Editions (`v0.3.0`) & Multi-Provider Parallel Router (`v0.4.0`)
- [x] T9.1 Expanded edition schema + added `FlowchartBlock`, `TaxonomyTreeBlock`, CSP-sandboxed `InteractiveVisualBlock`, multi-paragraph `ProseBlock`, and `v3` cache keys
- [x] T9.2 Built `src/lib/ai/edition-router.ts` (Gemini + NVIDIA NIM + OpenRouter + optional Groq/Z.ai/Prime Intellect/Recursive) with thinking-off speedup, circuit-breaker cooldown, and bounded `90s` / `4`-attempt budget
- [x] T9.3 Added `src/lib/pdf/extract-pages.ts` browser page-range extractor + `concurrency = 3` parallel worker pool + serialized IndexedDB writes + per-chapter model/latency badges
- [x] T9.4 Updated `src/lib/api/health.ts` (`editionPool` summary) and `.env.example` / `.env.local` verified model IDs
- [x] T9.5 Verification green: 11/11 suites (83/83 tests), `tsc --noEmit`, `next build`, security grep clean, live browser QA on `/` and `/read/attention` (0 console errors), live multi-provider smoke test
- [x] T9.6 Fixed `PdfPeekDrawer` + `PDFViewer` (pdf.js v6 `--total-scale-factor`, snap-back loop, fake warning banner, `renderTask` cancel, `ResizeObserver`)
- [x] T9.7 Removed all user-facing AI/model/provider badges & copy from UI (`EditionReader`, `UploadCard`, `local/page`)
- [x] T9.8 Installed `pptxgenjs` & built lossless multi-format export (`PPTX`, `HTML`, `Markdown`, `Print / PDF`, `JSON`) turning `Transform all chapters` into `Export edition ▾` when complete
- [x] T9.9 Verification green: 12/12 suites (88/88 tests), `tsc --noEmit`, `next build`, security/text audits clean, live browser QA downloaded 1.28 MB `.pptx` & verified Source PDF pages 1→2→3

## Phase 10 — Full-Stack SaaS Phases 1–3 (`v0.5.0`, Phase 4 Deferred)
- [x] T10.1 Committed & pushed `v0.4.1` (`1e6e266`) to GitHub `main`
- [x] T10.2 Provisioned Supabase project `paperalive` (`ap-south-1`), applied RLS-locked 7-table schema + private `papers-private` PDF bucket (`0` security lints, `0` performance `WARN`s)
- [x] T10.3 Phase 1: Auth (`src/proxy.ts`, `/login`, `/auth/callback`, `AuthStatusLink`), `/library`, `/settings`, `PUT /api/progress` (no login wall on public editions)
- [x] T10.4 Phase 2: `/api/library`, `/api/library/[editionId]`, `/api/storage/upload`, `/read/cloud/[id]`, `/share/[slug]`, and `Save` button in `/read/local`
- [x] T10.5 Phase 3: Upstash Redis rate-limiter adapter (in-memory fallback), `/api/jobs` resumable queue, `/api/notes` + `MarginNotesPanel`
- [x] T10.6 Verification green: 13/13 suites (92/92 tests), `tsc --noEmit`, `next build`, security grep clean, 11/11 HTTP guard checks passed, live browser QA clean (`0` console errors)
- [ ] T10.7 Phase 4 (deferred by user): Commercial API swap, Stripe billing, public Vercel deploy
