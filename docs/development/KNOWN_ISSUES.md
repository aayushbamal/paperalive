# KNOWN_ISSUES — PaperAlive

**Last Updated:** 2026-12-26

1. **Free-tier upstream availability varies across providers:**
   - `GEMINI_API_KEY`, `NVIDIA_API_KEY`, and `OPENROUTER_API_KEY` are configured locally (9 lanes total: 4 primary + 5 opportunistic, `concurrency: 3`).
   - `nvidia/nemotron-3-ultra-550b-a55b` returns `404 Function ... Not found` upstream on **both** NVIDIA NIM and OpenRouter (globally unlinked right now).
   - `z-ai/glm-5.3:free` and `prime-intellect/intellect-4:free` currently return `429` intermittently on OpenRouter; `z-ai/glm-5.3-flash` and `recursive/flint-v1.1:free` stall on free-tier queues. They stay registered as cooldown-guarded opportunistic lanes so they cost zero latency while congested and auto-rejoin when healthy.
   - During a single cold burst, an NVIDIA lane hitting a 45 s timeout twice in one request can hit the `90 s` total budget (`502` on that chapter) before cooling down for 3 min; subsequent chapters skip the cooled lane automatically and complete in ~11–16 s on Gemini. Consider lowering `PRIMARY_TIMEOUT_MS` to ~30 s or reordering Gemini ahead of NVIDIA if free-tier congestion persists.
   - `ELEVENLABS_API_KEY` is currently unset; `/api/narrate` falls back cleanly to browser Web Speech + live caption.
2. **Inline math in prose & symbol badges (`attention.ts`):**
   - Display equations use KaTeX (`19` formulas, `0` errors), while a few inline fragments (`∑_{i=1}^{d_k} q_i k_i`, `ℝ^{n × d_k}`) still render as plain/monospace text.
3. ~~**`arXiv:1609.04747` p.2 anchor displays approx-page fallback pill**~~ — **Resolved in `v0.5.1`:** Corrected `gd-lr` anchor from `page: 2` to `page: 1` (verbatim match in Ruder 2016 PDF).
4. **Vitest ESM config notice:**
   - `vitest.config.ts` prints a harmless future-Vite CJS/ESM notice; renaming to `vitest.config.mts` removes it later.
5. **In-memory rate limiting & circuit-breaker cooldowns:**
   - Reset on server restart; suitable for local/single-instance MVP (Redis/Upstash planned for v2 if publicly scaled).
6. **Left chapter rail & right Margin Glossary breakpoint:**
   - Both rails appear cleanly at `xl` (`1440×900`); narrower desktop viewports (`1280×900`) hide the side rails to keep reading width spacious.
7. **Optional Upstash Redis & Vercel env setup:**
   - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are blank locally and unset on Vercel. Both distributed rate limiting (`src/lib/security/distributed-rate-limit.ts`) and cross-request edition JSON caching (`src/lib/cache/server-cache.ts`, `pa:spec:<sha256>`, 7-day TTL) are wired and automatically activate as soon as those two free env vars are added in Vercel Dashboard and redeployed; otherwise they fall back cleanly to in-memory / local disk.
   - Phase 4 (Stripe billing + moving off non-commercial NVIDIA prototyping keys before commercial launch) is intentionally deferred.
