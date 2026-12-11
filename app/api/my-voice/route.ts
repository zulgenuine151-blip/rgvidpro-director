// Suara Saya: klon suara pengguna sendiri (sekali, 5 kredit) untuk menyanyi lagu dalam Music Video
import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { currentOwner, userKey, NO_KEY } from "@/lib/userkey";
import { elKey, cloneVoice, deleteVoice, NO_EL } from "@/lib/elevenlabs";
import { chargeCredits } from "@/lib/swdbot";
import { creditGate } from "@/lib/creditGate";
import { MEDIA_DIR } from "@/lib/media";
import { getMyVoice, saveMyVoice, removeMyVoice, VOICE_CLONE_CREDITS, VOICE_SWAP_CREDITS_PER_MIN } from "@/lib/myVoice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const run = promisify(execFile);
const MIN_SEC = 20, MAX_SEC = 300, MAX_MB = 25;

export async function GET() {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const v = await getMyVoice(owner);
  return NextResponse.json({ voice: v ? { name: v.name, created: v.created, sampleSec: v.sampleSec } : null, cloneCredits: VOICE_CLONE_CREDITS, swapPerMin: VOICE_SWAP_CREDITS_PER_MIN, available: !!elKey() });
}

// Body: { sample: dataURI audio, name, consent: true }
export async function POST(req: Request) {
  const owner = currentOwner(), key = userKey();
  if (!owner || !key) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const el = elKey();
  if (!el) return NextResponse.json({ error: NO_EL }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  if (b.consent !== true) return NextResponse.json({ error: "Please confirm this is your own voice and that you agree to it being cloned." }, { status: 400 });
  const m = /^data:(?:audio|video)\/[\w.+-]+;base64,(.+)$/.exec(String(b.sample || ""));
  if (!m) return NextResponse.json({ error: "Record or upload a voice sample (MP3, WAV, M4A or WebM)." }, { status: 400 });
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > MAX_MB * 1024 * 1024) return NextResponse.json({ error: `The sample is too large (max ${MAX_MB} MB).` }, { status: 400 });
  const gate = await creditGate(VOICE_CLONE_CREDITS, "cloning your voice");
  if (gate) return gate;

  const work = path.join(MEDIA_DIR, "tmp", `voice-${randomBytes(6).toString("hex")}`);
  await mkdir(work, { recursive: true });
  try {
    const raw = path.join(work, "in"), mp3 = path.join(work, "sample.mp3");
    await writeFile(raw, buf);
    try { await run("ffmpeg", ["-y", "-i", raw, "-vn", "-t", String(MAX_SEC), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", mp3], { timeout: 120000 }); }
    catch { return NextResponse.json({ error: "Could not read this audio file." }, { status: 400 }); }
    const sec = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", mp3])).stdout.trim()) || 0;
    if (sec < MIN_SEC) return NextResponse.json({ error: `The sample is too short (${Math.round(sec)}s) — record at least ${MIN_SEC} seconds, ideally 1–2 minutes of clear singing or talking.` }, { status: 400 });

    const name = String(b.name || "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 30) || "My voice";
    const voiceId = await cloneVoice(el, await readFile(mp3), `${owner.slice(0, 8)}-${name}`, "swd-myvoice-");
    try {
      await chargeCredits(key, VOICE_CLONE_CREDITS, "SWD Voice Clone · My Voice", `rgvid-myvoice-${owner}-${voiceId}`);
    } catch (e: any) {
      await deleteVoice(el, voiceId);
      return NextResponse.json({ error: `Could not charge ${VOICE_CLONE_CREDITS} credits: ${e.message || e}` }, { status: 402 });
    }
    // Suara lama (jika klon semula) dipadam
    const old = await getMyVoice(owner);
    if (old?.voiceId && old.voiceId !== voiceId) await deleteVoice(el, old.voiceId);
    await saveMyVoice(owner, { voiceId, name, created: new Date().toISOString(), sampleSec: Math.round(sec) });
    return NextResponse.json({ ok: true, voice: { name, sampleSec: Math.round(sec) }, charged: VOICE_CLONE_CREDITS });
  } catch (e: any) {
    return NextResponse.json({ error: String(e.message || e).slice(0, 300) }, { status: 502 });
  } finally { await rm(work, { recursive: true, force: true }); }
}

export async function DELETE() {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const v = await getMyVoice(owner), el = elKey();
  if (v && el) await deleteVoice(el, v.voiceId);
  await removeMyVoice(owner);
  return NextResponse.json({ ok: true });
}
