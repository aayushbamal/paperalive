# PaperAlive

> **Drop a dense PDF. Play with how it actually works. Hear what changed.**

**Status:** `v0.1.0` MVP Built & Verified Locally — running on `http://localhost:3100` (zero API keys needed for the 4 real arXiv showcase labs!).

## Quick Start

```powershell
# 1. Copy environment template (optional — needed only for arbitrary PDF uploads & ElevenLabs voice)
Copy-Item .env.example .env.local

# 2. Install & run
npm.cmd install
npm.cmd run dev          # http://localhost:3000 (or `npm.cmd run build && npm.cmd run start`)

# 3. Verify tests & types
npx.cmd vitest run
npx.cmd tsc --noEmit
```

PaperAlive turns dense CS/ML, STEM, and economics/finance PDFs into a split-screen interactive lab:
- **Left pane:** Real PDF rendered via `pdfjs-dist` with live text-layer highlight overlays.
- **Right pane:** 6 reusable Distill.pub-style interactive simulation primitives (`curve_lab`, `matrix_heatmap`, `graph_stepper`, `optimization_surface`, `particle_canvas`, `stock_flow_sim`) powered by hardened `mathjs >= 15.2.0`, plus a guarded *Experimental Custom Sim* sandboxed iframe fallback (**Approach C**).
- **Bidirectional sync:** Adjusting a control highlights the exact equation/quote in the PDF; clicking a highlight focuses the control.
- **Single sponsor (optional):** Reactive **ElevenLabs** voice narration (`eleven_flash_v2_5`, cached, with Web Speech / caption fallback).
- **$0 cost stack:** Free-tier Gemini API primary -> Groq / OpenRouter optional fallbacks -> 4 offline bundled showcase PDFs.

## Documentation Index

### Design Spec
- [docs/superpowers/specs/2026-12-26-paperalive-design.md](docs/superpowers/specs/2026-12-26-paperalive-design.md)

### Product
- [PRD.md](PRD.md) · [SRS.md](SRS.md) · [USER_FLOWS.md](USER_FLOWS.md)

### Technical
- [ARCHITECTURE.md](ARCHITECTURE.md) · [TECH_STACK.md](TECH_STACK.md) · [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) · [API_SPECIFICATION.md](API_SPECIFICATION.md) · [TECHNICAL_RESEARCH.md](TECHNICAL_RESEARCH.md)

### Security
- [SECURITY.md](SECURITY.md) · [THREAT_MODEL.md](THREAT_MODEL.md)

### Planning, Agents & Capabilities
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · [TASKS.md](TASKS.md) · [TESTING_STRATEGY.md](TESTING_STRATEGY.md) · [CAPABILITY_REGISTRY.md](CAPABILITY_REGISTRY.md) · [DECISIONS.md](DECISIONS.md)
- [AGENTS.md](AGENTS.md) · [CLAUDE.md](CLAUDE.md) · [GEMINI.md](GEMINI.md)

### Deferred Until Later Milestones
- `DEPLOYMENT.md` — after local MVP runs & deployment target is confirmed
- `KNOWN_ISSUES.md` — during active implementation/testing
- `CHANGELOG.md` — starting at `v0.1.0` scaffold
- `CONTRIBUTING.md` — upon Git repo initialization
