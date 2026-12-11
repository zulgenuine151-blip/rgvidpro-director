// Teaser daripada video pengguna sendiri: { style, sources: ["u…"], images: dataURI[≤2], title, taglines, release, credit, length, music, confirm }
import { NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { createJob } from "@/lib/db";
import { currentOwner, userKey, NO_KEY } from "@/lib/userkey";
import { probe, sourcePath } from "@/lib/editing";
import { teaserStyle, teaserLines, TEASER_DURATIONS } from "@/lib/teaserStyles";
import { startTeaser, imagePath, teaserMusicCredits, TEASER_PRICE, TEASER_MAX_IMAGES, TEASER_MAX_VIDEOS } from "@/lib/teaserEdit";
import { elKey } from "@/lib/elevenlabs";
import { credits } from "@/lib/swdbot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  // Harga skor muzik untuk setiap pilihan panjang (paparan borang)
  return NextResponse.json({ price: TEASER_PRICE, music: !!elKey(), credits: Object.fromEntries(TEASER_DURATIONS.map((d) => [d, teaserMusicCredits(d)])) });
}

export async function POST(req: Request) {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm first" }, { status: 400 });
  const st = teaserStyle(String(b.style || ""));
  if (!st) return NextResponse.json({ error: "Choose a teaser style" }, { status: 400 });
  const title = String(b.title || "").trim().slice(0, 60);
  if (!title) return NextResponse.json({ error: "Write the title" }, { status: 400 });

  // Video pengguna (wajib): fail yang dimuat naik melalui /api/edit/upload
  const ids: string[] = (Array.isArray(b.sources) ? b.sources : []).map(String).filter((x: string) => /^u\d+[a-z0-9]*$/.test(x)).slice(0, TEASER_MAX_VIDEOS);
  const sources: string[] = [];
  let footage = 0;
  for (const id of ids) {
    const f = sourcePath(id);
    const info = f ? await probe(f).catch(() => null) : null;
    if (f && info) { sources.push(f); footage += info.duration; }
  }
  if (!sources.length) return NextResponse.json({ error: "Upload at least one video of your own" }, { status: 400 });
  if (footage < 4) return NextResponse.json({ error: "Your video must be at least 4 seconds long" }, { status: 400 });

  const imgs: string[] = (Array.isArray(b.images) ? b.images : []).filter((x: unknown): x is string => typeof x === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(x)).slice(0, TEASER_MAX_IMAGES);
  const want = TEASER_DURATIONS.includes(Number(b.length)) ? Number(b.length) : 30;

  // Harga: 5 kredit setiap teaser (+ skor SWD Music jika dipilih). Semak baki dahulu, caj selepas siap.
  const sk = userKey();
  if (!sk) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  let music = null as null | { key: string; swdKey: string; credits: number };
  if (b.music === true) {
    const ek = elKey();
    if (!ek) return NextResponse.json({ error: "SWD Music is not available right now — turn the score off and try again" }, { status: 400 });
    music = { key: ek, swdKey: sk, credits: teaserMusicCredits(want) };
  }
  const need = Math.round((TEASER_PRICE + (music?.credits || 0)) * 100) / 100;
  const have = await credits().catch(() => 0);
  if (have < need) return NextResponse.json({ error: `Not enough Swdbot credits (needs ${need}, you have ${have.toFixed(2)})` }, { status: 402 });

  const inputs = {
    title, style: st.name, taglines: String(b.taglines || "").slice(0, 300), release: String(b.release || "").slice(0, 60),
    credit: String(b.credit || "").slice(0, 60), length: String(want), videos: String(sources.length), images: String(imgs.length), music: music ? "yes" : "no",
  };
  const job = await createJob({ template: st.slug, model: "teaser-edit", prompt: `${st.name} teaser from your own video`, inputs, aspect: "16:9", owner });
  await mkdir(path.join(MEDIA_DIR, "tmp"), { recursive: true });
  const images: string[] = [];
  for (let k = 0; k < imgs.length; k++) {
    const p = imagePath(job.id, k);
    await writeFile(p, Buffer.from(imgs[k].split(",")[1], "base64"));
    images.push(p);
  }
  startTeaser({
    id: job.id, style: st, sources, images, want, title,
    lines: teaserLines({ taglines: inputs.taglines }, st), release: inputs.release || st.release, credit: inputs.credit || undefined, music, swdKey: sk,
  });
  return NextResponse.json({ id: job.id });
}
