// Adapter REST SWD BOT API — https://api.swdbot.io/docs
// Base: https://api.swdbot.io/api/v1 · Auth: Authorization: Bearer swd_xxx (backend sahaja)

const ORIGIN = "https://api.swdbot.io";
const BASE = (process.env.SWDBOT_API_BASE || `${ORIGIN}/api/v1`).replace(/\/$/, "");
const UA = "RGVidPro-Director/1.0";

import { userKey, NO_KEY, ownerOf } from "./userkey";
import { notify } from "./notices";
import { LIP_RATE } from "./swdPrice";
import { uaiKey, uaiStatus, downloadUai, UAI_ORIGIN } from "./universe";

// Setiap panggilan guna kunci API pengguna yang sedang log masuk (kredit mereka sendiri)
function key() {
  const k = userKey();
  if (!k) throw new Error(NO_KEY);
  return k;
}

async function call(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Bearer ${key()}`, Accept: "application/json", "User-Agent": UA, ...(init.headers || {}) },
  });
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
  if (!res.ok) {
    const msg: Record<number, string> = {
      401: "Your Swdbot API key was rejected — check it in the 🔑 API Key menu", 402: "Insufficient Swdbot credits — top up your Swdbot account",
      429: "Too many requests / concurrent jobs — try again shortly", 502: "Swdbot is busy, try again", 503: "Swdbot is busy, try again",
    };
    throw new Error(`${msg[res.status] || "Swdbot error"} (${res.status}${data?.error ? ": " + data.error : ""})`);
  }
  return data;
}

export interface GenerateInput {
  idempotencyKey: string;
  model: string;
  prompt: string;
  duration?: number;
  aspect_ratio?: string;
  resolution?: string;
  image_urls?: string[]; // gambar rujukan (sehingga 9), ikut had model
  negative_prompt?: string;
  extra?: Record<string, unknown>; // parameter tambahan (cth video_urls) — ditapis ikut input_schema
}

// POST /videos — body mesti TEPAT {model, parameters}
export async function generate(input: GenerateInput): Promise<{ jobId: string; raw: any }> {
  if (input.model === MUSE2) return generateMuse2(input);
  const { idempotencyKey, model, image_urls, extra, ...p } = input;
  // Hanya hantar parameter yang wujud dalam input_schema model (Swdbot tolak parameter asing)
  let allowed: string[] | null = null;
  let info: VideoModel | undefined;
  try { info = (await videoModels()).find((m) => m.id === model); allowed = info?.params || null; } catch {}
  // Muatkan prompt dalam had model (cth babak panjang dari Claude) — elak "400: Invalid length: prompt"
  if (typeof p.prompt === "string") p.prompt = fitPrompt(p.prompt, info?.promptMax ?? DEFAULT_PROMPT_MAX);
  if (typeof p.negative_prompt === "string" && info?.promptMax) p.negative_prompt = p.negative_prompt.slice(0, info.promptMax);
  const parameters: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "" && (!allowed || allowed.includes(k))) parameters[k] = v;
  for (const [k, v] of Object.entries(extra || {})) if (v !== undefined && (!allowed || allowed.includes(k))) parameters[k] = v;
  const imgs = (image_urls || []).filter(Boolean);
  if (imgs.length && !Object.keys(extra || {}).some((k) => k.includes("image"))) {
    const has = (k: string) => !allowed || allowed.includes(k);
    const cap = (k: string) => info?.imageMax[k] ?? 9;
    if (has("image_urls")) parameters.image_urls = imgs.slice(0, cap("image_urls"));
    else if (has("reference_image_urls")) parameters.reference_image_urls = imgs.slice(0, cap("reference_image_urls"));
    else {
      // Model satu gambar sahaja (bingkai pertama)
      const single = ["start_image_url", "start_frame_url", "image_url"].find(has);
      if (single) parameters[single] = imgs[0];
    }
  }
  const data = await call("/videos", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ model, parameters }),
  });
  const jobId = data?.id ?? data?.job?.id ?? data?.job_id;
  if (!jobId) throw new Error("Swdbot did not return a job id");
  return { jobId: String(jobId), raw: data };
}

export type JobState = "queued" | "processing" | "completed" | "failed";

// GET /jobs/{id} — status: submitting | processing | review | completed | failed
export async function jobStatus(jobId: string): Promise<{ state: JobState; progress?: number; mediaPath?: string; error?: string; eta?: number; charged?: number | null; reserved?: number | null; settled?: boolean }> {
  if (jobId.startsWith("s6:")) return s6Status(jobId.slice(3));
  if (jobId.startsWith("s5:")) return s5Status(jobId.slice(3));
  const j = await call(`/jobs/${encodeURIComponent(jobId)}`);
  const s = String(j?.status || "").toLowerCase();
  const state: JobState = s === "completed" ? "completed" : s === "failed" ? "failed" : s === "submitting" ? "queued" : "processing";
  const first = Array.isArray(j?.result_urls) ? j.result_urls[0] : undefined;
  return {
    state,
    progress: typeof j?.progress === "number" ? Math.round(j.progress) : undefined,
    eta: typeof j?.eta_seconds === "number" ? j.eta_seconds : undefined,
    mediaPath: typeof first === "string" ? first : first?.url,
    error: state === "failed" ? String(j?.error || "Generation failed (credits refunded)") : undefined,
    // Kredit: reserved_credits dipegang semasa hantar; charged_credits = kos sebenar bila billing_status "settled"
    charged: j?.charged_credits == null ? null : Number(j.charged_credits),
    reserved: j?.reserved_credits == null ? null : Number(j.reserved_credits),
    settled: String(j?.billing_status || "") === "settled",
  };
}

// Muat turun hasil: laluan relatif + kunci API (hanya ke origin Swdbot)
export async function downloadResult(jobId: string, mediaPath?: string): Promise<Response> {
  if (jobId.startsWith("s6:")) return s6Download(jobId.slice(3), mediaPath);
  if (jobId.startsWith("s5:")) return s5Download(mediaPath);
  const url = new URL(mediaPath || `/api/v1/jobs/${encodeURIComponent(jobId)}/media/0`, ORIGIN);
  const sameOrigin = url.origin === ORIGIN;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(180000),
    headers: sameOrigin ? { Authorization: `Bearer ${key()}`, "User-Agent": UA } : { "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`Video download failed (${res.status})`);
  return res;
}

// POST /uploads?kind=image — body bait mentah (bukan multipart)
export async function uploadImage(dataUri: string, filename: string): Promise<string> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUri);
  if (!m) throw new Error("Unsupported image format (use JPG/PNG/WEBP)");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > 10 * 1024 * 1024) throw new Error("Image exceeds 10 MB");
  const data = await call("/uploads?kind=image", {
    method: "POST",
    headers: { "Content-Type": m[1], "X-Filename": encodeURIComponent(filename) },
    body: bytes,
  });
  if (!data?.url) throw new Error("Upload failed: no URL");
  return String(data.url);
}

// POST /uploads?kind=video|image — bait mentah; URL tamat tempoh selepas 7 hari
export async function uploadFile(bytes: Buffer, contentType: string, kind: "video" | "image" | "audio", filename: string): Promise<string> {
  const data = await call(`/uploads?kind=${kind}`, {
    method: "POST",
    headers: { "Content-Type": contentType, "X-Filename": encodeURIComponent(filename) },
    body: new Uint8Array(bytes),
  });
  if (!data?.url) throw new Error("Upload failed: no URL");
  return String(data.url);
}

// ===== Lip-sync (POST /lipsync): video muka + audio suara → video yang bibirnya ikut audio =====
// Tiada prompt; harga ikut panjang audio input. Senarai ikut keutamaan (yang pertama dicuba dahulu, seterusnya sandaran).
// Harga (api.swdbot.io/docs, Dis 2026): bytedance RM0.167/s, pixverse RM0.224/s · 1 kredit = RM0.25
// Music Video lip-sync: sync-lipsync-3 sahaja — ia ubah mulut sahaja; muka, pakaian & babak kekal (diuji 15 Dis, job #118 shot 7).
// bytedance / pixverse / kling menjana semula video (muka & pakaian berubah), jadi tidak digunakan.
export const LIPSYNC_MODELS = ["sync-lipsync-3"] as const;
export const LIPSYNC_MAX_TRIES = 2;
// sync-lipsync-3: modal ≈RM0.544/s (sync-3 $0.133/s) + 30% ≈ RM0.71/s ≈ 2.94 kredit/s (15 Dis 2026)
export const LIPSYNC_CREDITS_PER_SEC: Record<string, number> = { "sync-lipsync-3": LIP_RATE, "bytedance-lipsync": 0.668, "pixverse-lipsync": 0.896, "kling-lipsync": 0.668 };
export const lipsyncCredits = (sec: number, model: string = LIPSYNC_MODELS[0]) => Math.ceil(sec * (LIPSYNC_CREDITS_PER_SEC[model] ?? 0.9) * 100) / 100;
export async function lipsyncJob(input: { idempotencyKey: string; model: string; video: string; audio: string }): Promise<{ jobId: string }> {
  const data = await call("/lipsync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify({ model: input.model, parameters: { video: input.video, audio: input.audio } }),
  });
  const jobId = data?.id ?? data?.job?.id ?? data?.job_id;
  if (!jobId) throw new Error("Swdbot did not return a lip-sync job id");
  return { jobId: String(jobId) };
}

export async function credits(): Promise<number> {
  const d = await call("/credits");
  return Number(d?.credits ?? 0);
}

// Senarai model video yang dibenarkan untuk kunci API ini (cache 10 minit)
export interface VideoModel {
  id: string; name: string; params: string[]; credits: number | null;
  imageMax: Record<string, number>; maxImages: number; // had gambar rujukan ikut input_schema
  durations: number[]; resolutions: string[]; aspects: string[]; required: string[];
  pricing?: Record<string, number>; // e.g. {"5": 2.86, "720p:10": 12.22} jika API beri
  promptMax?: number; // had aksara prompt (input_schema.properties.prompt.maxLength)
}
// Had rujukan audio (lip-sync) model. Seedance "fusion audio": setiap audio 2–15 s, jumlah ≤ 15 s,
// dan MESTI bersama rujukan imej/video. Di luar had ini, video dijana biasa dan suara digabung selepas itu.
export const AUDIO_REF_ERROR = /fusion audio|audio invalid|reference audio|audio.*(duration|length|seconds)/i;
export function audioRefOk(modelId: string, seconds: number, images: number): boolean {
  if (/seedance/i.test(modelId)) return seconds <= 15 && images > 0;
  return seconds <= 30;
}

// Nama parameter rujukan audio model (cth Seedance 2.x/2.5, Wan 3.0, MAGI-2) — membolehkan lip-sync kepada audio yang diberi
export function audioRefParam(m: Pick<VideoModel, "params">): string | null {
  return ["audio_urls", "reference_audio_urls", "reference_audios", "audio_url"].find((k) => m.params.includes(k))
    || m.params.find((k) => /audio/.test(k) && /url/.test(k)) || null;
}
const modelCache = new Map<string, { at: number; list: VideoModel[] }>();
export async function videoModels(): Promise<VideoModel[]> {
  const ck = ownerOf(key());
  const hit = modelCache.get(ck);
  if (hit && Date.now() - hit.at < 600000) return hit.list;
  const d = await call("/models");
  const list: VideoModel[] = (Array.isArray(d?.models) ? d.models : [])
    .filter((m: any) => String(m?.type || "").includes("video"))
    .map((m: any) => {
      const props = m?.input_schema?.properties || {};
      const dur = props.duration || {};
      let durations: number[] = Array.isArray(dur.enum) ? dur.enum.map(Number).filter((n: number) => n > 0) : [];
      if (!durations.length && typeof dur.minimum === "number" && typeof dur.maximum === "number")
        for (let n = Math.ceil(dur.minimum); n <= dur.maximum; n++) durations.push(n);
      const en = (k: string) => (Array.isArray(props[k]?.enum) ? props[k].enum.map(String) : []);
      const rc = Number(m?.reserved_credits);
      const imageMax: Record<string, number> = {};
      for (const [k, v] of Object.entries<any>(props)) if (/image_url/.test(k)) imageMax[k] = k.endsWith("urls") ? Math.min(9, Number(v?.maxItems) || 9) : 1;
      const maxImages = imageMax.image_urls ?? imageMax.reference_image_urls ?? (Object.keys(imageMax).length ? 1 : 0);
      return {
        id: String(m.id), name: String(m.name || m.id), params: Object.keys(props),
        credits: Number.isFinite(rc) ? rc : null, imageMax, maxImages, durations, resolutions: en("resolution"), aspects: en("aspect_ratio"),
        required: Array.isArray(m?.input_schema?.required) ? m.input_schema.required.map(String) : [],
        promptMax: Number(props.prompt?.maxLength) > 0 ? Number(props.prompt.maxLength) : undefined,
        pricing: m?.pricing && typeof m.pricing === "object"
          ? Object.fromEntries(Object.entries<any>(m.pricing).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number.isFinite(v)))
          : undefined,
      };
    });
  const muse = muse2Model(list);
  if (muse) list.push(muse);
  modelCache.set(ck, { at: Date.now(), list });
  return list;
}

// Had lalai jika model tidak menyatakan maxLength (selamat untuk kebanyakan model video)
const DEFAULT_PROMPT_MAX = 5000;
// Pendekkan prompt berbilang baris: potong baris PALING PANJANG dahulu (biasanya penerangan babak),
// pada hujung ayat, sehingga muat. Baris pendek (gaya, watak, dialog, arahan) dikekalkan.
export function fitPrompt(prompt: string, max: number): string {
  if (prompt.length <= max) return prompt;
  const lines = prompt.split("\n");
  for (let guard = 0; guard < 50 && lines.join("\n").length > max; guard++) {
    const over = lines.join("\n").length - max;
    let k = 0; lines.forEach((l, i) => { if (l.length > lines[k].length) k = i; });
    const l = lines[k];
    if (l.length < 160) break;
    const target = Math.max(120, l.length - over - 2);
    const cut = l.slice(0, target);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("; "), cut.lastIndexOf(", "));
    lines[k] = (end > target * 0.6 ? cut.slice(0, end + 1) : cut).trimEnd() + "…";
  }
  const out = lines.join("\n");
  return out.length <= max ? out : out.slice(0, max - 1) + "…";
}

// ── Gambar rujukan watak / lokasi: POST /images (kredit Swdbot pengguna ditolak oleh Swdbot sendiri) ──
export interface ImageModel { id: string; name: string; params: string[]; credits: number | null; aspects: string[]; resolutions: string[]; qualities?: string[]; formats?: string[] }
// Create photo: GPT Image Sunburst (ChatGPT) dahulu, kemudian model lain sebagai sandaran
const IMG_PREF = ["gpt-image-2-6-sunburst", "gpt-image-2-5-sunburst-plus", "nano-banana-2-1", "seedream-5-0-flash", "nano-banana-2-1-plus", "seedream-4-5", "qwen-image-3"];
export async function imageModel(): Promise<ImageModel | null> {
  const d = await call("/models");
  const list: ImageModel[] = (Array.isArray(d?.models) ? d.models : [])
    .filter((m: any) => String(m?.type || "").includes("image") && !String(m?.type || "").includes("video"))
    .map((m: any) => {
      const props = m?.input_schema?.properties || {};
      const en = (k: string) => (Array.isArray(props[k]?.enum) ? props[k].enum.map(String) : []);
      const rc = Number(m?.reserved_credits);
      // Harga sebenar pada 1K (reserved_credits ialah pegangan untuk pilihan paling mahal)
      const pr: [string, number][] = m?.pricing && typeof m.pricing === "object" ? Object.entries<any>(m.pricing).map(([k, v]) => [k, Number(typeof v === "object" ? v?.credits ?? v?.price : v)] as [string, number]).filter(([, v]) => Number.isFinite(v)) : [];
      const low = pr.filter(([k]) => /1k|low|per|job|default/i.test(k)).map(([, v]) => v);
      const cheap = low.length ? Math.min(...low) : pr.length ? Math.min(...pr.map(([, v]) => v)) : NaN;
      const fallback: Record<string, number> = { "gpt-image-2-6-sunburst": 0.12, "gpt-image-2-5-sunburst-plus": 0.239, "nano-banana-2-1": 0.478, "nano-banana-2-1-plus": 0.478, "seedream-5-0-flash": 0.478, "seedream-4-5": 0.598, "qwen-image-3": 0.598 };
      const credits = fallback[String(m.id)] ?? (Number.isFinite(cheap) ? cheap : Number.isFinite(rc) ? rc : null); // harga 1K yang diterbitkan Swdbot
      return { id: String(m.id), name: String(m.name || m.id), params: Object.keys(props), credits, aspects: en("aspect_ratio"), resolutions: en("resolution"), qualities: en("quality"), formats: en("output_format") };
    })
    .filter((m: ImageModel) => m.params.includes("prompt"));
  return IMG_PREF.map((id) => list.find((m) => m.id === id)).find(Boolean) || list.sort((a, b) => (a.credits ?? 99) - (b.credits ?? 99))[0] || null;
}

export async function generateImage(o: { idempotencyKey: string; prompt: string; aspect: "9:16" | "16:9" }): Promise<{ jobId: string; model: string; credits: number | null }> {
  const m = await imageModel();
  if (!m) throw new Error("No image model is available for your Swdbot key");
  const parameters: Record<string, unknown> = { prompt: o.prompt.slice(0, 3000) };
  if (m.params.includes("aspect_ratio")) parameters.aspect_ratio = !m.aspects.length || m.aspects.includes(o.aspect) ? o.aspect : m.aspects.find((a) => a === (o.aspect === "9:16" ? "2:3" : "3:2")) || m.aspects[0];
  if (m.params.includes("resolution") && m.resolutions.length) parameters.resolution = m.resolutions.find((r) => /^1k$/i.test(r)) || m.resolutions[0];
  // quality: "low" (GPT Image 2.5) atau resolusi terendah bila quality ialah senarai resolusi (GPT Image 2.6 Sunburst: 1080p…)
  if (m.params.includes("quality")) parameters.quality = !m.qualities?.length || m.qualities.includes("low") ? "low" : m.qualities[0];
  if (m.params.includes("output_format") && m.formats?.includes("jpeg")) parameters.output_format = "jpeg";
  if (m.params.includes("num_images")) parameters.num_images = 1;
  const data = await call("/images", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": o.idempotencyKey },
    body: JSON.stringify({ model: m.id, parameters }),
  });
  const jobId = data?.id ?? data?.job?.id ?? data?.job_id;
  if (!jobId) throw new Error("Swdbot did not return a job id");
  return { jobId: String(jobId), model: m.id, credits: m.credits };
}

// Caj perkhidmatan (cth Fix voice) daripada baki Swdbot pengguna — POST /charges, idempoten ikut kunci
// Swdbot hadkan satu caj kepada 50 kredit: caj yang lebih besar dipecah kepada beberapa caj (idempotency-key berasingan)
const CHARGE_MAX = 49;
export async function chargeCredits(key: string, credits: number, note: string, idem: string): Promise<{ charged: number; balance: number }> {
  const total = Math.round(credits * 1e4) / 1e4;
  if (total <= CHARGE_MAX) return chargeOnce(key, total, note, idem, true);
  const n = Math.ceil(total / CHARGE_MAX);
  let charged = 0, balance = NaN;
  for (let k = 0; k < n; k++) {
    const part = k < n - 1 ? CHARGE_MAX : Math.round((total - CHARGE_MAX * (n - 1)) * 1e4) / 1e4;
    const r = await chargeOnce(key, part, `${note} (${k + 1}/${n})`, `${idem}-p${k + 1}`, false);
    charged += r.charged; balance = r.balance;
  }
  charged = Math.round(charged * 100) / 100;
  try { notify(ownerOf(key), charged, note, `charge:${idem}`, balance); } catch {}
  return { charged, balance };
}
async function chargeOnce(key: string, credits: number, note: string, idem: string, tell: boolean): Promise<{ charged: number; balance: number }> {
  const res = await fetch(BASE + "/charges", {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json", "User-Agent": UA, "Idempotency-Key": idem },
    body: JSON.stringify({ credits: Math.round(credits * 1e4) / 1e4, note }),
  });
  const d: any = await res.json().catch(() => ({}));
  if (!res.ok) { const e: any = new Error(res.status === 402 ? "Insufficient Swdbot credits" : `Swdbot charge failed (${res.status}${d?.error ? ": " + d.error : ""})`); e.status = res.status; throw e; }
  const out = { charged: Number(d.charged) || credits, balance: Number(d.credits) };
  if (tell) { try { notify(ownerOf(key), out.charged, note, `charge:${idem}`, out.balance); } catch {} }
  return out;
}

// ───────── Muse 2.0 (UGC): Server 6 dahulu → Server 1 (katalog Swdbot) → Server 5 (MuseAI, perlu gambar, 10 s) ─────────
// Server 6: kunci API ditetapkan oleh pentadbir sahaja (env SERVER6_API_KEY di Coolify). Caj kepada pengguna: kredit tetap
// sevideo (MUSE_S6_CREDITS, lalai 1.8 ≈ RM0.45 — sama dengan harga Muse 2.0 Server 6 di swdbot.io) melalui POST /charges.
// Server 1: model katalog Swdbot (env MUSE_S1_MODEL, lalai "muse-video-2"); Swdbot caj sendiri ikut senarai harga.
// Jika Server 6 gagal (tiada kunci, ralat hantar, atau job gagal), cubaan seterusnya terus ke Server 1.
// White-label: nama & host pembekal tidak dipaparkan kepada pengguna.
export const MUSE2 = "muse-2-0";
export const MUSE_S1 = process.env.MUSE_S1_MODEL || "muse-video-2";
export const MUSE_S6_CREDITS = Number(process.env.MUSE_S6_CREDITS) > 0 ? Number(process.env.MUSE_S6_CREDITS) : 1.8;
const S6_BASE = (process.env.SERVER6_BASE_URL || "https://nexabot.id").replace(/\/+$/, "").replace(/\/api(?:\/v1)?$/i, "");
const s6Key = () => (process.env.SERVER6_API_KEY || "").trim();
const S6_DURS = [5, 10, 15, 20, 30];
const S6_ASPECTS = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];
const g6 = globalThis as any;
const s6Down: { until: number } = g6.__rgS6Down || (g6.__rgS6Down = { until: 0 }); // Server 6 tidak dapat dihubungi
const s6Failed: Map<string, number> = g6.__rgS6Failed || (g6.__rgS6Failed = new Map()); // pemilik → masa job Server 6 gagal
const S6_COOLDOWN = 10 * 60000;
const S5_EST_RP = Number(process.env.MUSE_S5_EST_RP) > 0 ? Number(process.env.MUSE_S5_EST_RP) : 4000; // anggaran kos MuseAI 10 s (Rupiah)

function muse2Model(list: VideoModel[]): VideoModel | null {
  const s1 = list.find((m) => m.id === MUSE_S1);
  if (!s6Key() && !s1 && !uaiKey()) return null;
  const per = (c: number) => Object.fromEntries(S6_DURS.flatMap((d) => [[String(d), c], [`720p:${d}`, c]]));
  const flat = s6Key() ? per(MUSE_S6_CREDITS) : s1 ? s1.pricing : per(s5Credits(S5_EST_RP));
  return {
    id: MUSE2, name: "Muse 2.0", params: ["prompt", "image_urls", "aspect_ratio", "duration", "resolution"],
    credits: s6Key() ? MUSE_S6_CREDITS : s1 ? s1.credits : s5Credits(S5_EST_RP), imageMax: { image_urls: 9 }, maxImages: 9,
    durations: S6_DURS, resolutions: ["720p"], aspects: S6_ASPECTS, required: ["prompt"], promptMax: 8000, pricing: flat,
  };
}

async function generateMuse2(input: GenerateInput): Promise<{ jobId: string; raw: any }> {
  const owner = ownerOf(key());
  const recentFail = Date.now() - (s6Failed.get(owner) || 0) < S6_COOLDOWN;
  if (s6Key() && Date.now() > s6Down.until && !recentFail) {
    try { return await s6Submit(input); }
    catch (e: any) { s6Down.until = Date.now() + 5 * 60000; console.log(`[muse2] server 6 submit failed, using server 1: ${e?.message || e}`); }
  }
  let s1Err: any = null;
  if (await hasS1()) {
    try { return await generate({ ...input, model: MUSE_S1, resolution: "720p" }); }
    catch (e: any) { s1Err = e; if (/credits|API key was rejected/i.test(String(e?.message))) throw e; console.log(`[muse2] server 1 failed, trying server 5: ${e?.message || e}`); }
  }
  // Sandaran terakhir: Server 5 (MuseAI) — perlu sekurang-kurangnya 1 gambar rujukan, 10 s sahaja
  if (uaiKey() && (input.image_urls || []).some((u) => /^https:\/\//.test(u))) {
    try { return await s5Submit(input); }
    catch (e: any) { console.log(`[muse2] server 5 failed: ${e?.message || e}`); }
  }
  if (s1Err && !/not allowed|unknown model|not found|invalid model/i.test(String(s1Err?.message))) throw s1Err;
  throw new Error("Muse 2.0 is busy right now — please try again in a few minutes or pick another model.");
}

async function hasS1(): Promise<boolean> {
  try { return (await videoModels()).some((m) => m.id === MUSE_S1); } catch { return false; }
}

// ── Server 5 (MuseAI): kunci house UAI_KEY (ditetapkan pentadbir). Caj = kos sebenar (Rupiah) + 30%, RM0.25 sekredit ──
const S5_MODEL = process.env.MUSE_S5_MODEL || "muse_ai";
const IDR_PER_MYR5 = Number(process.env.IDR_PER_MYR) > 0 ? Number(process.env.IDR_PER_MYR) : 4400;
const s5Credits = (rp: number) => Math.max(0.01, Math.ceil(((rp / IDR_PER_MYR5) * 1.3 / 0.25) * 100) / 100);
async function s5Submit(input: GenerateInput): Promise<{ jobId: string; raw: any }> {
  const images = (input.image_urls || []).filter((u) => /^https:\/\//.test(u)).slice(0, 4);
  const body = { model: S5_MODEL, mode: "image-to-video", prompt: fitPrompt(input.prompt, 7000), duration: "10", resolution: "720p",
    aspect: input.aspect_ratio === "16:9" ? "16:9" : input.aspect_ratio === "9:16" ? "9:16" : "auto", images };
  const res = await fetch(`${UAI_ORIGIN}/v1/generate`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(150000),
    headers: { Authorization: `Bearer ${uaiKey()}`, "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": input.idempotencyKey.slice(0, 64) },
    body: JSON.stringify(body),
  });
  const d: any = await res.json().catch(() => null);
  const t = d?.data ?? d;
  const id = String(t?.id || "");
  if (!res.ok || !id) throw new Error(`server 5 (${res.status}) ${String(d?.error?.message || d?.error || "").slice(0, 160)}`);
  return { jobId: `s5:${id}:${Math.round(Number(t?.cost_rupiah) || 0)}`, raw: { server: 5 } };
}
async function s5Status(ref: string): Promise<Awaited<ReturnType<typeof jobStatus>>> {
  const [id, rpRaw] = ref.split(":");
  const k = uaiKey();
  if (!k) return { state: "failed", error: "Muse 2.0 server is unavailable right now (no credits were charged)" };
  let st: Awaited<ReturnType<typeof uaiStatus>>;
  try { st = await uaiStatus(k, id); } catch { return { state: "processing", progress: 40 }; }
  if (st.state === "failed") return { state: "failed", error: "Muse 2.0 could not finish this video (no credits were charged)" };
  if (st.state !== "done") return { state: "processing", progress: 50 };
  const rp = st.costRp || Number(rpRaw) || 0;
  let charged: number | null = null;
  if (rp > 0) {
    try { charged = (await chargeOnce(key(), s5Credits(rp), "Muse 2.0 · video", `rgvid-s5-${id}`, false)).charged; }
    catch (e: any) { console.log(`[muse2] charge s5 ${id}: ${e?.message || e}`); }
  } else charged = 0;
  return { state: "completed", progress: 100, mediaPath: st.url, charged, settled: charged != null };
}
async function s5Download(mediaPath?: string): Promise<Response> {
  if (!mediaPath) throw new Error("Video download failed (no result)");
  return new Response(new Uint8Array(await downloadUai(uaiKey() || "", mediaPath)), { headers: { "Content-Type": "video/mp4" } });
}

async function toDataUri(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const u = new URL(url);
  const res = await fetch(u, { signal: AbortSignal.timeout(60000), headers: u.origin === ORIGIN ? { Authorization: `Bearer ${key()}`, "User-Agent": UA } : { "User-Agent": UA } });
  if (!res.ok) throw new Error(`reference image ${res.status}`);
  const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

async function s6Submit(input: GenerateInput): Promise<{ jobId: string; raw: any }> {
  const images = await Promise.all((input.image_urls || []).filter(Boolean).slice(0, 9).map(toDataUri));
  const want = Number(input.duration) || 10;
  const duration_sec = S6_DURS.find((d) => d >= want) ?? 30;
  const aspect_ratio = S6_ASPECTS.includes(String(input.aspect_ratio)) ? input.aspect_ratio : "9:16";
  const body: any = { model: "nexavids", mode: images.length ? "i2v" : "t2v", prompt: fitPrompt(input.prompt, 8000), aspect_ratio, duration_sec };
  if (images.length) body.images = images;
  const res = await fetch(`${S6_BASE}/api/v1/premium`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(180000),
    headers: { "Content-Type": "application/json", "x-api-key": s6Key() }, body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => null);
  const id = String(data?.job_id || data?.job?.id || data?.id || "").trim();
  if (!res.ok || !id) throw new Error(`server 6 (${res.status}) ${String(data?.error || data?.message || "").slice(0, 160)}`);
  return { jobId: `s6:${id}`, raw: { server: 6 } };
}

async function s6Status(id: string): Promise<Awaited<ReturnType<typeof jobStatus>>> {
  if (!s6Key()) return { state: "failed", error: "Muse 2.0 server is unavailable right now (no credits were charged)" };
  let r: Response;
  try { r = await fetch(`${S6_BASE}/api/v1/premium/${encodeURIComponent(id)}`, { cache: "no-store", signal: AbortSignal.timeout(25000), headers: { "x-api-key": s6Key() } }); }
  catch { return { state: "processing", progress: 30 }; }
  if (r.status === 404) { s6Failed.set(ownerOf(key()), Date.now()); return { state: "failed", error: "Muse 2.0 could not find this video (no credits were charged)" }; }
  if (!r.ok) return { state: "processing", progress: 40 };
  const d: any = await r.json().catch(() => null);
  const job = d?.job || d;
  const st = String(job?.status || "").toLowerCase();
  if (!st) return { state: "processing", progress: 30 };
  if (/^(failed|cancel+ed|error)$/.test(st)) {
    s6Failed.set(ownerOf(key()), Date.now());
    return { state: "failed", error: "Muse 2.0 could not finish this video (no credits were charged)" };
  }
  if (!/^(done|succeeded|success|completed)$/.test(st)) {
    const pct = Number(job.progress);
    return { state: st === "queued" ? "queued" : "processing", progress: Number.isFinite(pct) && pct > 0 ? Math.min(95, Math.round(pct)) : 50 };
  }
  const remote = String(job.video_url || job.storage_url || "").trim();
  // Caj tetap sekali sahaja (kunci idempoten ikut job); jika gagal, dicuba lagi pada semakan seterusnya
  let charged: number | null = null;
  try { charged = (await chargeOnce(key(), MUSE_S6_CREDITS, "Muse 2.0 · video", `rgvid-s6-${id}`, false)).charged; }
  catch (e: any) { console.log(`[muse2] charge ${id}: ${e?.message || e}`); }
  return { state: "completed", progress: 100, mediaPath: /^https:\/\//i.test(remote) ? remote : undefined, charged, reserved: MUSE_S6_CREDITS, settled: charged != null };
}

async function s6Download(id: string, mediaPath?: string): Promise<Response> {
  const res = mediaPath && /^https:\/\//i.test(mediaPath)
    ? await fetch(mediaPath, { signal: AbortSignal.timeout(180000), headers: { "User-Agent": UA } })
    : await fetch(`${S6_BASE}/api/v1/premium/${encodeURIComponent(id)}/download`, { redirect: "follow", signal: AbortSignal.timeout(180000), headers: { "x-api-key": s6Key() } });
  if (!res.ok) throw new Error(`Video download failed (${res.status})`);
  return res;
}
