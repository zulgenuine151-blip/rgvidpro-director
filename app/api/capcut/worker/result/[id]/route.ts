// Program PC studio: hantar video siap (bait MP4 mentah). Pelayan semak video, caj 5 kredit pengguna, kemudian serahkan.
import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, rename, rm } from "fs/promises";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import path from "path";
import { getJob, updateJob } from "@/lib/db";
import { MEDIA_DIR } from "@/lib/media";
import { probe } from "@/lib/editing";
import { chargeCredits } from "@/lib/swdbot";
import { loadFilmKey, dropFilmKey } from "@/lib/filmKeys";
import { workerOk, PRO_PRICE, GENRE_CARD_STYLE } from "@/lib/capcutTemplates";
import { renderTeaserCards } from "@/lib/teaserCards";
import { teaserStyle, TEASER_STYLES } from "@/lib/teaserStyles";
import { proInput, displaySize } from "@/lib/proEdit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!workerOk(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.model !== "capcut-edit") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (job.status === "completed") return NextResponse.json({ ok: true, already: true });
  if (!req.body) return NextResponse.json({ error: "No file" }, { status: 400 });
  await mkdir(MEDIA_DIR, { recursive: true });
  const part = path.join(MEDIA_DIR, `${id}.pro.part.mp4`);
  await pipeline(Readable.fromWeb(req.body as any), createWriteStream(part));
  const info = await probe(part).catch(() => null);
  if (!info || info.duration < 1) { await rm(part, { force: true }); return NextResponse.json({ error: "The video could not be read" }, { status: 400 }); }

  // Kawalan kedua: video siap mesti sama bentuk dengan template/klip pengguna — jika tidak, gagal tanpa caj
  const want = String(job.inputs.orientation || "");
  const got = await displaySize(part).catch(() => null);
  if (want && got && got.orientation !== want) {
    await rm(part, { force: true });
    console.log(`[pro-edit] #${id} wrong shape: got ${got.width}x${got.height}, want ${want}`);
    return NextResponse.json({ ok: false, error: `Video siap ${got.orientation} (${got.width}x${got.height}), sepatutnya ${want}` }, { status: 422 });
  }
  // Kad tajuk pengguna (tajuk, tagline, tarikh, "presented by") ditambah di atas video studio — warna asal dikekalkan
  if (String(job.inputs.title || "").trim()) {
    const style = teaserStyle(GENRE_CARD_STYLE[job.inputs.genreId as keyof typeof GENRE_CARD_STYLE] || "") || TEASER_STYLES[0];
    try {
      await renderTeaserCards(part, path.join(MEDIA_DIR, "tmp", `pro-cards-${id}`), {
        style, title: String(job.inputs.title), lines: String(job.inputs.taglines || "").split("\n").filter(Boolean),
        release: String(job.inputs.release || ""), credit: String(job.inputs.credit || ""), cuts: [], baseVol: 1, keepLook: true,
      });
    } catch (e: any) {
      console.log(`[pro-edit] #${id} title cards failed: ${String(e?.message || e).slice(0, 300)}`);
      await rm(part, { force: true });
      return NextResponse.json({ ok: false, error: "Kad tajuk gagal ditambah" }, { status: 500 });
    } finally { await rm(path.join(MEDIA_DIR, "tmp", `pro-cards-${id}`), { recursive: true, force: true }); }
  }
  const key = await loadFilmKey(id);
  let charged = 0;
  try {
    if (!key) throw new Error("no key");
    charged = (await chargeCredits(key, PRO_PRICE, `Pro edit · #${id}`, `rgvid-pro-${id}`)).charged;
  } catch (e: any) {
    await rm(part, { force: true });
    await updateJob(id, { status: "failed", error: `Your video was ready, but the ${PRO_PRICE} credits could not be charged — please top up your Swdbot credits and send the order again.` });
    await dropFilmKey(id);
    return NextResponse.json({ ok: false, charged: false, error: String(e?.message || e).slice(0, 200) });
  }
  await rename(part, path.join(MEDIA_DIR, `${id}.mp4`));
  for (const f of [...String(job.inputs.files || "").split(","), String(job.inputs.source || "")]) { const p = proInput(f); if (p) await rm(p, { force: true }); }
  await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, credits: charged || PRO_PRICE,
    error: `${job.inputs.template}: edited by our studio · ${Math.round(info.duration)} s.` });
  await dropFilmKey(id);
  return NextResponse.json({ ok: true, charged });
}
