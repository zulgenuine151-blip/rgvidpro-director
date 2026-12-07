// Slot Editing: potong bahagian video, jana semula bahagian itu sahaja, cantum semula.
import { execFile } from "child_process";
import { estimateCredits } from "./cost";
import { promisify } from "util";
import { existsSync } from "fs";
import { rename, copyFile, rm } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { videoModels, type VideoModel } from "./swdbot";

const run = promisify(execFile);

export const MAX_SLOT = 15; // saat maksimum setiap edit
export const MIN_SLOT = 2;

// Keluarga model: pengguna pilih model asal, kita cari model termurah dalam keluarga yang sama
export const FAMILIES: { key: string; label: string; prefix: string[] }[] = [
  { key: "seedance", label: "Seedance (ByteDance)", prefix: ["seedance-"] },
  { key: "kling", label: "Kling", prefix: ["kling-"] },
  { key: "minimax", label: "MiniMax / Hailuo", prefix: ["minimax-"] },
  { key: "wan", label: "Wan", prefix: ["wan-"] },
  { key: "gemini", label: "Gemini Omni / Veo (Google)", prefix: ["gemini-omni-", "veo-"] },
  { key: "grok", label: "Grok Imagine", prefix: ["grok-"] },
  { key: "lain", label: "Other / not sure", prefix: [] },
];

export function familyOf(modelId: string): string {
  const id = modelId.toLowerCase().replace(/\./g, "-");
  return FAMILIES.find((f) => f.prefix.some((p) => id.startsWith(p)))?.key || "lain";
}

const VIDEO_PARAMS = ["video_urls", "reference_video_urls", "video_url"];
const IMAGE_PARAMS = ["image_urls", "reference_image_urls"];
// Model khas (tukar gerakan, avatar, face swap) dan model yang perlukan sub-pilihan "model" tidak sesuai untuk edit umum
const SKIP = /motion|avatar|swap|omnihuman|lipsync/;

export function videoParam(m: VideoModel) { return VIDEO_PARAMS.find((p) => m.params.includes(p)); }
export function imageParam(m: VideoModel) { return IMAGE_PARAMS.find((p) => m.params.includes(p)); }

function editable(m: VideoModel) {
  return !!videoParam(m) && !SKIP.test(m.id) && !m.params.includes("model") && m.params.includes("prompt");
}

export async function editCandidates(family: string) {
  const all = (await videoModels()).filter(editable);
  const fam = FAMILIES.find((f) => f.key === family);
  const same = fam && fam.prefix.length ? all.filter((m) => fam.prefix.some((p) => m.id.startsWith(p))) : [];
  const price = (m: VideoModel) => estimateCredits(m, 5, m.resolutions[0]) ?? 9999;
  const list = (same.length ? same : all).slice().sort((a, b) => price(a) - price(b));
  return { sameFamily: same.length > 0, list };
}

export function pickDuration(m: VideoModel, seconds: number) {
  const ds = m.durations.slice().sort((a, b) => a - b);
  if (!ds.length) return Math.max(5, Math.ceil(seconds));
  return ds.find((d) => d >= seconds - 0.05) ?? ds[ds.length - 1];
}

export function pickResolution(m: VideoModel, height: number) {
  const rs = m.resolutions;
  if (!rs.length) return undefined;
  const num = (r: string) => (r === "4k" ? 2160 : parseInt(r, 10) || 0);
  const under = rs.filter((r) => num(r) <= Math.max(height, 480)).sort((a, b) => num(b) - num(a));
  return under[0] || rs.slice().sort((a, b) => num(a) - num(b))[0];
}

export function pickAspect(m: VideoModel, w: number, h: number) {
  if (!m.aspects.length) return undefined;
  const r = w / h;
  const val = (a: string) => { const [x, y] = a.split(":").map(Number); return x / y; };
  return m.aspects.slice().sort((a, b) => Math.abs(val(a) - r) - Math.abs(val(b) - r))[0];
}

// Lokasi fail sumber: id nombor = video Projek Saya, "u…" = video yang dimuat naik
export function sourcePath(id: string): string | null {
  // Video berkapsyen: edit dibuat pada salinan tanpa kapsyen (kapsyen dijana semula selepas edit)
  if (/^\d+$/.test(id)) { const clean = path.join(MEDIA_DIR, `${Number(id)}.nocap.mp4`); return existsSync(clean) ? clean : path.join(MEDIA_DIR, `${Number(id)}.mp4`); }
  if (/^u\d+[a-z0-9]*$/.test(id)) return path.join(MEDIA_DIR, "uploads", `${id}.mp4`);
  return null;
}

export interface Probe { duration: number; width: number; height: number; fps: number; audio: boolean }

export async function probe(file: string): Promise<Probe> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate", "-of", "json", file]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s: any) => s.codec_type === "video");
  if (!v) throw new Error("This file is not a valid video");
  const [n, d] = String(v.r_frame_rate || "30/1").split("/").map(Number);
  const fps = d ? n / d : 30;
  return {
    duration: Number(j.format?.duration || 0),
    width: Number(v.width), height: Number(v.height),
    fps: fps > 0 && fps < 121 ? Math.round(fps * 100) / 100 : 30,
    audio: (j.streams || []).some((s: any) => s.codec_type === "audio"),
  };
}

export async function cutSegment(src: string, start: number, end: number, out: string) {
  await run("ffmpeg", ["-y", "-ss", String(start), "-to", String(end), "-i", src,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", out], { timeout: 180000 });
}

// Gantikan [start,end] dalam video sumber dengan klip baru. Audio asal dikekalkan sepanjang video.
export async function splice(src: string, clip: string, start: number, end: number, out: string) {
  const p = await probe(src);
  const W = p.width % 2 ? p.width - 1 : p.width, H = p.height % 2 ? p.height - 1 : p.height;
  const norm = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${p.fps},format=yuv420p`;
  const parts: string[] = [];
  const f: string[] = [];
  if (start > 0.05) { f.push(`[0:v]trim=0:${start},setpts=PTS-STARTPTS,${norm}[a]`); parts.push("[a]"); }
  f.push(`[1:v]trim=0:${end - start},setpts=PTS-STARTPTS,${norm}[b]`); parts.push("[b]");
  if (p.duration - end > 0.05) { f.push(`[0:v]trim=start=${end},setpts=PTS-STARTPTS,${norm}[c]`); parts.push("[c]"); }
  f.push(`${parts.join("")}concat=n=${parts.length}:v=1:a=0[v]`);
  const args = ["-y", "-i", src, "-i", clip, "-filter_complex", f.join(";"), "-map", "[v]"];
  if (p.audio) args.push("-map", "0:a:0", "-c:a", "aac", "-shortest");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-movflags", "+faststart", out);
  await run("ffmpeg", args, { timeout: 280000, maxBuffer: 1 << 24 });
}

// Dipanggil selepas klip edit dimuat turun ke <id>.mp4: cantum ke video asal
export async function finishEdit(jobId: number, inputs: Record<string, string>) {
  const final = path.join(MEDIA_DIR, `${jobId}.mp4`);
  const clip = path.join(MEDIA_DIR, `${jobId}-clip.mp4`);
  if (!existsSync(clip)) await rename(final, clip);
  const src = sourcePath(inputs.source || "");
  if (!src || !existsSync(src)) throw new Error("The original video is no longer on the server");
  const tmp = path.join(MEDIA_DIR, `${jobId}.splice.mp4`);
  try {
    await splice(src, clip, Number(inputs.start), Number(inputs.end), tmp);
    await rename(tmp, final);
  } catch (e) {
    await rm(tmp, { force: true });
    await copyFile(clip, final); // sekurang-kurangnya pengguna dapat klip baru
    throw e;
  }
}
