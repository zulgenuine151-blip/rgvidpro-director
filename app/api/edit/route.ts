import { NextResponse } from "next/server";
import { readFile, rm, mkdir } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { createJob, updateJob } from "@/lib/db";
import { generate, uploadFile, uploadImage, videoModels } from "@/lib/swdbot";
import { currentOwner, owns, NO_KEY } from "@/lib/userkey";
import { getJob } from "@/lib/db";
import { cinKey, submitFix, NO_CIN, fixCredits, cinToSwd, type FixRes } from "@/lib/cinapi";
import { nereoEditReady, nereoEditUsd } from "@/lib/nereoEdit";
import { startSlotBackup, startSlotUai } from "@/lib/slotBackup";
import { uaiKey, uaiEstimateRp } from "@/lib/universe";
import { usdToCredits, idrToCredits } from "@/lib/userkey";
import { credits as swdCredits } from "@/lib/swdbot";
import { publishVideo, publicOrigin } from "@/lib/publicAudio";
import { editCandidates, FAMILIES, MAX_SLOT, MIN_SLOT, cutSegment, imageParam, pickAspect, pickDuration, pickResolution, probe, sourcePath, videoParam } from "@/lib/editing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const TARGETS: Record<string, string> = {
  orang: "the person / character",
  produk: "the product",
  latar: "the background / location",
  objek: "the object",
  teks: "the on-screen text",
  lain: "the part described",
};

// Body: { source, start, end, family, orig_model, model, target, instruction, image?, confirm: true }
export async function POST(req: Request) {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (/^\d+$/.test(String(b.source)) && !owns(await getJob(Number(b.source)), owner))
    return NextResponse.json({ error: "Source video not found" }, { status: 404 });
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm the summary & cost first" }, { status: 400 });
  const src = sourcePath(String(b.source || ""));
  if (!src) return NextResponse.json({ error: "Invalid source video" }, { status: 400 });
  const instruction = String(b.instruction || "").trim().slice(0, 800);
  if (instruction.length < 8) return NextResponse.json({ error: "Describe clearly what needs to change" }, { status: 400 });
  const target = TARGETS[b.target] ? String(b.target) : "lain";
  const family = FAMILIES.some((f) => f.key === b.family) ? String(b.family) : "lain";

  const info = await probe(src).catch(() => null);
  if (!info) return NextResponse.json({ error: "Source video not found" }, { status: 404 });
  if (b.engine === "smart_edit") return smartEdit(b, src, info, target, instruction, owner);
  const start = Math.max(0, Math.round(Number(b.start) * 10) / 10);
  const end = Math.min(info.duration, Math.round(Number(b.end) * 10) / 10);
  const len = end - start;
  if (!(len >= MIN_SLOT && len <= MAX_SLOT + 0.05))
    return NextResponse.json({ error: `The edited part must be ${MIN_SLOT}–${MAX_SLOT} seconds` }, { status: 400 });

  // Model edit mesti salah satu calon yang dibenarkan untuk keluarga ini
  const { list } = await editCandidates(family);
  const m = list.find((x) => x.id === b.model) || list[0];
  if (!m) return NextResponse.json({ error: "No edit model available" }, { status: 502 });
  const vp = videoParam(m)!;
  const ip = imageParam(m);
  const duration = pickDuration(m, len);

  const aspect = info.width > info.height * 1.15 ? "16:9" : info.height > info.width * 1.15 ? "9:16" : "1:1";
  const prompt = [
    "Video edit task. The reference video is the original clip: recreate it exactly — same camera movement, framing, timing, actions, lighting, background, colour grade and visual style, and keep every other person and object unchanged.",
    `Change ONLY ${TARGETS[target]}: ${instruction}`,
    "(The instruction may be written in Malay.)",
    (b.image || b.images?.length) && ip ? `Use the reference image(s) as the exact appearance of the new ${TARGETS[target].replace(/^the /, "")}.` : "",
    "Do not add any text, captions, logos or watermarks.",
  ].filter(Boolean).join(" ");

  const job = await createJob({
    template: "edit-slot", model: m.id, prompt, aspect, owner,
    inputs: { source: String(b.source), start: String(start), end: String(end), family, orig_model: String(b.orig_model || "").slice(0, 80), target, instruction },
  });

  const work = path.join(MEDIA_DIR, "tmp", `edit-${job.id}`);
  try {
    await mkdir(work, { recursive: true });
    const seg = path.join(work, "seg.mp4");
    await cutSegment(src, start, end, seg);
    const bytes = await readFile(seg);
    if (bytes.length > 50 * 1024 * 1024) throw new Error("Video section exceeds 50 MB; choose a shorter section");
    const videoUrl = await uploadFile(bytes, "video/mp4", "video", `slot-${job.id}.mp4`);
    const extra: Record<string, unknown> = { [vp]: vp.endsWith("urls") ? [videoUrl] : videoUrl };
    const refs: string[] = (Array.isArray(b.images) ? b.images : b.image ? [b.image] : [])
      .filter((x: unknown): x is string => typeof x === "string" && x.startsWith("data:image/")).slice(0, Math.min(9, m.imageMax[ip || ""] ?? 9));
    if (refs.length && ip) extra[ip] = await Promise.all(refs.map((r, i) => uploadImage(r, `slot-ref-${job.id}-${i + 1}.jpg`)));

    const { jobId } = await generate({
      idempotencyKey: `rgvid-edit-${job.id}`, model: m.id, prompt, duration,
      aspect_ratio: pickAspect(m, info.width, info.height), resolution: pickResolution(m, info.height), extra,
    });
    await updateJob(job.id, { provider_job_id: jobId, status: "processing" });
    return NextResponse.json({ id: job.id });
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

// ✨ Smart Edit (Seedance 2.5 Smart Edit, kunci SWD Fix): sunting bahagian yang ditanda ikut arahan — gerakan,
// panjang & framing kekal — kemudian bahagian itu dicantum semula ke video asal (audio asal dikekalkan).
const SMART_MIN = 4, SMART_MAX = 30;
async function smartEdit(b: any, src: string, info: { duration: number; width: number; height: number }, target: string, instruction: string, owner: string) {
  const key = cinKey();
  if (!key && !nereoEditReady() && !uaiKey()) return NextResponse.json({ error: NO_CIN }, { status: 400 });
  const start = Math.max(0, Math.round(Number(b.start) * 10) / 10);
  const end = Math.min(info.duration, Math.round(Number(b.end) * 10) / 10);
  const len = end - start;
  if (!(len >= SMART_MIN - 0.05 && len <= SMART_MAX + 0.05))
    return NextResponse.json({ error: `Smart Edit works on parts of ${SMART_MIN}–${SMART_MAX} seconds` }, { status: 400 });
  const res: FixRes = b.res === "720p" ? "720p" : "480p";
  const prompt = [
    target !== "lain" ? `Change only ${TARGETS[target]}.` : "",
    instruction,
    "Keep everything else exactly the same: the people, their faces, movements, timing, camera and framing.",
    "No text, captions, logos or watermarks.",
  ].filter(Boolean).join(" ").slice(0, 2000);
  const aspect = info.width > info.height * 1.15 ? "16:9" : info.height > info.width * 1.15 ? "9:16" : "1:1";
  const est = fixCredits(len, "smart_edit", res);
  const need = uaiKey() ? idrToCredits(uaiEstimateRp(len, res, info.width > info.height * 1.15 ? "16:9" : info.height > info.width * 1.15 ? "9:16" : "1:1")) : Math.max(cinToSwd(est), nereoEditReady() ? usdToCredits(nereoEditUsd(len)) : 0);
  try { const bal = await swdCredits(); if (bal != null && bal < need) return NextResponse.json({ error: `Not enough Swdbot credits — this edit needs about ${need} credits (balance ${bal}). Nothing was charged.` }, { status: 402 }); } catch {}
  const job = await createJob({
    template: "edit-slot", model: "swd:smart-edit", prompt, aspect, owner,
    inputs: { source: String(b.source), start: String(start), end: String(end), family: "smart", orig_model: String(b.orig_model || "").slice(0, 80), target, instruction, engine: "smart_edit", res, est: String(est), need: String(need) },
  });
  const work = path.join(MEDIA_DIR, "tmp", `edit-${job.id}`);
  try {
    await mkdir(work, { recursive: true });
    const seg = path.join(work, "seg.mp4");
    await cutSegment(src, start, end, seg);
    const video = await publishVideo(seg, publicOrigin());
    const refs: string[] = (Array.isArray(b.images) ? b.images : b.image ? [b.image] : [])
      .filter((x: unknown): x is string => typeof x === "string" && x.startsWith("data:image/")).slice(0, 4);
    const images = await Promise.all(refs.map((r, i) => uploadImage(r, `smart-ref-${job.id}-${i + 1}.jpg`)));
    let r: { id: string } | null = null, why = "";
    // Enjin utama: Universe SD2.5 video-to-video
    if (uaiKey()) {
      await updateJob(job.id, { inputs: { ...job.inputs, video, images: JSON.stringify(images), tries: "1" } });
      try { if (await startSlotUai(job.id, { video, prompt, images, sec: len, res, aspect })) return NextResponse.json({ id: job.id }); } catch (e: any) { why = e.message; }
      job.inputs = { ...job.inputs, video, images: JSON.stringify(images), tries: "1" };
    }
    if (key) { try { r = await submitFix(key, { video, images, prompt, mode: "smart_edit", res }); } catch (e: any) { why = e.message; } }
    if (!r) {
      // Enjin utama gagal / tiada → enjin sandaran
      await updateJob(job.id, { inputs: { ...job.inputs, video, images: JSON.stringify(images), tries: "1" } });
      if (await startSlotBackup(job.id, why)) return NextResponse.json({ id: job.id });
      throw new Error(why || NO_CIN);
    }
    await updateJob(job.id, { inputs: { ...job.inputs, video, images: JSON.stringify(images), tries: "1" }, provider_job_id: `cin:${r.id}`, status: "processing", progress: 5, error: `SWD Smart Edit is editing seconds ${start}–${end} (about ${need} Swdbot credits)… usually 3–10 min.` });
    return NextResponse.json({ id: job.id });
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
