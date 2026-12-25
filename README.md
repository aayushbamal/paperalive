<div align="center">

# PaperAlive

### Research papers, *alive* on the page.

Turn dense **CS, Physics, Mathematics, and Engineering** papers into living, explorable interactive editions — with interactive KaTeX equations, step-by-step walkthroughs, real table explorers, embedded simulations, and one-click access back to the original PDF.

**v0.2.0** · Next.js 16 · React 19 · TypeScript · Tailwind v4 · KaTeX · Gemini Native PDF · ElevenLabs (optional)

</div>

---

## Why PaperAlive?

Reading a 15-page research paper usually means staring at static equations, flipping back and forth between figures and text, and guessing how changing one variable reshapes the whole result.

PaperAlive turns a paper into an editorial, interactive reading experience inspired by **Distill.pub**, **Bret Victor's Explorable Explanations**, and **Stripe Press**:

- **Every section, not just one chart** — Full multi-chapter structure with a sticky progress rail, warm paper typography (`Newsreader` + `Inter` + `JetBrains Mono`), and a calm Tufte-style margin glossary.
- **8 interactive learning blocks woven inline:**
  - `ProseBlock` with live **`Intuition · Standard · Deep Math`** reading depths and margin sidenotes
  - `SymbolEquationBlock` with safe **KaTeX** rendering and clickable symbol chips explaining units, shapes, and intuition
  - `ScrubbableProseBlock` for Bret-Victor-style live variables and computed readouts
  - `StepWalkthroughBlock` for proofs, derivations, algorithms, and pipelines (*"Why this step matters"*)
  - `ConceptDiagramBlock` mapping inputs, transforms, outputs, and *"What breaks if removed?"*
  - `TableExplorerBlock` turning real benchmark and ablation tables into interactive comparisons
  - `PredictCheckBlock` for quiet, *predict-before-you-reveal* intuition checkpoints
  - `EmbeddedSimBlock` embedding **6 reusable simulation engines** (`MatrixHeatmap`, `OptimizationSurface`, `ParticleCanvas`, `CurveLab`, `GraphStepper`, `StockFlowSim`)
- **Original PDF always one click away** — Click any `p.X ↗` folio to open a slide-over PDF Peek Drawer fetching the real arXiv paper via an SSRF-guarded proxy and caching it locally in IndexedDB.
- **Zero-login, $0-friendly stack** — Run the featured edition and mechanism labs immediately with **zero API keys**. Add a free Google AI Studio `GEMINI_API_KEY` to transform arbitrary uploaded PDFs or arXiv papers, and an optional `ELEVENLABS_API_KEY` for reactive voice narration.

---

## What You Can Try Right Out of the Box

| Route | Paper | Experience |
| --- | --- | --- |
| `/read/attention` | **Attention Is All You Need** (`arXiv:1706.03762`) | Complete **9-chapter interactive edition** (§0–§8): 20 KaTeX equations, live `attention_softmax` matrix, sinusoidal positional waves, real Table 1–3 explorers, depth toggle, and PDF Peek Drawer |
| `/lab/gradient-descent` | **Gradient Descent Optimization** (`arXiv:1609.04747`) | 2D contour surface, animated ball + momentum trail, overshoot/divergence sandbox |
| `/lab/oscillator` | **Damped Harmonic Oscillator** (`arXiv:2301.08222`) | 60fps RK4 spring-mass physics with under/critical/overdamped trace & regime readout |
| `/lab/sir-epidemic` | **The SIR Model of an Epidemic** (`arXiv:2104.12029`) | Coupled S/I/R curves, peak detection, and `R₀ = β / γ` scenario explorer |
| `/read/local` | **Any public PDF or arXiv ID** | Two-pass native-PDF Gemini pipeline (`outline` + on-demand per-chapter synthesis) with local caching |

---

## Architecture Overview

```mermaid
flowchart LR
    U["Browser (Next.js App Router)"] --> E["Editorial Edition Reader (/read/*)"]
    U --> L["Split-Screen Labs (/lab/*)"]
    U --> IDB["IndexedDB Local Cache"]

    E --> PEEK["Slide-Over PDF Peek Drawer"]
    E --> BLOCKS["8 Interactive Block Types + KaTeX + 6 Sim Engines"]

    U --> O["POST /api/edition/outline"]
    U --> S["POST /api/edition/section"]
    U --> AX["GET /api/fetch-arxiv (SSRF-guarded)"]
    U --> NAR["POST /api/narrate (ElevenLabs + Cache)"]

    O --> GEM["Gemini Native PDF API (gemini-3.5-flash-lite)"]
    S --> GEM
    S --> CACHE[".cache/ (SHA-256 keyed)"]
    NAR --> CACHE
```

**Security highlights:**
- Hardened **`mathjs >= 15.3.0`** (above CVE-2026-40897 / CVE-2026-41139) with disabled mutating functions and strict AST allowlist — zero `eval()` or `new Function()`.
- **KaTeX `trust: false`** and zero `dangerouslySetInnerHTML` anywhere in React components.
- Experimental Custom Sim fallback runs inside `<iframe sandbox="allow-scripts">` (opaque origin, no `allow-same-origin`, strict CSP).
- SSRF-guarded `/api/fetch-arxiv` validates arXiv IDs by regex, restricts HTTPS redirects to `arxiv.org` / `export.arxiv.org`, enforces a 15 MB stream cap, and verifies `%PDF-` magic bytes.
- Per-IP sliding-window limits + global daily caps + optional `PUBLIC_DEMO_MODE` / `DEMO_ACCESS_PIN`.

---

## Quick Start

```powershell
# 1. Clone and install dependencies
git clone https://github.com/aayushbamal/paperalive.git
cd paperalive
npm install

# 2. Optional: configure free-tier API keys for arbitrary PDF uploads & voice
cp .env.example .env.local

# 3. Start the dev server (or production build)
npm run dev          # http://localhost:3000
npm run build && npm run start
```

> On Windows PowerShell with default script policies, use `npm.cmd` and `npx.cmd` instead of `npm` / `npx`.

### Environment Variables (`.env.local`, gitignored)

| Variable | Required? | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For arbitrary PDF uploads | Free-tier key from [Google AI Studio](https://aistudio.google.com) for native-PDF reading |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Optional | Free fallback providers for `/api/analyze` |
| `ELEVENLABS_API_KEY` | Optional | Neural voice narration (`eleven_flash_v2_5`, 10k free credits/mo); falls back to browser speech |
| `DAILY_ANALYZE_CAP` / `DAILY_NARRATE_CAP` | Optional | Global daily request caps (defaults: `40` / `60`) |
| `PUBLIC_DEMO_MODE` / `DEMO_ACCESS_PIN` | Optional | Gate live API routes behind a demo PIN on public hosts |

> **Privacy note:** Free-tier Gemini terms may review prompts to improve products — upload public research papers only.

---

## Verification

```bash
npx vitest run      # 10 test suites, 69 tests passing
npx tsc --noEmit    # strict TypeScript check (0 errors)
npm run build       # Next.js 16 Turbopack production build
```

---

## Project Structure

```text
paperalive/
├── src/
│   ├── app/                  # App Router pages (/, /read/*, /lab/*) & API routes
│   ├── components/
│   │   ├── edition/          # EditionReader, PdfPeekDrawer, KatexMath & 8 reading blocks
│   │   ├── pdf/              # pdfjs-dist Canvas + text-layer highlight viewer
│   │   ├── sim/              # SimulationShell, CustomSimSandbox & 6 visual primitives
│   │   ├── upload/           # PDF dropzone & arXiv Transform bar
│   │   └── voice/            # ElevenLabs / Web Speech NarrationBar
│   ├── data/
│   │   ├── editions/         # Full-paper interactive editions (Attention Is All You Need)
│   │   └── showcase/         # Focused mechanism lab specs (real arXiv IDs)
│   └── lib/                  # Zod schemas, safe-eval, engines, AI providers, security & caches
├── tests/                    # Vitest unit, integration & security test suites
├── docs/                     # All product, architecture, security & planning docs
└── public/pdf.worker.min.mjs # Local pdf.js worker
```

---

## Documentation

| Category | Documents |
| --- | --- |
| **Product** | [PRD](docs/product/PRD.md) · [SRS](docs/product/SRS.md) · [User Flows](docs/product/USER_FLOWS.md) |
| **Architecture & Design** | [Architecture](docs/architecture/ARCHITECTURE.md) · [UI Design](docs/architecture/UI_DESIGN.md) · [Tech Stack](docs/architecture/TECH_STACK.md) · [API Spec](docs/architecture/API_SPECIFICATION.md) · [Database Schema](docs/architecture/DATABASE_SCHEMA.md) · [Technical Research](docs/architecture/TECHNICAL_RESEARCH.md) · [Decisions (ADRs)](docs/architecture/DECISIONS.md) |
| **Security** | [Security Controls](docs/security/SECURITY.md) · [Threat Model (STRIDE)](docs/security/THREAT_MODEL.md) |
| **Development** | [Implementation Plan](docs/development/IMPLEMENTATION_PLAN.md) · [Tasks](docs/development/TASKS.md) · [Testing Strategy](docs/development/TESTING_STRATEGY.md) · [Capability Registry](docs/development/CAPABILITY_REGISTRY.md) · [Known Issues](docs/development/KNOWN_ISSUES.md) · [Changelog](docs/development/CHANGELOG.md) |
| **Specs & Plans** | [Design Spec](docs/superpowers/specs/2026-12-26-paperalive-design.md) · [Implementation Plan](docs/superpowers/plans/2026-12-26-paperalive.md) |
| **Agent Conventions** | [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md) · [GEMINI.md](GEMINI.md) |

---

## Roadmap

- Auto-synthesize upcoming chapters smoothly as you scroll in `/read/local`
- Formatted inline math notation inside prose & symbol badges
- Test & tune full-paper output across Physics, Pure Math, Electrical Engineering, and Biology papers
- Optional pre-generated ElevenLabs chapter intros & deployment guide (`docs/development/DEPLOYMENT.md`)

---

## Attribution & Notes

- **Research papers** (`arXiv:1706.03762`, `1609.04747`, `2301.08222`, `2104.12029`) are **not** redistributed inside this repository; PaperAlive fetches them on demand from `arxiv.org` into your browser's local cache to respect author licenses.
- **Voice narration:** Powered by [ElevenLabs](https://elevenlabs.io) when configured (free tier requires attribution on published audio).
- Built with an AI-assisted spec-driven workflow — see [AGENTS.md](AGENTS.md) and [docs/architecture/DECISIONS.md](docs/architecture/DECISIONS.md).
