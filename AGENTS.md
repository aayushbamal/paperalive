# AGENTS.md — Shared AI Agent Operating Rules (PaperAlive)

Read this file **before** starting any work in this repository. All coding agents (Antigravity, Gemini CLI, Claude Code) follow the exact same rules.

## Project Summary
**PaperAlive** turns dense CS, Physics, Mathematics, and Engineering PDFs into living, explorable interactive editions (`Newsreader` + `Inter` + `JetBrains Mono`, KaTeX `trust: false`, 8 inline interactive reading blocks, slide-over PDF Peek Drawer, two-pass native-PDF Gemini pipeline) plus focused split-screen labs wrapping 6 reusable simulation primitives (`mathjs >= 15.3.0` hardened) and optional **ElevenLabs** voice narration.

## Source-of-Truth Docs (under `docs/`)
1. Design Spec & Plan: `docs/superpowers/specs/2026-12-26-paperalive-design.md`, `docs/superpowers/plans/2026-12-26-paperalive.md`
2. Product & Scope: `docs/product/PRD.md`, `docs/product/SRS.md`, `docs/product/USER_FLOWS.md`
3. Architecture & UI: `docs/architecture/ARCHITECTURE.md`, `docs/architecture/UI_DESIGN.md`, `docs/architecture/TECH_STACK.md`, `docs/architecture/DATABASE_SCHEMA.md`, `docs/architecture/API_SPECIFICATION.md`, `docs/architecture/TECHNICAL_RESEARCH.md`, `docs/architecture/DECISIONS.md`
4. Security: `docs/security/SECURITY.md`, `docs/security/THREAT_MODEL.md`
5. Development & Registry: `docs/development/IMPLEMENTATION_PLAN.md`, `docs/development/TASKS.md`, `docs/development/TESTING_STRATEGY.md`, `docs/development/CAPABILITY_REGISTRY.md`, `docs/development/KNOWN_ISSUES.md`, `docs/development/CHANGELOG.md`

## Mandatory Rules
1. **No coding before planning/approval** on major features; update docs when implementation changes.
2. **Inspect `docs/development/CAPABILITY_REGISTRY.md` before installing anything** — reuse installed tools/skills/MCPs first; ask approval before installing new CLIs or untrusted packages.
3. **Zero secrets in client bundles, logs, `.env.example`, or chat** — only server-side `process.env.*` in Next.js Route Handlers; `.env.local` and `.cache/` stay gitignored.
4. **Hard security invariants:**
   - Never use `eval()`, `new Function()`, or `dangerouslySetInnerHTML`.
   - Keep `mathjs >= 15.2.0` restricted + AST allowlist (`src/lib/math/safe-eval.ts`).
   - Keep KaTeX configured with `trust: false`.
   - Keep Custom Sim strictly in `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`) with strict CSP and validated `postMessage`.
   - Keep `/api/fetch-arxiv` strictly regex-ID + allowlist SSRF-guarded.
5. **Single source of truth:** All specs, editions, and API payloads validate through Zod schemas (`src/lib/schemas/`).
6. **Small tasks + real verification:** Run `vitest run`, `tsc --noEmit`, and `npm run build` before claiming completion; never fabricate test results.
7. **Keep sponsors lean:** Max 1 optional sponsor (**ElevenLabs**). Do not add SSOJet, Mailazy, or n8n without explicit user approval.
