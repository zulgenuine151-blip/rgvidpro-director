import { NextResponse } from "next/server";
import { readFile, rm, mkdir } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { createJob, updateJob } from "@/lib/db";
import { generate, uploadFile, uploadImage, videoModels } from "@/lib/swdbot";
import { currentOwner, owns, NO_KEY } from "@/lib/userkey";
import { getJob } from "@/lib/db";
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
    return NextResponse.json({ error: "Video sumber tidak dijumpai" }, { status: 404 });
  if (b.confirm !== true) return NextResponse.json({ error: "Sila sahkan ringkasan & kos dahulu" }, { status: 400 });
  const src = sourcePath(String(b.source || ""));
  if (!src) return NextResponse.json({ error: "Video sumber tidak sah" }, { status: 400 });
  const instruction = String(b.instruction || "").trim().slice(0, 800);
  if (instruction.length < 8) return NextResponse.json({ error: "Terangkan dengan jelas apa yang perlu ditukar" }, { status: 400 });
  const target = TARGETS[b.target] ? String(b.target) : "lain";
  const family = FAMILIES.some((f) => f.key === b.family) ? String(b.family) : "lain";

  const info = await probe(src).catch(() => null);
  if (!info) return NextResponse.json({ error: "Video sumber tidak dijumpai" }, { status: 404 });
  const start = Math.max(0, Math.round(Number(b.start) * 10) / 10);
  const end = Math.min(info.duration, Math.round(Number(b.end) * 10) / 10);
  const len = end - start;
  if (!(len >= MIN_SLOT && len <= MAX_SLOT + 0.05))
    return NextResponse.json({ error: `Bahagian yang diedit mesti ${MIN_SLOT}–${MAX_SLOT} saat` }, { status: 400 });

  // Model edit mesti salah satu calon yang dibenarkan untuk keluarga ini
  const { list } = await editCandidates(family);
  const m = list.find((x) => x.id === b.model) || list[0];
  if (!m) return NextResponse.json({ error: "Tiada model edit tersedia" }, { status: 502 });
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
    if (bytes.length > 50 * 1024 * 1024) throw new Error("Bahagian video melebihi 50 MB; pilih bahagian lebih pendek");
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
