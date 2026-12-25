# PRD — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Status:** Draft — Pending Approval

## 1. Problem Statement
Technical papers, STEM textbook chapters, and quantitative reports communicate dynamic systems (optimization, attention, oscillations, elasticity, queues) through static equations and dense prose. Readers — especially students, junior engineers, and cross-functional peers — struggle to build intuition without manually coding notebooks or guessing how variables interact.

## 2. Target Users & Use Cases
1. **CS / Engineering Students:** Open a dense ML or algorithms paper (e.g., Attention, Gradient Descent, PageRank) and immediately play with parameters to understand the math intuitively before exams, projects, or interviews.
2. **Hackathon / Technical Judges & Reviewers:** Click a showcase paper or drop a PDF, interact with it in under 5 seconds with zero jargon or signup, and immediately see exact source grounding.
3. **Self-Learners & Builders (STEM / Economics / Finance):** Explore textbook/report models (harmonic motion, compound growth, supply–demand elasticity, queueing) without writing Python scripts.
4. **Paper Authors & Educators (Secondary):** Share interactive explainers anchored back to the original document.

## 3. Product Vision & Core Value Proposition
> **"Drop a dense PDF. Play with how it actually works. Hear what changed."**

PaperAlive transforms static PDFs into a split-screen interactive lab with three tightly bound layers:
1. **Original PDF** with live text-layer highlight overlays.
2. **Live Playable Simulation** powered by 6 reusable, Distill.pub-quality visual primitives (plus a guarded experimental custom-sim fallback).
3. **Reactive Voice Narrator (ElevenLabs)** delivering concise, state-aware explanations of what changed when you tweak a parameter or hit a threshold regime.

## 4. Competitive Landscape & Differentiation
(Verified via web research on 2026-12-26 — details in [TECHNICAL_RESEARCH.md](TECHNICAL_RESEARCH.md).)

| Alternative | What It Does | Gap PaperAlive Fills |
| --- | --- | --- |
| **Claude Artifacts / Google AI Studio / ChatGPT** | Manual PDF upload + prompt to emit one-shot HTML/JS widgets | Ungrounded widgets disconnected from PDF lines; brittle runtime errors; no reactive voice narration |
| **NotebookLM** | Source-grounded guides + passive Audio Overview podcasts | Zero interactive simulations or parameter manipulation |
| **AlphaXiv / SciSpace / ResearchViz** | Discussion layers, summaries, static infographics | Reading aids, not playable models |
| **Paper2Web / Paper2Agent** | Research pipelines converting papers into project pages/agents | Heavy/research-oriented; not an instant zero-jargon split-screen lab |
| **Distill.pub / Observable** | Hand-crafted interactive essays | Extraordinary quality, but requires weeks of manual D3/JS engineering per paper |

**Key Differentiator:** Guaranteed **PDF Passage ↔ Interactive Control ↔ Reactive Voice** synchronization, delivered reliably through typed simulation primitives instead of fragile freeform widgets.

## 5. Scope

### In Scope (MVP / v1)
- **Instant Showcase Gallery:** 4 curated, bundled real-style showcase PDFs spanning CS/ML + STEM/Econ (zero network/API calls required):
  1. *Scaled Dot-Product Attention* (`matrix_heatmap`)
  2. *Gradient Descent & Momentum* (`optimization_surface`)
  3. *Damped Harmonic Oscillator* (`particle_canvas`)
  4. *Supply–Demand Equilibrium & Elasticity* (`curve_lab` / `stock_flow_sim`)
  *(Plus demo fixtures exercising `graph_stepper` and `stock_flow_sim` during verification and gallery expansion.)*
- **Live PDF Upload:** Client-side PDF parsing (`pdfjs-dist`) + file-size/page guardrails + server-side free-tier LLM analysis into a validated `SimulationSpec`.
- **Optional arXiv PDF Fetch:** Fetch public `arxiv.org/pdf/...` papers via strict allowlisted SSRF-safe server proxy.
- **6 Reusable Simulation Primitives:** `curve_lab`, `matrix_heatmap`, `graph_stepper`, `optimization_surface`, `particle_canvas`, `stock_flow_sim`.
- **Bidirectional Source Highlighting:** Clicking/adjusting a control jumps to and highlights the exact quoted passage in the PDF; clicking a highlighted passage focuses the related control.
- **Preset Scenarios ("Try Breaking It"):** One-click buttons per simulation (e.g., *"Too High Learning Rate"*, *"Zero Damping"*, *"High Temperature Softmax"*) so judges discover "aha" moments effortlessly.
- **Guarded Experimental Custom Sim Fallback (Approach C Phase 2):** Sandboxed `<iframe sandbox="allow-scripts">` fallback when a PDF does not map cleanly to the 6 primitives, clearly badged *"Experimental"*.
- **Reactive Voice Narration (Single Sponsor: ElevenLabs):** `eleven_flash_v2_5` short (1–2 sentence) state-aware audio explanation, hashed & cached, with automatic Web Speech API / caption fallback.
- **Zero-Cost Provider Chain:** Gemini API (primary) -> Groq / OpenRouter (optional fallbacks) -> helpful degraded state if no key is configured.
- **Privacy Notice:** Clear warning on upload screen not to upload confidential documents when using free-tier cloud LLMs.

### Out of Scope (v1)
- Accounts, auth, billing, multi-tenant org workspaces (no SSOJet, Mailazy, or n8n).
- Persistent cloud database / public shareable URLs (future v2).
- Scanned/OCR-only PDFs, Word/PPTX ingestion, collaborative annotations.
- Mobile-first editing (desktop/tablet split-screen primary; responsive stacked fallback on narrow viewports).

## 6. Success Metrics (Hackathon & MVP)
- **Time-to-first-interaction:** `< 2 seconds` on bundled showcase PDFs.
- **Judge Comprehension Test:** A first-time visitor drags a control and triggers a PDF highlight + state change in `< 10 seconds` with zero verbal instructions.
- **Demo Reliability:** `0` uncaught runtime crashes across all 4 showcase papers and all 6 primitive test fixtures; `0` wasted API calls on repeated showcase views.
- **Grounding Precision:** `>= 90%` of showcase/verified simulation controls resolve to visible, accurate bounding-box highlights in the PDF text layer.
- **Zero Cost:** Verified full local run + demo using $0 paid APIs.
