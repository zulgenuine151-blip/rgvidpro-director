// SWD Music — muzik latar (instrumental sahaja) melalui API muzik ElevenLabs.
// Docs: https://elevenlabs.io/docs/api-reference/music/compose — POST /v1/music (segerak, pulangkan fail audio)
// Kunci API milik pengguna disimpan dalam cookie httpOnly di pelayar mereka sahaja.
import { cookies } from "next/headers";
import { cleanKey } from "./userkey";

export const EL_COOKIE = "el_key";
const BASE = "https://api.elevenlabs.io/v1";
export const NO_EL = "Please connect your SWD Music API key first (🔑 API Key menu).";

export function elKey(): string | null {
  try {
    const v = cookies().get(EL_COOKIE)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}

// Jangan dedahkan nama pembekal sebenar dalam mesej yang dilihat pengguna
const scrub = (m: string) => String(m || "").replace(/eleven\s*labs?|elevenlabs\.io|xi-api-key|https?:\/\/\S+/gi, "SWD Music").slice(0, 200);
async function errOf(res: Response) {
  const t = await res.text().catch(() => "");
  let d: any; try { d = JSON.parse(t); } catch { d = {}; }
  const det = d?.detail;
  const status = String(det?.status || det?.code || "");
  const msg = typeof det === "string" ? det : det?.message || t.slice(0, 160);
  if (res.status === 401 && /missing_permissions/.test(status + msg)) return { perm: true, text: "Your SWD Music key has no permission for music — enable “Music” for this key, or create a key with full access" };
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
