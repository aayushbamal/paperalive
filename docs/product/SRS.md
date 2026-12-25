# SRS — Software Requirements Specification (PaperAlive)

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Status:** Draft — Pending Approval

## 1. Functional Requirements

### FR-01: Showcase Gallery & Offline Boot
- System SHALL display an instant landing view featuring 4 curated showcase papers covering CS/ML and STEM/Economics domains.
- Opening any showcase paper MUST load its PDF and pre-validated `SimulationSpec` locally with **zero external LLM API calls** and `< 2s` interactive readiness on standard laptop hardware.

### FR-02: PDF Upload & Validation
- Users SHALL upload local PDF files (`application/pdf`) via drag-and-drop or file picker.
- System MUST validate file type (extension + `%PDF-` magic header), enforce max file size (`15 MB`), and enforce page limit for analysis (`<= 40` pages parsed; user may select a page range or auto-target core model/method sections).
- System MUST detect image-only / zero-text PDFs and show a clear actionable error (explaining v1 requires selectable text PDFs).
- System MUST display a clear privacy notice before upload stating free-tier AI processing is unsuitable for confidential documents.

### FR-03: Public arXiv Link Ingestion (Optional MVP Enhancement)
- Users MAY submit a public arXiv identifier or URL (`arxiv.org/abs/...` or `arxiv.org/pdf/...`).
- Server MUST strictly allowlist `https://arxiv.org` / `https://export.arxiv.org`, block private IPs/redirects outside allowlist, enforce download size (`15 MB`) and timeout (`15 s`).

### FR-04: Structured Analysis & Provider Chain
- System SHALL extract structured text per page in the browser via `pdfjs-dist` and send bounded text chunks (max token budget, core sections prioritized) to `POST /api/analyze`.
- Server SHALL attempt providers in order: `Gemini (gemini-2.5-flash)` -> `Groq (OpenAI-compatible)` -> `OpenRouter (:free model)` based on configured env vars.
- Response MUST conform to the strict Zod `SimulationSpec` schema. On schema mismatch, server performs at most 1 repair attempt before returning a structured error or routing to Experimental Custom Sim fallback (FR-08).
- System SHALL hash normalized PDF text (`SHA-256`) and cache successful `SimulationSpec` objects in browser IndexedDB (and optional server `.cache/`) to avoid burning free-tier quota.

### FR-05: Reusable Simulation Primitives (6 Engines)
System SHALL implement 6 reusable, strongly typed simulation renderers:
1. `curve_lab`: multi-series formula plots, intersection/equilibrium markers, optional shaded regions, zoom/reset.
2. `matrix_heatmap`: interactive 2D grid (e.g., softmax/attention, similarity, convolution) with cell/token hover tooltips and live formula sliders.
3. `graph_stepper`: play/pause/step/reset execution over weighted/directed nodes and edges (e.g., BFS/Dijkstra, PageRank, Markov chain).
4. `optimization_surface`: 2D contour field + animated trajectory/particle with step, momentum, and learning-rate instability visualization.
5. `particle_canvas`: real-time 60fps `requestAnimationFrame` physical simulation (e.g., damped oscillator, projectile, diffusion) with play/pause/reset and live trace plot.
6. `stock_flow_sim`: discrete-time differential/queue/equilibrium simulation displaying stocks, flows, and live time-series.

All dynamic expressions MUST evaluate exclusively via hardened `mathjs >= 15.2.0` restricted evaluator (no `eval`, no `new Function` in primary primitives).

### FR-06: Bidirectional PDF Highlight Synchronization
- Every control (`parameter`), `scenario`, and `takeaway` in a `SimulationSpec` MUST reference at least one `SourceAnchor` (`page`, `quote`, `shortLabel`).
- Hovering/adjusting a control or clicking a "Show in paper" icon SHALL scroll the PDF viewer to `page` and draw translucent bounding-box overlays on matching text-layer spans.
- Matching MUST tolerate minor whitespace, ligature, and line-wrap differences (normalized fuzzy substring match).
- If an exact quote cannot be matched in the PDF text layer, UI SHALL show a subtle `"page X (approx.)"` badge rather than highlighting the wrong line.
- Clicking a highlighted span in the PDF viewer SHALL focus and pulse the linked control/explanation on the simulation panel.

### FR-07: Preset Scenarios & Plain-English Controls
- Every simulation MUST render 2–4 one-click scenario buttons (e.g., *"Balanced"*, *"Unstable / Break It"*, *"Extreme Case"*) with zero jargon labels and short helper tooltips.
- Users SHALL switch smoothly between scenarios and manual slider adjustments, with a one-click `Reset`.

### FR-08: Guarded Experimental Custom Sim Fallback (Approach C Phase 2)
- When an uploaded PDF returns `fitsPrimitives: false` (or user explicitly clicks *"Try Custom Visual"*), system MAY invoke `POST /api/custom-sim` to generate a single self-contained HTML/Canvas visual module.
- Output MUST render inside `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`, NO `allow-top-navigation`, NO `allow-forms`, strict CSP blocking network requests).
- UI MUST badge it clearly as **"Experimental Custom Sim"** and provide automatic `window.onerror` / timeout capture with a 1-click fallback to structured summary + key equation cards.

### FR-09: Reactive Voice Narration (ElevenLabs + Fallback)
- Users SHALL trigger **"Explain This Change"** on demand, and optionally toggle **Auto-Narrate** on major parameter/scenario changes (debounced `>= 1200 ms`).
- Narration uses two distinct fields inside `narrationRules`:
  - `captionText`: exact live-interpolated parameter values and observed metrics shown immediately on screen (zero LLM/TTS cost).
  - `spokenText`: concise regime-bucketed phrase (1–2 sentences, `<= 280` chars) sent to audio so cache hits stay high and showcase audio clips can be bundled in `public/showcase/audio/`.
- When `ELEVENLABS_API_KEY` is configured, `POST /api/narrate` calls ElevenLabs `eleven_flash_v2_5`, caches MP3 bytes by `SHA-256(voiceId + modelId + text)`, and returns audio.
- When no ElevenLabs key is present or quota (`429`/`401`) fails, UI gracefully falls back to browser Web Speech API (optional toggle) plus visible live narration caption.
- Free-tier attribution note (`Powered by ElevenLabs`) MUST display when ElevenLabs audio plays.

### FR-10: Error Handling & Degraded Modes
- Missing API keys MUST NOT break showcase demos or upload UI; upload shows a friendly banner explaining how to add a free Gemini key in `.env.local` while showcase papers remain fully usable.
- Rate limits (`429`), provider timeouts (`25 s`), invalid PDFs, and math evaluation errors (`NaN` / `Infinity` / blowup) MUST render readable, non-crashing UI states.

## 2. Non-Functional Requirements

| ID | Category | Requirement |
| --- | --- | --- |
| **NFR-01** | Performance | Showcase paper loads interactive in `< 2s`; slider dragging updates Canvas/SVG smoothly (`>= 30–60 fps` on target hardware); PDF rendering offloads to Web Worker. |
| **NFR-02** | Reliability | Zero uncaught exceptions on malformed LLM JSON, NaN/Infinity math values, or unavailable API keys. |
| **NFR-03** | Security | Pass all controls in [SECURITY.md](SECURITY.md) & [THREAT_MODEL.md](THREAT_MODEL.md); zero API keys exposed in client bundles. |
| **NFR-04** | Cost | Fully functional at $0 recurring spend with free-tier APIs and aggressive hash caching. |
| **NFR-05** | Accessibility | Keyboard-navigable controls, ARIA labels on sliders/scenarios/play-pause, sufficient contrast (`>= 4.5:1`), visible narration caption mirroring all audio. |
| **NFR-06** | Maintainability | TypeScript `strict: true`, Zod single source of truth for schemas, modular engine adapters, unit tests on math evaluator + quote matcher + schema validation. |
| **NFR-07** | Responsiveness | Primary experience optimized for `1280px+` split-screen laptop/projector; usable stacked tabbed view at `< 1024px`. |
| **NFR-08** | Observability | Structured server logs without logging full PDF bodies or any secret keys/headers. |
