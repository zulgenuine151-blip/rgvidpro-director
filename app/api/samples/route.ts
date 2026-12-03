import { NextResponse } from "next/server";
import { mkdir, writeFile, rename } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { TEMPLATES } from "@/lib/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = /^https:\/\/(?:[a-z0-9-]+\.)*swdbot\.io\/.+\.mp4$/i;

// Simpan video contoh untuk kad template. Body: { slug, url }
export async function POST(req: Request) {
  const admin = process.env.ADMIN_KEY;
  if (!admin || req.headers.get("x-admin-key") !== admin) return NextResponse.json({ error: "Tiada kebenaran" }, { status: 401 });
  const { slug, url } = await req.json().catch(() => ({}));
  if (!TEMPLATES.some((t) => t.slug === slug) || !ALLOWED.test(String(url)))
    return NextResponse.json({ error: "slug atau url tidak sah" }, { status: 400 });
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) return NextResponse.json({ error: `Muat turun gagal (${res.status})` }, { status: 502 });
  const dir = path.join(MEDIA_DIR, "samples");
  await mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${slug}.mp4.part`);
  await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
  await rename(tmp, path.join(dir, `${slug}.mp4`));
  return NextResponse.json({ ok: true, url: `/api/samples/${slug}` });
}
