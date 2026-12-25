# USER_FLOWS — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## 1. Flow A — 5-Second Judge / First-Time Visitor (Showcase Demo)

```mermaid
flowchart LR
    A["Land on PaperAlive"] --> B["Click Showcase Paper Card"]
    B --> C["Split-Screen Lab Opens (<2s, Offline)"]
    C --> D["Drag Slider or Click Preset Scenario"]
    D --> E["Live Simulation Animates + Metrics Update"]
    E --> F["Exact Equation/Quote Highlights in PDF"]
    E --> G{"Click 'Explain Change' or Auto-Narrate"}
    G -->|ElevenLabs key/cache| H["Play Reactive MP3 + Caption"]
    G -->|No key / Offline| I["Web Speech / Live Caption"]
```

**Step-by-step:**
1. Landing screen presents a crisp one-line pitch, an upload dropzone (with free-tier privacy note), and **4 visual Showcase Paper cards** (CS/ML + STEM/Econ).
2. Clicking a card opens `/lab/[id]` immediately with zero login, zero API wait.
3. Left pane renders the real PDF page; right pane renders the animated simulation primitive, 2–4 plain-English scenario chips (*"Balanced"*, *"Unstable / Blow Up"*, etc.), 2–5 sliders, and a concise takeaway bar.
4. Touching any control updates the animation immediately **and** highlights the linked source passage in the PDF.
5. Clicking a highlighted PDF passage pulses the matching slider/explanation on the right.
6. Clicking **"Explain Change"** plays a short 1–2 sentence reactive explanation of *why* the simulation behaves differently at the new value.

## 2. Flow B — Live PDF Upload (or Public arXiv Link)

```mermaid
flowchart TD
    A["Drop PDF or Paste arXiv URL"] --> B["Validate MIME, %PDF header, <=15MB, text layer"]
    B -->|Image-only / Invalid| C["Clear Error + Retry / Try Showcase"]
    B -->|Valid Text PDF| D["Compute SHA-256 Hash"]
    D -->|Cache Hit (IndexedDB/Server)| E["Open Lab Immediately"]
    D -->|Cache Miss| F["Extract Bounded Core Sections"]
    F --> G["POST /api/analyze (Gemini -> Groq -> OpenRouter)"]
    G -->|429 / Timeout / Missing Keys| H["Friendly Fallback Message + Showcase Option"]
    G -->|Valid SimulationSpec (fitsPrimitives=true)| I["Save to Cache & Open Primitive Lab"]
    G -->|fitsPrimitives=false| J["Offer 'Try Experimental Custom Sim'"]
    J --> K["POST /api/custom-sim -> Sandboxed iframe"]
    K -->|Runtime error / blocked| L["Graceful Fallback: Key Equations & Summary Cards"]
```

## 3. Flow C — Bidirectional Highlight Inspection
1. User hovers/drags slider **`learningRate`** on *Gradient Descent*.
2. Right panel emits `onAnchorFocus(anchorId)`.
3. Left PDF pane scrolls smoothly to `anchor.page`, matches normalized `anchor.quote` against `pdfjs-dist` text spans, and renders a glowing amber/cyan highlight rectangle.
4. If the user scrolls the PDF and clicks an existing highlight rectangle, the PDF pane emits `onHighlightClick(anchorId)` and the right panel focuses & briefly pulses the corresponding slider or key insight.
5. If fuzzy quote matching drops below threshold, the PDF pane scrolls to `anchor.page` and displays a small `"Page X (approximate reference)"` pill instead of highlighting unrelated text.

## 4. Flow D — Error & Quota Recovery
- **No API keys set:** Showcase papers work 100%; uploading a new PDF shows an inline notice: *"To analyze new PDFs for free, add `GEMINI_API_KEY` (Google AI Studio) in `.env.local`."*
- **ElevenLabs rate-limited / unset:** Audio button stays usable using browser Web Speech (user-togglable) and always shows the live text caption — never breaks the interaction.
- **Simulation numerical blowup (e.g., `LR = 5.0`):** Treated as a *feature*, not a crash! Clamps/draws divergence state clearly (*"Diverged! Step size overshot the valley"*) without emitting `NaN` canvas crashes.
