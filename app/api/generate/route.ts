import { NextResponse } from "next/server";
import { getTemplate, localizeInputs, MODEL_CHOICES } from "@/lib/templates";
import { generate, uploadImage, videoModels } from "@/lib/swdbot";
import { createJob, updateJob } from "@/lib/db";
import { allowedChoices, resolveModel } from "@/lib/models";
import { currentOwner, NO_KEY } from "@/lib/userkey";
import { nereoKey } from "@/lib/nereo";
import { saveSound } from "@/lib/sound";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ASPECTS = ["9:16", "16:9", "1:1"];

export async function POST(req: Request) {
  try {
    const owner = currentOwner();
    if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
    const body = await req.json();
    const t = getTemplate(String(body.template || ""));
    if (!t) return NextResponse.json({ error: "Template not found" }, { status: 400 });

    const inputs: Record<string, string> = {};
    for (const f of t.fields) {
      if (f.type === "image") continue; // gambar dihantar dalam body.images
      const v = typeof body.inputs?.[f.key] === "string" ? body.inputs[f.key].slice(0, f.key === "prompt" ? 4000 : 600) : "";
      if (f.required && !v.trim()) return NextResponse.json({ error: `Please fill in: ${f.label}` }, { status: 400 });
      inputs[f.key] = v;
    }

    // Sehingga 9 gambar rujukan (format lama: inputs.image)
    const raw: unknown[] = Array.isArray(body.images) ? body.images : typeof body.inputs?.image === "string" && body.inputs.image ? [body.inputs.image] : [];
    const images = raw.filter((x): x is string => typeof x === "string" && x.startsWith("data:image/") && x.length < 8_000_000).slice(0, 9);
    const imgField = t.fields.find((f) => f.type === "image");
    if (imgField?.required && !images.length) return NextResponse.json({ error: `Please upload: ${imgField.label}` }, { status: 400 });

    const choices = await allowedChoices();
    const model = choices.some((m) => m.id === body.model) ? body.model : resolveModel(t.defaults.model, choices)!;
    const aspect = ASPECTS.includes(body.aspect) ? body.aspect : t.defaults.aspect;
    let duration = [5, 10].includes(Number(body.duration)) ? Number(body.duration) : t.defaults.duration;
    if (model.startsWith("veo-")) duration = 8;
    // Sesuaikan durasi & resolusi dengan apa yang model ini sokong
    let resolution = t.defaults.resolution;
    const info = (await videoModels().catch(() => [])).find((m) => m.id === model);
    if (info?.durations.length && !info.durations.includes(duration))
      duration = info.durations.slice().sort((a, b) => Math.abs(a - duration) - Math.abs(b - duration))[0];
    if (info?.resolutions.length && !info.resolutions.includes(resolution))
      resolution = info.resolutions.includes("720p") ? "720p" : info.resolutions[0];

    const textInputs = { ...inputs, ...(images.length ? { refs: String(images.length) } : {}) };
    let prompt = t.buildPrompt(localizeInputs(t, inputs));
    if (images.length > 1) prompt += ` Use the ${images.length} reference images for the exact appearance of the characters, products and places shown; keep them consistent in every shot.`;
    const job = await createJob({ template: t.slug, model, prompt, inputs: textInputs, aspect, owner });

    try {
      const image_urls = await Promise.all(images.map((img, i) => uploadImage(img, `ref-${job.id}-${i + 1}.jpg`)));

      const { jobId } = await generate({
        idempotencyKey: `rgvid-${job.id}`,
        model, prompt, duration, aspect_ratio: aspect, resolution, image_urls,
        negative_prompt: "blurry, distorted face, extra fingers, watermark, text, logo artifacts, low quality",
      });
      await updateJob(job.id, { provider_job_id: jobId, status: "processing" });
      // Bunyi Seed Audio 1.5 automatik jika kunci Nereo disambung (boleh dimatikan dengan sound:false)
      if (body.sound !== false && nereoKey()) {
        const dialog = typeof body.dialog === "string" ? body.dialog.trim().slice(0, 600) : "";
        await saveSound(job.id, { status: "pending", tries: 0, ctx: { template: t.slug, prompt, inputs, dialog, lang: "the same language the lines are written in" } }).catch(() => {});
      }
      return NextResponse.json({ id: job.id });
    } catch (e: any) {
      await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
      return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Server error" }, { status: 500 });
  }
}
