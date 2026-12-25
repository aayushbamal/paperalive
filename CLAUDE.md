# CLAUDE.md

Read and follow [AGENTS.md](AGENTS.md) and [CAPABILITY_REGISTRY.md](CAPABILITY_REGISTRY.md) before starting any task.

Key reminders:
- All shared rules, security invariants, schemas, and progress tracking live in `AGENTS.md`, `ARCHITECTURE.md`, `SECURITY.md`, and `TASKS.md`.
- Maintain strict TypeScript, Zod validation, `mathjs >= 15.2.0` restricted AST evaluation, and zero secrets in client bundles.
- Run `vitest run` and `npm run build` before claiming completion, and update `TASKS.md` / `DECISIONS.md` as work progresses.
