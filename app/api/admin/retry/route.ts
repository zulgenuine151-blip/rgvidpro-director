// Pentadbir sahaja: cuba semula babak yang gagal dalam filem mana-mana pengguna, atas kredit akaun pentadbir.
// Kunci pentadbir disimpan sebagai kunci filem (disulitkan, dipadam bila siap) supaya pelayan menjana walaupun tiada halaman dibuka;
// tinjauan halaman pemilik tidak menjana untuk job ini (adminDrive), jadi pengguna tidak dicaj.
import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { retryFailed, loadFilm, saveFilm, startSongLip } from "@/lib/film";
import { isAdmin, userKey } from "@/lib/userkey";
import { saveFilmKey, dropFilmKey } from "@/lib/filmKeys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id, restitch, songlip } = await req.json().catch(() => ({}));
  const job = await getJob(Number(id));
  if (!job || job.template !== "long-film") return NextResponse.json({ error: "Film job not found" }, { status: 404 });
  await dropFilmKey(job.id);
  await saveFilmKey(job.id, userKey() || "");
  await updateJob(job.id, { inputs: { ...(job.inputs || {}), adminDrive: "1" } });
  if (songlip) {
    // Music Video: lip-sync automatik shot yang bibirnya tak ikut lagu — atas kredit akaun pentadbir (pengguna tidak dicaj)
    const r = await startSongLip(job.id);
    if ("error" in r) { await dropFilmKey(job.id); return NextResponse.json(r, { status: 400 }); }
    return NextResponse.json({ songlip: true, ...r });
  }
  if (restitch) {
    // Cantum semula sahaja (tiada penjanaan): semua babak siap → filmTick terus ke peringkat cantum
    const f = await loadFilm(job.id);
    if (!f || f.scenes.some((s) => s.status === "pending" || s.status === "submitted")) { await dropFilmKey(job.id); return NextResponse.json({ error: "Film busy or missing" }, { status: 409 }); }
    f.stage = "scenes"; await saveFilm(f);
    await updateJob(job.id, { status: "processing", progress: 90, error: "Re-stitching on the song timeline…" });
    return NextResponse.json({ restitch: true });
  }
  const n = await retryFailed(job.id);
  if (!n) { await dropFilmKey(job.id); return NextResponse.json({ error: "No failed scenes to retry" }, { status: 400 }); }
  return NextResponse.json({ retried: n });
}
