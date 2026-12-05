import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { dubCheck, dubFix, dubUndo } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// SWD Dub (hanya pemilik): { scene, action: "check" } · { scene, action: "fix", edits: [{ k, text }] } · { scene, action: "undo" }
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const scene = Number(b.scene);
  if (b.action === "undo") return (await dubUndo(id, scene)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Nothing to undo, or the film is busy" }, { status: 400 });
  if (b.action === "fix") {
    const edits = (Array.isArray(b.edits) ? b.edits : []).map((e: any) => ({ k: Number(e?.k), text: String(e?.text || "").slice(0, 600) })).filter((e: { k: number; text: string }) => Number.isInteger(e.k) && e.k >= 0 && e.text.trim()).slice(0, 12);
    const r = await dubFix(id, scene, edits);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
  }
  const r = await dubCheck(id, scene);
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
}
