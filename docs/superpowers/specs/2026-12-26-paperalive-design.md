# PaperAlive — Design Document

**Status:** Approved — Proceeding to Implementation Plan & Phase 1  
**Date:** 2026-12-26  
**Event Context:** HackVista 1.0 (Geekroom SRMIST Delhi-NCR, 24-hour Y2K retro-futuristic hackathon)  
**Canonical Root:** `C:\Users\aayus\.gemini\antigravity\scratch\paperalive`

---

## 1. Intent & Why

Students, self-learners, engineers, and researchers regularly hit a wall reading dense CS/ML, STEM, and economics/finance PDFs: static equations and dense paragraphs force passive reading instead of hands-on intuition. Existing AI tools either summarize passively (NotebookLM, SciSpace) or emit brittle one-shot widgets detached from the source document (Claude Artifacts, Google AI Studio).

**PaperAlive** turns a dense PDF into a **Distill.pub-style split-screen lab**: the original PDF on the left, a live interactive simulation of its core mechanism on the right, **bidirectional source highlighting** between controls and exact PDF passages, and an optional **reactive ElevenLabs voice narrator** that explains what changed as you manipulate parameters.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Zero-jargon, 5-second interactive experience: click a bundled showcase paper (zero login, zero wait) or upload a PDF, drag a slider, watch the mechanism respond, and see the exact PDF equation/passage glow.
- Support **both** CS/ML/algorithms papers **and** broader STEM + economics/finance PDFs through **6 reusable, museum-grade interactive simulation primitives**.
- Use **at most 1 hackathon sponsor** (**ElevenLabs**) where it genuinely elevates the product (state-reactive 1–2 sentence narration, cached aggressively, with Web Speech fallback).
- Run at **$0 API cost** using free-tier LLM providers (`Gemini` primary -> `Groq` / `OpenRouter` optional fallbacks -> bundled showcase papers).
- Feel like a genuinely shippable MVP, not a throwaway hackathon toy.

### Non-Goals (v1)
- User accounts, login walls, team billing, or cloud persistence (no SSOJet, Mailazy, or n8n in v1).
- Editing/annotating PDFs for collaboration or academic reference management (Zotero replacement).
- Processing scanned image-only PDFs with full OCR in v1 (surface a clear message instead of silently failing).
- Multi-user real-time co-browsing.

### Anti-Goals (Hard Rejections)
- **Not** a security/scam/disaster tool.
- **Not** another generic "chat with PDF" chatbot or static bullet summarizer.
- **Not** a raw codegen wrapper that crashes with blank iframes during live demos.
- **Not** ugly form-style gray sliders + bare line charts; visual craft must feel alive and memorable.
- **Not** bloated with forced sponsor integrations.

## 3. Constraints
- **Budget:** $0 required spend (free-tier Gemini API, optional free Groq/OpenRouter, ElevenLabs free 10k credits/month, zero paid DB).
- **Local environment (discovered 2026-12-26):** Windows 11, 15.6 GB RAM, Intel Core 5 210H. `winget` is available, while `node`, `npm`, `git`, `python`/`uv` are currently **not installed** on PATH or standard install paths. No LLM/ElevenLabs API keys are currently set in environment variables.
- **Privacy:** Free-tier Gemini prompts may be used by Google to improve products; UI must warn users not to upload confidential/private PDFs.
- **Demo resilience:** Venue Wi-Fi can fail; 4 curated showcase PDFs (covering CS/ML and STEM/econ) must work completely offline with pre-computed specs and optional cached audio clips.

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| --- | --- | --- | --- |
| **A. Structured Spec -> Primitives** | LLM extracts strict Zod-validated JSON spec driving 6 reusable simulation engines (`mathjs` safe eval) + guaranteed PDF quote/page links | Cohesive visuals, zero crashes, guaranteed bidirectional highlight; cannot invent exotic visuals outside 6 families | Primary backbone |
| **B. Freeform iframe Codegen** | LLM writes raw HTML/JS/Canvas per PDF inside sandboxed iframe | Unlimited visual freedom, but brittle runtime errors, flaky citations, looks like "Claude Artifacts wrapper" | Rejected as primary |
| **C. Hybrid (A + Guarded Fallback)** | Approach A as primary engine + clearly badged *"Experimental Custom Sim"* sandboxed iframe fallback when a PDF fits none of the 6 families | Bulletproof core + surprise-and-delight flexibility for weird judge uploads; slightly more plumbing at the end | **Selected** |

## 5. Key Design Decisions (See `ARCHITECTURE.md` & `DECISIONS.md`)
- **6 Reusable Visual Primitives (Catalog + Safe `mathjs`):**
  1. `curve_lab` — interactive multi-curve & shaded-area plots via safe scalar `mathjs` expressions (elasticity, compound growth, loss/activation curves, distributions)
  2. `optimization_surface` — 2D contour heatmap via safe scalar `mathjs` expressions with animated descent particle & momentum trail (gradient descent, LR blowup)
  3. `matrix_heatmap` — parameterized built-in engines (`attention_softmax`, `conv2d`, `cosine_similarity`) with hover connections
  4. `graph_stepper` — parameterized built-in engines (`dijkstra`, `bfs`, `pagerank`, `markov`) with play/pause/step/reset
  5. `particle_canvas` — parameterized built-in engines (`damped_oscillator`, `projectile`, `diffusion_1d`) at 60fps
  6. `stock_flow_sim` — parameterized built-in engines (`supply_demand`, `sir_epidemic`, `queue_mm1`, `compound_growth`)
- **Real Published Showcase Papers (User Call):** Bundled showcases use **real published open-access arXiv papers** (e.g., *Attention Is All You Need*, *Gradient Descent Optimization Overview*, *Damped/Nonlinear Physics*, *Economics/Elasticity or Queueing/Epidemic*) — fetched with license metadata recorded, forcing our PDF parser and fuzzy quote matcher to handle real multi-column LaTeX PDFs from Day 1.
- **Bidirectional PDF Sync:** Exact `page` + `quote` anchors resolved via ligature-aware, de-hyphenated, normalized fuzzy matching against `pdfjs-dist` text layer items; clicking a highlighted passage focuses the linked parameter/control.
- **Security Hardening:** Pin `mathjs >= 15.2.0` (fixes CVE-2026-40897 / CVE-2026-41139) with restricted parser functions (`import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative` disabled) and AST allowlist; Custom Sim runs in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`) with strict CSP and strict `postMessage` schema validation; global daily cap + optional `PUBLIC_DEMO_MODE` protects free keys on shared venue Wi-Fi.
- **Reactive Voice (ElevenLabs `eleven_flash_v2_5`):** Splits `captionText` (exact live interpolated numbers, instant, $0) from `spokenText` (regime-bucketed 1–2 sentence phrase so cache hits approach ~95%+ and showcase clips replay offline). Graceful Web Speech API / caption fallback when no key is set.
- **Zero-DB v1:** Browser IndexedDB stores recent analyses & PDF hashes; optional server-side `.cache/` persists dev/demo specs & MP3 audio clips.
- **Visual System (Settled Default):** Light **paper-editorial** scientific lab theme (`UI_DESIGN.md`), tunable later via CSS tokens.

## 6. Settled Decisions & Remaining Minor Calls
- Visual theme: **light paper-editorial** (`UI_DESIGN.md`) — adjustable later.
- Showcase provenance: **real published open-access papers from arXiv** (licenses noted in `public/showcase/SOURCES.md`).
- Tool installation: **Approved** — install `OpenJS.NodeJS.LTS` and `Git.Git` via `winget`.
- Deployment target (`DEPLOYMENT.md`): deferred until local build passes end-to-end.
- Scope note: building the full core MVP now (Approach C: A core complete first, then guarded Custom Sim fallback + arXiv proxy).

## 7. Companion Documentation Pack
- Product: [PRD.md](../../../PRD.md), [SRS.md](../../../SRS.md), [USER_FLOWS.md](../../../USER_FLOWS.md)
- Technical: [ARCHITECTURE.md](../../../ARCHITECTURE.md), [TECH_STACK.md](../../../TECH_STACK.md), [DATABASE_SCHEMA.md](../../../DATABASE_SCHEMA.md), [API_SPECIFICATION.md](../../../API_SPECIFICATION.md), [TECHNICAL_RESEARCH.md](../../../TECHNICAL_RESEARCH.md)
- Security: [SECURITY.md](../../../SECURITY.md), [THREAT_MODEL.md](../../../THREAT_MODEL.md)
- Delivery & Governance: [IMPLEMENTATION_PLAN.md](../../../IMPLEMENTATION_PLAN.md), [TASKS.md](../../../TASKS.md), [TESTING_STRATEGY.md](../../../TESTING_STRATEGY.md), [CAPABILITY_REGISTRY.md](../../../CAPABILITY_REGISTRY.md), [DECISIONS.md](../../../DECISIONS.md), [AGENTS.md](../../../AGENTS.md)
