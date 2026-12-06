import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { generateImage, jobStatus, downloadResult, imageModel } from "@/lib/swdbot";
import { userKey, NO_KEY, currentOwner } from "@/lib/userkey";
import { notify } from "@/lib/notices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Foto rujukan watak (badan penuh) / lokasi (tanpa orang) — dijana dengan kredit Swdbot pengguna sendiri
function prompt(kind: string, name: string, desc: string, style: string) {
  const look = /3d|pixar|animation|anime|cartoon|kartun/i.test(style) ? `${style} style` : "photorealistic, natural skin texture, real photo";
  return kind === "place"
    ? `Wide reference photo of a location for a film, ${look}. Location: ${name}${desc ? ` — ${desc}` : ""}. NO people in the image. Eye-level wide shot showing the whole space with its furniture and props clearly visible, natural lighting, no text, no watermark.`
    : `Full-body reference photo of a film character, ${look}. Character: ${name}${desc ? ` — ${desc}` : ""}. Standing straight facing the camera, the WHOLE body visible from head to toe including shoes, face clearly visible, wearing exactly the described outfit and accessories, hands empty, plain light-grey studio background, soft even lighting, only this one person, no text, no watermark.`;
}

// Harga anggaran (dipaparkan pada butang)
export async function GET(req: Request) {
  if (!userKey()) return NextResponse.json({ error: NO_KEY }, { status: 401 });
  const job = new URL(req.url).searchParams.get("job");
  if (!job) {
    const m = await imageModel().catch(() => null);
    return NextResponse.json({ model: m?.id || null, credits: m?.credits ?? null });
  }
  try {
    const st = await jobStatus(job);
    if (st.state === "failed") return NextResponse.json({ state: "failed", error: st.error });
    if (st.state !== "completed") return NextResponse.json({ state: "running", progress: st.progress ?? null });
    const res = await downloadResult(job, st.mediaPath);
    const type = (res.headers.get("content-type") || "image/png").split(";")[0];
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = /image\/(jpeg|png|webp)/.test(type) ? type : "image/png";
    notify(currentOwner(), st.charged, "Create photo", `img:${job}`);
    return NextResponse.json({ state: "done", image: `data:${mime};base64,${buf.toString("base64")}`, charged: st.charged ?? null });
  } catch (e: any) {
    return NextResponse.json({ state: "running", note: e.message });
  }
}

export async function POST(req: Request) {
  if (!userKey()) return NextResponse.json({ error: NO_KEY }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "place" ? "place" : "char";
  const name = String(b.name || "").trim().slice(0, 40);
  const desc = String(b.desc || "").trim().slice(0, 600);
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  try {
    const r = await generateImage({ idempotencyKey: `rgvid-ref-${randomBytes(8).toString("hex")}`, prompt: prompt(kind, name, desc, String(b.style || "")), aspect: kind === "place" ? "16:9" : "9:16" });
    return NextResponse.json({ job: r.jobId, credits: r.credits });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
