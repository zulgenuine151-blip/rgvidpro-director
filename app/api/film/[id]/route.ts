import { modelLabel } from "@/lib/brand";
import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { loadFilm } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";
import { cinKey } from "@/lib/cinapi";
import { dubKey, dubRate } from "@/lib/elevenlabs";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Skrip filem: babak, dialog, status — hanya untuk pemilik
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!owns(await getJob(id), currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const f = await loadFilm(id);
  if (!f) return NextResponse.json({ error: "No script" }, { status: 404 });
  return NextResponse.json({
    title: f.title || "", story: f.story || "", character: f.character || "", style: f.style || "", lang: f.lang || "",
    sceneSec: f.duration, model: modelLabel(f.model), music: !!f.cues?.length, iso: f.iso || null, cues: (f.cues || []).map((c) => ({ scene: c.scene, status: c.status, stem: c.stem || null, error: c.error ? c.error.slice(0, 200) : null })), musicOk: f.stage === "done" && !f.dyn, done: f.stage === "done", fixKey: !!cinKey(), dubKey: !!dubKey(), dubPrice: dubKey()?.house ? dubRate() : null, dynFilm: !!f.dyn, refs: f.imageUrls || [], refChars: f.refChars ?? null, refNames: [...(f.refNames || []), ...(f.placeNames || [])],
    scenes: f.scenes.map((s) => ({ i: s.i, text: s.text, line: s.line || "", dir: s.dir || null, status: s.status, mute: !!s.mute, drift: !!s.drift, charged: s.charged ?? null, sec: s.sec || f.duration, from: s.from ?? null, part: s.part ?? null, parts: s.parts ?? null, kind: s.kind ?? null, cut: !!s.cut, flip: !!s.flip, fix: s.fix ? { status: s.fix.status, mode: s.fix.mode, res: s.fix.res, est: s.fix.est, charged: s.fix.charged ?? null, error: s.fix.error || null } : null, dub: s.dub ? { status: s.dub.status || null, error: s.dub.error || null, turns: s.dub.turns || null, heardSec: s.dub.heardSec ?? null, charged: s.dub.charged ?? null } : null, canUndoDub: existsSync(path.join(MEDIA_DIR, "films", String(id), `${s.i}.predub.mp4`)), canUndo: existsSync(path.join(MEDIA_DIR, "films", String(id), `${s.i}.prefix.mp4`)), dyn: !!f.dyn, edit: f.edit?.decisions.find((d) => d.i === s.i) || null, error: s.status === "failed" ? (s.error || "").slice(0, 300) : null })),
  });
}
