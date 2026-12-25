# ARCHITECTURE — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Selected Strategy:** Approach C (Deterministic Primitives Core + Guarded Experimental Custom Sim Fallback)

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser (Next.js Client Components)"]
        UI["Split-Screen Lab UI & Showcase Gallery"]
        PDF["PDF Engine (pdfjs-dist + Worker + Text-Span Highlighter)"]
        SIM["Primitive Engine (6 Reusable Visual Renderers)"]
        MATH["Hardened Math Evaluator (mathjs >= 15.2.0)"]
        SBX["Guarded Custom Sim (<iframe sandbox='allow-scripts'>)"]
        IDB["IndexedDB Local Cache (PDF hash -> Spec)"]
        TTS["Audio Player (MP3 + Web Speech Fallback)"]
    end

    subgraph Server["Next.js App Router API Routes (Server-Only Secrets)"]
        A1["POST /api/analyze"]
        A2["POST /api/custom-sim"]
        A3["POST /api/narrate"]
        A4["GET /api/fetch-arxiv (SSRF-guarded)"]
        A5["GET /api/health"]
        CACHE["Local Dev/Demo File Cache (.cache/)"]
    end

    subgraph External["External Free-Tier APIs (Optional / Server-Only)"]
        GEM["Google Gemini API (gemini-2.5-flash)"]
        GROQ["Groq API (OpenAI-compatible)"]
        OR["OpenRouter (:free models)"]
        EL["ElevenLabs API (eleven_flash_v2_5)"]
        AX["arxiv.org (Public PDF Fetch)"]
    end

    UI --> PDF
    UI --> SIM
    UI --> SBX
    UI --> IDB
    UI --> TTS
    SIM --> MATH
    PDF <-->|"anchorId sync"| SIM

    UI --> A1
    UI --> A2
    UI --> A3
    UI --> A4
    A1 --> CACHE
    A1 --> GEM
    A1 --> GROQ
    A1 --> OR
    A2 --> GEM
    A2 --> GROQ
    A3 --> CACHE
    A3 --> EL
    A4 --> AX
```

## 2. Core Component Responsibilities

| Component | Location (Planned) | Responsibility |
| --- | --- | --- |
| **Shared Schemas** | `src/lib/schemas/` | Zod contracts for `SimulationSpec`, `SourceAnchor`, primitive payloads, API requests/responses. Single source of truth. |
| **Showcase Registry** | `src/data/showcase/` | 4 curated PDFs (in `public/showcase/`) + pre-validated `SimulationSpec` JSONs + optional pre-generated audio clips for 100% offline demos. |
| **PDF Ingestion & Viewer** | `src/components/pdf/` & `src/lib/pdf/` | `pdfjs-dist` Web Worker canvas + text layer rendering, client-side text extraction, SHA-256 hashing, normalized fuzzy quote-to-bbox resolver, bidirectional highlight overlays. |
| **Hardened Math Evaluator** | `src/lib/math/safe-eval.ts` | Isolated `mathjs >= 15.2.0` instance with disabled dangerous functions, AST node allowlist, expression length limit, finite-number clamping. |
| **6 Simulation Primitives** | `src/components/sim/primitives/` | Polished Distill.pub-style interactive renderers (`curve_lab`, `matrix_heatmap`, `graph_stepper`, `optimization_surface`, `particle_canvas`, `stock_flow_sim`). |
| **Custom Sim Sandbox** | `src/components/sim/CustomSimSandbox.tsx` | Sandboxed `<iframe sandbox="allow-scripts">` with strict CSP meta header, message-validated `postMessage` bridge, timeout/error catcher, and summary fallback. |
| **AI Provider Router** | `src/lib/ai/` | Server-only adapter chain: Gemini -> Groq -> OpenRouter, strict JSON extraction, 1-shot Zod repair retry, bounded prompt budget & section prioritization. |
| **Reactive Narration Service** | `src/lib/voice/` & `src/components/voice/` | Concise state-diff narration prompt composer (deterministic template first — zero extra LLM call needed for every slider tick!), ElevenLabs `eleven_flash_v2_5` + SHA-256 MP3 cache + Web Speech fallback. |

## 3. Critical Architectural Decisions

### A. Deterministic State-Diff Narration (`captionText` vs `spokenText`)
Slider drags fire rapidly. Instead of calling an LLM *and* ElevenLabs on every tick:
1. Each `SimulationSpec` ships compact **regime-conditional `narrationRules`** containing:
   - `captionTemplate`: interpolates exact live numbers (e.g., `"At learning rate {{lr}}, each step overshoots the valley (loss {{loss}})."`) — instant on screen, **0 LLM tokens, 0 TTS credits**.
   - `spokenText`: concise regime-level phrase (no rapid continuous numbers!) so ElevenLabs MP3 cache hits approach ~95%+ and pre-generated clips live cleanly in `public/showcase/audio/`!
2. Pressing **"Explain Change"** (or debounced Auto-Narrate on regime switch) checks `public/showcase/audio/` -> `.cache/audio/` -> ElevenLabs `eleven_flash_v2_5` (when allowed & configured) -> Web Speech API / caption fallback.

### A2. Engine Catalog vs. Safe Scalar `mathjs`
- `curve_lab` and `optimization_surface` execute safe scalar `mathjs >= 15.2.0` expressions.
- `matrix_heatmap`, `graph_stepper`, `particle_canvas`, and `stock_flow_sim` select from a **fixed catalog of built-in TypeScript engines** (e.g., `attention_softmax`, `conv2d`, `cosine_similarity`, `dijkstra`, `bfs`, `pagerank`, `markov`, `damped_oscillator`, `projectile`, `diffusion_1d`, `supply_demand`, `sir_epidemic`, `queue_mm1`, `compound_growth`) configured strictly via typed JSON parameters. Papers outside the catalog route cleanly to the guarded Experimental Custom Sim fallback.

### A3. Venue Wi-Fi & Public Demo Guardrails
- Enforce **both** per-IP sliding-window limits **and** a **global daily request cap** (env-configurable, e.g., `DAILY_ANALYZE_CAP=40`, `DAILY_NARRATE_CAP=60`) so shared venue NAT Wi-Fi doesn't unfairly lock out one visitor while capping total free-tier spend.
- Optional `PUBLIC_DEMO_MODE=true` disables unauthenticated live LLM/TTS proxy calls unless a matching `DEMO_ACCESS_PIN` header is supplied (keeping showcases 100% live and free).

### B. Client-Side PDF Extraction Before Server Call
Extracting text in the browser (`pdfjs-dist`) means:
- Server never parses untrusted binary PDFs on Node (eliminates native PDF parser memory/exploit surface and serverless timeouts).
- Exact text-layer order matches the viewer's bounding-box matcher.
- Server only receives bounded, sanitized UTF-8 page text (`<= 80k` chars prioritized around abstract/method/equations/models).

### C. Shared Citation Anchor Contract
```ts
interface SourceAnchor {
  id: string;
  page: number;           // 1-indexed
  quote: string;          // verbatim 20-160 char snippet from extracted page text
  shortLabel: string;     // human label shown on hover/badge
}
```
Every parameter, scenario preset, and takeaway references `anchorIds: string[]`, keeping highlight behavior identical across all 6 primitives.

### D. Sandbox Boundaries
1. **Math Evaluation:** `mathjs >= 15.2.0` restricted instance + explicit AST node allowlist + execution budget guards; zero `eval()`.
2. **Custom Sim iframe:** `sandbox="allow-scripts"` WITHOUT `allow-same-origin`, opaque origin, CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:;`, structured `postMessage` allowlist.
3. **arXiv Fetch Proxy:** HTTPS-only strict host allowlist (`arxiv.org`, `export.arxiv.org`), manual redirect check, `15 MB` streaming byte cap, `15 s` timeout.

## 4. Scalability & Future Expansion
- **v1 (Hackathon MVP):** Stateless Next.js app + IndexedDB + local `.cache/` (deployable cleanly on a single Node server or Vercel).
- **v2 (Post-Hackathon):** Add Supabase/Postgres + Blob storage (schema planned in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)) for persistent shareable paper links, community showcase library, and Redis/Upstash rate limiting.
