// SWD Voice (ByteDance BytePlus) melalui SWD Voice — jana dialog, naratif, SFX & muzik bagi setiap babak.
// Docs: https://api.nereo.io/models/byteplus/seed-audio-1.5/text-to-audio
// Kunci API SWD Voice milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { cleanKey } from "./userkey";

export const NEREO_COOKIE = "nereo_key";
export const NEREO_ORIGIN = "https://api.nereo.io";
const BASE = `${NEREO_ORIGIN}/api/v1`;
export const AUDIO_PER_SEC_USD = 0.003125; // Teks ke Audio, dibilkan ikut saat
export const NO_NEREO = "Please connect your SWD Voice API key first (🔑 API Key menu) for SWD Voice sound.";

export function nereoKey(): string | null {
  try {
    const v = cookies().get(NEREO_COOKIE)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}

const ERR: Record<string, string> = {
  INSUFFICIENT_BALANCE: "Insufficient SWD Voice balance — top up your SWD Voice account",
  NSFW: "Rejected by SWD Voice moderation (charge refunded)",
  GENERATION_FAILED: "SWD Voice failed to generate (charge refunded)",
  MEDIA_UNREADABLE: "Voice reference file could not be read",
};
function nereoError(status: number, d: any) {
  const code = String(d?.error?.code || d?.code || d?.error || "");
  if (status === 401 || status === 403) return "SWD Voice API key rejected — check it in the 🔑 API Key menu";
  const known = Object.keys(ERR).find((k) => code.includes(k) || JSON.stringify(d || {}).includes(k));
  if (known) return ERR[known];
  const msg = d?.error?.message || d?.message || (typeof d?.error === "string" ? d.error : "");
  // Jangan dedahkan nama enjin/pembekal sebenar dalam mesej ralat yang dilihat pengguna
  const clean = String(msg).replace(/seed[\s_-]*audio[\s_-]*[\d.]*|byteplus|bytedance|doubao|volc\w*|nereo(\.io)?|https?:\/\/\S+/gi, "voice engine").slice(0, 160);
  return `SWD Voice error (${status}${msg ? ": " + clean : ""})`;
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
  let d: any; try { d = JSON.parse(text); } catch { d = { raw: text.slice(0, 200) }; }
  if (!res.ok) throw new Error(nereoError(res.status, d));
  return d;
}

// Sahkan kunci tanpa caj: minta anggaran harga
export async function checkNereoKey(key: string) {
  const d = await call("/estimate/byteplus/seed-audio-1.5/text-to-audio", key, { prompt: "Quiet room tone.", duration: 5 });
  return d;
}

export interface AudioReq { prompt: string; duration: number; reference_audio_urls?: string[]; speech_rate?: number }
export async function submitAudio(key: string, r: AudioReq): Promise<{ requestId: string; statusUrl: string }> {
  const body: Record<string, unknown> = { prompt: r.prompt.slice(0, 3000), duration: Math.max(1, Math.min(360, Math.round(r.duration))), output_format: "mp3", sample_rate: 44100 };
  if (r.reference_audio_urls?.length) body.reference_audio_urls = r.reference_audio_urls.slice(0, 6);
  if (r.speech_rate) body.speech_rate = r.speech_rate;
  const d = await call("/byteplus/seed-audio-1.5/text-to-audio", key, body);
  const requestId = String(d?.request_id ?? d?.id ?? "");
  let statusUrl = String(d?.status_url ?? "");
  if (statusUrl && statusUrl.startsWith("/")) statusUrl = NEREO_ORIGIN + statusUrl;
  if (!statusUrl && requestId) statusUrl = `${BASE}/requests/${encodeURIComponent(requestId)}`;
  if (!statusUrl) throw new Error("SWD Voice did not return a status_url");
  return { requestId, statusUrl };
}

// Pisahkan audio kepada trek (vokal / muzik latar) — untuk buang sebarang suara manusia daripada muzik latar
export async function submitStems(key: string, audioUrl: string, prompt = "Separate this audio into two tracks: all vocals, and background music."): Promise<{ statusUrl: string }> {
  const d = await call("/byteplus/seed-audio-1.5/stem-separation", key, { audio_url: audioUrl, prompt, output_format: "mp3", sample_rate: 44100 });
  const requestId = String(d?.request_id ?? d?.id ?? "");
  let statusUrl = String(d?.status_url ?? "");
  if (statusUrl && statusUrl.startsWith("/")) statusUrl = NEREO_ORIGIN + statusUrl;
  if (!statusUrl && requestId) statusUrl = `${BASE}/requests/${encodeURIComponent(requestId)}`;
  if (!statusUrl) throw new Error("SWD Voice did not return a status_url");
  return { statusUrl };
}

export type AudioState = { state: "running" | "completed" | "failed"; url?: string; urls?: string[]; error?: string };
export async function audioStatus(key: string, statusUrl: string): Promise<AudioState> {
  const u = new URL(statusUrl);
  if (u.origin !== NEREO_ORIGIN) throw new Error("Invalid SWD Voice status_url");
  const res = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${key}`, Accept: "application/json" } });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error(nereoError(res.status, d));
    return { state: "failed", error: nereoError(res.status, d) };
  }
  const s = String(d?.status || "").toLowerCase();
  if (s === "queued" || s === "in_progress" || s === "processing" || s === "pending" || !s) return { state: "running" };
  if (s === "completed" || s === "succeeded" || s === "success") {
    const outs: any[] = Array.isArray(d?.outputs) ? d.outputs : [];
    const first = outs.find((o) => /\.(mp3|wav|ogg|opus)(\?|$)/i.test(String(o?.url || o))) || outs[0];
    const url = typeof first === "string" ? first : first?.url;
    const all = outs.map((o) => (typeof o === "string" ? o : o?.url)).filter(Boolean).map(String);
    const aud = all.filter((x) => /\.(mp3|wav|ogg|opus|m4a|flac)(\?|$)/i.test(x));
    const urls = aud.length ? aud : all;
    return url ? { state: "completed", url: String(url), urls } : { state: "failed", error: "SWD Voice finished but returned no audio file" };
  }
  return { state: "failed", error: nereoError(200, d) };
}

export async function downloadAudio(key: string, url: string): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Invalid audio URL");
  const res = await fetch(u, { signal: AbortSignal.timeout(120000), headers: u.origin === NEREO_ORIGIN ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new Error(`Audio download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

// ===== Video lip sync (BytePlus) — gerak bibir video sedia ada diselaraskan dengan audio =====
// Docs: https://api.nereo.io/docs/models/byteplus/video-lip-sync/lip-sync
export interface LipReq { video_url: string; audio_url: string; separate_vocal?: boolean; mode?: "lite" | "basic" }
const lipBody = (r: LipReq) => ({ video_url: r.video_url, audio_url: r.audio_url, separate_vocal: r.separate_vocal ?? true, ...(r.mode ? { mode: r.mode } : {}) });
export async function submitLipsync(key: string, r: LipReq): Promise<{ statusUrl: string }> {
  const d = await call("/byteplus/video-lip-sync/lip-sync", key, lipBody(r));
  let statusUrl = String(d?.status_url ?? "");
  if (statusUrl && statusUrl.startsWith("/")) statusUrl = NEREO_ORIGIN + statusUrl;
  if (!statusUrl && d?.request_id) statusUrl = `${BASE}/requests/${encodeURIComponent(String(d.request_id))}/status`;
  if (!statusUrl) throw new Error("SWD Voice did not return a status_url");
  return { statusUrl };
}
export async function estimateLipsync(key: string, r: LipReq): Promise<number | null> {
  const d = await call("/estimate/byteplus/video-lip-sync/lip-sync", key, lipBody(r));
  const v = Number(d?.price_usd ?? d?.estimated_price ?? d?.price ?? d?.cost ?? d?.amount ?? d?.estimate?.price);
  return Number.isFinite(v) ? v : null;
}
export async function videoStatus(key: string, statusUrl: string): Promise<AudioState> {
  const u = new URL(statusUrl);
  if (u.origin !== NEREO_ORIGIN) throw new Error("Invalid SWD Voice status_url");
  const res = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${key}`, Accept: "application/json" } });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error(nereoError(res.status, d));
    return { state: "failed", error: nereoError(res.status, d) };
  }
  const s = String(d?.status || "").toLowerCase();
  if (s === "queued" || s === "in_progress" || s === "processing" || s === "pending" || !s) return { state: "running" };
  if (s === "completed" || s === "succeeded" || s === "success") {
    const outs: any[] = Array.isArray(d?.outputs) ? d.outputs : [];
    const first = outs.find((o) => /video|mp4/i.test(String(o?.mime_type || o?.url || o))) || outs[0];
    const url = typeof first === "string" ? first : first?.url;
    return url ? { state: "completed", url: String(url) } : { state: "failed", error: "SWD Voice finished but returned no video" };
  }
  return { state: "failed", error: nereoError(200, d) };
}
