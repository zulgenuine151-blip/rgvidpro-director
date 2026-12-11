// Bahagian potongan teaser (tiada kebergantungan Next.js — boleh diuji sendiri): rancang shot, elak bingkai gelap, kod setiap shot.
import { execFile } from "child_process";
import { promisify } from "util";

const run = promisify(execFile);

async function probe(file: string) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type", "-of", "json", file]);
  return { audio: (JSON.parse(stdout).streams || []).some((s: any) => s.codec_type === "audio") };
}

export interface Shot { kind: "video" | "image"; src: string; at: number; len: number }

/** Rancang shot: video dibahagi ikut panjang, segmen diambil sama rata (elak 6% awal & akhir); gambar diselit. */
export function planShots(srcs: { file: string; dur: number }[], images: string[], want: number, len: number): Shot[] {
  const imgLen = Math.max(2.4, len * 1.2);
  const vidTime = Math.max(len * 3, want - images.length * imgLen);
  const n = Math.max(3, Math.round(vidTime / len));
  const total = srcs.reduce((a, s) => a + s.dur, 0);
  // Bilangan shot setiap video ikut panjangnya (sekurang-kurangnya 1), tidak melebihi apa yang video itu boleh beri
  let alloc = srcs.map((s) => Math.max(1, Math.round((s.dur / total) * n)));
  alloc = alloc.map((k, i) => Math.min(k, Math.max(1, Math.floor(srcs[i].dur / (len * 0.9)))));
  const shots: Shot[] = [];
  srcs.forEach((s, i) => {
    const k = alloc[i], l = Math.min(len, s.dur);
    const margin = Math.min(s.dur * 0.06, Math.max(0, (s.dur - l) / 2)), lo = margin, hi = Math.max(lo, s.dur - l - margin);
    for (let q = 0; q < k; q++) shots.push({ kind: "video", src: s.file, at: k === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * q) / (k - 1), len: l });
  });
  // Gambar 1 di tengah, gambar 2 sejurus sebelum kad tajuk (imej paling ikonik di penghujung)
  if (images[0]) shots.splice(Math.max(1, Math.floor(shots.length / 2)), 0, { kind: "image", src: images[0], at: 0, len: imgLen });
  if (images[1]) shots.push({ kind: "image", src: images[1], at: 0, len: imgLen });
  return shots;
}

/** Shot terlalu gelap (skrin hitam / peralihan)? Ambil satu bingkai tengah dan semak kecerahan purata. */
export async function tooDark(file: string, at: number): Promise<boolean> {
  try {
    const { stdout } = await run("ffmpeg", ["-v", "error", "-ss", at.toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=64:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"], { timeout: 30000 });
    const m = /YAVG=([\d.]+)/.exec(stdout);
    return !!m && Number(m[1]) < 20;
  } catch { return false; }
}

export async function encodeShot(s: Shot, out: string, W: number, H: number) {
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
  const fr = 30, frames = Math.round(s.len * fr);
  if (s.kind === "image") {
    // Zoom perlahan (Ken Burns) supaya gambar pun bergerak
    await run("ffmpeg", ["-y", "-loop", "1", "-framerate", String(fr), "-i", s.src, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
      "-vf", `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='min(1+0.0009*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${fr},setsar=1,format=yuv420p`,
      "-frames:v", String(frames), "-t", s.len.toFixed(2), "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-r", String(fr), "-c:a", "aac", "-ar", "44100", "-ac", "2", "-shortest", out], { timeout: 180000 });
    return;
  }
  const info = await probe(s.src);
  const audio = info.audio ? ["-map", "0:a:0"] : ["-map", "1:a"];
  await run("ffmpeg", ["-y", "-ss", s.at.toFixed(2), "-t", s.len.toFixed(2), "-i", s.src, "-f", "lavfi", "-t", s.len.toFixed(2), "-i", "anullsrc=r=44100:cl=stereo",
    "-vf", `${fit},fps=${fr},format=yuv420p`, "-af", `aresample=44100,afade=t=in:d=0.04,afade=t=out:st=${Math.max(0, s.len - 0.06).toFixed(2)}:d=0.06`,
    "-map", "0:v:0", ...audio, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-r", String(fr), "-c:a", "aac", "-ar", "44100", "-ac", "2", "-t", s.len.toFixed(2), out], { timeout: 180000 });
}

