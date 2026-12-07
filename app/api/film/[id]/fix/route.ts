import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { startFix, undoFix, fixInfo, cancelFix, adoptUaiFix } from "@/lib/film";
import { isAdmin } from "@/lib/userkey";
import { currentOwner, owns } from "@/lib/userkey";
import { uploadImage } from "@/lib/swdbot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// SWD Fix (hanya pemilik): { scene, images: (url | data:image)[], prompt?, mode, res } — atau { scene, undo: true }
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const scene = Number(b.scene);
  if (b.undo) return (await undoFix(id, scene)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Nothing to undo, or the film is busy" }, { status: 400 });
  if (b.cancel) return (await cancelFix(id, scene)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Nothing to cancel" }, { status: 400 });
  if (typeof b.uaiTask === "string" && isAdmin()) {
    const ok = await adoptUaiFix(id, scene, b.uaiTask.slice(0, 80), { images: [], prompt: typeof b.prompt === "string" ? b.prompt : undefined, mode: "smart_edit", res: b.res === "720p" ? "720p" : "480p" });
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Cannot adopt now" }, { status: 400 });
  }
  if (b.check) return NextResponse.json((await fixInfo(id, scene)) || { error: "Not found" });
  const raw: string[] = (Array.isArray(b.images) ? b.images : []).filter((x: unknown): x is string => typeof x === "string" && (/^https:\/\//.test(x) || x.startsWith("data:image/"))).slice(0, 4);
  let images: string[];
  try { images = await Promise.all(raw.map((x, k) => (x.startsWith("data:") ? uploadImage(x, `film-${id}-fix-${scene}-${k + 1}.jpg`) : Promise.resolve(x)))); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }); }
  const mode = b.mode === "creative_remix" || b.mode === "smart_edit" ? b.mode : "object_swap";
  const res = b.res === "720p" ? "720p" : "480p";
  const r = await startFix(id, scene, { images, prompt: typeof b.prompt === "string" ? b.prompt : undefined, mode, res });
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
}
