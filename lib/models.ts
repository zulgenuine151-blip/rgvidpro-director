import { videoModels, type VideoModel, audioRefParam, MUSE2, MUSE_S1 } from "./swdbot";
import { MODEL_CHOICES } from "./templates";
import { cinKey, cinDraftModel, isCin, CIN_WALLET } from "./cinapi";

export type Choice = { id: string; label: string; group: string; credits: number | null; wallet?: string; maxImages?: number; lipsync?: boolean; durations?: number[]; resolutions?: string[]; pricing?: Record<string, number> };

// Model khas (avatar, tukar gerakan, face swap, lip-sync) tidak sesuai untuk template biasa
const SKIP = /motion|avatar|swap|omnihuman|lipsync|lip-sync/;
const norm = (id: string) => id.toLowerCase().replace(/\./g, "-");

// Kumpulan paparan: HappyWan dahulu, kemudian Seedance 2.5, kemudian Seedance lain, kemudian keluarga lain
export const DRAFT_GROUP = "SWD Cinema";
// HappyWan (Swdbot) — model lalai untuk semua template & Long Film
export const HAPPYWAN_GROUP = "HappyWan";
// HappyWan PROMO SV5 (Server 1) since 31 Dec 2026: the old HappyWan (PROMO) is gone (owner).
export const DEFAULT_MODEL = "happywan-lpe";
export const isHappyWan = (id: string) => norm(id).startsWith("happywan");
export function groupOf(id: string): string {
  if (isCin(id)) return DRAFT_GROUP;
  const n = norm(id);
  if (n.startsWith("happywan")) return HAPPYWAN_GROUP;
  if (n.startsWith("seedance-2-5")) return "Seedance 2.5";
  if (n.startsWith("seedance-2")) return "Seedance 2.0";
  if (n.startsWith("seedance")) return "Seedance (older)";
  if (n.startsWith("kling")) return "Kling";
  if (n.startsWith("veo") || n.startsWith("gemini")) return "Google Veo / Gemini";
  if (n.startsWith("minimax") || n.startsWith("hailuo")) return "MiniMax / Hailuo";
  if (n.startsWith("wan")) return "Wan";
  if (n.startsWith("grok")) return "Grok Imagine";
  return "Others";
}
const ORDER = [HAPPYWAN_GROUP, DRAFT_GROUP, "Seedance 2.5", "Seedance 2.0", "Seedance (older)", "Kling", "Google Veo / Gemini", "MiniMax / Hailuo", "Wan", "Grok Imagine", "Others"];

export function sortModels<T extends { id: string; credits: number | null }>(list: T[]): T[] {
  return list.slice().sort((a, b) => ORDER.indexOf(groupOf(a.id)) - ORDER.indexOf(groupOf(b.id)) || (a.credits ?? 9e9) - (b.credits ?? 9e9));
}

// Muse 2.0 (Server 6 → Server 1) kini boleh dipilih untuk SEMUA template (keputusan pemilik 31 Dis 2026);
// template UGC masih pilih Muse 2.0 secara lalai. Model Server 1 sendiri tidak dipaparkan (jalur sandaran).
export const UGC_ONLY = new Set<string>();
export const UGC_DEFAULT = MUSE2;
export const isUgcTemplate = (t: { slug: string; group?: string }) => t.slug === "ugc-ad" || t.group === "UGC Creators";
function usable(m: VideoModel) {
  return m.id !== MUSE_S1 && m.params.includes("prompt") && !SKIP.test(m.id) && !m.required.some((r) => /video|audio/.test(r));
}

// Semua model video yang boleh dipilih untuk kunci API ini (termasuk semua varian Seedance 2.5)
export async function allowedChoices(): Promise<Choice[]> {
  let list: VideoModel[] = [];
  try { list = await videoModels(); } catch {}
  // Seedance 2.5 Draft (cinAPI) — hanya jika kunci SWD Fix disambung; harga dalam kredit SWD Fix
  const d = cinKey() ? cinDraftModel() : null;
  const draft: Choice[] = d ? [{ id: d.id, label: d.name, group: DRAFT_GROUP, credits: d.pricing["5"], maxImages: d.maxImages, lipsync: true, durations: d.durations, resolutions: d.resolutions, pricing: d.pricing }] : [];
  if (!list.length) return [...draft, ...MODEL_CHOICES.map((m) => ({ ...m, group: groupOf(m.id), credits: null }))];
  return [...draft, ...sortModels(list.filter(usable)).map((m) => ({ id: m.id, label: m.name, group: groupOf(m.id), credits: m.credits, maxImages: m.maxImages, lipsync: !!audioRefParam(m), durations: m.durations, resolutions: m.resolutions, pricing: m.pricing }))];
}

// Model lalai template (cth "seedance-2-0-fast") dipadankan dengan id katalog semasa (cth "seedance-2.0-fast-pe")
export function resolveModel(wanted: string | undefined, choices: { id: string }[]): string | undefined {
  if (!wanted || !choices.length) return choices[0]?.id;
  if (choices.some((c) => c.id === wanted)) return wanted;
  const w = norm(wanted);
  return choices.find((c) => norm(c.id).startsWith(w))?.id || choices[0].id;
}
