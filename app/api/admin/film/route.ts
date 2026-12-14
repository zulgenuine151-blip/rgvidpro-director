// Pentadbir sahaja: ringkasan filem untuk sokongan (lagu, lip-sync, status setiap babak)
import { NextResponse } from "next/server";
import { loadFilm } from "@/lib/film";
import { isAdmin } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const id = Number(new URL(req.url).searchParams.get("id"));
  const f: any = await loadFilm(id);
  if (!f) return NextResponse.json({ error: "Film not found" }, { status: 404 });
  return NextResponse.json({
    id, model: f.model, stage: f.stage, duration: f.duration, aspect: f.aspect, sound: f.sound, mode: f.mode,
    lipsync: f.lipsync ?? null, song: !!f.song, songVocals: !!f.songVocals, songLip: !!f.songLip, songInfo: f.songInfo ?? null, lyrics: !!(f.lyrics || f.lyricsText),
    refChars: f.refChars, refPlaces: f.refPlaces, refNames: f.refNames,
    scenes: (f.scenes || []).map((s: any) => ({ i: s.i, status: s.status, sec: s.sec, from: s.from, lipUsed: s.lipUsed ?? null, noLip: !!s.noLip,
      aud: s.aud ? { status: s.aud.status, url: !!s.aud.url } : null, line: (s.line || "").slice(0, 120), error: s.error || null, tries: s.tries, trimTo: s.trimTo ?? null, songOffset: s.songOffset ?? null, slip: s.slip ?? null })),
  });
}
