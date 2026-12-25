# API_SPECIFICATION — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Transport:** Next.js App Router Route Handlers (JSON / MP3 / Binary PDF)

All external API keys remain strictly server-side (`process.env`). Responses use consistent JSON error envelope:
```json
{ "error": { "code": "RATE_LIMITED", "message": "Human-readable explanation", "retryAfterSec": 30 } }
```

---

## 1. `GET /api/health`
Reports runtime readiness **without exposing secrets or values**.
- **200 OK:**
```json
{
  "status": "ok",
  "providers": {
    "gemini": false,
    "groq": false,
    "openrouter": false,
    "elevenlabs": false
  },
  "showcaseCount": 4,
  "cacheWritable": true
}
```

## 2. `POST /api/analyze`
Converts bounded extracted PDF page text into a Zod-validated `SimulationSpec`.
- **Rate limit:** 10 req/min per client IP + global daily cap (`DAILY_ANALYZE_CAP`, default `40`). When `PUBLIC_DEMO_MODE=true`, requires `X-Demo-Pin` matching `DEMO_ACCESS_PIN`.
- **Request JSON:**
```json
{
  "pdfHash": "64-char sha256 hex",
  "title": "Optional filename/title",
  "pageCount": 12,
  "pages": [
    { "page": 1, "text": "..." }
  ],
  "preferredPrimitive": "optional hint"
}
```
- **Validation guards:**
  - `pages`: 1–40 entries, total serialized text `<= 80,000` chars (client prioritizes abstract, methodology, formulas, conclusion).
  - Rejects empty / whitespace-only text (`422 NO_EXTRACTABLE_TEXT`).
- **Behavior:**
  1. Check `.cache/specs/<pdfHash>.json` (returns `cacheHit: true` if present).
  2. Call providers in order: `gemini-2.5-flash` (`@google/genai` JSON schema mode) -> `groq` (OpenAI-compat JSON mode) -> `openrouter` (`:free` JSON mode).
  3. Validate response against Zod `SimulationSpec` + validate all `mathjs` expressions through the restricted AST checker + verify each `anchor.page` is within bounds.
  4. Retry once with validation error feedback on schema failure.
  5. Cache valid result to `.cache/specs/<pdfHash>.json`.
- **200 OK:**
```json
{ "spec": { "...SimulationSpec..." }, "provider": "gemini", "cacheHit": false }
```
- **Errors:** `400 INVALID_REQUEST`, `422 NO_EXTRACTABLE_TEXT`, `422 SCHEMA_INVALID`, `429 RATE_LIMITED`, `503 NO_PROVIDER_CONFIGURED`, `504 UPSTREAM_TIMEOUT`.

## 3. `POST /api/custom-sim` *(Approach C — Phase 2 Fallback)*
Generates a constrained, self-contained HTML5/Canvas visual module when `fitsPrimitives === false`.
- **Rate limit:** 5 req/min per client IP.
- **Request JSON:** `{ "pdfHash": "...", "title": "...", "summary": "...", "keyEquations": ["..."], "pages": [...] }`
- **Response `200 OK`:** `{ "html": "<self-contained HTML with CSP meta>", "provider": "gemini", "experimental": true, "cacheHit": false }`
- **Safety:** Server prepends strict CSP `<meta>` header (`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;`), strips external URLs/fetch references, and client mounts strictly in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`).

## 4. `POST /api/narrate`
Synthesizes short reactive speech using ElevenLabs `eleven_flash_v2_5`.
- **Rate limit:** 20 req/min per client IP + global daily cap (`DAILY_NARRATE_CAP`, default `60`). When `PUBLIC_DEMO_MODE=true`, requires `X-Demo-Pin` matching `DEMO_ACCESS_PIN`.
- **Request JSON:**
```json
{
  "text": "At high learning rate, steps overshoot the valley and bounce.",
  "voiceId": "optional allowlisted voice id",
  "showcaseKey": "optional key checking public/showcase/audio/<key>.mp3 first"
}
```
- **Validation:** `text` trimmed, `1..280` chars (prefer regime-bucketed `spokenText` from `narrationRules` so cache hits stay high and protect ElevenLabs 10k/month free quota); `voiceId` matched against small allowlist (defaults to configured pre-made voice).
- **Behavior:**
  1. If `showcaseKey` matches a bundled file in `public/showcase/audio/`, serve it immediately (`X-PaperAlive-Cache: BUNDLED`).
  2. Compute `audioHash = SHA-256(voiceId + ":eleven_flash_v2_5:" + text)`.
  3. Serve cached MP3 from `.cache/audio/<audioHash>.mp3` (`X-PaperAlive-Cache: HIT`).
  4. Otherwise call `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}` with `model_id: "eleven_flash_v2_5"`, save to cache, stream back.
- **200 OK:** `Content-Type: audio/mpeg` with `X-PaperAlive-Cache: HIT | MISS`, `X-PaperAlive-Provider: elevenlabs`.
- **Errors:** `400 INVALID_TEXT`, `429 RATE_LIMITED`, `503 ELEVENLABS_NOT_CONFIGURED` (triggers graceful Web Speech / caption fallback on client).

## 5. `GET /api/fetch-arxiv?id=1706.03762`
SSRF-safe proxy fetching a public arXiv PDF for browser `pdfjs-dist` parsing (avoids browser CORS blocks).
- **Validation:** `id` must match strict regex `^(\d{4}\.\d{4,5}(v\d+)?|[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?)$`. Server constructs `https://arxiv.org/pdf/{id}.pdf` itself (never accepts arbitrary URLs!).
- **Guards:** `redirect: 'manual'` checking allowlist (`arxiv.org`, `export.arxiv.org`), `15 s` AbortSignal timeout, streaming `15 MB` cap, `%PDF-` magic-byte check.
- **200 OK:** `Content-Type: application/pdf`.
- **Errors:** `400 INVALID_ARXIV_ID`, `404 PAPER_NOT_FOUND`, `413 PDF_TOO_LARGE`, `502 UPSTREAM_FAILED`.
