import type {
  DepthMode,
  EditionSection,
  FlowchartBlock,
  InteractiveBlock,
  InteractiveEdition,
  TaxonomyNodeData,
} from "@/lib/schemas/edition";

export type ExportFormat = "pptx" | "html" | "md" | "print" | "json";

export interface SlideTextChunk {
  kind:
    | "cover"
    | "toc"
    | "section"
    | "prose"
    | "equation"
    | "scrubbable"
    | "walkthrough"
    | "diagram"
    | "flowchart"
    | "taxonomy"
    | "visual"
    | "table"
    | "predict"
    | "sim"
    | "glossary";
  title: string;
  subtitle?: string;
  kicker?: string;
  page?: number;
  paragraphs?: string[];
  quote?: string;
  sidenote?: string;
  latex?: string;
  summary?: string;
  columns?: string[];
  rows?: string[][];
  caption?: string;
  bullets?: Array<{ label: string; detail: string; badge?: string }>;
  footer?: string;
}

const DEPTH_LABELS: Record<DepthMode, string> = {
  intuition: "Intuition",
  standard: "Standard",
  deep: "Deep Math",
};

export function safeExportSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "paperalive-edition";
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeMdCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function splitParagraphsForSlides(raw: string, maxChars = 820): string[][] {
  const paras = raw
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paras.length === 0) return [];

  const groups: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const para of paras) {
    // Split an unusually long single paragraph strictly on sentence boundaries (never dropping words!)
    if (para.length > maxChars) {
      if (current.length > 0) {
        groups.push(current);
        current = [];
        currentLen = 0;
      }
      const sentences = para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [para];
      let slice = "";
      for (const s of sentences) {
        if (slice && slice.length + s.length > maxChars) {
          groups.push([slice.trim()]);
          slice = s;
        } else {
          slice += s;
        }
      }
      if (slice.trim()) groups.push([slice.trim()]);
      continue;
    }

    if (current.length > 0 && currentLen + para.length > maxChars) {
      groups.push(current);
      current = [para];
      currentLen = para.length;
    } else {
      current.push(para);
      currentLen += para.length + 2;
    }
  }

  if (current.length > 0) groups.push(current);
  return groups;
}

function flattenTaxonomy(
  node: TaxonomyNodeData,
  depth = 0,
): Array<{ label: string; detail: string; badge?: string }> {
  const indent = depth === 0 ? "" : `${"  ".repeat(depth)}↳ `;
  const parts = [node.summary];
  if (node.details) parts.push(node.details);
  if (node.examples?.length) parts.push(`Examples: ${node.examples.join(", ")}`);
  if (node.pros) parts.push(`Pros: ${node.pros}`);
  if (node.cons) parts.push(`Cons: ${node.cons}`);
  const rows: Array<{ label: string; detail: string; badge?: string }> = [
    {
      label: `${indent}${node.label}`,
      detail: parts.join(" · "),
      badge: node.tag,
    },
  ];
  for (const child of node.children ?? []) {
    rows.push(...flattenTaxonomy(child, depth + 1));
  }
  return rows;
}

function buildFlowchartBullets(block: FlowchartBlock) {
  const nodeMap = new Map(block.nodes.map((n) => [n.id, n.label]));
  const nodeBullets = block.nodes.map((n) => {
    const parts = [n.summary];
    if (n.details) parts.push(n.details);
    if (n.example) parts.push(`Example: ${n.example}`);
    if (n.caveat) parts.push(`Note: ${n.caveat}`);
    return {
      label: n.label,
      detail: parts.join(" · "),
      badge: n.kind.toUpperCase(),
    };
  });
  const edgeBullets = block.edges.map((e) => ({
    label: `${nodeMap.get(e.from) ?? e.from} → ${nodeMap.get(e.to) ?? e.to}`,
    detail: e.label ?? (e.dashed ? "Secondary / feedback link" : "Next step"),
    badge: e.dashed ? "FEEDBACK" : "FLOW",
  }));
  return { nodeBullets, edgeBullets };
}

/**
 * Pure lossless slide blueprint preserving EVERY word, equation, table row,
 * walkthrough step, taxonomy entry, flowchart node/edge, and glossary item.
 */
export function buildPptxSlidePlan(
  edition: InteractiveEdition,
  depth: DepthMode = "standard",
): SlideTextChunk[] {
  const slides: SlideTextChunk[] = [];
  const depthLabel = DEPTH_LABELS[depth];

  // 1) Cover
  slides.push({
    kind: "cover",
    kicker: `${edition.meta.domainLabel} · ${edition.meta.venueOrYear}`,
    title: edition.meta.title,
    subtitle: edition.meta.subtitle,
    paragraphs: [
      edition.meta.authors,
      edition.meta.abstractHook,
      edition.meta.keyContribution,
    ].filter((s): s is string => Boolean(s)),
    footer: `${edition.meta.pageCount} original pages · ${edition.sections.length} chapters · ${depthLabel} reading depth${edition.arxivId ? ` · arXiv:${edition.arxivId}` : ""}`,
  });

  // 2) Contents
  const tocChunks = chunkArray(edition.sections, 8);
  tocChunks.forEach((group, idx) => {
    slides.push({
      kind: "toc",
      kicker: tocChunks.length > 1 ? `CONTENTS (${idx + 1}/${tocChunks.length})` : "CONTENTS",
      title: "Edition Overview",
      bullets: group.map((sec) => ({
        label: `§ ${sec.number}  ${sec.title}`,
        detail: sec.summary,
        badge: `p.${sec.pageStart}${sec.pageEnd > sec.pageStart ? `–${sec.pageEnd}` : ""}`,
      })),
    });
  });

  // 3) Chapters with exact copy
  for (const sec of edition.sections) {
    slides.push({
      kind: "section",
      kicker: `§ ${sec.number}${sec.kicker ? ` · ${sec.kicker.toUpperCase()}` : ""}`,
      title: sec.title,
      subtitle: sec.summary,
      page: sec.pageStart,
      footer: `Source pages ${sec.pageStart}${sec.pageEnd > sec.pageStart ? `–${sec.pageEnd}` : ""} · ${sec.readMinutes} min read`,
    });

    for (const block of sec.blocks) {
      appendBlockSlides(slides, sec, block, depth);
    }
  }

  // 4) Glossary
  if (edition.glossary.length > 0) {
    const gChunks = chunkArray(edition.glossary, 6);
    gChunks.forEach((group, idx) => {
      slides.push({
        kind: "glossary",
        kicker: gChunks.length > 1 ? `GLOSSARY (${idx + 1}/${gChunks.length})` : "GLOSSARY",
        title: "Key Terms & Definitions",
        bullets: group.map((g) => ({
          label: g.term,
          detail: g.analogy ? `${g.shortDef} — Analogy: ${g.analogy}` : g.shortDef,
          badge: g.page ? `p.${g.page}` : undefined,
        })),
      });
    });
  }

  return slides;
}

function appendBlockSlides(
  slides: SlideTextChunk[],
  sec: EditionSection,
  block: InteractiveBlock,
  depth: DepthMode,
): void {
  const secKicker = `§ ${sec.number} · ${sec.title}`;

  switch (block.type) {
    case "prose": {
      const text = block.depth[depth];
      const chunks = splitParagraphsForSlides(text, 820);
      if (chunks.length === 0) break;
      chunks.forEach((paras, idx) => {
        slides.push({
          kind: "prose",
          kicker: secKicker,
          title:
            block.heading
              ? chunks.length > 1 && idx > 0
                ? `${block.heading} (cont.)`
                : block.heading
              : idx === 0
                ? sec.title
                : `${sec.title} (cont.)`,
          page: block.page,
          paragraphs: paras,
          quote: idx === 0 ? block.quote : undefined,
          sidenote: idx === chunks.length - 1 ? block.sidenote : undefined,
        });
      });
      break;
    }

    case "symbol_equation": {
      const symRows = block.symbols.map((s) => [
        s.symbol,
        s.name,
        s.whyItMatters ? `${s.meaning} (${s.whyItMatters})` : s.meaning,
        s.shapeOrUnit ?? "—",
      ]);
      const rowChunks = symRows.length > 0 ? chunkArray(symRows, 5) : [[]];
      rowChunks.forEach((rows, idx) => {
        slides.push({
          kind: "equation",
          kicker: `${secKicker} · EQUATION`,
          title: idx === 0 ? block.label : `${block.label} — Symbols (${idx + 1}/${rowChunks.length})`,
          page: block.page,
          latex: idx === 0 ? block.latex : undefined,
          summary: idx === 0 ? block.summary : undefined,
          columns: ["Symbol", "Name", "Meaning", "Shape / Unit"],
          rows,
        });
      });
      break;
    }

    case "scrubbable_prose": {
      const rows = [
        ...block.variables.map((v) => [
          "Input",
          v.label,
          `${v.min} – ${v.max} (default ${v.defaultValue}${v.unit ? ` ${v.unit}` : ""})`,
        ]),
        ...block.outputs.map((o) => [
          "Output",
          o.label,
          `${o.expr}${o.unit ? ` (${o.unit})` : ""}`,
        ]),
      ];
      slides.push({
        kind: "scrubbable",
        kicker: `${secKicker} · INTERACTIVE CALCULATION`,
        title: block.title,
        page: block.page,
        subtitle: block.lead,
        columns: ["Role", "Quantity", "Range / Formula"],
        rows,
        caption: block.insightTemplate,
      });
      break;
    }

    case "step_walkthrough": {
      const chunks = chunkArray(block.steps, 3);
      chunks.forEach((group, idx) => {
        slides.push({
          kind: "walkthrough",
          kicker: `${secKicker} · STEP WALKTHROUGH`,
          title: chunks.length > 1 ? `${block.title} (${idx + 1}/${chunks.length})` : block.title,
          subtitle: idx === 0 ? block.subtitle : undefined,
          page: block.page,
          bullets: group.map((st) => {
            const parts = [st.explanation];
            if (st.latex) parts.push(`Formula: ${st.latex}`);
            if (st.exampleIO) parts.push(`Example: ${st.exampleIO}`);
            parts.push(`Why: ${st.whyNeeded}`);
            return {
              label: st.title,
              detail: parts.join("\n"),
              badge: st.tag,
            };
          }),
        });
      });
      break;
    }

    case "concept_diagram": {
      const chunks = chunkArray(block.nodes, 4);
      chunks.forEach((group, idx) => {
        slides.push({
          kind: "diagram",
          kicker: `${secKicker} · ARCHITECTURE`,
          title: chunks.length > 1 ? `${block.title} (${idx + 1}/${chunks.length})` : block.title,
          subtitle: idx === 0 ? block.subtitle : undefined,
          page: block.page,
          columns: ["Stage", "Role", "Input → Output", "Transform & Ablation"],
          rows: group.map((n) => [
            n.label,
            n.role,
            `${n.input} → ${n.output}`,
            `${n.transform} | If removed: ${n.ifRemoved}`,
          ]),
        });
      });
      break;
    }

    case "flowchart": {
      const { nodeBullets, edgeBullets } = buildFlowchartBullets(block);
      const nodeChunks = chunkArray(nodeBullets, 5);
      nodeChunks.forEach((group, idx) => {
        slides.push({
          kind: "flowchart",
          kicker: `${secKicker} · FLOWCHART`,
          title: nodeChunks.length > 1 ? `${block.title} — Nodes (${idx + 1}/${nodeChunks.length})` : block.title,
          subtitle: idx === 0 ? block.subtitle : undefined,
          page: block.page,
          bullets: group,
        });
      });
      if (edgeBullets.length > 0) {
        const edgeChunks = chunkArray(edgeBullets, 7);
        edgeChunks.forEach((group, idx) => {
          slides.push({
            kind: "flowchart",
            kicker: `${secKicker} · FLOWCHART CONNECTIONS`,
            title: `${block.title} — Transitions${edgeChunks.length > 1 ? ` (${idx + 1}/${edgeChunks.length})` : ""}`,
            page: block.page,
            bullets: group,
          });
        });
      }
      break;
    }

    case "taxonomy_tree": {
      const allItems = flattenTaxonomy(block.root, 0);
      const chunks = chunkArray(allItems, 6);
      chunks.forEach((group, idx) => {
        slides.push({
          kind: "taxonomy",
          kicker: `${secKicker} · TAXONOMY`,
          title: chunks.length > 1 ? `${block.title} (${idx + 1}/${chunks.length})` : block.title,
          subtitle: idx === 0 ? block.subtitle : undefined,
          page: block.page,
          bullets: group,
        });
      });
      break;
    }

    case "interactive_visual": {
      slides.push({
        kind: "visual",
        kicker: `${secKicker} · INTERACTIVE DIAGRAM`,
        title: block.title,
        page: block.page,
        paragraphs: [block.caption],
        caption: block.interactionHint
          ? `Interaction guide: ${block.interactionHint}`
          : "Open this edition in PaperAlive to explore the live interactive diagram.",
      });
      break;
    }

    case "table_explorer": {
      const cols = [block.metricLabel === "Score" ? "Item" : "System / Config", ...block.columns, "Notes"];
      const allRows = block.rows.map((r) => [
        r.tag ? `${r.label} [${r.tag}]` : r.label,
        ...r.values,
        r.note,
      ]);
      const chunks = chunkArray(allRows, 7);
      chunks.forEach((rows, idx) => {
        slides.push({
          kind: "table",
          kicker: `${secKicker} · COMPARISON TABLE`,
          title: chunks.length > 1 ? `${block.title} (${idx + 1}/${chunks.length})` : block.title,
          subtitle: idx === 0 ? block.caption : undefined,
          page: block.page,
          columns: cols,
          rows,
          footer: `Metric: ${block.metricLabel}${block.metricUnit ? ` (${block.metricUnit})` : ""} · ${block.higherIsBetter ? "Higher is better" : "Lower is better"}`,
        });
      });
      break;
    }

    case "predict_check": {
      slides.push({
        kind: "predict",
        kicker: `${secKicker} · CONCEPT CHECK`,
        title: block.prompt,
        page: block.page,
        bullets: block.options.map((opt) => ({
          label: opt.label,
          detail: opt.feedback,
          badge: opt.isBest ? "BEST ANSWER" : "OPTION",
        })),
      });
      break;
    }

    case "embedded_sim": {
      slides.push({
        kind: "sim",
        kicker: `${secKicker} · INTERACTIVE EXPERIMENT`,
        title: block.title,
        page: block.page,
        subtitle: block.prompt,
        columns: ["Parameter", "Range", "Default", "Role"],
        rows: block.parameters.map((p) => [
          p.label,
          `${p.min} – ${p.max}${p.unit ? ` ${p.unit}` : ""}`,
          String(p.defaultValue),
          p.plainHelp,
        ]),
        caption: "Open this edition in PaperAlive to manipulate the live simulation.",
      });
      break;
    }
  }
}

export function buildEditionMarkdown(
  edition: InteractiveEdition,
  depth: DepthMode = "standard",
): string {
  const lines: string[] = [];
  lines.push(`# ${edition.meta.title}`);
  if (edition.meta.subtitle) lines.push("", `*${edition.meta.subtitle}*`);
  lines.push(
    "",
    `- **Authors:** ${edition.meta.authors}`,
    `- **Venue / Year:** ${edition.meta.venueOrYear}`,
    `- **Domain:** ${edition.meta.domainLabel}`,
    `- **Reading Depth:** ${DEPTH_LABELS[depth]}`,
    `- **Length:** ${edition.meta.pageCount} original pages · ${edition.sections.length} chapters`,
  );
  if (edition.arxivId) lines.push(`- **arXiv:** ${edition.arxivId}`);

  lines.push("", "## Overview", "", edition.meta.abstractHook, "", `> **Key Contribution:** ${edition.meta.keyContribution}`);

  if (edition.glossary.length > 0) {
    lines.push("", "## Glossary", "");
    lines.push("| Term | Definition | Analogy | Page |");
    lines.push("| --- | --- | --- | --- |");
    for (const g of edition.glossary) {
      lines.push(
        `| ${escapeMdCell(g.term)} | ${escapeMdCell(g.shortDef)} | ${escapeMdCell(g.analogy ?? "—")} | ${g.page ?? "—"} |`,
      );
    }
  }

  for (const sec of edition.sections) {
    lines.push(
      "",
      "---",
      "",
      `## § ${sec.number} ${sec.title} *(p.${sec.pageStart}${sec.pageEnd > sec.pageStart ? `–${sec.pageEnd}` : ""})*`,
      "",
      sec.summary,
    );

    for (const block of sec.blocks) {
      lines.push("");
      switch (block.type) {
        case "prose": {
          if (block.heading) lines.push(`### ${block.heading}`, "");
          if (block.quote) lines.push(`> ${block.quote}`, "");
          lines.push(block.depth[depth]);
          if (block.sidenote) lines.push("", `*Margin note:* ${block.sidenote}`);
          break;
        }
        case "symbol_equation": {
          lines.push(`### ${block.label}`, "", `$$${block.latex}$$`, "", block.summary);
          if (block.symbols.length > 0) {
            lines.push("", "| Symbol | Name | Meaning | Shape / Unit |", "| --- | --- | --- | --- |");
            for (const s of block.symbols) {
              lines.push(
                `| \`${escapeMdCell(s.symbol)}\` | ${escapeMdCell(s.name)} | ${escapeMdCell(s.whyItMatters ? `${s.meaning} (${s.whyItMatters})` : s.meaning)} | ${escapeMdCell(s.shapeOrUnit ?? "—")} |`,
              );
            }
          }
          break;
        }
        case "scrubbable_prose": {
          lines.push(`### ${block.title}`, "", block.lead, "");
          lines.push("| Role | Quantity | Range / Formula |", "| --- | --- | --- |");
          for (const v of block.variables) {
            lines.push(`| Input | ${escapeMdCell(v.label)} | ${v.min}–${v.max} (default ${v.defaultValue}${v.unit ? ` ${v.unit}` : ""}) |`);
          }
          for (const o of block.outputs) {
            lines.push(`| Output | ${escapeMdCell(o.label)} | \`${escapeMdCell(o.expr)}\`${o.unit ? ` (${o.unit})` : ""} |`);
          }
          lines.push("", `*${block.insightTemplate}*`);
          break;
        }
        case "step_walkthrough": {
          lines.push(`### ${block.title}`);
          if (block.subtitle) lines.push("", block.subtitle);
          for (const st of block.steps) {
            lines.push("", `#### ${st.tag}: ${st.title}`, "", st.explanation);
            if (st.latex) lines.push("", `$$${st.latex}$$`);
            if (st.exampleIO) lines.push("", `- **Example:** ${st.exampleIO}`);
            lines.push(`- **Why needed:** ${st.whyNeeded}`);
          }
          break;
        }
        case "concept_diagram": {
          lines.push(`### ${block.title}`);
          if (block.subtitle) lines.push("", block.subtitle);
          lines.push("", "| Stage | Role | Input → Output | Transform | If Removed |", "| --- | --- | --- | --- | --- |");
          for (const n of block.nodes) {
            lines.push(
              `| ${escapeMdCell(n.label)} | ${escapeMdCell(n.role)} | ${escapeMdCell(`${n.input} → ${n.output}`)} | ${escapeMdCell(n.transform)} | ${escapeMdCell(n.ifRemoved)} |`,
            );
          }
          break;
        }
        case "flowchart": {
          const { nodeBullets, edgeBullets } = buildFlowchartBullets(block);
          lines.push(`### ${block.title}`);
          if (block.subtitle) lines.push("", block.subtitle);
          lines.push("", "**Nodes:**");
          for (const n of nodeBullets) {
            lines.push(`- **[${n.badge}] ${n.label}:** ${n.detail}`);
          }
          if (edgeBullets.length > 0) {
            lines.push("", "**Connections:**");
            for (const e of edgeBullets) {
              lines.push(`- ${e.label} — *${e.detail}*`);
            }
          }
          break;
        }
        case "taxonomy_tree": {
          lines.push(`### ${block.title}`);
          if (block.subtitle) lines.push("", block.subtitle);
          lines.push("");
          for (const item of flattenTaxonomy(block.root, 0)) {
            lines.push(`- **${item.label.trim()}**${item.badge ? ` *(${item.badge})*` : ""}: ${item.detail}`);
          }
          break;
        }
        case "interactive_visual": {
          lines.push(`### ${block.title}`, "", block.caption);
          if (block.interactionHint) lines.push("", `*Interaction:* ${block.interactionHint}`);
          break;
        }
        case "table_explorer": {
          lines.push(`### ${block.title}`, "", block.caption, "");
          lines.push(`| Item | ${block.columns.map(escapeMdCell).join(" | ")} | Notes |`);
          lines.push(`| --- | ${block.columns.map(() => "---").join(" | ")} | --- |`);
          for (const r of block.rows) {
            lines.push(
              `| ${escapeMdCell(r.tag ? `${r.label} (${r.tag})` : r.label)} | ${r.values.map(escapeMdCell).join(" | ")} | ${escapeMdCell(r.note)} |`,
            );
          }
          break;
        }
        case "predict_check": {
          lines.push(`### Concept Check: ${block.prompt}`, "");
          for (const opt of block.options) {
            lines.push(`- ${opt.isBest ? "**[Best]** " : ""}${opt.label} — ${opt.feedback}`);
          }
          break;
        }
        case "embedded_sim": {
          lines.push(`### ${block.title}`, "", block.prompt, "");
          for (const p of block.parameters) {
            lines.push(`- **${p.label}** (${p.min}–${p.max}, default ${p.defaultValue}${p.unit ? ` ${p.unit}` : ""}): ${p.plainHelp}`);
          }
          break;
        }
      }
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function buildEditionHtml(
  edition: InteractiveEdition,
  depth: DepthMode = "standard",
): string {
  const sectionsHtml = edition.sections
    .map((sec) => {
      const blocksHtml = sec.blocks
        .map((block) => {
          switch (block.type) {
            case "prose":
              return `<div class="block prose">${block.heading ? `<h3>${escapeHtml(block.heading)}</h3>` : ""}${block.quote ? `<blockquote>${escapeHtml(block.quote)}</blockquote>` : ""}${block.depth[depth]
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => `<p>${escapeHtml(p)}</p>`)
                .join("")}${block.sidenote ? `<aside class="note">${escapeHtml(block.sidenote)}</aside>` : ""}</div>`;
            case "symbol_equation":
              return `<div class="block card"><div class="kicker">${escapeHtml(block.label)}</div><div class="eq">${escapeHtml(block.latex)}</div><p>${escapeHtml(block.summary)}</p>${
                block.symbols.length
                  ? `<table><thead><tr><th>Symbol</th><th>Name</th><th>Meaning</th><th>Shape</th></tr></thead><tbody>${block.symbols
                      .map(
                        (s) =>
                          `<tr><td><code>${escapeHtml(s.symbol)}</code></td><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.whyItMatters ? `${s.meaning} (${s.whyItMatters})` : s.meaning)}</td><td>${escapeHtml(s.shapeOrUnit ?? "—")}</td></tr>`,
                      )
                      .join("")}</tbody></table>`
                  : ""
              }</div>`;
            case "scrubbable_prose":
              return `<div class="block card"><div class="kicker">Interactive Calculation</div><h3>${escapeHtml(block.title)}</h3><p>${escapeHtml(block.lead)}</p><table><thead><tr><th>Role</th><th>Quantity</th><th>Range / Formula</th></tr></thead><tbody>${block.variables
                .map((v) => `<tr><td>Input</td><td>${escapeHtml(v.label)}</td><td>${v.min}–${v.max} (default ${v.defaultValue}${v.unit ? ` ${escapeHtml(v.unit)}` : ""})</td></tr>`)
                .join("")}${block.outputs
                .map((o) => `<tr><td>Output</td><td>${escapeHtml(o.label)}</td><td><code>${escapeHtml(o.expr)}</code>${o.unit ? ` (${escapeHtml(o.unit)})` : ""}</td></tr>`)
                .join("")}</tbody></table><p class="muted"><em>${escapeHtml(block.insightTemplate)}</em></p></div>`;
            case "step_walkthrough":
              return `<div class="block card"><div class="kicker">Step Walkthrough</div><h3>${escapeHtml(block.title)}</h3>${block.subtitle ? `<p class="muted">${escapeHtml(block.subtitle)}</p>` : ""}${block.steps
                .map(
                  (st) =>
                    `<div class="step"><span class="pill">${escapeHtml(st.tag)}</span> <strong>${escapeHtml(st.title)}</strong><p>${escapeHtml(st.explanation)}</p>${st.latex ? `<div class="eq-sm">${escapeHtml(st.latex)}</div>` : ""}${st.exampleIO ? `<p class="muted"><strong>Example:</strong> ${escapeHtml(st.exampleIO)}</p>` : ""}<p class="muted"><strong>Why:</strong> ${escapeHtml(st.whyNeeded)}</p></div>`,
                )
                .join("")}</div>`;
            case "concept_diagram":
              return `<div class="block card"><div class="kicker">Architecture</div><h3>${escapeHtml(block.title)}</h3>${block.subtitle ? `<p class="muted">${escapeHtml(block.subtitle)}</p>` : ""}<table><thead><tr><th>Stage</th><th>Role</th><th>Input → Output</th><th>Transform</th><th>If Removed</th></tr></thead><tbody>${block.nodes
                .map(
                  (n) =>
                    `<tr><td><strong>${escapeHtml(n.label)}</strong></td><td>${escapeHtml(n.role)}</td><td>${escapeHtml(n.input)} → ${escapeHtml(n.output)}</td><td>${escapeHtml(n.transform)}</td><td>${escapeHtml(n.ifRemoved)}</td></tr>`,
                )
                .join("")}</tbody></table></div>`;
            case "flowchart": {
              const { nodeBullets, edgeBullets } = buildFlowchartBullets(block);
              return `<div class="block card"><div class="kicker">Flowchart</div><h3>${escapeHtml(block.title)}</h3>${block.subtitle ? `<p class="muted">${escapeHtml(block.subtitle)}</p>` : ""}<ul>${nodeBullets
                .map((n) => `<li><span class="pill">${escapeHtml(n.badge ?? "")}</span> <strong>${escapeHtml(n.label)}:</strong> ${escapeHtml(n.detail)}</li>`)
                .join("")}</ul>${
                edgeBullets.length
                  ? `<p class="muted"><strong>Connections:</strong></p><ul>${edgeBullets.map((e) => `<li>${escapeHtml(e.label)} — <em>${escapeHtml(e.detail)}</em></li>`).join("")}</ul>`
                  : ""
              }</div>`;
            }
            case "taxonomy_tree":
              return `<div class="block card"><div class="kicker">Taxonomy</div><h3>${escapeHtml(block.title)}</h3>${block.subtitle ? `<p class="muted">${escapeHtml(block.subtitle)}</p>` : ""}<ul>${flattenTaxonomy(
                block.root,
                0,
              )
                .map((item) => `<li><strong>${escapeHtml(item.label)}</strong>${item.badge ? ` <span class="pill">${escapeHtml(item.badge)}</span>` : ""}: ${escapeHtml(item.detail)}</li>`)
                .join("")}</ul></div>`;
            case "interactive_visual":
              return `<div class="block card"><div class="kicker">Interactive Diagram</div><h3>${escapeHtml(block.title)}</h3><p>${escapeHtml(block.caption)}</p>${block.interactionHint ? `<p class="muted"><em>${escapeHtml(block.interactionHint)}</em></p>` : ""}</div>`;
            case "table_explorer":
              return `<div class="block card"><div class="kicker">Comparison Table</div><h3>${escapeHtml(block.title)}</h3><p class="muted">${escapeHtml(block.caption)}</p><table><thead><tr><th>Item</th>${block.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}<th>Notes</th></tr></thead><tbody>${block.rows
                .map(
                  (r) =>
                    `<tr><td><strong>${escapeHtml(r.label)}</strong></td>${r.values.map((v) => `<td>${escapeHtml(v)}</td>`).join("")}<td>${escapeHtml(r.note)}</td></tr>`,
                )
                .join("")}</tbody></table></div>`;
            case "predict_check":
              return `<div class="block card"><div class="kicker">Concept Check</div><h3>${escapeHtml(block.prompt)}</h3><ul>${block.options
                .map((o) => `<li>${o.isBest ? '<span class="pill">BEST</span> ' : ""}<strong>${escapeHtml(o.label)}</strong> — ${escapeHtml(o.feedback)}</li>`)
                .join("")}</ul></div>`;
            case "embedded_sim":
              return `<div class="block card"><div class="kicker">Experiment</div><h3>${escapeHtml(block.title)}</h3><p>${escapeHtml(block.prompt)}</p><ul>${block.parameters
                .map((p) => `<li><strong>${escapeHtml(p.label)}</strong> (${p.min}–${p.max}, default ${p.defaultValue}${p.unit ? ` ${escapeHtml(p.unit)}` : ""}): ${escapeHtml(p.plainHelp)}</li>`)
                .join("")}</ul></div>`;
          }
        })
        .join("\n");

      return `<section id="${escapeHtml(sec.id)}"><div class="kicker">§ ${escapeHtml(sec.number)}${sec.kicker ? ` · ${escapeHtml(sec.kicker)}` : ""} · p.${sec.pageStart}${sec.pageEnd > sec.pageStart ? `–${sec.pageEnd}` : ""}</div><h2>${escapeHtml(sec.title)}</h2><p class="summary">${escapeHtml(sec.summary)}</p>${blocksHtml}</section>`;
    })
    .join("\n");

  const glossaryHtml = edition.glossary.length
    ? `<section><h2>Glossary</h2><table><thead><tr><th>Term</th><th>Definition</th><th>Analogy</th><th>Page</th></tr></thead><tbody>${edition.glossary
        .map(
          (g) =>
            `<tr><td><strong>${escapeHtml(g.term)}</strong></td><td>${escapeHtml(g.shortDef)}</td><td>${escapeHtml(g.analogy ?? "—")}</td><td>${g.page ?? "—"}</td></tr>`,
        )
        .join("")}</tbody></table></section>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(edition.meta.title)} — Interactive Edition</title>
<style>
  body{margin:0;background:#FAF9F6;color:#18181B;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1.65;}
  .wrap{max-width:860px;margin:0 auto;padding:48px 28px 80px;}
  header{border-bottom:1px solid #E7E3DA;padding-bottom:28px;margin-bottom:40px;}
  h1,h2,h3{font-family:Georgia,Cambria,"Times New Roman",serif;font-weight:500;letter-spacing:-0.015em;}
  h1{font-size:42px;line-height:1.1;margin:10px 0;}
  h2{font-size:28px;margin:8px 0;}
  h3{font-size:19px;margin:0 0 8px;}
  .kicker{font-size:11px;text-transform:uppercase;letter-spacing:0.14em;color:#0F766E;font-weight:600;}
  .subtitle{font-family:Georgia,serif;font-style:italic;font-size:19px;color:#52525B;margin:6px 0 14px;}
  .summary,.muted{color:#52525B;font-size:14px;}
  section{padding:28px 0;border-bottom:1px solid #E7E3DA;}
  .block{margin:22px 0;}
  .card{background:#FFFFFF;border:1px solid #E7E3DA;border-radius:12px;padding:20px 22px;}
  blockquote{margin:12px 0;padding:8px 16px;border-left:3px solid #D97706;background:#F4F1EA;font-family:Georgia,serif;font-style:italic;}
  .note{margin-top:10px;padding:8px 12px;border-left:2px solid #0F766E;background:#F4F1EA;font-size:13px;color:#3F3F46;}
  .eq,.eq-sm{font-family:ui-monospace,Consolas,monospace;background:#F4F1EA;border:1px solid #E7E3DA;border-radius:8px;padding:12px 14px;margin:10px 0;overflow-x:auto;}
  .eq-sm{padding:8px 10px;font-size:12.5px;}
  table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;}
  th,td{border:1px solid #E7E3DA;padding:8px 10px;text-align:left;vertical-align:top;}
  th{background:#F4F1EA;font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#52525B;}
  .pill{display:inline-block;font-size:10px;text-transform:uppercase;letter-spacing:0.08em;background:#E6F4F1;color:#0F766E;padding:2px 7px;border-radius:999px;font-weight:600;}
  .step{padding:10px 0;border-top:1px solid #E7E3DA;}
  .step:first-of-type{border-top:none;}
  ul{padding-left:20px;} li{margin:6px 0;}
  code{font-family:ui-monospace,Consolas,monospace;background:#F4F1EA;padding:1px 4px;border-radius:4px;font-size:0.92em;}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="kicker">${escapeHtml(edition.meta.domainLabel)} · ${escapeHtml(edition.meta.venueOrYear)} · ${escapeHtml(DEPTH_LABELS[depth])} Edition</div>
    <h1>${escapeHtml(edition.meta.title)}</h1>
    ${edition.meta.subtitle ? `<p class="subtitle">${escapeHtml(edition.meta.subtitle)}</p>` : ""}
    <p class="muted">${escapeHtml(edition.meta.authors)} · ${edition.meta.pageCount} original pages · ${edition.sections.length} chapters${edition.arxivId ? ` · arXiv:${escapeHtml(edition.arxivId)}` : ""}</p>
    <p>${escapeHtml(edition.meta.abstractHook)}</p>
    <p><strong>Key contribution:</strong> ${escapeHtml(edition.meta.keyContribution)}</p>
  </header>
  ${sectionsHtml}
  ${glossaryHtml}
</div>
</body>
</html>`;
}

export function buildEditionJson(edition: InteractiveEdition): string {
  // Keep strictly public InteractiveEdition fields (no internal metadata or hashes)
  const clean: InteractiveEdition = {
    schemaVersion: edition.schemaVersion,
    id: edition.id,
    ...(edition.arxivId ? { arxivId: edition.arxivId } : {}),
    meta: edition.meta,
    glossary: edition.glossary,
    sections: edition.sections,
  };
  return JSON.stringify(clean, null, 2);
}

export function triggerFileDownload(
  content: string | Blob,
  filename: string,
  mimeType: string,
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a real editable widescreen PowerPoint (.pptx) deck with exact copy parity
 * and PaperAlive's warm editorial palette (#FAF9F6, #FFFFFF, #E7E3DA, #18181B, #0F766E).
 */
export async function exportEditionToPptx(
  edition: InteractiveEdition,
  depth: DepthMode = "standard",
): Promise<string> {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pptx.author = edition.meta.authors;
  pptx.title = edition.meta.title;
  pptx.subject = `${edition.meta.domainLabel} — ${DEPTH_LABELS[depth]} Interactive Edition`;

  const C_BG = "FAF9F6";
  const C_PLATE = "F4F1EA";
  const C_CARD = "FFFFFF";
  const C_BORDER = "E7E3DA";
  const C_INK = "18181B";
  const C_MUTED = "52525B";
  const C_SUBTLE = "71717A";
  const C_ACCENT = "0F766E";
  const C_AMBER = "D97706";

  const F_SERIF = "Georgia";
  const F_SANS = "Calibri";
  const F_MONO = "Consolas";

  const slidePlan = buildPptxSlidePlan(edition, depth);

  slidePlan.forEach((data, slideIdx) => {
    const slide = pptx.addSlide();
    slide.background = { color: C_BG };

    // Top hairline accent
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.06,
      fill: { color: data.kind === "cover" || data.kind === "section" ? C_ACCENT : C_BORDER },
      line: { width: 0 },
    });

    if (data.kind === "cover") {
      if (data.kicker) {
        slide.addText(data.kicker.toUpperCase(), {
          x: 0.85,
          y: 1.05,
          w: 11.6,
          h: 0.35,
          fontFace: F_SANS,
          fontSize: 11,
          bold: true,
          color: C_ACCENT,
          charSpacing: 2,
        });
      }
      slide.addText(data.title, {
        x: 0.85,
        y: 1.5,
        w: 11.6,
        h: 1.45,
        fontFace: F_SERIF,
        fontSize: 38,
        color: C_INK,
        valign: "top",
        fit: "shrink",
      });
      if (data.subtitle) {
        slide.addText(data.subtitle, {
          x: 0.85,
          y: 3.05,
          w: 10.8,
          h: 0.75,
          fontFace: F_SERIF,
          italic: true,
          fontSize: 18,
          color: C_MUTED,
          fit: "shrink",
        });
      }
      if (data.paragraphs?.[0]) {
        slide.addText(data.paragraphs[0], {
          x: 0.85,
          y: 3.9,
          w: 11.2,
          h: 0.4,
          fontFace: F_SANS,
          fontSize: 12,
          color: C_SUBTLE,
        });
      }
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.85,
        y: 4.5,
        w: 11.6,
        h: 1.9,
        fill: { color: C_CARD },
        line: { color: C_BORDER, width: 1 },
      });
      if (data.paragraphs?.[1]) {
        slide.addText(data.paragraphs[1], {
          x: 1.15,
          y: 4.72,
          w: 11.0,
          h: 0.85,
          fontFace: F_SANS,
          fontSize: 13,
          color: C_INK,
          fit: "shrink",
        });
      }
      if (data.paragraphs?.[2]) {
        slide.addText(`Key contribution: ${data.paragraphs[2]}`, {
          x: 1.15,
          y: 5.65,
          w: 11.0,
          h: 0.55,
          fontFace: F_SANS,
          fontSize: 12,
          bold: true,
          color: C_ACCENT,
          fit: "shrink",
        });
      }
      if (data.footer) {
        slide.addText(data.footer, {
          x: 0.85,
          y: 6.75,
          w: 11.6,
          h: 0.35,
          fontFace: F_MONO,
          fontSize: 10,
          color: C_SUBTLE,
        });
      }
      return;
    }

    if (data.kind === "section") {
      slide.addText(data.kicker ?? "", {
        x: 0.9,
        y: 2.1,
        w: 11.5,
        h: 0.35,
        fontFace: F_MONO,
        fontSize: 12,
        bold: true,
        color: C_ACCENT,
        charSpacing: 1.5,
      });
      slide.addText(data.title, {
        x: 0.9,
        y: 2.6,
        w: 11.5,
        h: 1.5,
        fontFace: F_SERIF,
        fontSize: 36,
        color: C_INK,
        fit: "shrink",
      });
      if (data.subtitle) {
        slide.addText(data.subtitle, {
          x: 0.9,
          y: 4.2,
          w: 10.6,
          h: 1.2,
          fontFace: F_SANS,
          fontSize: 16,
          color: C_MUTED,
          fit: "shrink",
        });
      }
      if (data.footer) {
        slide.addText(data.footer, {
          x: 0.9,
          y: 6.7,
          w: 11.5,
          h: 0.35,
          fontFace: F_MONO,
          fontSize: 10,
          color: C_SUBTLE,
        });
      }
      return;
    }

    // Standard header + footer for content slides
    slide.addText((data.kicker ?? "").toUpperCase(), {
      x: 0.75,
      y: 0.38,
      w: 10.2,
      h: 0.3,
      fontFace: F_SANS,
      fontSize: 10,
      bold: true,
      color: C_ACCENT,
      charSpacing: 1.2,
    });
    if (data.page) {
      slide.addText(`p.${data.page}`, {
        x: 11.5,
        y: 0.38,
        w: 1.08,
        h: 0.3,
        fontFace: F_MONO,
        fontSize: 10,
        color: C_AMBER,
        align: "right",
      });
    }
    slide.addText(data.title, {
      x: 0.75,
      y: 0.7,
      w: 11.83,
      h: 0.65,
      fontFace: F_SERIF,
      fontSize: 23,
      color: C_INK,
      fit: "shrink",
    });

    let cursorY = 1.48;

    if (data.subtitle) {
      slide.addText(data.subtitle, {
        x: 0.75,
        y: cursorY,
        w: 11.83,
        h: 0.52,
        fontFace: F_SANS,
        fontSize: 12.5,
        color: C_MUTED,
        fit: "shrink",
      });
      cursorY += 0.6;
    }

    if (data.quote) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.75,
        y: cursorY,
        w: 11.83,
        h: 0.68,
        fill: { color: C_PLATE },
        line: { width: 0 },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.75,
        y: cursorY,
        w: 0.06,
        h: 0.68,
        fill: { color: C_AMBER },
        line: { width: 0 },
      });
      slide.addText(`"${data.quote}"`, {
        x: 0.96,
        y: cursorY + 0.08,
        w: 11.4,
        h: 0.52,
        fontFace: F_SERIF,
        italic: true,
        fontSize: 13,
        color: C_INK,
        valign: "middle",
        fit: "shrink",
      });
      cursorY += 0.84;
    }

    if (data.latex) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.75,
        y: cursorY,
        w: 11.83,
        h: 0.95,
        fill: { color: C_PLATE },
        line: { color: C_BORDER, width: 1 },
      });
      slide.addText(data.latex, {
        x: 0.95,
        y: cursorY + 0.1,
        w: 11.43,
        h: 0.75,
        fontFace: F_MONO,
        fontSize: 15,
        color: C_INK,
        align: "center",
        valign: "middle",
        fit: "shrink",
      });
      cursorY += 1.1;
    }

    if (data.summary) {
      slide.addText(data.summary, {
        x: 0.75,
        y: cursorY,
        w: 11.83,
        h: 0.58,
        fontFace: F_SANS,
        fontSize: 12.5,
        color: C_MUTED,
        fit: "shrink",
      });
      cursorY += 0.68;
    }

    if (data.paragraphs && data.paragraphs.length > 0) {
      const availH = (data.sidenote ? 5.95 : 6.72) - cursorY;
      slide.addText(
        data.paragraphs.map((p, i) => ({
          text: i < data.paragraphs!.length - 1 ? `${p}\n\n` : p,
          options: { fontFace: F_SANS, fontSize: 13.5, color: C_INK },
        })),
        {
          x: 0.75,
          y: cursorY,
          w: 11.83,
          h: Math.max(1.2, availH),
          valign: "top",
          lineSpacingMultiple: 1.28,
          fit: "shrink",
        },
      );
    }

    if (data.sidenote) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.75,
        y: 6.08,
        w: 11.83,
        h: 0.62,
        fill: { color: C_PLATE },
        line: { width: 0 },
      });
      slide.addText(`Margin note: ${data.sidenote}`, {
        x: 0.92,
        y: 6.14,
        w: 11.48,
        h: 0.5,
        fontFace: F_SANS,
        italic: true,
        fontSize: 11,
        color: C_MUTED,
        valign: "middle",
        fit: "shrink",
      });
    }

    if (data.columns && data.rows && data.rows.length > 0) {
      const headerRow = data.columns.map((c) => ({
        text: c,
        options: {
          bold: true,
          fontFace: F_SANS,
          fontSize: 10.5,
          color: C_MUTED,
          fill: { color: C_PLATE },
        },
      }));
      const bodyRows = data.rows.map((r) =>
        r.map((cell, ci) => ({
          text: cell,
          options: {
            bold: ci === 0,
            fontFace: data.kind === "equation" && ci === 0 ? F_MONO : F_SANS,
            fontSize: 10.5,
            color: C_INK,
            fill: { color: C_CARD },
          },
        })),
      );
      const tblAvailH = Math.max(1.5, 6.48 - cursorY);
      slide.addTable([headerRow, ...bodyRows], {
        x: 0.75,
        y: cursorY,
        w: 11.83,
        h: Math.min(tblAvailH, 0.45 * (bodyRows.length + 1) + 0.3),
        border: { type: "solid", color: C_BORDER, pt: 0.75 },
        valign: "middle",
        autoPage: false,
      });
    }

    if (data.bullets && data.bullets.length > 0) {
      const count = data.bullets.length;
      const availH = 6.55 - cursorY;
      const rowH = Math.min(1.55, availH / Math.max(1, count));
      data.bullets.forEach((b, i) => {
        const y = cursorY + i * rowH;
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.75,
          y,
          w: 11.83,
          h: Math.max(0.45, rowH - 0.1),
          fill: { color: C_CARD },
          line: { color: C_BORDER, width: 0.75 },
        });
        const labelPrefix = b.badge ? `[${b.badge}]  ` : "";
        slide.addText(
          [
            {
              text: `${labelPrefix}${b.label}`,
              options: {
                fontFace: F_SANS,
                fontSize: 12,
                bold: true,
                color: b.badge === "BEST ANSWER" ? C_ACCENT : C_INK,
              },
            },
            {
              text: `\n${b.detail}`,
              options: {
                fontFace: F_SANS,
                fontSize: 10.8,
                color: C_MUTED,
              },
            },
          ],
          {
            x: 0.92,
            y: y + 0.05,
            w: 11.5,
            h: Math.max(0.35, rowH - 0.2),
            valign: "middle",
            fit: "shrink",
          },
        );
      });
    }

    if (data.caption && !data.bullets) {
      slide.addText(data.caption, {
        x: 0.75,
        y: 6.28,
        w: 11.83,
        h: 0.42,
        fontFace: F_SANS,
        italic: true,
        fontSize: 11,
        color: C_MUTED,
        fit: "shrink",
      });
    }

    // Quiet footer
    slide.addText(data.footer ?? edition.meta.title, {
      x: 0.75,
      y: 7.02,
      w: 10.5,
      h: 0.28,
      fontFace: F_SANS,
      fontSize: 9,
      color: C_SUBTLE,
    });
    slide.addText(`${slideIdx + 1} / ${slidePlan.length}`, {
      x: 11.5,
      y: 7.02,
      w: 1.08,
      h: 0.28,
      fontFace: F_MONO,
      fontSize: 9,
      color: C_SUBTLE,
      align: "right",
    });
  });

  const fileName = `${safeExportSlug(edition.meta.title)}-${depth}.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}
