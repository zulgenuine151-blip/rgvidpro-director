// Pentadbir sahaja: cuba semula babak yang gagal dalam filem mana-mana pengguna, atas kredit akaun pentadbir.
// Kunci pentadbir disimpan sebagai kunci filem (disulitkan, dipadam bila siap) supaya pelayan menjana walaupun tiada halaman dibuka;
// tinjauan halaman pemilik tidak menjana untuk job ini (adminDrive), jadi pengguna tidak dicaj.
import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { retryFailed } from "@/lib/film";
import { isAdmin, userKey } from "@/lib/userkey";
import { saveFilmKey, dropFilmKey } from "@/lib/filmKeys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id } = await req.json().catch(() => ({}));
  const job = await getJob(Number(id));
  if (!job || job.template !== "long-film") return NextResponse.json({ error: "Film job not found" }, { status: 404 });
  await dropFilmKey(job.id);
  await saveFilmKey(job.id, userKey() || "");
  await updateJob(job.id, { inputs: { ...(job.inputs || {}), adminDrive: "1" } });
  const n = await retryFailed(job.id);
  if (!n) { await dropFilmKey(job.id); return NextResponse.json({ error: "No failed scenes to retry" }, { status: 400 }); }
  return NextResponse.json({ retried: n });
}
