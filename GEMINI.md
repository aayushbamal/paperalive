# GEMINI.md

Read and follow [AGENTS.md](AGENTS.md) and [docs/development/CAPABILITY_REGISTRY.md](docs/development/CAPABILITY_REGISTRY.md) before starting any task.

Key reminders:
- All shared rules, security invariants, schemas, and progress tracking live in `AGENTS.md`, `docs/architecture/ARCHITECTURE.md`, `docs/security/SECURITY.md`, and `docs/development/TASKS.md`.
- Reuse installed skills/MCP servers listed in `docs/development/CAPABILITY_REGISTRY.md` (load on demand — do not bloat context).
- Run `vitest run`, `tsc --noEmit`, and `npm run build` before claiming completion, and update `docs/development/TASKS.md` / `docs/architecture/DECISIONS.md` as work progresses.
