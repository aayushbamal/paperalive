"use client";

import { get, set, del } from "idb-keyval";
import type { SimulationSpec } from "@/lib/schemas/simulation";

export interface StoredAnalysis {
  pdfHash: string;
  title: string;
  pageCount: number;
  createdAt: number;
  spec: SimulationSpec;
  customSimHtml?: string;
  sourceKind: "upload" | "arxiv" | "showcase";
  arxivId?: string;
}

const INDEX_KEY = "paperalive:analysis-index";
const MAX_ANALYSES = 20;
const MAX_BLOBS = 5;
const BLOB_INDEX_KEY = "paperalive:blob-index";

export async function saveAnalysis(entry: StoredAnalysis): Promise<void> {
  await set(`paperalive:analysis:${entry.pdfHash}`, entry);
  const idx = ((await get<string[]>(INDEX_KEY)) ?? []).filter((h) => h !== entry.pdfHash);
  idx.unshift(entry.pdfHash);
  while (idx.length > MAX_ANALYSES) {
    const old = idx.pop();
    if (old) await del(`paperalive:analysis:${old}`);
  }
  await set(INDEX_KEY, idx);
}

export async function getAnalysis(pdfHash: string): Promise<StoredAnalysis | null> {
  return (await get<StoredAnalysis>(`paperalive:analysis:${pdfHash}`)) ?? null;
}

export async function saveLatestLocalKey(pdfHash: string): Promise<void> {
  await set("paperalive:latest-local", pdfHash);
}

export async function getLatestLocalKey(): Promise<string | null> {
  return (await get<string>("paperalive:latest-local")) ?? null;
}

export async function savePdfBytes(key: string, bytes: ArrayBuffer): Promise<void> {
  try {
    await set(`paperalive:pdf:${key}`, bytes);
    const idx = ((await get<string[]>(BLOB_INDEX_KEY)) ?? []).filter((k) => k !== key);
    idx.unshift(key);
    while (idx.length > MAX_BLOBS) {
      const old = idx.pop();
      if (old) await del(`paperalive:pdf:${old}`);
    }
    await set(BLOB_INDEX_KEY, idx);
  } catch {
    // Ignore quota errors gracefully
  }
}

export async function getPdfBytes(key: string): Promise<ArrayBuffer | null> {
  try {
    return (await get<ArrayBuffer>(`paperalive:pdf:${key}`)) ?? null;
  } catch {
    return null;
  }
}

export async function saveEdition<T>(pdfHash: string, edition: T): Promise<void> {
  await set(`paperalive:edition:v3:${pdfHash}`, edition);
  await set("paperalive:latest-edition:v3", pdfHash);
}

export async function getEdition<T>(pdfHash: string): Promise<T | null> {
  return (await get<T>(`paperalive:edition:v3:${pdfHash}`)) ?? null;
}

export async function getLatestEditionKey(): Promise<string | null> {
  return (await get<string>("paperalive:latest-edition:v3")) ?? null;
}
