import { NextResponse } from "next/server";
import { mkdir, copyFile, rename } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { TEMPLATES } from "@/lib/templates";
import { getJob } from "@/lib/db";
import { cleanKey, currentOwner, ownerOf, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Pemilik laman = kunci pelayan (SWDBOT_API_KEY) atau senarai ADMIN_OWNERS (hash pemilik, dipisah koma)
function isSiteOwner(owner: string | null) {
  if (!owner) return false;
  const env = process.env.SWDBOT_API_KEY;
  // Lalai: pemilik director.rgvidpro.com (hash kunci pemilik, bukan kunci itu sendiri)
  const list = (process.env.ADMIN_OWNERS || "e0f29bea07f4b5e29ac8e45b").split(",").map((x) => x.trim()).filter(Boolean);
  return (!!env && ownerOf(cleanKey(env)) === owner) || list.includes(owner);
}

// GET: adakah user semasa boleh tetapkan video contoh
export async function GET() {
  return NextResponse.json({ admin: isSiteOwner(currentOwner()) });
}

// POST { slug, job }: jadikan video siap (milik pemilik laman) sebagai video contoh kad template
export async function POST(req: Request) {
  const owner = currentOwner();
  if (!isSiteOwner(owner)) return NextResponse.json({ error: "Only the site owner can set sample videos" }, { status: 403 });
  const { slug, job } = await req.json().catch(() => ({}));
  if (!TEMPLATES.some((t) => t.slug === slug)) return NextResponse.json({ error: "Unknown template" }, { status: 400 });
  const j = await getJob(Number(job));
  if (!owns(j, owner) || j!.status !== "completed") return NextResponse.json({ error: "Job not found or not finished" }, { status: 404 });
  const src = path.join(MEDIA_DIR, `${Number(job)}.mp4`);
  if (!existsSync(src)) return NextResponse.json({ error: "Video file missing" }, { status: 404 });
  const dir = path.join(MEDIA_DIR, "samples");
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${slug}.mp4.part`);
  await copyFile(src, tmp);
  await rename(tmp, path.join(dir, `${slug}.mp4`));
  return NextResponse.json({ ok: true, url: `/api/samples/${slug}` });
}
