# DATABASE_SCHEMA — PaperAlive

**Version:** 0.1.0-draft  
**Last Updated:** 2026-12-26

## 1. v1 Storage Decision: Intentional Zero-Database Architecture
PaperAlive v1 requires **zero user accounts, zero logins, and zero external database hosting**. This eliminates judge friction, keeps operating cost at **$0**, and ensures 100% offline showcase reliability.

Instead, v1 uses two lightweight cache stores keyed by content hashes:

### Store A — Browser IndexedDB (`paperalive-local-v1`)
| Object Store | Key | Value Structure | TTL / Limit |
| --- | --- | --- | --- |
| `analyses` | `pdfHash` (`SHA-256` hex of normalized text + schemaVersion) | `{ pdfHash, title, pageCount, createdAt, spec: SimulationSpec, customSimHtml?: string, sourceKind: 'upload' \| 'arxiv' }` | FIFO cap: 20 recent PDFs |
| `pdfBlobs` | `pdfHash` | `{ pdfHash, filename, bytes: ArrayBuffer, savedAt }` | Optional local re-open; FIFO cap: 5 PDFs (`<= 15 MB` each) |
| `preferences` | `'ui'` | `{ autoNarrate: boolean, voiceMode: 'elevenlabs' \| 'webspeech' \| 'off', lastShowcaseId?: string }` | Persistent |

### Store B — Optional Local Server Cache (`.cache/`, gitignored)
- `.cache/specs/<pdfHash>.json`: cached `SimulationSpec` output from free-tier LLM calls during dev/demo.
- `.cache/audio/<audioHash>.mp3`: cached ElevenLabs audio where `audioHash = SHA-256(voiceId + ":" + modelId + ":" + normalizedText)`.
- **Note:** On ephemeral serverless hosts (e.g., Vercel), `.cache/` is treated as best-effort tmp storage; bundled showcase assets live permanently in `public/showcase/`.

## 2. Canonical JSON Shape (`SimulationSpec` Summary)
Full field rules enforced via Zod (`src/lib/schemas/simulation.ts`):
- `schemaVersion`: `"1.0"`
- `meta`: `{ title, domain: 'cs_ml' | 'stem' | 'econ_finance' | 'other', summary, difficulty, sourceTitle }`
- `fitsPrimitives`: `boolean`
- `primitive`: `'curve_lab' | 'matrix_heatmap' | 'graph_stepper' | 'optimization_surface' | 'particle_canvas' | 'stock_flow_sim'`
- `anchors`: `SourceAnchor[]` (`id`, `page`, `quote`, `shortLabel`)
- `parameters`: `ParameterDef[]` (`id`, `label`, `unit?`, `min`, `max`, `step`, `defaultValue`, `anchorIds`, `plainHelp`)
- `scenarios`: `ScenarioPreset[]` (`id`, `label`, `badge?`, `description`, `values`, `anchorIds`)
- `model`: discriminated union specific to the selected `primitive` (safe `mathjs` expressions, nodes/edges, matrix labels, initial conditions, bounds)
- `narrationRules`: `NarrationRule[]` (`when` safe boolean expression, `template` with `{{param}}` interpolation, `anchorIds`)
- `takeaways`: `Array<{ text: string; anchorIds: string[] }>`
- `fallbackReason?`: `string` (when `fitsPrimitives === false`)

## 3. Future v2 Migration Schema (PostgreSQL / Supabase — Deferred)
Only provisioned if PaperAlive adds persistent shareable links or user accounts after v1:
- `papers(id uuid pk, sha256 text unique, title text, domain text, page_count int, arxiv_id text null, blob_path text null, created_at timestamptz)`
- `simulations(id uuid pk, paper_id uuid fk, schema_version text, provider text, spec_json jsonb, is_public bool, created_at timestamptz)`
- `audio_clips(audio_hash text pk, voice_id text, model_id text, blob_path text, char_count int, created_at timestamptz)`
- `usage_events(id bigserial pk, event_type text, cache_hit bool, duration_ms int, created_at timestamptz)` (no raw PDF text or PII stored).
