// SWD Fix — baiki satu shot yang sudah siap (tukar watak / prop) melalui model "recreate" cinAPI.
// Docs: https://cinai.app/en/m/recreate?tab=api — POST /api/v1/calls → poll GET /api/v1/calls/{id}
// Kunci API milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { houseKey, usdToCredits } from "./userkey";

export const CIN_COOKIE = "cin_key";
const BASE = "https://cinai.app/api/v1";
export const NO_CIN = "SWD Cinema is not available right now — please contact the admin.";

// smart_edit = Seedance 2.5 Smart Edit (cinAPI "dm-seedance-2-5-edit"): sunting video sedia ada ikut arahan teks
// (tukar latar / cahaya / pakaian, tambah / buang objek) — gerakan, panjang & nisbah aspek kekal. 0–4 gambar rujukan pilihan.
export type FixMode = "object_swap" | "creative_remix" | "smart_edit";
export type FixRes = "480p" | "720p";
// Kredit per saat video rujukan (1 kredit ≈ $0.01); Object swap dikira dua kali ganda
const RATE: Record<FixRes, number> = { "480p": 11.6, "720p": 25.4 };
// Smart Edit (GET /api/v1/models/dm-seedance-2-5-edit): 21 kredit/s @480p, 35 kredit/s @720p
export const EDIT_RATE: Record<FixRes, number> = { "480p": 21, "720p": 35 };
export const EDIT_SLUG = "dm-seedance-2-5-edit";
export const fixCredits = (sec: number, mode: FixMode, res: FixRes) =>
  mode === "smart_edit" ? Math.ceil(Math.round(sec) * EDIT_RATE[res]) : Math.ceil(Math.round(sec) * RATE[res] * (mode === "object_swap" ? 2 : 1));
export const FIX_MIN = 4, FIX_MAX = 30;

export function cinKey(): string | null {
  return houseKey(["CINAI_API_KEY", "SWD_FIX_API_KEY"], CIN_COOKIE);
}
// Kos pembekal 1 kredit ≈ $0.005 → kredit Swdbot (termasuk markup)
export const CIN_USD = 0.005;
export const cinToSwd = (cinCredits: number) => usdToCredits(cinCredits * CIN_USD);

// Jangan dedahkan nama pembekal sebenar dalam mesej yang dilihat pengguna
const scrub = (m: string) => String(m || "").replace(/cin\s*api|cinai(\.app)?|seedance|bytedance|dreamina|https?:\/\/\S+/gi, "SWD").slice(0, 200);
function cinError(status: number, d: any) {
  if (status === 401) return "SWD service is not available right now — please contact the admin";
  if (status === 402) return "SWD service is temporarily unavailable — please contact the admin (nothing was charged)";
  if (status === 403) return "This SWD feature is not available right now — please contact the admin";
  if (status === 429) return "SWD is busy — try again in a minute";
  if (status === 503) return "SWD is temporarily unavailable — try again later";
  return `SWD error (${status}${d?.msg ? ": " + scrub(d.msg) : ""})`;
}

// Jawapan cinAPI: POST /calls → data.call; GET /calls/{id} boleh jadi data.call ATAU objek Call terus dalam data
function callOf(d: any): any {
  if (d?.data?.call) return d.data.call;
  if (d?.data && typeof d.data === "object" && ("status" in d.data || "output" in d.data)) return d.data;
  if (d && typeof d === "object" && "status" in d && "id" in d) return d;
  return {};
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

// Model edit menjana runut bunyi sendiri; muzik boleh gagal semakan hak cipta → minta bunyi suasana sahaja
// (audio asal klip tetap digunakan semasa dicantum semula)
const NO_MUSIC = " Ambient sound only, no music, no singing.";
export const RETRYABLE = /temporarily|unavailable|busy|copyright|rate limit|timeout|took too long|try again/i;
export async function submitFix(key: string, r: { video: string; images: string[]; prompt?: string; mode: FixMode; res: FixRes }): Promise<{ id: string; price?: number }> {
  r = { ...r, prompt: `${(r.prompt || "").trim().slice(0, 1450)}${NO_MUSIC}` };
  let model = "recreate", input: Record<string, unknown>;
  if (r.mode === "smart_edit") {
    // Port input: video_urls (1 MP4, 4–30 s), prompt (wajib, ≤2000), image_urls (0–4, pilihan), resolution
    model = EDIT_SLUG;
    input = { video_urls: [r.video], prompt: (r.prompt || "").trim().slice(0, 2000), resolution: r.res };
    if (r.images.length) input.image_urls = r.images.slice(0, 4);
  } else {
    input = { video_urls: r.video, image_urls: r.images.slice(0, 4), mode: r.mode, resolution: r.res };
    if (r.prompt?.trim()) input.prompt = r.prompt.trim().slice(0, 1500);
  }
  const { status, d } = await call("/calls", key, { model, input });
  if (status !== 200 && status !== 201 && status !== 202) throw new Error(cinError(status, d));
  const id = d?.data?.call?.id;
  if (!id) throw new Error("SWD did not return a job id");
  return { id: String(id), price: Number(d?.data?.call?.price_credits) || undefined };
}

export async function fixStatus(key: string, id: string): Promise<{ state: "running" | "done" | "failed"; url?: string; error?: string; charged?: number }> {
  const { status, d } = await call(`/calls/${encodeURIComponent(id)}`, key);
  if (status !== 200) {
    if (status === 404) return { state: "failed", error: "SWD job not found" };
    throw new Error(cinError(status, d));
  }
  const c = callOf(d);
  const st = String(c.status || "").toLowerCase();
  if (st === "succeeded") {
    const url = c.output?.resultUrls?.[0] || c.output?.url;
    return url ? { state: "done", url: String(url), charged: Number(c.credits_charged) || undefined } : { state: "failed", error: "SWD finished without a video" };
  }
  if (st === "failed" || st === "canceled") return { state: "failed", error: scrub(c.error || st) + " (credits refunded)" };
  return { state: "running" };
}

export async function downloadFix(key: string, url: string): Promise<Buffer> {
  // Fail hasil dihoskan oleh pembekal; cuba dengan kunci dahulu, kemudian tanpa kunci (URL awam)
  // cinAPI memulangkan resultUrls relatif (cth "/api/v1/media/…") → jadikan URL penuh
  url = new URL(url, "https://cinai.app").toString();
  for (const auth of [true, false]) {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(180000), headers: auth ? { Authorization: `Bearer ${key}` } : {} });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }
  throw new Error("Could not download the fixed shot");
}

// ── SWD Cinema (cinAPI "dm-seedance-2-5-draft") — enjin babak untuk Drama & Long Film ──
// Docs: https://cinai.app/en/m/dm-seedance-2-5-draft?tab=api · 480p sahaja · 4–30 s · rujukan sehingga 30 imej + 10 audio.
// Harga (GET /api/v1/models/dm-seedance-2-5-draft): 8.18 kredit sesaat @480p (5 s = 41, 30 s ≈ 246; 1 kredit ≈ $0.005).
// Dibayar daripada baki kunci SWD Fix pengguna (kunci yang sama dengan Fix shot), BUKAN kredit Swdbot.
export const CIN_DRAFT = "swd:cinema";
const DRAFT_SLUG = "dm-seedance-2-5-draft";
export const isCin = (id?: string | null) => !!id && (id.startsWith("cinai:") || id.startsWith("swd:"));
export const DRAFT_RATE = 8.18;
export const draftCredits = (sec: number) => Math.ceil(Math.max(4, Math.min(30, Math.round(sec))) * DRAFT_RATE);
export const CIN_WALLET = undefined as string | undefined; // dibayar dengan kredit Swdbot

// Bentuk sama seperti VideoModel Swdbot supaya enjin filem boleh memilihnya seperti model lain
export function cinDraftModel() {
  const durations = Array.from({ length: 27 }, (_, k) => k + 4);
  return {
    id: CIN_DRAFT, name: "SWD Cinema · 480p · up to 30 s scenes",
    params: ["prompt", "image_urls", "audio_urls", "duration", "aspect_ratio", "resolution"],
    credits: cinToSwd(draftCredits(30)), imageMax: { image_urls: 9 }, maxImages: 9,
    durations, resolutions: ["480p"], aspects: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"], required: [] as string[],
    pricing: Object.fromEntries(durations.flatMap((s) => [[String(s), cinToSwd(draftCredits(s))], [`480p:${s}`, cinToSwd(draftCredits(s))]])) as Record<string, number>,
    promptMax: 15000,
  };
}

// Mesej ralat babak: sertakan kod status supaya enjin filem boleh bezakan 429 (cuba kemudian) / 402 & 401 (henti)
function draftError(status: number, d: any) {
  if (status === 401) return "SWD Cinema is not available right now (401) — please contact the admin";
  if (status === 402) return "SWD Cinema is temporarily unavailable (402) — please contact the admin (nothing was charged)";
  if (status === 403) return "SWD Cinema is not available right now (403) — please contact the admin";
  if (status === 429) return "SWD Cinema is busy (429) — will retry shortly";
  if (status === 503) return "SWD Cinema is temporarily unavailable (503)";
  return `SWD Cinema error (${status}${d?.msg ? ": " + scrub(d.msg) : ""})`;
}

export async function submitDraft(key: string, r: { prompt: string; images: string[]; audio?: string[]; duration: number; aspect: string; idem: string }): Promise<{ id: string; price?: number }> {
  const images = r.images.filter(Boolean).slice(0, 30), audio = (r.audio || []).filter(Boolean).slice(0, 10);
  const aspect = ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"].includes(r.aspect) ? r.aspect : "16:9";
  const input: Record<string, unknown> = {
    prompt: r.prompt.slice(0, 15000),
    // Gambar watak/lokasi ialah RUJUKAN (bukan bingkai pertama) → mod berbilang rujukan; tanpa fail → teks sahaja
    mode: images.length || audio.length ? "m2v" : "t2v",
    aspect_ratio: aspect, resolution: "480p", duration: Math.max(4, Math.min(30, Math.round(r.duration))), n: "1",
  };
  if (images.length) input.image_urls = images;
  if (audio.length) input.audio_urls = audio;
  const { status, d } = await call("/calls", key, { model: DRAFT_SLUG, input });
  if (status !== 200 && status !== 201 && status !== 202) throw new Error(draftError(status, d));
  const id = d?.data?.call?.id;
  if (!id) throw new Error("SWD Cinema did not return a job id");
  return { id: String(id), price: Number(d?.data?.call?.price_credits) || undefined };
}

export async function draftStatus(key: string, id: string): Promise<{ state: "running" | "done" | "failed"; url?: string; error?: string; charged?: number }> {
  const { status, d } = await call(`/calls/${encodeURIComponent(id)}`, key);
  if (status !== 200) {
    if (status === 404) return { state: "failed", error: "SWD Cinema job not found" };
    throw new Error(draftError(status, d));
  }
  const c = callOf(d);
  const st = String(c.status || "").toLowerCase();
  if (st === "succeeded") {
    const url = c.output?.resultUrls?.[0] || c.output?.url;
    return url ? { state: "done", url: String(url), charged: Number(c.credits_charged) || undefined } : { state: "failed", error: "SWD Cinema finished without a video" };
  }
  if (st === "failed" || st === "canceled") return { state: "failed", error: `SWD Cinema: ${scrub(c.error || st)} (credits refunded)` };
  // Status tidak dikenali / jawapan tanpa status → paparkan supaya mudah dikesan (babak tidak digagalkan)
  if (st !== "queued" && st !== "running") return { state: "running", error: `Waiting for SWD Cinema (status: ${scrub(st || "unknown")})` };
  return { state: "running" };
}
