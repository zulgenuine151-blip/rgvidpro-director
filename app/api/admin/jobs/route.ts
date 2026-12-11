// Pentadbir sahaja: cari job semua pengguna (sokongan pelanggan)
import { NextResponse } from "next/server";
import { listJobs } from "@/lib/db";
import { isAdmin } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") || "").toLowerCase();
  const tpl = u.searchParams.get("tpl") || "";
  const jobs = (await listJobs(3000))
    .filter((j) => (!tpl || j.template === tpl || j.inputs?.tpl === tpl) && (!q || `${j.prompt} ${j.inputs?.title || ""} ${j.owner || ""}`.toLowerCase().includes(q)))
    .slice(0, 40)
    .map((j) => ({ id: j.id, owner: j.owner, template: j.template, tpl: j.inputs?.tpl, title: j.inputs?.title, status: j.status, credits: j.credits, model: j.model,
      created: j.created_at, result: j.result_url, prompt: j.prompt.slice(0, 300), error: j.error ? String(j.error).slice(0, 500) : undefined, giftTo: j.inputs?.giftTo, refSong: j.inputs?.refSong, regenOf: j.inputs?.regenOf }));
  return NextResponse.json({ jobs });
}
