# DECISIONS — Architecture Decision Records (PaperAlive)

## ADR-001: Select PaperAlive Over Alternative Hackathon Ideas
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** HackVista 1.0 (24h in-person, Y2K retro-futuristic). User wanted non-security, non-disaster, less-saturated, relatable to students & tech professionals, hard engineering under the hood with dead-simple UX on top, shippable MVP.
- **Decision:** Build **PaperAlive** (PDF -> split-screen playable interactive simulation + bidirectional PDF highlighting + optional reactive voice).
- **Alternatives Rejected:** Disaster/scam solvers (anti-goal), `SketchAlive` (heavily saturated by tldraw Make Real, Uizard, v0, Lovable), `FirstLook` (strong alternative, user preferred PaperAlive), generic chat-with-PDF (saturated).

## ADR-002: Limit Sponsor Integrations to Max 1 (ElevenLabs)
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** HackVista has 3 sponsor tracks (SSOJet, Mailazy, ElevenLabs) + partner n8n. None are mandatory.
- **Decision:** Drop SSOJet, Mailazy, and n8n. Integrate **only ElevenLabs** (`eleven_flash_v2_5`) where reactive state-aware voice genuinely improves comprehension, with Web Speech / caption fallback.

## ADR-003: Dual Domain Scope (CS/ML + STEM/Economics)
- **Date:** 2026-12-26 · **Status:** Accepted
- **Decision:** Support both CS/ML/algorithm papers and broader STEM/economics/finance concepts via 6 reusable visual primitives (`curve_lab`, `matrix_heatmap`, `graph_stepper`, `optimization_surface`, `particle_canvas`, `stock_flow_sim`).

## ADR-004: Approach C — Hybrid Engine (Primitives Core + Guarded Custom Sim)
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** Pure freeform iframe codegen (Approach B) looks like "Claude Artifacts wrapper" and fails unpredictably during live demos. Pure primitives (Approach A) cannot visualize arbitrary outlier papers.
- **Decision:** Build Approach A as the cohesive, citation-synced backbone first; layer a strictly sandboxed, clearly badged *"Experimental Custom Sim"* iframe fallback afterward.

## ADR-005: Free-Tier Multi-Provider LLM Chain
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** User has no paid LLM API keys; required $0 spend.
- **Decision:** `Gemini (gemini-2.5-flash)` primary -> `Groq` (OpenAI-compat JSON) -> `OpenRouter (:free)` optional fallbacks -> 4 offline bundled showcase PDFs.

## ADR-006: Deterministic State-Diff Narration Templates
- **Date:** 2026-12-26 · **Status:** Accepted
- **Decision:** Include `narrationRules` inside `SimulationSpec` so slider changes compute crisp dynamic 1–2 sentence captions instantly on the client with **0 LLM calls per slider tick**; send only short final text to ElevenLabs (cached by SHA-256).

## ADR-007: Client-Side PDF Parsing (`pdfjs-dist` with Local Worker)
- **Date:** 2026-12-26 · **Status:** Accepted
- **Decision:** Extract PDF text and render pages strictly in the browser using `pdfjs-dist` with a bundled local worker (`public/pdf.worker.min.mjs`) to ensure offline reliability, exact span matching, and zero server-side binary PDF parsing risk.

## ADR-008: Hardened `mathjs >= 15.2.0` + AST Allowlist
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** `mathjs` had parser-escape CVEs (`CVE-2026-40897`, `CVE-2026-41139`) patched in `15.2.0`.
- **Decision:** Pin `mathjs >= 15.2.0`, disable mutating/meta functions, and enforce an explicit AST node allowlist blocking `AccessorNode`, `AssignmentNode`, and `RangeNode`.

## ADR-009: Zero-Database v1 Architecture
- **Date:** 2026-12-26 · **Status:** Accepted
- **Decision:** Use browser IndexedDB + optional gitignored `.cache/` file cache in v1. Defer Postgres/Supabase until shareable public URLs or accounts are requested in v2.

## ADR-010: Fixed Engine Catalog for Complex Primitives + Real Published arXiv Showcases
- **Date:** 2026-12-26 · **Status:** Accepted (Post Builder-Check)
- **Decision:**
  1. `curve_lab` and `optimization_surface` evaluate safe scalar `mathjs >= 15.2.0` formulas; `matrix_heatmap`, `graph_stepper`, `particle_canvas`, and `stock_flow_sim` dispatch into a curated catalog of parameterized TypeScript engines (routing outliers to Experimental Custom Sim).
  2. Split narration into `captionText` (exact interpolated live numbers) vs `spokenText` (regime-bucketed phrase for high cache-hit ratio and offline showcase clips).
  3. Add global daily caps + optional `PUBLIC_DEMO_MODE` / `DEMO_ACCESS_PIN` to prevent open-proxy abuse while working smoothly on shared venue Wi-Fi.
  4. Bundle **real published open-access arXiv papers** as showcases (with license attribution in `public/showcase/SOURCES.md`) and harden `quote-matcher.ts` for real multi-column LaTeX PDF text layers.
  5. Adopt light paper-editorial theme (`UI_DESIGN.md`) as default (easy to swap via CSS tokens later).

## ADR-011: Pivot to Full-Paper Interactive Editorial Editions (`v0.2.0`)
- **Date:** 2026-12-26 · **Status:** Accepted
- **Context:** `v0.1.0` delivered a split-screen PDF viewer beside a single plot — missing the core vision of transforming an *entire* research paper across any discipline (CS, Physics, Math, Engineering) into a deeply readable, soulful, Distill.pub × Bret Victor × Stripe Press interactive experience.
- **Decision:**
  1. Introduce `InteractiveEdition` v2.0 schema with 8 inline interactive reading blocks (`prose` with `Intuition/Standard/Deep` depth, `symbol_equation` with interactive KaTeX symbol inspection, `scrubbable_prose`, `step_walkthrough`, `concept_diagram`, `table_explorer`, `predict_check`, and `embedded_sim`).
  2. Upgrade typography & layout: add `Newsreader` display serif alongside `Inter` + `JetBrains Mono`; warm paper layers, hairline horizontal rules (eliminating flat SaaS box soup), sticky chapter rail, Tufte-style margin sidenotes, and a slide-over PDF Peek Drawer instead of a permanent 45% static PDF wall.
  3. Add two-pass native-PDF Gemini pipeline (`/api/edition/outline` + lazy per-section `/api/edition/section`) so Gemini *sees* multi-column LaTeX equations, figures, and tables across any discipline while preserving free-tier quotas via caching.
  4. Hand-verify one complete flagship full-paper edition (*Attention Is All You Need*, `arXiv:1706.03762`, Abstract through Conclusion) while keeping the existing `/lab/[id]` interactive simulations intact.
