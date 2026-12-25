# CLAUDE.md

Read and follow [AGENTS.md](AGENTS.md) and [docs/development/CAPABILITY_REGISTRY.md](docs/development/CAPABILITY_REGISTRY.md) before starting any task.

Key reminders:
- All shared rules, security invariants, schemas, and progress tracking live in `AGENTS.md`, `docs/architecture/ARCHITECTURE.md`, `docs/security/SECURITY.md`, and `docs/development/TASKS.md`.
- Maintain strict TypeScript, Zod validation, `mathjs >= 15.2.0` restricted AST evaluation, KaTeX `trust: false`, and zero secrets in git/client bundles.
- Run `vitest run`, `tsc --noEmit`, and `npm run build` before claiming completion, and update `docs/development/TASKS.md` / `docs/architecture/DECISIONS.md` as work progresses.
