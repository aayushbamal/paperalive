# AGENTS.md — Shared AI Agent Operating Rules (PaperAlive)

Read this file **before** starting any work in this repository. All coding agents (Antigravity, Gemini CLI, Claude Code) follow the exact same rules.

## Project Summary
**PaperAlive** turns dense CS/ML, STEM, and economics/finance PDFs into a split-screen interactive lab: original PDF (`pdfjs-dist` with text-layer highlight overlays) ↔ 6 Distill.pub-style simulation primitives (`mathjs >= 15.2.0` hardened) + guarded experimental custom-sim iframe fallback + optional reactive **ElevenLabs** voice narration.

## Source-of-Truth Docs
1. Design Spec: `docs/superpowers/specs/2026-12-26-paperalive-design.md`
2. Product & Scope: `PRD.md`, `SRS.md`, `USER_FLOWS.md`
3. Architecture & Contracts: `ARCHITECTURE.md`, `TECH_STACK.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`
4. Security: `SECURITY.md`, `THREAT_MODEL.md`
5. Execution & Tracking: `IMPLEMENTATION_PLAN.md`, `TASKS.md`, `TESTING_STRATEGY.md`, `DECISIONS.md`
6. Capabilities: `CAPABILITY_REGISTRY.md`

## Mandatory Rules
1. **No coding before planning/approval** on major features; update docs when implementation changes.
2. **Inspect `CAPABILITY_REGISTRY.md` before installing anything** — reuse installed tools/skills/MCPs first; ask approval before installing new CLIs or untrusted packages.
3. **Zero secrets in client bundles, logs, or chat** — only server-side `process.env.*` in Next.js Route Handlers; `.env.local` and `.cache/` stay gitignored.
4. **Hard security invariants:**
   - Never use `eval()`, `new Function()`, or `dangerouslySetInnerHTML`.
   - Keep `mathjs >= 15.2.0` restricted + AST allowlist (`src/lib/math/safe-eval.ts`).
   - Keep Custom Sim strictly in `<iframe sandbox="allow-scripts">` (NO `allow-same-origin`) with strict CSP and validated `postMessage`.
   - Keep `/api/fetch-arxiv` strictly regex-ID + allowlist SSRF-guarded.
5. **Single source of truth:** All specs and API payloads validate through Zod schemas (`src/lib/schemas/`).
6. **Small tasks + real verification:** Follow `TASKS.md` sequentially; run relevant tests & build before marking a task complete; never fabricate test results.
7. **Keep sponsors lean:** Max 1 sponsor (**ElevenLabs**). Do not add SSOJet, Mailazy, or n8n without explicit user approval.
