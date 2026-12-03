// Potong & bersih: pecah video kepada shot, kemudian buang atau senyapkan shot tertentu (tanpa kredit, ffmpeg sahaja)
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { mkdir, rename, rm, writeFile } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { probe } from "./editing";
import { loadFilm } from "./film";

const run = promisify(execFile);
const clipPath = (id: number, i: number) => path.join(MEDIA_DIR, "films", String(id), `${i}.mp4`); // sama seperti clipDir dalam film.ts

export interface Shot { start: number; end: number; sound: boolean; line?: string; muted?: boolean }
export type CutAction = "keep" | "mute" | "remove";

const r2 = (n: number) => Math.round(n * 100) / 100;

// Potongan adegan (scene change) dikesan oleh ffmpeg
async function sceneCuts(file: string): Promise<number[]> {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-an", "-vf", "select='gt(scene,0.3)',showinfo", "-f", "null", "-"], { timeout: 180000, maxBuffer: 1 << 26 });
  return [...stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1])).filter((t) => t > 0);
}

// Bahagian senyap → untuk tanda "ada bunyi" pada setiap shot
async function silences(file: string, dur: number): Promise<[number, number][]> {
  try {
    const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-map", "0:a:0", "-af", "silencedetect=n=-35dB:d=0.3", "-f", "null", "-"], { timeout: 180000, maxBuffer: 1 << 26 });
    const out: [number, number][] = [];
    let s = -1;
    for (const m of stderr.matchAll(/silence_(start|end): ([\d.]+)/g)) {
      if (m[1] === "start") s = Number(m[2]); else if (s >= 0) { out.push([s, Number(m[2])]); s = -1; }
    }
    if (s >= 0) out.push([s, dur]);
    return out;
  } catch { return [[0, dur]]; }
}

// Shot filem: ikut klip babak yang dicantum (tepat), dengan ayat dialog setiap shot
async function filmShots(id: number): Promise<{ start: number; end: number; line?: string; muted?: boolean }[] | null> {
  const f = await loadFilm(id).catch(() => null);
  if (!f) return null;
  const out: { start: number; end: number; line?: string; muted?: boolean }[] = [];
  let t = 0;
  for (const s of f.scenes.filter((x) => x.status === "done")) {
    const c = clipPath(id, s.i);
    if (!existsSync(c)) continue;
    const d = (await probe(c).catch(() => null))?.duration || 0;
    if (!d) continue;
    out.push({ start: t, end: t + d, line: s.line?.trim() || undefined, muted: !!s.mute });
    t += d;
  }
  return out.length ? out : null;
}

export async function detectShots(src: string, jobId?: number): Promise<{ duration: number; shots: Shot[] }> {
  const p = await probe(src);
  const dur = p.duration;
  let base = jobId ? await filmShots(jobId) : null;
  if (base) {
    // betulkan skala kecil (pembundaran bingkai) supaya hujung = tempoh sebenar
    const k = dur / base[base.length - 1].end;
    if (k > 0.9 && k < 1.1) base = base.map((b) => ({ ...b, start: b.start * k, end: b.end * k }));
    else base = null;
  }
  if (!base) {
    const cuts = await sceneCuts(src).catch(() => [] as number[]);
    const pts = [0];
    for (const c of cuts) if (c - pts[pts.length - 1] >= 0.8 && dur - c >= 0.8) pts.push(c);
    pts.push(dur);
    base = pts.slice(0, -1).map((s, i) => ({ start: s, end: pts[i + 1] }));
  }
  const sil = p.audio ? await silences(src, dur) : [[0, dur] as [number, number]];
  const shots = base.map((b) => {
    const quiet = sil.reduce((a, [s, e]) => a + Math.max(0, Math.min(e, b.end) - Math.max(s, b.start)), 0);
    return { ...b, start: r2(b.start), end: r2(b.end), sound: b.end - b.start - quiet > 0.4 };
  });
  return { duration: r2(dur), shots };
}

// Bina video baru: shot "remove" dibuang, shot "mute" disenyapkan, selebihnya dikekalkan
export async function cutVideo(src: string, segs: { start: number; end: number; action: CutAction }[], out: string) {
  const keep = segs.filter((s) => s.action !== "remove" && s.end - s.start > 0.05);
  if (!keep.length) throw new Error("Nothing left to keep");
  const p = await probe(src);
  const W = p.width - (p.width % 2), H = p.height - (p.height % 2), fps = p.fps || 24;
  const work = out + ".parts";
  await mkdir(work, { recursive: true });
  try {
    const parts: string[] = [];
    for (let k = 0; k < keep.length; k++) {
      const s = keep[k], len = (s.end - s.start).toFixed(3), o = path.join(work, `${k}.mp4`);
      const v = `scale=${W}:${H},setsar=1,fps=${fps},format=yuv420p`;
      const silent = s.action === "mute" || !p.audio;
      const args = silent
        ? ["-y", "-ss", String(s.start), "-t", len, "-i", src, "-f", "lavfi", "-t", len, "-i", "anullsrc=r=44100:cl=stereo", "-map", "0:v:0", "-map", "1:a:0", "-vf", v]
        : ["-y", "-ss", String(s.start), "-t", len, "-i", src, "-map", "0:v:0", "-map", "0:a:0", "-vf", v, "-af", "aresample=44100", "-ac", "2"];
      await run("ffmpeg", [...args, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-t", len, o], { timeout: 240000, maxBuffer: 1 << 24 });
      parts.push(o);
    }
    const list = path.join(work, "list.txt");
    await writeFile(list, parts.map((x) => `file '${x}'`).join("\n"));
    await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out + ".part.mp4"], { timeout: 240000 });
    await rename(out + ".part.mp4", out);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export const cutOut = (jobId: number) => path.join(MEDIA_DIR, `${jobId}.mp4`);
