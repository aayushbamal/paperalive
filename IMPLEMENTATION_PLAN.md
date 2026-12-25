# IMPLEMENTATION_PLAN — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Execution Principle:** Build and verify the rock-solid **Approach A core** completely before adding the guarded **Custom Sim fallback (Approach C)**. Small, independently testable modules — no monolithic coding session.

## Phase 0 — Initialization & Planning *(Current)*
- Environment & capability scan, competitive + security + free-tier research, shared capability registry, initial doc pack, builder review, user approval.
- **Exit Gate:** User approves design + doc pack + Node.js LTS / Git installation.

## Phase 1 — Environment Setup & Project Skeleton
- Install `OpenJS.NodeJS.LTS` and `Git.Git` via `winget` (with approval) and verify `node -v`, `npm -v`, `git --version`.
- Scaffold Next.js 16 (App Router, TypeScript strict, Tailwind CSS) inside this folder without overwriting planning docs.
- Configure `.gitignore`, `.env.example`, security headers in `next.config.*`, Vitest, copy `pdf.worker.min.mjs` to `public/`.
- Pin `mathjs >= 15.2.0` + `zod`, `pdfjs-dist`, `lucide-react`, `idb-keyval`, `@google/genai`.
- **Exit Gate:** `npm run build` and `vitest run` pass on skeleton + `/api/health` returns valid booleans.

## Phase 2 — Core Contracts, Safe Math & Citation Matcher *(TDD)*
- Define Zod schemas (`src/lib/schemas/simulation.ts`) for `SourceAnchor`, all 6 primitive payloads, `SimulationSpec`, and API envelopes.
- Build hardened `mathjs` evaluator (`src/lib/math/safe-eval.ts`) with disabled dangerous functions, AST allowlist, depth/length caps, finite-value guards.
- Build normalized fuzzy quote-to-text-layer span matcher (`src/lib/pdf/quote-matcher.ts`).
- Build safe SHA-256 hashing & cache helpers (`.cache/` with strict hex validation + IndexedDB wrapper).
- **Exit Gate:** 100% unit tests passing, including adversarial `mathjs` escape attempts & path traversal tests.

## Phase 3 — Split-Screen PDF Viewer & 6 Simulation Primitives
- Build `PDFViewer` (`pdfjs-dist` Canvas + `.textLayer` + clickable highlight overlays + page jump + approximate-page fallback badge).
- Build unified `SimulationShell` (scenario chips, plain-English sliders, reset, source-anchor hover/click emitters, responsive tabbed mobile layout).
- Build the **6 Distill.pub-grade primitives** incrementally:
  1. `matrix_heatmap` (interactive attention / similarity grid + glowing token arcs)
  2. `optimization_surface` (2D loss contour heatmap + animated GD/momentum particle trail)
  3. `particle_canvas` (60fps damped oscillator / physics motion + live phase/trace graph)
  4. `curve_lab` (multi-curve plots, equilibrium intersections, shaded surplus/loss areas)
  5. `graph_stepper` (directed weighted graph play/pause/step/reset execution)
  6. `stock_flow_sim` (discrete stock-flow / queue equilibrium dynamics + time-series)
- **Exit Gate:** Each primitive passes unit/render checks and handles extreme/divergent parameter values without `NaN` crashes.

## Phase 4 — Offline Showcase Gallery (4 Curated Papers)
- Create/bundle 4 clean, real-content showcase PDFs in `public/showcase/` + pre-validated `SimulationSpec` JSONs:
  1. *Scaled Dot-Product Attention* (`matrix_heatmap`)
  2. *Gradient Descent & Momentum* (`optimization_surface`)
  3. *Damped Harmonic Oscillator* (`particle_canvas`)
  4. *Supply–Demand Elasticity & Equilibrium* (`curve_lab`)
- Build Landing Gallery (`/`) + Lab Page (`/lab/[id]` & `/lab/local`) with zero-API-call instant open.
- **Exit Gate:** All 4 showcase papers load in `< 2s`, every control highlights an exact visible PDF span, scenario buttons visibly transform the animation.

## Phase 5 — Free-Tier PDF Analysis Pipeline & arXiv Proxy
- Implement client-side PDF upload validation (`%PDF-`, `<= 15 MB`, `<= 40` pages, image-only detection) + section-prioritizing text extractor.
- Implement `POST /api/analyze` with provider chain (`Gemini` -> `Groq` -> `OpenRouter`), strict Zod check + 1-shot repair, rate limits, and cache.
- Implement `GET /api/fetch-arxiv` with strict regex ID validation, manual redirect allowlist, size/time caps.
- **Exit Gate:** Mocked unit/integration tests cover cache hit, provider failover, schema repair, `429`, SSRF rejections, and missing-key guidance.

## Phase 6 — Reactive Voice Narration (Single Sponsor: ElevenLabs)
- Build deterministic state-diff caption composer (0 LLM tokens per slider tick).
- Build `POST /api/narrate` (`eleven_flash_v2_5`, `<= 280` chars, voice allowlist, SHA-256 MP3 cache, rate limit).
- Build client `NarrationBar` (`Explain Change`, debounced `Auto-Narrate`, ElevenLabs MP3 -> Web Speech API fallback -> live caption, `"Powered by ElevenLabs"` attribution).
- **Exit Gate:** Cached audio replays instantaneously; missing/failed key falls back cleanly with zero UI errors.

## Phase 7 — Guarded Experimental Custom Sim Fallback *(Approach C)*
- Implement `POST /api/custom-sim` (strict CSP injection, `64 KB` cap, rate limit).
- Implement `CustomSimSandbox` (`<iframe sandbox="allow-scripts">`, opaque origin, validated `postMessage`, error/timeout catcher, 1-click fallback to summary/equation cards).
- **Exit Gate:** Sandbox rejects outbound fetch/origin access in tests; runtime error triggers graceful fallback.

## Phase 8 — End-to-End Verification, Visual Polish & Deferred Docs
- Run full `vitest run`, `npm run build`, and Playwright / browser visual walkthrough across all 4 showcases, upload error paths, mobile/desktop layouts, and console/a11y checks.
- Generate `DEPLOYMENT.md`, `KNOWN_ISSUES.md`, `CHANGELOG.md`, `CONTRIBUTING.md` only once implementation & target host are confirmed.
- **Exit Gate:** Zero fabricated claims; verified logs & visual inspection evidence recorded.
