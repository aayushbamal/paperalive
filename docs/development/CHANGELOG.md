# CHANGELOG — PaperAlive

## v0.5.2 — 2026-12-26 (PaperAlive #11 Awake Page Brand Mark)
- **Favicon & brand assets (`src/app/icon.svg`, `public/logo.svg`):** Added the finalized **#11 Awake Page** SVG mark (`viewBox="0 0 64 64"`, light `#FAF9F6` / `#18181B` / `#0F766E` palette with `prefers-color-scheme: dark` swap to `#18181B` / `#FAF9F6` / `#2DD4BF`) and removed the default Next.js `src/app/favicon.ico`.
- **Reusable logo component (`src/components/brand/PaperAliveLogo.tsx`):** Added inline `PaperAliveLogo` (`size = 28`, `className = ""`) for crisp rendering across light/ivory UI surfaces.
- **Header & page placements:** Wired `<PaperAliveLogo />` across `/`, `/library`, `/login`, `/settings`, `/share/[slug]`, `src/components/edition/EditionReader.tsx` (also covers `/read/local`, `/read/attention`, `/read/cloud/[id]`), and `src/components/sim/SimulationShell.tsx`.

## v0.5.1 — 2026-12-26 (Polish Patches + Clean Home Copy)
- **Auth redirects & caching (`src/lib/supabase/proxy.ts`, `src/app/auth/callback/route.ts`, `src/app/login/page.tsx`):** Preserved full query string on `?next=...` redirects, set `Cache-Control: private, no-store` unconditionally on all unauthenticated and `/auth/callback` redirect branches, and mapped `?error=missing_code` to a user-facing message on `/login`.
- **Distributed edition cache adapter (`src/lib/cache/server-cache.ts`, `src/lib/api/edition.ts`):** Added optional `@upstash/redis` backing (`readCachedJsonDistributed` / `writeCachedJsonDistributed`, 7-day TTL under `pa:spec:<sha256>`) with seamless local disk cache fallback when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are unset. Wired all 4 outline/section cache call sites.
- **Export menu positioning (`src/components/edition/EditionReader.tsx`):** Changed the left-rail `Export edition` dropdown to open upward (`bottom-full mb-2`, tighter item padding) so all 5 export formats stay visible above the fold at `1440×900`.
- **SEO & showcase anchor fix (`src/app/share/[slug]/page.tsx`, `src/data/showcase/index.ts`):** Added `generateMetadata` returning `robots: { index: false, follow: false }` for invalid/missing/private share slugs (plus dynamic title/description when found). Fixed `arXiv:1609.04747` (`gd-lr`) anchor from `page: 2` to `page: 1` (verbatim quote on page 1), removing the yellow approximate-page banner in `/lab/gradient-descent`.
- **Home copy polish (`src/app/page.tsx`):** Removed `· No API key required` from the Featured Full Edition plate label.

## v0.5.0 — 2026-12-26 (SaaS Phases 1–3: Supabase Auth, Library, Storage, Sharing, Progress, Notes, Queue & Distributed Limits)
- Pushed `v0.4.1` (`1e6e266`) to `https://github.com/aayushbamal/paperalive` prior to SaaS build.
- Created Supabase project **`paperalive`** (`frkihnowqxhedgxlbwwp`, `ap-south-1`, `ACTIVE_HEALTHY`).
- Applied migrations `paperalive_saas_v1` and `consolidate_select_rls_policies`:
  - 7 RLS-enabled tables: `profiles`, `papers` (copyright constraint `visibility = 'private' or arxiv_id is not null`), `editions`, `edition_sections`, `reading_progress`, `margin_notes`, `transform_jobs`.
  - Auto-profile trigger inside non-exposed `private` schema (`SECURITY DEFINER`, `search_path = ''`, `EXECUTE` revoked from public roles).
  - Consolidated `SELECT` policies cleanly (`0` security advisor lints, `0` performance `WARN`s).
  - Private Storage bucket `papers-private` (`public: false`, 15 MB PDF-only, owner-folder RLS for `SELECT/INSERT/UPDATE/DELETE`).
- **Phase 1 (Auth + Library + Synced Progress):**
  - Pinned `@supabase/supabase-js` and `@supabase/ssr`.
  - Added `src/lib/supabase/{config,client,server,proxy}.ts`, Next.js 16 `src/proxy.ts` (`getClaims()` + CDN `Cache-Control: private, no-store`), `src/app/auth/callback/route.ts` (PKCE + open-redirect guard), `src/app/login/page.tsx`, `src/components/auth/AuthStatusLink.tsx`, `src/app/library/page.tsx`, `src/app/settings/page.tsx`, `/api/profile`, and `PUT /api/progress`.
  - Hackathon-friendly access: `/`, `/read/*`, `/lab/*`, `/share/*` stay 100% open without forced login; only `/library` & `/settings` redirect to `/login?next=...`.
- **Phase 2 (Cloud Editions + Private PDF Storage + Sharing):**
  - Added `/api/library`, `/api/library/[editionId]` (`GET` signed URL, `PATCH` visibility strictly for arXiv papers, `DELETE` row + private PDF), `/api/storage/upload` (`%PDF-` magic check, 15 MB cap), `src/app/read/cloud/[id]/page.tsx`, `src/app/share/[slug]/page.tsx`, `src/components/edition/ShareEditionClient.tsx`, and `Save` button in `src/app/read/local/page.tsx`.
- **Phase 3 (Resumable Jobs + Margin Notes + Distributed Rate Limits):**
  - Pinned `@upstash/redis` and `@upstash/ratelimit`; added `src/lib/security/distributed-rate-limit.ts` (Upstash Redis sliding window with seamless in-memory fallback when env vars are unset) and wired into `src/lib/api/edition.ts`.
  - Added `/api/jobs` + `/api/jobs/[jobId]` (persistent Postgres resumable transformation queue wired into `/read/cloud/[id]` and `/library`).
  - Added `/api/notes` + `src/components/edition/MarginNotesPanel.tsx` (page-tagged notes drawer inside `EditionReader`).
  - Updated `src/lib/api/health.ts` to expose safe `services: { supabase, upstashRedis }` booleans.
- Verified: **13/13 Vitest suites (92/92 tests)**, `tsc --noEmit` (exit 0), `next build` (exit 0, 28 routes + `ƒ Proxy`), security grep clean (zero `service_role`, `eval`, `dangerouslySetInnerHTML`), Supabase advisors clean (`0` security lints, `0` performance `WARN`s), Postgres RLS verified `true` on all 7 tables, `papers-private` verified `public: false`, 11/11 live HTTP route/redirect/401 checks passed, live browser QA passed on `/`, `/library` redirect, `/login`, and `/read/attention` (`0` console errors).

## v0.4.1 — 2026-12-26 (PDF Drawer Fix, Clean Editorial Copy & Multi-Format Export)
- Fixed 4 root-cause glitches in `PdfPeekDrawer.tsx` & `PDFViewer.tsx`:
  - Removed fake `"peek-only-page-anchor"` dummy anchor that triggered a persistent yellow `"approximate reference"` banner.
  - Removed `currentPage` from the anchor jump `useEffect` dependency array (fixes manual Next/Prev page snap-back loop); added `initialPage` + `onPageChange` sync.
  - Added `pdfjs-dist` v6 `--total-scale-factor` CSS variable, removed `mix-blend-mode: multiply` compositing flicker, cancelled stale `renderTask` / `textLayerTask` on rapid turns, cleared canvas before painting, and added `ResizeObserver` auto-fit inside the animated slide-over drawer.
- Removed all user-facing AI, LLM, provider, and model badges/text from `EditionReader.tsx`, `UploadCard.tsx`, and `local/page.tsx` (`sectionMeta` / `formatModelBadge` removed; internal copy neutralized).
- Installed `pptxgenjs` (MIT, client-side dynamic import) and added `src/lib/export/edition-export.ts` supporting **PowerPoint (`.pptx`)**, **Standalone HTML (`.html`)**, **Markdown (`.md`)**, **Print / PDF** (`@media print` rules in `globals.css`), and **JSON (`.json`)** — preserving exact copy at the active reading depth (`Intuition` / `Standard` / `Deep Math`), zero truncation, XSS-escaped HTML, and zero internal metadata/provider strings.
- Converted the left-rail `Transform all chapters` button slot into **`Export edition ▾`** automatically once all chapters are complete (plus compact mobile export button in the header).
- Verified: **12/12 Vitest suites (88/88 tests)**, `tsc --noEmit` (exit 0), `next build` (exit 0), security grep clean, UI AI/model text audit clean, live browser QA at `1440×900` (`0` console errors, downloaded `attention-is-all-you-need-standard.pptx` — 1,280,561 bytes — and verified Source PDF pages `1 → 2 → 3` rendering Figure 1 cleanly without warning banners or snap-back).

## v0.4.0 — 2026-12-26 (Multi-Provider Parallel Edition Router)
- Added `src/lib/ai/edition-router.ts` supporting **Gemini + NVIDIA NIM + OpenRouter** (plus auto-active plug-ins for Groq, Z.ai, Prime Intellect, and Recursive) with round-robin quota-bucket interleaving, `workerSlot` spreading, secret/account redaction, and circuit-breaker cooldowns (`404/401/403` 30m, `429` 2m, `502/503/504/timeout/empty` 3m).
- Disabled hidden reasoning scratchpads on OpenAI-compatible multi-block JSON calls (`chat_template_kwargs: { enable_thinking: false }` for NVIDIA NIM; `reasoning: { enabled: false }` for OpenRouter) after live benchmarks showed 5×–18× speedups (`or:super-vl:free` 3.2 s, `nv:super-vl-120b` 7.3 s, `nv:lightning-30b` 11.9 s on multi-block JSON).
- Bounded single-request failover (`maxAttempts: 4`, `totalBudgetMs: 90_000`, `PRIMARY_TIMEOUT_MS: 45_000`, `OPPORTUNISTIC_TIMEOUT_MS: 18_000`) and routed schema repair retries to Gemini first.
- Kept slow/rate-limited/unlinked models (`z-ai/glm-5.3:free`, `prime-intellect/intellect-4:free`, `recursive/flint-v1.1:free`, `z-ai/glm-5.3-flash`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, and optional `nvidia/nemotron-3-ultra-550b-a55b`) as opportunistic cooldown-guarded lanes.
- Added browser-side `src/lib/pdf/extract-pages.ts` using `pdfjs-dist` with `WeakMap` document caching to extract page-anchored excerpts (`pageStart-1 .. pageEnd+1`), avoiding re-uploading multi-MB PDFs per chapter (with automatic native-PDF fallback for scanned PDFs).
- Upgraded `src/app/read/local/page.tsx` and `src/components/edition/EditionReader.tsx` to a `concurrency = 3` parallel worker pool with serialized IndexedDB persistence, live multi-chapter spinners, and per-chapter provider/model/latency badges.
- Updated `src/lib/api/health.ts` to expose safe boolean provider flags + `editionPool` summary (zero secrets).
- Verified: **11/11 Vitest suites (83/83 tests)**, `tsc --noEmit` (exit 0), `next build` (exit 0), recursive security grep clean, live browser QA on `/` and `/read/attention` (0 console errors, 19 KaTeX elements, 0 `.katex-error`, full rails at `1440×900`). Live parallel smoke test confirmed `gemini-3.5-flash-lite` (11–16 s) and `nvidia/nemotron-3.5-super-vl-120b-a12b` (full 7-block chapter with `flowchart`, `interactive_visual`, `taxonomy_tree`, `symbol_equation`, `predict_check`).

## v0.3.0 — 2026-12-26 (Full-Depth Interactive Blocks)
- Expanded `src/lib/schemas/edition.ts` (up to 24 sections/glossary terms, 20 blocks/chapter, 24 table rows / 8 cols, multi-paragraph prose) and bumped server + IndexedDB cache keys to `v3`.
- Added `FlowchartBlock`, `TaxonomyTreeBlock`, and CSP-injected sandboxed `InteractiveVisualBlock` (`<iframe sandbox="allow-scripts">`, `connect-src 'none'`).
- Added `sanitizeSectionPayload()` (including filtering stray non-object strings inside `blocks[]`) and 1-shot schema-only repair retry (failing closed immediately on unsafe `mathjs` expressions).

## v0.1.0 — 2026-12-26 (Initial MVP Build)
- Completed Phase 0 planning, competitive/free-tier/security research, shared `CAPABILITY_REGISTRY.md`, and `UI_DESIGN.md`.
- Installed `Node.js LTS v26.15.1` and `Git 2.56.1.2` via `winget`.
- Scaffolded Next.js 16.5.3 (Turbopack) + React 19.3.1 + TypeScript strict + Tailwind v4 (`@tailwindcss/turbopack`).
- Implemented hardened `mathjs >= 15.2.0` (`^15.3.0`) evaluator with AST allowlist & disabled mutating/meta functions.
- Implemented ligature/hyphen-aware fuzzy PDF quote matcher, client-side `pdfjs-dist` extractor + SHA-256 hashing, and IndexedDB local cache.
- Built all 6 paper-editorial interactive simulation primitives (`MatrixHeatmap`, `OptimizationSurface`, `ParticleCanvas`, `CurveLab`, `GraphStepper`, `StockFlowSim`) + deterministic engine catalogs.
- Added 4 real published arXiv showcase labs (`1706.03762`, `1609.04747`, `2301.08222`, `2104.12029`) fetched on demand via SSRF-guarded `/api/fetch-arxiv`.
- Built free-tier LLM provider chain (`Gemini` -> `Groq` -> `OpenRouter`), ElevenLabs `eleven_flash_v2_5` `/api/narrate` with regime-bucketed caching & Web Speech fallback, and CSP-isolated `<iframe sandbox="allow-scripts">` Experimental Custom Sim fallback.
- Verified: 9/9 Vitest suites (56/56 tests), `tsc --noEmit` (0 errors), `next build` (0 errors), Tailwind CSS emitted (`213 KB`), recursive security grep clean, live browser QA verified across `/`, `/lab/attention`, `/lab/gradient-descent`, `/lab/oscillator`, `/lab/sir-epidemic` (0 console errors).
- Fixed during QA: restored `@tailwindcss/turbopack` rule in `next.config.ts`, updated `sir-epidemic` `β` slider `min: 0.04, step: 0.01`, widened two 11-char showcase quotes to satisfy `min(12)`.
