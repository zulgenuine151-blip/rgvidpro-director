// SWD Music — muzik latar (instrumental sahaja) melalui API muzik ElevenLabs.
// Docs: https://elevenlabs.io/docs/api-reference/music/compose — POST /v1/music (segerak, pulangkan fail audio)
// Kunci API milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { cleanKey, houseKey } from "./userkey";

export const EL_COOKIE = "el_key";
const BASE = "https://api.elevenlabs.io/v1";
export const NO_EL = "SWD Music is not available right now — please contact the admin.";

export function elKey(): string | null {
  return houseKey(["ELEVENLABS_MUSIC_API_KEY", "ELEVENLABS_API_KEY"], EL_COOKIE);
}

// Jangan dedahkan nama pembekal sebenar dalam mesej yang dilihat pengguna
const scrub = (m: string) => String(m || "").replace(/eleven\s*labs?|elevenlabs\.io|xi-api-key|https?:\/\/\S+/gi, "SWD Music").slice(0, 200);
async function errOf(res: Response) {
  const t = await res.text().catch(() => "");
  let d: any; try { d = JSON.parse(t); } catch { d = {}; }
  const det = d?.detail;
  const status = String(det?.status || det?.code || "");
  const msg = typeof det === "string" ? det : det?.message || t.slice(0, 160);
  if (res.status === 401 && /missing_permissions/.test(status + msg)) {
    const p = /permission\s+([a-z_]+)/i.exec(String(msg))?.[1] || "";
    const name: Record<string, string> = { speech_to_text: "Speech to Text", text_to_speech: "Text to Speech", voices_write: "Voices (write)", voices_read: "Voices (read)", music_generation: "Music", user_read: "User (read)", sound_generation: "Sound Effects", audio_isolation: "Audio Isolation" };
    return { perm: true, text: `Your SWD Music key is missing the “${name[p] || p || "required"}” permission — turn it on for this key in the provider's API key settings, or use a key with full access` };
  }
  if (res.status === 401) return { text: "SWD Music API key rejected — check it in the 🔑 API Key menu" };
  if (/quota|credits|insufficient/i.test(status + msg)) return { text: "Not enough SWD Music credits — top up your SWD Music account" };
  if (res.status === 429) return { text: "SWD Music is busy — will try again" };
  return { text: `SWD Music error (${res.status}${msg ? ": " + scrub(msg) : ""})` };
}

// Sahkan kunci tanpa caj. Kunci terhad (tanpa kebenaran user_read) masih diterima — hanya kunci tidak sah ditolak.
export async function checkElKey(key: string) {
  const res = await fetch(`${BASE}/user/subscription`, { cache: "no-store", signal: AbortSignal.timeout(20000), headers: { "xi-api-key": key, Accept: "application/json" } });
  if (res.ok) return;
  const e = await errOf(res);
  if (res.status === 401 && !e.perm) throw new Error(e.text);
  if (res.status >= 500) throw new Error(e.text);
}

// Gubah muzik instrumental (3 s – 10 min). Cuba model terbaharu dahulu, kemudian model asas.
export async function composeMusic(key: string, prompt: string, sec: number): Promise<Buffer> {
  const ms = Math.round(Math.max(3, Math.min(600, sec)) * 1000);
  let last = "SWD Music failed";
  for (const model_id of ["music_v2_5", "music_v1"]) {
    const res = await fetch(`${BASE}/music?output_format=mp3_44100_128`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(300000),
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ prompt: prompt.slice(0, 4000), music_length_ms: ms, force_instrumental: true, model_id }),
    });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 2000) return buf;
      last = "SWD Music returned an empty file";
      continue;
    }
    const e = await errOf(res);
    last = e.text;
    // Model tidak dibenarkan untuk pelan ini / parameter ditolak: cuba model asas; selain itu berhenti
    if (!(res.status === 400 || res.status === 403 || res.status === 422)) break;
  }
  throw new Error(last);
}

// Jana Lagu Asli: lagu lengkap BERVOKAL — sama ada pelan komposisi (lirik pengguna) atau prompt (lirik ditulis model ikut tema).
// Jika gaya ditolak kerana hak cipta (bad_composition_plan / bad_prompt), mesej cadangan pembekal dipulangkan.
export async function composeSong(key: string, body: { plan?: unknown; prompt?: string; sec: number }): Promise<Buffer> {
  let last = "SWD Music failed";
  for (const model_id of ["music_v2_5", "music_v2"]) {
    const payload = body.plan
      ? { composition_plan: body.plan, model_id }
      : { prompt: String(body.prompt || "").slice(0, 4000), music_length_ms: Math.round(Math.max(10, Math.min(300, body.sec)) * 1000), force_instrumental: false, model_id };
    const res = await fetch(`${BASE}/music?output_format=mp3_44100_192`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(480000),
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 2000) return buf;
      last = "SWD Music returned an empty file";
      continue;
    }
    const t = await res.clone().text().catch(() => "");
    if (/bad_composition_plan|bad_prompt|copyright/i.test(t)) {
      let d: any; try { d = JSON.parse(t); } catch { d = {}; }
      const hint = d?.detail?.data?.prompt_suggestion || d?.detail?.data?.composition_plan_suggestion ? " Try describing the style without artist or song names." : "";
      throw new Error(`SWD Music can't make songs that copy a specific artist or song.${hint}`);
    }
    const e = await errOf(res);
    last = e.text;
    if (!(res.status === 400 || res.status === 403 || res.status === 422)) break;
  }
  throw new Error(last);
}

// Asingkan suara (dialog) daripada audio — muzik & kesan bunyi asal dibuang (ElevenLabs Voice Isolator)
export async function isolateVoice(key: string, audio: Buffer, name = "film-audio.mp3"): Promise<Buffer> {
  const fd = new FormData();
  fd.append("audio", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), name);
  const res = await fetch(`${BASE}/audio-isolation`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(300000), headers: { "xi-api-key": key }, body: fd });
  if (!res.ok) throw new Error((await errOf(res)).text);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2000) throw new Error("SWD Music voice isolation returned an empty file");
  return buf;
}

// Kesan bunyi & suasana (tanpa muzik, tanpa suara) untuk satu babak — 0.5–30 s (ElevenLabs Sound Effects)
export async function soundEffect(key: string, text: string, sec: number): Promise<Buffer> {
  const res = await fetch(`${BASE}/sound-generation?output_format=mp3_44100_128`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(180000),
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text: text.slice(0, 1000), duration_seconds: Math.max(0.5, Math.min(30, Math.round(sec * 10) / 10)), prompt_influence: 0.45 }),
  });
  if (!res.ok) throw new Error((await errOf(res)).text);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error("SWD Music sound effects returned an empty file");
  return buf;
}

// Kunci untuk SWD Dub: kunci pemilik laman (env ELEVENLABS_API_KEY, pengguna dicaj kredit Swdbot = kos + 20%)
// atau kunci pengguna sendiri (dibayar terus kepada pembekal, tiada caj tambahan)
export function dubKey(): { key: string; house: boolean } | null {
  const k = houseKey(["ELEVENLABS_API_KEY", "ELEVENLABS_MUSIC_API_KEY"], EL_COOKIE);
  return k ? { key: k, house: true } : null;
}
// Harga pembekal (API, USD): suara v4/multilingual $0.08 / 1K aksara; transkripsi $0.20 / jam audio
const USD_PER_CHAR = 0.08 / 1000, USD_PER_SEC = 0.2 / 3600;
const MARKUP = 1 + (Number.isFinite(Number(process.env.DUB_MARKUP_PERCENT)) && process.env.DUB_MARKUP_PERCENT ? Number(process.env.DUB_MARKUP_PERCENT) : 20) / 100;
const USD_MYR = Number(process.env.USD_MYR) > 0 ? Number(process.env.USD_MYR) : 4.4;
const CREDIT_MYR = Number(process.env.SWD_CREDIT_MYR) > 0 ? Number(process.env.SWD_CREDIT_MYR) : 0.25;
// Kredit Swdbot setiap aksara / saat audio (sudah termasuk markup)
export const dubRate = () => ({ perChar: (USD_PER_CHAR * MARKUP * USD_MYR) / CREDIT_MYR, perSec: (USD_PER_SEC * MARKUP * USD_MYR) / CREDIT_MYR });
export const dubCredits = (chars: number, audioSec: number) => { const r = dubRate(); return Math.max(0.01, Math.ceil((chars * r.perChar + audioSec * r.perSec) * 100) / 100); };

// ── SWD Dub: betulkan sebutan suara model video (transkrip → klon suara watak → jana semula ayat) ──
export interface HeardWord { text: string; start: number; end: number; speaker?: string }
async function form(path: string, key: string, fd: FormData, timeout = 180000) {
  const res = await fetch(BASE + path, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeout), headers: { "xi-api-key": key }, body: fd });
  if (!res.ok) throw new Error((await errOf(res)).text.replace("SWD Music", "SWD Dub"));
  return res;
}
const blob = (buf: Buffer, type: string) => new Blob([new Uint8Array(buf)], { type });

// Transkrip dengan masa setiap perkataan dan penutur (diarisasi)
export async function transcribe(key: string, audio: Buffer, lang?: string): Promise<{ text: string; words: HeardWord[] }> {
  let last: Error | null = null;
  for (const model of ["scribe_v3", "scribe_v2"]) {
    const fd = new FormData();
    fd.append("model_id", model);
    fd.append("file", blob(audio, "audio/mpeg"), "clip.mp3");
    if (lang) fd.append("language_code", lang);
    fd.append("timestamps_granularity", "word");
    fd.append("diarize", "true");
    fd.append("tag_audio_events", "false");
    try {
      const d: any = await (await form("/speech-to-text", key, fd)).json();
      const words: HeardWord[] = (Array.isArray(d?.words) ? d.words : [])
        .filter((w: any) => w?.type === "word" && typeof w.start === "number")
        .map((w: any) => ({ text: String(w.text).trim(), start: Number(w.start), end: Number(w.end), speaker: w.speaker_id ? String(w.speaker_id) : undefined }));
      return { text: String(d?.text || words.map((w) => w.text).join(" ")), words };
    } catch (e: any) { last = e; if (!/\(4(00|22)/.test(e.message)) break; }
  }
  throw last || new Error("SWD Dub could not transcribe this shot");
}

// Klon suara segera daripada sampel suara watak dalam klip (dibuang selepas digunakan)
export async function cloneVoice(key: string, sample: Buffer, name: string, prefix = "swd-dub-"): Promise<string> {
  const fd = new FormData();
  fd.append("name", `${prefix}${name}`.slice(0, 60));
  fd.append("files", blob(sample, "audio/mpeg"), "sample.mp3");
  fd.append("remove_background_noise", "true");
  const d: any = await (await form("/voices/add", key, fd)).json();
  if (!d?.voice_id) throw new Error("SWD Dub could not copy this character's voice");
  return String(d.voice_id);
}
export async function deleteVoice(key: string, id: string) {
  await fetch(`${BASE}/voices/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "xi-api-key": key }, signal: AbortSignal.timeout(20000) }).catch(() => null);
}

// Ayat baharu dengan suara yang diklon; model terbaharu dahulu, kemudian model berbilang bahasa
export async function speak(key: string, voice: string, text: string, o: { lang?: string; prev?: string; next?: string }): Promise<Buffer> {
  let last = "SWD Dub failed";
  for (const model_id of ["eleven_v4", "eleven_multilingual_v2"]) {
    const body: Record<string, unknown> = { text: text.slice(0, 2000), model_id, voice_settings: { stability: 0.5, similarity_boost: 0.9, style: 0.3, use_speaker_boost: true } };
    if (o.lang && model_id !== "eleven_multilingual_v2") body.language_code = o.lang;
    if (o.prev) body.previous_text = o.prev.slice(-500);
    if (o.next) body.next_text = o.next.slice(0, 500);
    const res = await fetch(`${BASE}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(120000),
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" }, body: JSON.stringify(body),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    last = (await errOf(res)).text.replace("SWD Music", "SWD Dub");
    if (!(res.status === 400 || res.status === 422)) break;
  }
  throw new Error(last);
}

// ── Suara Saya (Music Video): asingkan lagu kepada vokal + muzik, kemudian tukar vokal kepada suara klon pengguna ──
// Stem separation (2 stem) → ZIP berisi satu fail audio bagi setiap stem
export async function separateStems(key: string, audio: Buffer): Promise<{ vocals: Buffer; music: Buffer }> {
  const fd = new FormData();
  fd.append("file", blob(audio, "audio/mpeg"), "song.mp3");
  fd.append("stem_variation_id", "two_stems_v1");
  const res = await fetch(`${BASE}/music/stem-separation?output_format=mp3_44100_192`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(600000), headers: { "xi-api-key": key, Accept: "application/zip" }, body: fd });
  if (!res.ok) throw new Error((await errOf(res)).text);
  const files = unzip(Buffer.from(await res.arrayBuffer())).filter((f) => f.data.length > 2000);
  const voc = files.find((f) => /vocal|voice|sing/i.test(f.name));
  const mus = files.find((f) => f !== voc && /instrument|accomp|music|other|backing|no_?vocal/i.test(f.name)) || files.find((f) => f !== voc);
  if (!voc || !mus) throw new Error(`SWD Music could not split the song (stems: ${files.map((f) => f.name).join(", ") || "none"})`);
  return { vocals: voc.data, music: mus.data };
}

// Voice Changer: tukar suara dalam audio kepada suara `voiceId`, masa & nada dikekalkan (≤ 5 minit setiap segmen)
export async function changeVoice(key: string, voiceId: string, audio: Buffer): Promise<Buffer> {
  const fd = new FormData();
  fd.append("audio", blob(audio, "audio/mpeg"), "vocals.mp3");
  fd.append("model_id", "eleven_multilingual_sts_v2");
  fd.append("remove_background_noise", "false");
  fd.append("voice_settings", JSON.stringify({ stability: 0.35, similarity_boost: 0.9, style: 0, use_speaker_boost: true }));
  const res = await fetch(`${BASE}/speech-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_192`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(600000), headers: { "xi-api-key": key, Accept: "audio/mpeg" }, body: fd });
  if (!res.ok) throw new Error((await errOf(res)).text);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2000) throw new Error("SWD Music voice changer returned an empty file");
  return buf;
}

// Pembaca ZIP ringkas (stored / deflate) — cukup untuk fail stem
function unzip(buf: Buffer): { name: string; data: Buffer }[] {
  const { inflateRawSync } = require("zlib") as typeof import("zlib");
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("SWD Music returned an unreadable stem archive");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out: { name: string; data: Buffer }[] = [];
  for (let k = 0; k < count && buf.readUInt32LE(p) === 0x02014b50; k++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
    const raw = buf.subarray(start, start + size);
    if (!name.endsWith("/")) out.push({ name, data: method === 8 ? inflateRawSync(raw) : Buffer.from(raw) });
    p += 46 + nl + el + cl;
  }
  return out;
}
