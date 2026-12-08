// Pentadbir sahaja: jana semula video template panjang seorang pengguna TANPA caj kepada pengguna.
// Job baharu dimiliki pentadbir semasa dijana (kredit pentadbir), kemudian dipindahkan kepada pengguna asal
// dengan { id, transfer: true } apabila siap.
import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { loadFilm } from "@/lib/film";
import { isAdmin, currentOwner } from "@/lib/userkey";
import { getTemplate } from "@/lib/templates";
import { videoModels } from "@/lib/swdbot";
import { nereoKey } from "@/lib/nereo";
import { startTemplateFilm } from "@/lib/templateFilm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  const job = await getJob(id);
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  if (b.transfer) {
    const to = job.inputs?.giftTo;
    if (!to) return NextResponse.json({ error: "Not a gifted regeneration" }, { status: 400 });
    if (!["done", "completed"].includes(job.status)) return NextResponse.json({ error: `Not finished yet (${job.status})` }, { status: 409 });
    await updateJob(id, { owner: to, credits: 0 });
    return NextResponse.json({ ok: true, owner: to });
  }

  const film = await loadFilm(id);
  const t = getTemplate(job.inputs?.tpl || "");
  if (!film || !t || job.template !== "long-film") return NextResponse.json({ error: "Only multi-shot template videos can be regenerated here" }, { status: 400 });
  const info = (await videoModels()).find((m) => m.id === film.model);
  if (!info) return NextResponse.json({ error: `Model ${film.model} not available` }, { status: 400 });
  const firsts = film.scenes.filter((s: any) => !s.part);
  const N0 = firsts.length, sec = film.duration;
  const dialog = firsts.map((s) => s.line || "").filter(Boolean).join(" ; ");
  const { title, tpl, scenes, giftTo, regenOf, ...inputs } = job.inputs || {};
  const r = await startTemplateFilm({
    owner: currentOwner()!, slug: t.slug, name: t.name, prompt: job.prompt,
    inputs: { ...inputs, giftTo: giftTo || job.owner || "", regenOf: String(id), free: "1" },
    images: [], charNames: film.refNames, placeNames: film.placeNames, model: info, aspect: film.aspect, resolution: film.resolution || "720p",
    plan: { shots: N0, sec, total: N0 * sec, multi: true, dialog: film.mode === "shots" },
    dialog, nereo: film.sound === "nereo" && !!nereoKey(), music: !!(film as any).cues,
    reuse: { imageUrls: film.imageUrls, chars: film.refChars || 0, places: film.refPlaces || 0 },
  });
  return NextResponse.json(r, { status: r.error ? 502 : 200 });
}
