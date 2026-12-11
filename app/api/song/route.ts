// Jana Lagu Asli (Music Video): lagu baharu bervokal ikut gaya yang dipilih pengguna (genre, mood, BPM, vokal, alat muzik)
// dan lirik pengguna / tema. Lagu rujukan YouTube hanya didengar — tiada audio diambil daripadanya.
import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, rm, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { userKey, NO_KEY } from "@/lib/userkey";
import { elKey, composeSong, NO_EL } from "@/lib/elevenlabs";
import { chargeCredits } from "@/lib/swdbot";
import { creditGate } from "@/lib/creditGate";
import { MEDIA_DIR } from "@/lib/media";
import { SONG_CREDITS_PER_MIN, songCost, SONG_GENRES, SONG_MOODS, SONG_VOCALS, compositionPlan, lyricSections, songPrompt, type SongSpec, type SongVocal } from "@/lib/songStyles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;
const run = promisify(execFile);

export async function GET() {
  return NextResponse.json({ perMin: SONG_CREDITS_PER_MIN, available: !!elKey() });
}

export async function POST(req: Request) {
  const key = userKey();
  if (!key) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const el = elKey();
  if (!el) return NextResponse.json({ error: NO_EL }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const spec: SongSpec = {
    genre: SONG_GENRES.some((g) => g.id === b.genre) ? b.genre : "pop-melayu",
    mood: SONG_MOODS.some((m) => m.id === b.mood) ? b.mood : "romantic",
    vocal: (Object.keys(SONG_VOCALS) as SongVocal[]).includes(b.vocal) ? b.vocal : "female",
    instruments: Array.isArray(b.instruments) ? b.instruments.map(String).slice(0, 6) : [],
    bpm: Number(b.bpm) >= 50 && Number(b.bpm) <= 200 ? Math.round(Number(b.bpm)) : undefined,
    lyrics: typeof b.lyrics === "string" ? b.lyrics.slice(0, 4000) : "",
    theme: typeof b.theme === "string" ? b.theme.slice(0, 600) : "",
    lang: typeof b.lang === "string" ? b.lang.slice(0, 30) : "Malay",
    seconds: Math.max(30, Math.min(180, Number(b.seconds) || 60)),
  };
  const hasLyrics = lyricSections(spec.lyrics || "").length > 0;
  if (!hasLyrics && !spec.theme?.trim()) return NextResponse.json({ error: "Write your lyrics, or describe what the song is about." }, { status: 400 });
  const cost = songCost(spec.seconds);
  const gate = await creditGate(cost, "this song");
  if (gate) return gate;

  const work = path.join(MEDIA_DIR, "tmp", `song-${randomBytes(6).toString("hex")}`);
  await mkdir(work, { recursive: true });
  try {
    const buf = await composeSong(el, hasLyrics ? { plan: compositionPlan(spec), sec: spec.seconds } : { prompt: songPrompt(spec), sec: spec.seconds });
    const f = path.join(work, "song.mp3");
    await writeFile(f, buf);
    const sec = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", f])).stdout.trim()) || spec.seconds;
    let charged = 0;
    try { charged = (await chargeCredits(key, songCost(sec), `SWD Music · original song (${Math.round(sec)}s)`, `rgvid-song-${randomBytes(6).toString("hex")}`)).charged; }
    catch (e: any) { return NextResponse.json({ error: `Could not charge credits: ${e.message || e}` }, { status: 402 }); }
    return NextResponse.json({ audio: `data:audio/mpeg;base64,${buf.toString("base64")}`, sec: Math.round(sec * 10) / 10, charged });
  } catch (e: any) {
    return NextResponse.json({ error: String(e.message || e).slice(0, 300) }, { status: 502 });
  } finally { await rm(work, { recursive: true, force: true }); }
}
