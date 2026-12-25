# CHANGELOG — PaperAlive

## v0.1.0 — 2026-12-26 (Initial MVP Build)
- Completed Phase 0 planning, competitive/free-tier/security research, shared `CAPABILITY_REGISTRY.md`, and `UI_DESIGN.md`.
- Installed `Node.js LTS v26.15.1` and `Git 2.56.1.2` via `winget`.
- Scaffolded Next.js 16.5.3 (Turbopack) + React 19.3.1 + TypeScript strict + Tailwind v4 (`@tailwindcss/turbopack`).
- Implemented hardened `mathjs >= 15.2.0` (`^15.3.0`) evaluator with AST allowlist & disabled mutating/meta functions.
- Implemented ligature/hyphen-aware fuzzy PDF quote matcher, client-side `pdfjs-dist` extractor + SHA-256 hashing, and IndexedDB local cache.
- Built all 6 paper-editorial interactive simulation primitives (`MatrixHeatmap`, `OptimizationSurface`, `ParticleCanvas`, `CurveLab`, `GraphStepper`, `StockFlowSim`) + deterministic engine catalogs.
- Added 4 real published arXiv showcase labs (`1706.03762`, `1609.04747`, `2301.08222`, `2104.12029`) fetched on demand via SSRF-guarded `/api/fetch-arxiv`.
- Built free-tier LLM provider chain (`Gemini` -> `Groq` -> `OpenRouter`), ElevenLabs `eleven_flash_v2_5` `/api/narrate` with regime-bucketed caching & Web Speech fallback, and CSP-isolated `<iframe sandbox="allow-scripts">` Experimental Custom Sim fallback.
- Verified: 9/9 Vitest suites (56/56 tests), `tsc --noEmit` (0 errors), `next build` (0 errors), Tailwind CSS emitted (`213 KB`), recursive security grep clean, live browser QA verified across `/`, `/lab/attention`, `/lab/gradient-descent`, `/lab/oscillator`, `/lab/sir-epidemic` (0 console errors).
- Fixed during QA: restored `@tailwindcss/turbopack` rule in `next.config.ts`, updated `sir-epidemic` `β` slider `min: 0.04, step: 0.01`, widened two 11-char showcase quotes to satisfy `min(12)`.
