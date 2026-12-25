# THREAT_MODEL — PaperAlive (STRIDE)

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## Assets
1. Free-tier API keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`) and monthly quotas.
2. User's browser session / local origin integrity.
3. App availability during live hackathon judging.
4. Server host network/filesystem integrity.

## Trust Boundaries
- `Browser <-> Server API Routes`: untrusted client requests.
- `PDF Bytes -> Browser pdfjs -> Server LLM Prompt`: untrusted third-party document content.
- `LLM Output -> Zod / mathjs / React / Sandboxed iframe`: untrusted generated data & fallback code.
- `Server -> External APIs (Gemini/Groq/OpenRouter/ElevenLabs/arXiv)`: outbound egress.

## STRIDE Analysis

| ID | Threat | Category | Severity | Mitigation | Verification |
| --- | --- | --- | --- | --- | --- |
| **T-01** | Malicious expression from LLM or tampered spec escapes `mathjs` parser (CVE-2026-40897 / 41139) | Elevation / Tampering | **High** | Pin `mathjs >= 15.2.0`, disable dangerous functions, strict AST allowlist blocking `AccessorNode` / `AssignmentNode` / `RangeNode`, max depth/length | Unit tests attempting prototype access, `import()`, `evaluate()`, huge range |
| **T-02** | Malicious JS inside Experimental Custom Sim iframe steals origin data, hits API routes, or navigates parent | Tampering / Info Disclosure | **High** | `<iframe sandbox="allow-scripts">` (opaque origin, no `allow-same-origin`), strict CSP `connect-src 'none'`, validated `postMessage` | Playwright / manual sandbox escape check |
| **T-03** | Prompt injection embedded in uploaded PDF manipulates spec output or attempts XSS via strings | Spoofing / Tampering | **Medium** | Delimited prompt framing, strict Zod schema, AST allowlist, React auto-escaping (zero `dangerouslySetInnerHTML`) | Unit test with `<script>` & injection payload strings |
| **T-04** | SSRF via `/api/fetch-arxiv` probing internal hosts/cloud metadata | Info Disclosure / SSRF | **High** | Regex-validated arXiv ID only (never user URL), server-constructed HTTPS URL, manual redirect host allowlist, `15 MB` cap | Unit tests with `http://127.0.0.1`, `evil.com`, redirect loops |
| **T-05** | Quota exhaustion / wallet-free DoS against ElevenLabs (10k credits/mo) or Gemini/Groq | Denial of Service | **Medium** | Per-IP rate limits, `<= 280` char narration cap, SHA-256 caching, deterministic client-side captions, offline showcase bundles | Integration tests verifying `429` & `400` bounds |
| **T-06** | Path traversal on local `.cache/` reads/writes via crafted `pdfHash` | Tampering / Info Disclosure | **High** | Strict Zod regex `/^[a-f0-9]{64}$/` on `pdfHash` and server-derived `audioHash` only; `path.basename` guard | Unit tests with `../` & non-hex strings |
| **T-07** | Secret leakage into browser bundle, git history, or server logs | Info Disclosure | **High** | Server-only env access (no `NEXT_PUBLIC_`), `.gitignore`, safe `/api/health` booleans, redacted structured logs | Build inspection / grep check for key names |
| **T-08** | Accidental upload of confidential PDFs to free-tier Gemini | Privacy / Info Disclosure | **Medium** | Explicit pre-upload privacy banner explaining free-tier terms; recommend public papers only | UI verification check |
| **T-09** | Algorithmic DoS in `mathjs` (e.g., `10^(10^10)` or giant graph loops) freezing UI tab | Denial of Service | **Medium** | AST depth/length cap, bounded step counts (`<= 2,000` ticks), finite-number guards, plot resolution cap | Unit tests on extreme parameter inputs |

## Residual Risks (Accepted for v1)
- In-memory rate limiting resets on server restart / isn't globally shared across multi-instance serverless workers (acceptable for single-user/hackathon MVP; move to Upstash Redis in v2).
- Free-tier external API outages/quotas remain outside our control (mitigated by multi-provider failover + 4 offline showcase bundles).
