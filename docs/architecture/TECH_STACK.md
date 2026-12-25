# TECH_STACK — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## 1. Selected Stack

| Layer | Choice | Why (vs. Alternatives) |
| --- | --- | --- |
| **Framework** | **Next.js 16 (App Router) + React 19** | Turbopack fast refresh, unified UI + secure server API routes for API keys, clean Vercel deploy option. |
| **Language** | **TypeScript (`strict: true`)** | Shared end-to-end types between Zod schemas, API routes, and all 6 simulation engines. |
| **Styling & Motion** | **Tailwind CSS + `lucide-react`** | Fast iteration, crisp scientific-lab / subtle Y2K blueprint polish without heavy UI library lock-in. |
| **Schema Validation** | **Zod** | Single source of truth for `SimulationSpec`, API request/response validation, and LLM repair loops. |
| **PDF Engine** | **`pdfjs-dist` (local worker copied to `public/`)** | Exact browser Canvas + `.textLayer` rendering and bounding-box highlight matching; zero external PDF CDN dependency at offline demos. |
| **Safe Math Engine** | **`mathjs >= 15.2.0` (restricted instance + AST allowlist)** | Patches CVE-2026-40897 & CVE-2026-41139; avoids raw `eval()` or fragile hand-rolled regex math parsers. |
| **Visual Rendering** | **HTML5 Canvas 2D + SVG (custom crisp components)** | Smooth 60fps particle/contour/attention rendering with exact Distill.pub-grade aesthetics (heavier 3D libs like Three.js skipped in v1 to stay fast and lean). |
| **Primary LLM** | **Google Gemini API (`@google/genai`, `gemini-2.5-flash`)** | Best free tier for large context + native structured JSON (`responseMimeType` + `responseSchema`); no credit card required. |
| **Fallback LLMs** | **Groq & OpenRouter (native `fetch`, OpenAI-compatible JSON mode)** | Zero extra SDK bloat; automatic failover on `429` or missing Gemini key. |
| **Voice Sponsor (max 1)** | **ElevenLabs REST API (`eleven_flash_v2_5`)** | Low latency (~75–100 ms median), stretches free 10k credits/month up to ~20 min; native `fetch` keeps bundle minimal. |
| **Browser Persistence** | **IndexedDB (tiny helper / `idb-keyval`)** | Stores uploaded PDF analysis results by SHA-256 hash locally — zero backend DB needed in v1. |
| **Unit & Integration Tests** | **Vitest** | Fast native TS/ESM runner for math sandbox, quote matcher, Zod schemas, provider fallback tests. |
| **E2E & Browser QA** | **Playwright (or Chrome DevTools MCP during dev)** | Verifies split-screen showcase loads, sliders update visuals, PDF highlights appear, and zero console errors occur. |

## 2. Notable Rejected Alternatives
- **Three.js / WebGL everywhere:** Adds bundle weight, slower load, and high bug risk in 24 hours; Canvas 2D + crisp SVG produces sharper scientific visuals for 2D contours, heatmaps, graphs, and physics.
- **`@langchain/*` / heavy agent frameworks:** Unnecessary abstraction overhead for a 2-endpoint structured extraction pipeline.
- **External Postgres / Auth in v1:** Violates zero-login friction for judges and adds setup time with no MVP user need.
- **`@elevenlabs/elevenlabs-js` SDK:** One direct `POST /v1/text-to-speech/{voice_id}` `fetch` call is simpler, smaller, and easier to cache/test than wrapping an extra SDK.
- **Python backend (FastAPI):** Would force running two runtimes when `node` isn't even installed yet; unified TypeScript stack keeps setup minimal and cohesive.
