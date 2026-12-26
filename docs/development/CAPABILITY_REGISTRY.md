# CAPABILITY_REGISTRY — Shared Development Capability Inventory

**Last Scanned:** 2026-12-26  
**Host:** Windows 11 Home Single Language (10.0.26300), Intel Core 5 210H, 15.6 GB RAM  
**Lifecycle States:** `DISCOVERED` (indexed), `LOADED` (instructions/schema retrieved), `ACTIVE` (connected & ready to execute)

This registry is shared across **Antigravity**, **Gemini CLI**, and **Claude Code** so all agents reuse existing capabilities before installing anything new.

---

## 1. Local Environment & CLI Utilities (Scanned)

| Capability | Category | Source / Location | Version / Status | Lifecycle | Notes |
| --- | --- | --- | --- | --- | --- |
| `winget` | Package Manager | Windows App Installer (`MicrosoftWindowsApps`) | `v1.30.320` | `ACTIVE` | Available to install Node.js LTS & Git after approval |
| `node` / `npm` / `npx` | JS Runtime & PM | Not found on PATH or standard paths | **MISSING** | — | **Required blocker** for Next.js, Vitest, Playwright |
| `git` | Version Control | Not found on PATH or standard paths | **MISSING** | — | **Strongly recommended** for repo init & checkpoints |
| `python` / `python3` / `uv` | Python Runtime | Windows Store stub only (exit 9009) | **MISSING** | — | Optional (only needed for `scientific-literature` PDF script tooling) |
| `gh` (plugin shim) | GitHub CLI | Plugin shim (`agy-plugin-cli-.../gh.cmd`) | Shim present; native `gh` not on PATH | `DISCOVERED` | GitHub OAuth connected as `aayushbamal` |
| `claude` / `gemini` CLI | Coding Agent CLIs | `~/.claude`, `~/.agents/skills`, `claude`, `gemini` | **MISSING** | — | Shared `AGENTS.md` + `CLAUDE.md` + `GEMINI.md` prepped for future use |
| `docker` / `vercel` / `supabase` / `playwright` / `code` | Optional Dev CLIs | Not found on PATH | **MISSING** | — | Not required for local MVP scaffold |

## 2. Installed Plugins, Skills & MCP Servers (Relevant Subset)

*(Full plugin root: `C:\Users\aayus\.gemini\config\plugins` — 22 plugins; MCP root: `C:\Users\aayus\.gemini\antigravity\mcp` — 10 servers. Only task-relevant items are indexed here to avoid context bloat.)*

| Capability | Category | Location / Provider | Agents | Auth / Permissions | Lifecycle | When to Load |
| --- | --- | --- | --- | --- | --- | --- |
| `superpowers:brainstorming` | Skill | `plugins/superpowers/skills/brainstorming` | Antigravity | Local read | `LOADED` | Before creative/design work |
| `superpowers:writing-plans` | Skill | `plugins/superpowers/skills/writing-plans` | Antigravity | Local read | `DISCOVERED` | Right after design doc approval |
| `superpowers:test-driven-development` | Skill | `plugins/superpowers/skills/test-driven-development` | Antigravity | Local read | `DISCOVERED` | Before implementing each feature/module |
| `superpowers:systematic-debugging` | Skill | `plugins/superpowers/skills/systematic-debugging` | Antigravity | Local read | `DISCOVERED` | On any bug/test failure |
| `superpowers:verification-before-completion` | Skill | `plugins/superpowers/skills/verification-before-completion` | Antigravity | Local read | `DISCOVERED` | Before claiming completion/passing |
| `superpowers:requesting-code-review` | Skill | `plugins/superpowers/skills/requesting-code-review` | Antigravity | Local read | `DISCOVERED` | After major phases |
| `gemini-api:gemini-api-docs` | MCP Server | `mcp/gemini-api_gemini-api-docs` | Antigravity | None | `DISCOVERED` | Verifying `@google/genai` SDK signatures |
| `gemini-api:gemini-api-cli` | Skill | `plugins/gemini-api/skills/gemini-api-cli` | Antigravity | Needs `GEMINI_API_KEY` | `DISCOVERED` | Only if testing Gemini via CLI |
| `vercel-plugin:ai-sdk` / `env-vars` / `deployments-cicd` / `verification` | Skills + MCP | `plugins/vercel-plugin` | Antigravity | Vercel MCP lazy | `DISCOVERED` | If deploying to Vercel |
| `chrome-devtools-plugin:chrome-devtools` / `a11y-debugging` | Skills | `plugins/chrome-devtools-plugin` | Antigravity | Local browser | `DISCOVERED` | Interactive UI, console, perf, and a11y QA |
| `stitch:StitchMCP` | MCP Server | `mcp/stitch_StitchMCP` | Antigravity | Connected (API key) | `ACTIVE` | Optional UI mockup generation |
| `github` plugin | OAuth CLI/API | `github` plugin | Antigravity | Connected (`aayushbamal`, `repo, read:org, gist, workflow`) | `ACTIVE` | Only if pushing repo to GitHub |
| `scientific-literature:literature-search-arxiv` | Skill | `plugins/scientific-literature` | Antigravity | Public arXiv (no key) | `DISCOVERED` | Optional sourcing of real open-access showcase PDFs |
| `browse` / built-in `browser` subagent | Browser Automation | Built-in subagent | Antigravity | Origin permissioned | `ACTIVE` | External research & visual QA |

## 3. API Keys / External Credentials Status (Names Only)
Checked 2026-12-26 — **values never printed or stored**:
- `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`: `UNSET`
- `GROQ_API_KEY`: `UNSET`
- `OPENROUTER_API_KEY`: `UNSET`
- `ELEVENLABS_API_KEY`, `XI_API_KEY`: `UNSET`
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`: `UNSET`

*(Zero keys are required to build, test, and run all 4 bundled showcase papers! Keys are only needed in `.env.local` for live PDF analysis and live ElevenLabs audio generation.)*

## 4. Missing Capabilities & Recommended Additions (Pending Approval)

Per Section 3.D of the project protocol, **nothing below will be installed until you approve**:

| Item | Why Required | Source / Repo | Dependencies / Permissions | Credentials | Approval Command (after OK) |
| --- | --- | --- | --- | --- | --- |
| **Node.js LTS (`OpenJS.NodeJS.LTS`)** | Mandatory runtime + `npm`/`npx` for Next.js 16, React 19, Vitest, TypeScript | Official OpenJS Foundation via `winget` | Standard user/admin installer (~90 MB), modifies PATH | None | `winget install --id OpenJS.NodeJS.LTS -e --source winget` |
| **Git (`Git.Git`)** | Version control, safe checkpoints, `.gitignore`, GitHub push | Official Git for Windows via `winget` | Standard installer (~65 MB), modifies PATH | None | `winget install --id Git.Git -e --source winget` |
| **Optional: Free `GEMINI_API_KEY`** | Enables live upload analysis of arbitrary PDFs | Google AI Studio (`aistudio.google.com`) | Outbound HTTPS only | Free key in `.env.local` (never paste in chat) | User-managed |
| **Optional: Free `ELEVENLABS_API_KEY`** | Enables live ElevenLabs `eleven_flash_v2_5` voice narration (10k credits/mo) | ElevenLabs (`elevenlabs.io`) | Outbound HTTPS only | Free key in `.env.local` (never paste in chat) | User-managed |
| `uv` + Python | **Deferred** — only needed if we later run `scientific-literature` Python scripts | Astral `uv` | Skip for v1 (TypeScript stack handles everything!) | None | Not needed now |

## 5. Newly Installed Project Dependencies (Verified)
- `pptxgenjs` (MIT, client-side PPTX OpenXML generator) — dynamically imported in `src/lib/export/edition-export.ts` for lossless `.pptx` export. Installed via `npm.cmd install pptxgenjs` on 2026-12-26; verified cleanly under Next.js 16.5.3 Turbopack and live Chromium download (`1,280,561` bytes).
- `@supabase/supabase-js` & `@supabase/ssr` (MIT, pinned `--save-exact`) — Auth (`getClaims()` / `getUser()`), Postgres RLS, private Storage (`papers-private`).
- `@upstash/redis` & `@upstash/ratelimit` (MIT, pinned `--save-exact`) — optional distributed sliding-window rate limiting with seamless local in-memory fallback.
