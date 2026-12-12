// Pro Edit: hantar order ke giliran studio. { template, genre, video: uploadId (SATU video — dipotong ikut slot) | files: [uploadId…], confirm }
// Harga 5 kredit Swdbot — baki disemak sekarang, dicaj hanya apabila video siap dihantar balik oleh studio.
import { NextResponse } from "next/server";
import { createJob, listJobs, updateJob } from "@/lib/db";
import { splitForTemplate, PRO_MIN_SOURCE } from "@/lib/proSplit";
import { probe } from "@/lib/editing";
import { credits } from "@/lib/swdbot";
import { saveFilmKey } from "@/lib/filmKeys";
import { currentOwner, userKey, NO_KEY } from "@/lib/userkey";
import { PRO_PRICE, PRO_TEMPLATES, PRO_GENRES, proTemplate } from "@/lib/capcutTemplates";
import { proInput, displaySize } from "@/lib/proEdit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const jobs = await listJobs(5000);
  const waiting = jobs.filter((j) => j.model === "capcut-edit" && (j.status === "queued" || j.status === "processing")).length;
  return NextResponse.json({ price: PRO_PRICE, waiting, genres: PRO_GENRES, templates: PRO_TEMPLATES.map(({ favFromEnd, ...t }) => t) });
}

export async function POST(req: Request) {
  const owner = currentOwner(), key = userKey();
  if (!owner || !key) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm first" }, { status: 400 });
  const t = proTemplate(String(b.template || ""));
  if (!t) return NextResponse.json({ error: "Choose a template" }, { status: 400 });
  const genre = PRO_GENRES.find((g) => g.id === b.genre);
  const title = String(b.title || "").trim().slice(0, 60);
  if (!title) return NextResponse.json({ error: "Write your film title" }, { status: 400 });
  const lines = String(b.taglines || "").split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 4).map((s) => s.slice(0, 60));
  // Cara utama: SATU video pengguna, server potong kepada t.clips klip. (files[] masih diterima untuk keserasian.)
  const single = typeof b.video === "string" ? proInput(b.video) : null;
  const files: string[] = single ? [] : (Array.isArray(b.files) ? b.files : []).map(String);
  if (single) {
    if (/\.(jpe?g|png|webp)$/i.test(single)) return NextResponse.json({ error: "Upload a video, not a photo" }, { status: 400 });
    const d = await displaySize(single).catch(() => null);
    if (!d) return NextResponse.json({ error: "Your video could not be read — please upload it again" }, { status: 400 });
    if (d.orientation !== t.orientation) return NextResponse.json({ error: `This template is ${t.orientation}, but your video is ${d.orientation}. Choose a ${d.orientation} template.` }, { status: 400 });
    const dur = (await probe(single).catch(() => null))?.duration || 0;
    if (dur < PRO_MIN_SOURCE) return NextResponse.json({ error: `Your video must be at least ${PRO_MIN_SOURCE} seconds long` }, { status: 400 });
  } else {
    if (files.length !== t.clips) return NextResponse.json({ error: `Upload one video (or exactly ${t.clips} files)` }, { status: 400 });
    if (files.some((f) => !proInput(f))) return NextResponse.json({ error: "Some files were not uploaded — please upload them again" }, { status: 400 });
    for (const f of files) {
      const p = proInput(f)!;
      if (/\.(jpe?g|png|webp)$/i.test(p)) continue;
      const d = await displaySize(p).catch(() => null);
      if (d && d.orientation !== t.orientation)
        return NextResponse.json({ error: `This template is ${t.orientation}, but one of your videos is ${d.orientation}.` }, { status: 400 });
    }
  }
  const have = await credits().catch(() => 0);
  if (have < PRO_PRICE) return NextResponse.json({ error: `Not enough Swdbot credits (needs ${PRO_PRICE}, you have ${have.toFixed(2)})` }, { status: 402 });

  const job = await createJob({
    template: t.id, model: "capcut-edit", prompt: `${t.name} — studio edit`, aspect: "16:9", owner,
    inputs: { template: t.name, files: files.join(","), clips: String(t.clips), title,
      taglines: lines.join("\n"), release: String(b.release || "").trim().slice(0, 60), credit: String(b.credit || "").trim().slice(0, 60),
      genre: genre?.name || "", genreId: genre?.id || "", orientation: t.orientation, ...(single ? { prep: "1", source: String(b.video) } : {}) },
  });
  // Kunci disimpan disulitkan sehingga video siap & dicaj (lib/filmKeys), kemudian dipadam
  await saveFilmKey(job.id, key);
  if (single) {
    // Potong di latar: order hanya diambil studio selepas klip siap (worker/next tapis "prep")
    void splitForTemplate(single, t.clips, job.id)
      .then((ids) => updateJob(job.id, { inputs: { ...job.inputs, prep: "", files: ids.join(",") } }))
      .catch((e) => { console.log(`[pro-edit] #${job.id} split failed: ${e?.message || e}`); return updateJob(job.id, { status: "failed", error: "Your video could not be prepared — please try another video. Nothing was charged." }); });
  }
  return NextResponse.json({ id: job.id });
}
