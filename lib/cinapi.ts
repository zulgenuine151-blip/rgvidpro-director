// SWD Fix — baiki satu shot yang sudah siap (tukar watak / prop) melalui model "recreate" cinAPI.
// Docs: https://cinai.app/en/m/recreate?tab=api — POST /api/v1/calls → poll GET /api/v1/calls/{id}
// Kunci API milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { cleanKey } from "./userkey";

export const CIN_COOKIE = "cin_key";
const BASE = "https://cinai.app/api/v1";
export const NO_CIN = "Please connect your SWD Fix API key first (🔑 API Key menu).";

export type FixMode = "object_swap" | "creative_remix";
export type FixRes = "480p" | "720p";
// Kredit per saat video rujukan (1 kredit ≈ $0.01); Object swap dikira dua kali ganda
const RATE: Record<FixRes, number> = { "480p": 11.6, "720p": 25.4 };
export const fixCredits = (sec: number, mode: FixMode, res: FixRes) => Math.ceil(Math.round(sec) * RATE[res] * (mode === "object_swap" ? 2 : 1));
export const FIX_MIN = 4, FIX_MAX = 30;

export function cinKey(): string | null {
  try {
    const v = cookies().get(CIN_COOKIE)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}

// Jangan dedahkan nama pembekal sebenar dalam mesej yang dilihat pengguna
const scrub = (m: string) => String(m || "").replace(/cin\s*api|cinai(\.app)?|https?:\/\/\S+/gi, "SWD Fix").slice(0, 200);
function cinError(status: number, d: any) {
  if (status === 401) return "SWD Fix API key rejected — check it in the 🔑 API Key menu";
  if (status === 402) return "Not enough SWD Fix credits — top up your SWD Fix account (nothing was charged)";
  if (status === 403) return "Your SWD Fix plan does not include shot fixing";
  if (status === 429) return "SWD Fix is busy (rate limit) — try again in a minute";
  if (status === 503) return "SWD Fix is temporarily unavailable — try again later";
  return `SWD Fix error (${status}${d?.msg ? ": " + scrub(d.msg) : ""})`;
}

async function call(path: string, key: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let d: any; try { d = JSON.parse(text); } catch { d = { msg: text.slice(0, 120) }; }
  return { status: res.status, d };
}

// Sahkan kunci tanpa caj: baca panggilan yang tidak wujud — 404 bermaksud kunci diterima, 401 ditolak
export async function checkCinKey(key: string) {
  const { status, d } = await call("/calls/call_keycheck_rgvid", key);
  if (status === 401 || status === 403) throw new Error(cinError(401, d));
  if (status >= 500) throw new Error(cinError(status, d));
}

export async function submitFix(key: string, r: { video: string; images: string[]; prompt?: string; mode: FixMode; res: FixRes }): Promise<{ id: string; price?: number }> {
  const input: Record<string, unknown> = { video_urls: r.video, image_urls: r.images.slice(0, 4), mode: r.mode, resolution: r.res };
  if (r.prompt?.trim()) input.prompt = r.prompt.trim().slice(0, 1500);
  const { status, d } = await call("/calls", key, { model: "recreate", input });
  if (status !== 200 && status !== 201 && status !== 202) throw new Error(cinError(status, d));
  const id = d?.data?.call?.id;
  if (!id) throw new Error("SWD Fix did not return a job id");
  return { id: String(id), price: Number(d?.data?.call?.price_credits) || undefined };
}

export async function fixStatus(key: string, id: string): Promise<{ state: "running" | "done" | "failed"; url?: string; error?: string; charged?: number }> {
  const { status, d } = await call(`/calls/${encodeURIComponent(id)}`, key);
  if (status !== 200) {
    if (status === 404) return { state: "failed", error: "SWD Fix job not found" };
    throw new Error(cinError(status, d));
  }
  const c = d?.data?.call || {};
  const st = String(c.status || "");
  if (st === "succeeded") {
    const url = c.output?.resultUrls?.[0] || c.output?.url;
    return url ? { state: "done", url: String(url), charged: Number(c.credits_charged) || undefined } : { state: "failed", error: "SWD Fix finished without a video" };
  }
  if (st === "failed" || st === "canceled") return { state: "failed", error: scrub(c.error || st) + " (credits refunded)" };
  return { state: "running" };
}

export async function downloadFix(key: string, url: string): Promise<Buffer> {
  // Fail hasil dihoskan oleh pembekal; cuba dengan kunci dahulu, kemudian tanpa kunci (URL awam)
  for (const auth of [true, false]) {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(180000), headers: auth ? { Authorization: `Bearer ${key}` } : {} });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }
  throw new Error("Could not download the fixed shot");
}
