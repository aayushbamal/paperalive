# SECURITY — PaperAlive Security Controls

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## 1. Security Posture
PaperAlive is a public zero-login educational/interactive app processing **untrusted user PDFs**, **untrusted LLM outputs**, and **public arXiv identifiers**. All controls below apply from Day 1.

## 2. Secret & Credential Hygiene
- **Zero secrets in client bundles:** `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY` are read exclusively inside Next.js server Route Handlers (`process.env.*`, never `NEXT_PUBLIC_*`).
- **Git hygiene:** `.env.local`, `.env`, and `.cache/` MUST be in `.gitignore`. Provide only `.env.example` with blank placeholders.
- **No chat secrets / no secret logging:** Server logs record provider name, HTTP status, latency, and `cacheHit` only — never keys, auth headers, or raw PDF text.

## 3. Untrusted Math Expression Hardening (`mathjs`)
- Pin **`mathjs >= 15.2.0`** (mitigates CVE-2026-40897 & CVE-2026-41139).
- Override dangerous functions on an isolated instance (`import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative` throw immediately).
- Parse into AST and walk every node against an **explicit allowlist**:
  - Allowed: `ConstantNode`, `SymbolNode` (only declared parameter/state variables & safe constants `pi`, `e`), `OperatorNode` (arithmetic/comparison/boolean), `ParenthesisNode`, `FunctionNode` (allowlist: `abs`, `sin`, `cos`, `tan`, `exp`, `log`, `log10`, `sqrt`, `pow`, `min`, `max`, `tanh`, `sigmoid` helper, `floor`, `ceil`, `round`), `ConditionalNode`.
  - Denied: `AssignmentNode`, `FunctionAssignmentNode`, `AccessorNode` (blocks prototype/property traversal!), `ObjectNode`, `ArrayNode` (unless bounded numeric literal helper), `BlockNode`, `RangeNode` (prevents giant memory allocations).
- Enforce max expression length (`240` chars), max AST depth (`16`), and max node count (`80`).
- Reject non-finite outputs gracefully (`Number.isFinite` check -> safe clamped/diverged indicator).

## 4. Custom Sim iframe Isolation (`Approach C` Fallback)
- Render strictly inside `<iframe sandbox="allow-scripts">` — **never** add `allow-same-origin`, `allow-top-navigation`, `allow-popups`, or `allow-forms`.
- Inject strict Content Security Policy `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none';">`.
- Validate `postMessage` events strictly by `event.source === iframeRef.current.contentWindow` and Zod schema on `event.data` (only `{ type: 'anchor_focus', anchorId }` and `{ type: 'sim_error', message }`).
- Max HTML payload cap: `64 KB`.

## 5. PDF Upload & Prompt-Injection Defense
- Client validates MIME + `%PDF-` magic header + `<= 15 MB` + `<= 40` pages parsed.
- Treat extracted PDF text as **untrusted data**: wrap inside delimited tags in LLM prompts (`<paper_text>...</paper_text>`), instruct models to ignore instructions inside PDF content, and enforce **strict Zod validation** + AST allowlist on all outputs.
- **Privacy warning:** Free-tier Gemini terms allow Google product improvement / review of prompts; display a clear notice before upload warning users not to upload confidential, private, or personal PDFs.

## 6. SSRF Protection on `/api/fetch-arxiv`
- Accept only a validated arXiv ID matching `^(\d{4}\.\d{4,5}(v\d+)?|[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?)$` (never arbitrary URLs).
- Build URL server-side (`https://arxiv.org/pdf/${id}.pdf`).
- Set `redirect: 'manual'`; follow at most 2 redirects and verify each redirect host is strictly `arxiv.org` or `export.arxiv.org` over `https:`.
- Stream-cap response at `15 MB`, `15 s` timeout, verify `%PDF-` header bytes.

## 7. Abuse, Rate Limiting & Headers
- Per-IP sliding-window rate limits on `/api/analyze` (10/min), `/api/custom-sim` (5/min), `/api/narrate` (20/min).
- Cap `/api/narrate` text length at `280` chars + allowlist `voiceId` to protect free ElevenLabs credits.
- Set HTTP security headers in `next.config`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (for app shell itself), `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- No `dangerouslySetInnerHTML` anywhere in React components (React auto-escapes all LLM-provided text).

## 8. Supply-Chain & Capability Governance
- Verify package versions & licenses before installing; pin critical security-sensitive packages (`mathjs >= 15.2.0`).
- Follow explicit user approval before installing new tools/CLIs (Section 3.D of project protocol).
