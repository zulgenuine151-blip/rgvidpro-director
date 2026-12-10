// Sawaddi Motion Transfer: video pengguna + gambar rujukan → video baharu dengan gerakan & kamera yang sama
import { NextResponse } from "next/server";
import { readFile, rm, mkdir } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { createJob, updateJob } from "@/lib/db";
import { generate, uploadFile, uploadImage, videoModels } from "@/lib/swdbot";
import { currentOwner, NO_KEY } from "@/lib/userkey";
import { cutSegment, probe, sourcePath } from "@/lib/editing";
import { AD_COVERS } from "@/lib/adCovers";
import { MOTION_ENGINES, getMotionTemplate, motionPrompt } from "@/lib/motionTemplates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MIN_SEC = 4;

// Body: { tpl, source, images: dataURI[], prompt, engine, resolution, confirm: true }
export async function POST(req: Request) {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm the cost first" }, { status: 400 });
  const t = getMotionTemplate(String(b.tpl || ""));
  if (!t) return NextResponse.json({ error: "Unknown template" }, { status: 400 });
  const src = /^u\d+[a-z0-9]*$/.test(String(b.source || "")) ? sourcePath(String(b.source)) : null;
  if (!src) return NextResponse.json({ error: "Upload your source video first" }, { status: 400 });
  const info = await probe(src).catch(() => null);
  if (!info) return NextResponse.json({ error: "Source video not found — upload it again" }, { status: 404 });
  if (info.duration < MIN_SEC) return NextResponse.json({ error: `The source video must be at least ${MIN_SEC} seconds` }, { status: 400 });

  const eng = MOTION_ENGINES.find((e) => e.id === b.engine && e.modes.includes(t.mode)) || MOTION_ENGINES.find((e) => e.modes.includes(t.mode))!;
  const m = (await videoModels().catch(() => [])).find((x) => x.id === eng.id);
  if (!m) return NextResponse.json({ error: `${eng.label} is not available for your API key right now` }, { status: 502 });
  const resolution = m.resolutions.includes(b.resolution) ? String(b.resolution) : m.resolutions[0];

  const imgs: string[] = (Array.isArray(b.images) ? b.images : []).filter((x: unknown): x is string => typeof x === "string" && x.startsWith("data:image/"));
  const maxImg = eng.id === "kling-3-0-motion-control" ? 1 : t.mode === "swap" ? 4 : t.mode === "style" ? 7 : 8;
  if (t.mode !== "style" && !imgs.length) return NextResponse.json({ error: t.mode === "swap" ? "Add a photo of the new person / outfit / product" : "Add at least one photo of your character" }, { status: 400 });
  const userImgs = imgs.slice(0, maxImg);
  const userPrompt = String(b.prompt || "").trim().slice(0, 800);
  if (t.mode === "swap" && userPrompt.length < 4) return NextResponse.json({ error: "Describe who or what to swap (e.g. 'the man in the blue shirt')" }, { status: 400 });

  const sec = Math.min(info.duration, eng.maxSec);
  const aspect = info.width > info.height * 1.15 ? "16:9" : info.height > info.width * 1.15 ? "9:16" : "1:1";
  const prompt = motionPrompt(t, userPrompt, userImgs.length + (t.mode === "style" ? 1 : 0));
  const job = await createJob({
    template: "motion-transfer", model: m.id, prompt, aspect, owner,
    inputs: { tpl: t.slug, title: t.name, source: String(b.source), seconds: String(Math.round(sec)) },
  });

  const work = path.join(MEDIA_DIR, "tmp", `motion-${job.id}`);
  try {
    await mkdir(work, { recursive: true });
    // Hanya bahagian yang model guna (had saat enjin) — fail lebih kecil & caj tepat
    const seg = path.join(work, "src.mp4");
    await cutSegment(src, 0, sec, seg);
    const bytes = await readFile(seg);
    if (bytes.length > 80 * 1024 * 1024) throw new Error("Video exceeds 80 MB after trimming — use a smaller file");
    const videoUrl = await uploadFile(bytes, "video/mp4", "video", `motion-${job.id}.mp4`);
    const refs: string[] = [];
    // Gaya: gambar contoh gaya (asal kita) jadi rujukan pertama
    if (t.mode === "style" && AD_COVERS[t.slug]) {
      const r = await fetch(`https://swdbot.io/media/${AD_COVERS[t.slug]}.png`, { signal: AbortSignal.timeout(30000) });
      if (r.ok) refs.push(await uploadFile(Buffer.from(await r.arrayBuffer()), "image/png", "image", `style-${t.slug}.png`));
    }
    refs.push(...await Promise.all(userImgs.map((img, i) => uploadImage(img, `motion-${job.id}-ref-${i + 1}.jpg`))));
    if (!refs.length) throw new Error("Style reference could not be loaded — try again");
    const extra: Record<string, unknown> = { video_url: videoUrl, video_urls: [videoUrl], image_urls: refs.slice(0, m.imageMax.image_urls ?? 8), character_orientation: "video" };
    const { jobId } = await generate({ idempotencyKey: `rgvid-motion-${job.id}`, model: m.id, prompt, resolution, extra });
    await updateJob(job.id, { provider_job_id: jobId, status: "processing" });
    return NextResponse.json({ id: job.id });
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
