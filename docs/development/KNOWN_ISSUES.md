# KNOWN_ISSUES — PaperAlive

**Last Updated:** 2026-12-26

1. **No API keys configured yet (expected for $0 local demo):**
   - All 4 real-arXiv showcase labs run fully out of the box (simulation + live arXiv PDF + highlight overlays + browser Web Speech/caption narration).
   - Arbitrary PDF uploads require `GEMINI_API_KEY` (or `GROQ_API_KEY` / `OPENROUTER_API_KEY`) in `.env.local`.
   - ElevenLabs `eleven_flash_v2_5` neural audio requires `ELEVENLABS_API_KEY` in `.env.local`; otherwise `/api/narrate` returns `503` and the UI seamlessly falls back to browser Web Speech + live caption.
2. **`arXiv:1609.04747` p.2 anchor displays approx-page fallback pill:**
   - The quote `"The size of the steps we take to reach a (local) minimum"` currently triggers the graceful `"Page 2 (approximate reference — Learning rate intuition)"` banner (may sit on p.1 or wrap differently in Sebastian Ruder's PDF). Easily sharpened in a future polish pass.
3. **Vitest ESM config notice:**
   - `vitest.config.ts` prints a harmless future-Vite CJS/ESM notice; renaming to `vitest.config.mts` removes it later.
4. **Live PDF upload end-to-end not exercised with a real LLM key yet:**
   - The `/api/analyze`, `/api/custom-sim`, and `/api/narrate` pipelines pass all 22 mocked integration tests (`tests/api-routes.test.ts`), while live network calls await user keys in `.env.local`.
5. **In-memory rate limiting:**
   - Resets on server restart; suitable for local/single-instance MVP (Redis/Upstash planned for v2 if publicly scaled).
