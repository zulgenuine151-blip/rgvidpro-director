// Seed Audio 1.5 (ByteDance BytePlus) melalui Nereo — jana dialog, naratif, SFX & muzik bagi setiap babak.
// Docs: https://api.nereo.io/models/byteplus/seed-audio-1.5/text-to-audio
// Kunci API Nereo milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { cleanKey } from "./userkey";

export const NEREO_COOKIE = "nereo_key";
export const NEREO_ORIGIN = "https://api.nereo.io";
const BASE = `${NEREO_ORIGIN}/api/v1`;
export const AUDIO_PER_SEC_USD = 0.003125; // Teks ke Audio, dibilkan ikut saat
export const NO_NEREO = "Sila sambung kunci API Nereo anda dahulu (menu 🔑 Kunci API) untuk bunyi Seed Audio 1.5.";

export function nereoKey(): string | null {
  try {
    const v = cookies().get(NEREO_COOKIE)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}

const ERR: Record<string, string> = {
  INSUFFICIENT_BALANCE: "Baki Nereo tidak mencukupi — tambah baki di akaun Nereo anda",
  NSFW: "Ditolak oleh moderasi Nereo (caj dipulangkan)",
  GENERATION_FAILED: "Seed Audio gagal menjana (caj dipulangkan)",
  MEDIA_UNREADABLE: "Fail rujukan suara tidak dapat dibaca",
};
function nereoError(status: number, d: any) {
  const code = String(d?.error?.code || d?.code || d?.error || "");
  if (status === 401 || status === 403) return "Kunci API Nereo ditolak — semak semula di menu 🔑 Kunci API";
  const known = Object.keys(ERR).find((k) => code.includes(k) || JSON.stringify(d || {}).includes(k));
  if (known) return ERR[known];
  const msg = d?.error?.message || d?.message || (typeof d?.error === "string" ? d.error : "");
  return `Ralat Nereo (${status}${msg ? ": " + String(msg).slice(0, 160) : ""})`;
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
  if (!statusUrl) throw new Error("Nereo tidak pulangkan status_url");
  return { requestId, statusUrl };
}

export type AudioState = { state: "running" | "completed" | "failed"; url?: string; error?: string };
export async function audioStatus(key: string, statusUrl: string): Promise<AudioState> {
  const u = new URL(statusUrl);
  if (u.origin !== NEREO_ORIGIN) throw new Error("status_url Nereo tidak sah");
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
    return url ? { state: "completed", url: String(url) } : { state: "failed", error: "Nereo siap tetapi tiada fail audio" };
  }
  return { state: "failed", error: nereoError(200, d) };
}

export async function downloadAudio(key: string, url: string): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("URL audio tidak sah");
  const res = await fetch(u, { signal: AbortSignal.timeout(120000), headers: u.origin === NEREO_ORIGIN ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new Error(`Muat turun audio gagal (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}
