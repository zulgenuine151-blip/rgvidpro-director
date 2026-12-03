import { NextResponse } from "next/server";
import { existsSync } from "fs";
import { createJob, getJob, updateJob } from "@/lib/db";
import { currentOwner, owns, NO_KEY } from "@/lib/userkey";
import { probe, sourcePath } from "@/lib/editing";
import { cutVideo, cutOut, type CutAction } from "@/lib/cut";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Body: { source, segments: [{ start, end, action: "keep" | "mute" | "remove" }], confirm: true }
// Tiada kredit digunakan: video baru dibina terus di server dengan ffmpeg.
export async function POST(req: Request) {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const source = String(b.source || "");
  if (/^\d+$/.test(source) && !owns(await getJob(Number(source)), owner)) return NextResponse.json({ error: "Source video not found" }, { status: 404 });
  const src = sourcePath(source);
  if (!src || !existsSync(src)) return NextResponse.json({ error: "Source video not found" }, { status: 404 });
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm first" }, { status: 400 });
  const info = await probe(src).catch(() => null);
  if (!info) return NextResponse.json({ error: "Source video not found" }, { status: 404 });

  const acts: CutAction[] = ["keep", "mute", "remove"];
  const segs = (Array.isArray(b.segments) ? b.segments : []).slice(0, 200)
    .map((s: any) => ({ start: Math.max(0, Number(s?.start) || 0), end: Math.min(info.duration, Number(s?.end) || 0), action: acts.includes(s?.action) ? s.action as CutAction : "keep" }))
    .filter((s: { start: number; end: number }) => s.end - s.start > 0.05)
    .sort((a: { start: number }, c: { start: number }) => a.start - c.start);
  if (!segs.length) return NextResponse.json({ error: "No shots given" }, { status: 400 });
  if (!segs.some((s: { action: CutAction }) => s.action !== "remove")) return NextResponse.json({ error: "You removed every shot; keep at least one" }, { status: 400 });
  if (!segs.some((s: { action: CutAction }) => s.action !== "keep")) return NextResponse.json({ error: "Nothing to change: mark at least one shot to remove or mute" }, { status: 400 });
  const removed = segs.filter((s: { action: CutAction }) => s.action === "remove").length, muted = segs.filter((s: { action: CutAction }) => s.action === "mute").length;

  const job = await createJob({
    template: "edit-cut", model: "ffmpeg", prompt: `Removed ${removed} shot(s), muted ${muted} shot(s)`, aspect: info.width > info.height ? "16:9" : info.height > info.width ? "9:16" : "1:1", owner,
    inputs: { source, removed: String(removed), muted: String(muted), segments: JSON.stringify(segs).slice(0, 8000) },
  });
  await updateJob(job.id, { status: "processing", progress: 10, error: "Cutting and joining the shots…" });
  // Dijalankan di latar belakang; halaman projek akan menunjukkan hasilnya
  cutVideo(src, segs, cutOut(job.id))
    .then(() => updateJob(job.id, { status: "completed", progress: 100, result_url: `/api/media/${job.id}`, error: null }))
    .catch((e) => updateJob(job.id, { status: "failed", error: `Cut failed: ${e.message}`.slice(0, 500) }));
  return NextResponse.json({ id: job.id });
}
