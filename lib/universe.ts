// SWD Smart Edit — enjin utama: Seedance 2.5 video-to-video melalui Universe AI (edit klip asal; gerakan & masa kekal)
// Docs: https://api.universeai.id/v1/docs.md
import { houseKey } from "./userkey";

export const UAI_ORIGIN = "https://api.universeai.id";
const BASE = `${UAI_ORIGIN}/v1`;
const LABEL = "SWD Smart Edit";
export const uaiKey = () => houseKey(["UAI_KEY", "UNIVERSE_API_KEY"], "uai_key");

// Seedance 2.5 Flash (v2v) hanya 9:16 / 16:9; nisbah lain → Seedance 2.5 Pro
const FLASH = process.env.UAI_EDIT_MODEL || "seedance_pro_30s";
const PRO = "seedance_pro_video";
const modelFor = (aspect?: string) => (aspect === "16:9" || aspect === "9:16" ? FLASH : PRO);

// Harga API video-to-video (Rupiah) — untuk anggaran sebelum hantar
const PRICE: Record<string, Record<string, number>> = {
  seedance_pro_30s: { "15-480p": 9450, "15-720p": 10800, "30-480p": 17550, "30-720p": 18900 },
  seedance_official: { "15-480p": 13500, "15-720p": 14850, "30-480p": 25650, "30-720p": 27000 },
  seedance_pro_video: { "15-480p": 19800, "15-720p": 39600, "30-480p": 36000, "30-720p": 76500 },
};
export const uaiDuration = (sec: number) => (sec <= 15.05 ? 15 : 30);
export function uaiEstimateRp(sec: number, res: "480p" | "720p", aspect?: string) {
  const t = PRICE[modelFor(aspect)] || PRICE.seedance_pro_30s;
  return t[`${uaiDuration(sec)}-${res}`] ?? t[`${uaiDuration(sec)}-480p`];
}

function uaiError(status: number, d: any) {
  const code = String(d?.error?.code || d?.error_code || d?.code || "");
  if (status === 401 || status === 403) return `${LABEL} is not available right now — please contact the admin.`;
  if (code === "CONTENT_POLICY") return "The edit was rejected by moderation — try different wording (nothing was charged)";
  if (code === "INSUFFICIENT_BALANCE" || status === 402) return `${LABEL} is temporarily unavailable (provider balance) — please contact the admin.`;
  if (status === 429) return `${LABEL} is busy — try again in a minute`;
  const msg = String(d?.error?.message || d?.message || (typeof d?.error === "string" ? d.error : "") || "").replace(/universe\s*ai|universeai(\.id)?|seedance[\w.\s-]*|https?:\/\/\S+/gi, "engine").slice(0, 160);
  return `${LABEL} error (${status}${msg ? ": " + msg : ""})`;
}

async function call(path: string, key: string, body?: unknown, idem?: string, timeout = 45000) {
  const res = await fetch(BASE + path, {
    method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(timeout),
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(idem ? { "Idempotency-Key": idem.slice(0, 64) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let d: any; try { d = JSON.parse(text); } catch { d = { raw: text.slice(0, 200) }; }
  if (!res.ok) throw new Error(uaiError(res.status, d));
  return d?.data ?? d;
}

export async function submitUaiEdit(key: string, r: { video: string; prompt: string; images?: string[]; sec: number; res: "480p" | "720p"; aspect?: string; idem?: string }): Promise<{ id: string; costRp: number }> {
  const body: Record<string, unknown> = {
    model: modelFor(r.aspect), mode: "video-to-video", video: r.video, prompt: r.prompt.slice(0, 15000),
    // API mahu rentetan ("15" / "30"); nombor diabaikan → lalai 15 s
    duration: String(uaiDuration(r.sec)), resolution: r.res, aspect: r.aspect === "9:16" ? "9:16" : r.aspect && r.aspect !== "16:9" && modelFor(r.aspect) === PRO ? r.aspect : "16:9",
  };
  const imgs = (r.images || []).filter((x) => /^https:\/\//.test(x)).slice(0, 10);
  if (imgs.length) body.images = imgs;
  // Universe memuat turun video semasa permintaan dihantar — boleh lambat. Tunggu lebih lama, dan jika
  // sambungan terputus, hantar semula dengan Idempotency-Key yang SAMA (tugasan sedia ada dipulangkan, tiada caj berganda).
  const idem = r.idem || `swd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let d: any, last: any;
  for (let k = 0; k < 3 && !d; k++) {
    try { d = await call("/generate", key, body, idem, 150000); }
    catch (e: any) { last = e; if (!/abort|timeout|fetch failed|network|ECONN|socket/i.test(String(e?.name || "") + String(e?.message || ""))) throw e; }
  }
  if (!d) throw last || new Error(`${LABEL} did not respond`);
  const id = String(d?.id || "");
  if (!id) throw new Error(`${LABEL} did not return a task id`);
  return { id, costRp: Number(d?.cost_rupiah) || uaiEstimateRp(r.sec, r.res, r.aspect) };
}

export type UaiState = { state: "running" | "done" | "failed"; url?: string; error?: string; costRp?: number };
export async function uaiStatus(key: string, id: string): Promise<UaiState> {
  const d = await call(`/tasks/${encodeURIComponent(id)}`, key);
  const s = String(d?.status || "").toLowerCase();
  if (s === "succeeded" || s === "completed" || s === "success") {
    const url = d?.output_url || (Array.isArray(d?.output_urls) ? d.output_urls[0] : "");
    if (!url) return { state: "failed", error: d?.output_expired ? "the result expired" : `${LABEL} finished but returned no video` };
    return { state: "done", url: String(url).startsWith("/") ? UAI_ORIGIN + url : String(url), costRp: Number(d?.cost_rupiah) || undefined };
  }
  if (s === "failed" || s === "error" || s === "cancelled") {
    const code = String(d?.error_code || "");
    return { state: "failed", error: code === "CONTENT_POLICY" ? "rejected by moderation — try different wording" : String(d?.error || "the edit failed").replace(/universe\s*ai|seedance[\w.\s-]*/gi, "engine").slice(0, 160) };
  }
  return { state: "running" };
}

export async function downloadUai(key: string, url: string): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Invalid result URL");
  const res = await fetch(u, { signal: AbortSignal.timeout(180000), headers: u.origin === UAI_ORIGIN ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new Error(`Result download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}
