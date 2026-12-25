# TESTING_STRATEGY — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## 1. Testing Pyramid & Tooling
| Layer | Tool | Target Scope |
| --- | --- | --- |
| **Unit Tests** | Vitest | `safe-eval` math hardening, AST allowlist, quote-to-span matcher, Zod schemas, state-diff narration templates, SHA-256 cache path guards, arXiv ID regex & SSRF host allowlist |
| **Integration / API Tests** | Vitest (mocked `fetch`) | `/api/health`, `/api/analyze` (cache hit, Gemini -> Groq -> OpenRouter failover, schema repair retry, `429`/`503`), `/api/narrate` (`<= 280` char cap, cache hit, missing key), `/api/fetch-arxiv` (redirect block, `%PDF-` check, size cap), `/api/custom-sim` (CSP injection, `64 KB` cap) |
| **Showcase Fixture Verification** | Vitest + Browser | Every bundled showcase `SimulationSpec` passes Zod validation, every expression evaluates cleanly across min/default/max bounds (no `NaN` crashes), and `>= 90%` of `SourceAnchor` quotes match actual extracted showcase PDF text |
| **End-to-End / Visual QA** | Playwright or built-in browser / Chrome DevTools MCP | Load `/` -> open each of 4 showcase labs -> drag sliders -> verify visual change + PDF highlight overlay renders -> test scenario buttons -> test narration fallback -> test invalid/empty PDF upload -> verify zero console errors & responsive layout |
| **Security Tests** | Vitest + Browser | `mathjs` CVE-class payloads (`import`, `evaluate`, `constructor.prototype`, giant ranges), `../` path traversal hashes, XSS strings in spec labels/quotes, iframe `postMessage` spoofing & `fetch()` blocked by CSP, secret grep scan across built client bundle |

## 2. Acceptance Rules
- Write tests alongside (or before) core logic (`superpowers:test-driven-development`).
- Never claim a test passed without running it and capturing real output (`superpowers:verification-before-completion`).
- When external API keys are absent, tests run deterministically with mocked HTTP responses; live smoke tests run only once keys exist in `.env.local`.
