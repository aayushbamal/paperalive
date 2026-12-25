# UI_DESIGN — PaperAlive Visual System & Anti-Clutter Rules

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26  
**Direction (Proposed — User Can Switch to Dark Mode):** Clean, calm **paper-editorial scientific lab** (modern, crisp, generous whitespace; subtle Y2K blueprint restraint via crisp monospaced numeric readouts — zero neon clutter).

## 1. Visual Tokens
- **Canvas background:** `#FAF9F6` (warm paper off-white — calm against PDF pages)
- **Surface / Panel:** `#FFFFFF` with `1px solid #E4E4E7` hairline borders (no heavy drop shadows)
- **Primary Ink:** `#18181B` (charcoal) · **Muted Ink:** `#52525B` (`>= 4.5:1` contrast)
- **Primary Accent:** `#0F766E` (deep teal — buttons, active sliders, focus rings, interactive nodes)
- **Citation Highlight:** `#FDE68A` / `rgba(251, 191, 36, 0.35)` with `#D97706` left/border accent (solely for PDF ↔ control linking!)
- **Warning / Diverged State:** `#DC2626` (subtle pill, never jarring full-screen red)
- **Typography:** `Inter` or `Geist` (UI prose & labels) + `JetBrains Mono` (live numeric values, page numbers, concise equations only)
- **Radius:** `12px` cards, `8px` controls, `999px` scenario pills

## 2. Anti-Clutter Layout Rules

### Landing Page (`/`)
Strictly **3 vertical zones** inside `max-w-6xl mx-auto px-6`:
1. **Header (56px):** Wordmark `PaperAlive` · subtle `"How it works"` popover link.
2. **Hero + Dropzone:** Crisp 1-line headline + short 1-sentence subtitle + clean single dropzone (inline arXiv ID input tucked cleanly below + single-line free-tier privacy notice).
3. **Showcase Grid (2×2 on desktop):** 4 generous cards with minimal SVG preview thumbnail, domain pill (e.g., `ML`, `Physics`), title, and 1-line prompt (*"See how attention weights shift"*). No badge soup or feature walls.

### Split-Screen Lab (`/lab/[id]` & `/lab/local`)
Strict **viewport budget** (`100dvh`, no awkward double-page scroll chaos):
- **Slim Top Bar (48px):** `← Gallery` · Paper Title · `Explain Change` voice button (shows status subtly) · `Upload PDF`.
- **Left Pane (~45% width):** Real PDF page (`pdfjs-dist`), crisp margin, translucent amber highlight overlays only for active/clicked anchors, **1 minimal floating bottom pill** (`< Page 1 / 8 >` · `- 100% +`).
- **Right Pane (~55% width):**
  - **Primary Visual Canvas** (`55–60%` of pane height, generous padding, zero boxed clutter inside).
  - **Scenario Strip:** 2–4 concise pill buttons (*"Balanced"*, *"Too Fast"*, *"High Temp"*).
  - **Tabbed Drawer:** `Controls` (2–4 sliders max with live mono values + tiny `"Show in PDF"` pin icon) | `Key Ideas` (equation + takeaways + citation jump links). *Never stack all sections open at once.*
- **Narration Caption Strip:** Hidden until user presses `Explain Change` or enables `Auto-Narrate`; slides cleanly at bottom of right pane with `"Powered by ElevenLabs"` attribution when ElevenLabs audio plays.
- **Responsive (`< 1024px`):** Clean two-tab switch (`Paper | Simulation`) keeping the exact same spacing and zero cramped side-by-side panes.

## 3. Interaction & Motion Principles
- **5-second rule:** First visual change happens on the very first slider drag or scenario click.
- **No modal traps:** Zero onboarding popups, zero login walls, zero autoplay audio on page load.
- **Accessible by default:** Every slider has `<label>`, `aria-valuemin/max/value`, keyboard stepping, and focus rings; audio always mirrors to visible caption text.
- **Graceful states:** Skeleton preview while PDF parses; friendly inline banner if no LLM key is set; explicit `"Experimental Custom Sim"` pill whenever the fallback iframe runs.
