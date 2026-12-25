# TECHNICAL_RESEARCH — PaperAlive

**Last Updated:** 2026-12-26  
**Method:** Live web searches + local environment inspection (no unverified assumptions).

## 1. Hackathon Context (Verified)
Source: `https://spaces.geekroom.co.in/hackathons/hackvista-1-0#how-to-join` (inspected 2026-12-26)
- **Event:** HackVista 1.0 (Geekroom SRMIST Delhi-NCR, Modinagar, UP), free in-person 24-hour Y2K retro-futuristic hackathon (*"Where Retro Meets Next-Gen"*).
- **Deadline discrepancy flagged:** Schedule lists registration closing `09 Jan 2027, 10:00 AM IST`, while sidebar/How-to-Join list `17 Jan 2027, 10:00 AM IST` (event window ends `23 Jan 2027`).
- **Eligibility:** Students graduating 2027–2031, teams of 2–4.
- **Overview domains:** AI, Web3, Sustainability, Open Innovation.
- **Sponsor Tracks:** SSOJet (blank desc), Mailazy (blank desc), ElevenLabs (*"Best use of ElevenLabs in a project"*). Tech Partner: n8n (not listed as a track card).
- **Project strategy:** Max 1 sponsor (**ElevenLabs**) because it genuinely elevates interactive learning without forcing bloat or hurting 24h polish.

## 2. Competitive Landscape (Verified 2026-12-26)
- **Claude Artifacts / Google AI Studio / ChatGPT:** Can emit one-shot HTML/JS widgets when prompted manually with a PDF — **weakness:** ungrounded, unpredictable runtime failures, no live PDF line-to-control highlighting.
- **NotebookLM:** Strong source-grounded synthesis & passive Audio Overviews — **weakness:** zero playable simulations.
- **AlphaXiv / SciSpace / ResearchViz:** Discussion, summaries, static graphical abstracts — **weakness:** passive reading.
- **Paper2Web / Paper2Agent:** Academic research pipelines turning PDFs into project pages or analytical agents — **weakness:** heavy pipeline, not instant split-screen student/judge lab.
- **Distill.pub / Observable / Flourish:** Best-in-class interactive explainers — **weakness:** manually authored over days/weeks.

## 3. Free-Tier LLM & Voice APIs (Verified 2026-12-26)
| Provider | Endpoint / SDK | Free Tier Notes | Trade-offs / Caveats |
| --- | --- | --- | --- |
| **Google Gemini API (AI Studio)** | `@google/genai` (`gemini-2.5-flash` / Flash-Lite) | Free tier, no card; native `responseMimeType` + `responseSchema` JSON output; large context | Free-tier prompts may be reviewed/used to improve Google products; quotas enforced per Cloud project |
| **Groq Cloud** | `https://api.groq.com/openai/v1/chat/completions` | Free tier, no card; fast open-weight models (e.g., GPT-OSS 120B/20B, selected Qwen) | ~10 RPM / ~100 RPD per model on free plans; Meta Llama free tier shifted |
| **OpenRouter** | `https://openrouter.ai/api/v1/chat/completions` | Free `:free` models / `openrouter/free` auto-router; ~20 RPM / 50 RPD free (1,000 RPD after one-time $10 credit) | Rotating free model lineup; failed requests count against daily cap |
| **ElevenLabs** | `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}` (`eleven_flash_v2_5`) | **10,000 credits/mo** free (~10 min standard, up to ~20 min Flash), ~75–100 ms median latency | Non-commercial only; requires attribution (`elevenlabs.io` / `11.ai`) when published; no voice cloning |

*(Model IDs on Groq/OpenRouter fluctuate — store default model IDs in env-configurable constants and verify live once API keys exist!)*

## 4. Key Technical Gotchas Discovered
1. **`mathjs` Security Advisories (CVE-2026-40897 / CVE-2026-41139):**
   - `mathjs` is **not** a complete security sandbox by default.
   - **Mandatory mitigation:** pin `mathjs >= 15.2.0`, create a dedicated restricted instance overriding `import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative`, enforce a strict AST node allowlist, and isolate server-side validation from arbitrary property setters.
2. **`pdfjs-dist` in Next.js App Router (15/16):**
   - Must run strictly inside `"use client"` components loaded with `dynamic(..., { ssr: false })`.
   - Copy `pdf.worker.min.mjs` from `pdfjs-dist/build/` into `public/` to avoid CDN failures and version mismatch offline.
   - Import `pdfjs-dist/web/pdf_viewer.css` so `.textLayer` spans align precisely over the Canvas bitmap.
3. **Next.js 16 + React 19:**
   - `create-next-app@latest` defaults to Turbopack + App Router + TypeScript + Tailwind. Double-check `pdfjs-dist` compatibility under Turbopack during foundation spike (fallback: webpack flag if needed).
