// Enjin kad tajuk Teaser Styles (pelayan): gred warna + letterbox + grain, tagline beranimasi tepat sebelum potongan,
// kad tajuk & tarikh tayangan di hujung, dan kesan bunyi (whoosh / boom / glitch) yang disintesis sendiri dengan ffmpeg.
// Model video AI tidak boleh menulis teks dengan kemas — semua tipografi dilukis di sini (libass).
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { mkdir, rename, rm, writeFile } from "fs/promises";
import path from "path";
import type { CardLook, SfxKit, TeaserStyle } from "./teaserStyles";
import { TEASER_END_SEC } from "./teaserStyles";

const run = promisify(execFile);
const FONTS = () => path.join(process.cwd(), "public", "fonts");

export interface TeaserCardOpts {
  style: TeaserStyle; title: string; lines: string[]; release?: string; credit?: string;
  cuts: number[]; // masa potongan antara shot (s) dalam footage
  baseVol?: number; // kekuatan audio asal footage (lalai 0.75)
  keepLook?: boolean; // Pro Edit: jangan ubah warna/letterbox video (sudah disunting studio) — tambah kad & bunyi sahaja
}

async function probe(file: string): Promise<{ w: number; h: number; dur: number; audio: boolean }> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", file]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s: any) => s.codec_type === "video") || {};
  return { w: v.width || 1280, h: v.height || 720, dur: Number(j.format?.duration) || 0, audio: (j.streams || []).some((s: any) => s.codec_type === "audio") };
}

// ── Masa tagline: setiap baris berakhir TEPAT pada potongan; jika potongan kurang, sebar sama rata ──
export function cardTimes(cuts: number[], dur: number, n: number, hold = 1.8, from = 0): { a: number; b: number }[] {
  const lo = Math.max(hold + 0.4, from + hold + 0.3), hi = dur - 2.2;
  const usable = [...new Set(cuts.map((c) => Math.round(c * 100) / 100))].filter((c) => c > lo && c < hi).sort((x, y) => x - y);
  // Calon: potongan dahulu; jika tidak cukup, tengah segmen panjang (≥ 4.5 s) di antara potongan
  const cand = [...usable];
  const marks = [lo - hold, ...usable, hi];
  for (let k = 0; cand.length < n && k < 6; k++) {
    const segs = marks.slice(1).map((m, i) => [marks[i], m] as const).filter(([x, y]) => y - x >= 4.5);
    if (!segs.length) break;
    for (const [x, y] of segs) if (cand.length < n) cand.push(Math.round(((x + y) / 2 + hold / 2) * 100) / 100);
    marks.splice(0, marks.length, ...[...new Set([...marks, ...cand])].sort((x, y) => x - y));
  }
  cand.sort((x, y) => x - y);
  let ends = cand.length <= n ? cand : Array.from({ length: n }, (_, k) => cand[Math.round(((k + 1) * (cand.length + 1)) / (n + 1)) - 1]);
  ends = [...new Set(ends)].sort((x, y) => x - y);
  if (!ends.length) ends = Array.from({ length: n }, (_, k) => Math.round((lo + ((hi - lo) * k) / Math.max(1, n - 1 || 1)) * 100) / 100);
  const out: { a: number; b: number }[] = [];
  for (const b of ends) {
    const prev = out[out.length - 1];
    const a = Math.max(prev ? prev.b + 0.25 : 0.4, b - hold);
    if (b - a >= 0.9) out.push({ a, b });
  }
  return out;
}

// ── ASS ──
const ass = (hex: string, alpha = "00") => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); const c = m ? m[1] : "FFFFFF"; return `&H${alpha}${c.slice(4, 6)}${c.slice(2, 4)}${c.slice(0, 2)}&`; };
const ts = (t: number) => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return `${h}:${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`; };
const ms = (s: number) => Math.round(s * 1000);
const clean = (t: string) => t.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
const ev = (layer: number, a: number, b: number, style: string, text: string) => `Dialogue: ${layer},${ts(a)},${ts(b)},${style},,0,0,0,,${text}`;
const box = (w: number, h: number) => `{\\p1}m 0 0 l ${w} 0 ${w} ${h} 0 ${h}{\\p0}`;

function fontSize(look: CardLook, h: number, text: string, w: number, big = false) {
  const base = { slam: 0.27, cinematic: 0.088, glitch: 0.095, neon: 0.2, clean: 0.08 }[look] * h * (big ? 1.25 : 1);
  // Lebar anggaran ≈ 0.55 × saiz × bilangan aksara (Bebas/Anton lebih sempit) — kecilkan jika melebihi 86% lebar
  const k = look === "slam" || look === "neon" ? 0.45 : look === "cinematic" ? 0.95 : look === "glitch" ? 0.82 : 0.62;
  const fit = (w * 0.86) / Math.max(1, text.length * k);
  return Math.round(Math.min(base, fit));
}

/** Satu baris teks beranimasi ikut rupa gaya. a/b dalam saat; (x,y) tengah teks. */
function animText(st: TeaserStyle, a: number, b: number, text: string, x: number, y: number, size: number, W: number, H: number, layer = 5): string[] {
  const d = ms(b - a), L: string[] = [];
  const pos = `\\an5\\pos(${x},${y})`, col = ass(st.color), acc = ass(st.accent);
  const t = clean(text);
  switch (st.look) {
    case "slam": {
      // Hentaman: besar & kabur → saiz tepat dalam 0.14 s, kemudian tolakan perlahan; kilat putih pada hentaman
      L.push(ev(layer, a, b, "T", `{${pos}\\fs${size}\\fsp${Math.round(size * 0.04)}\\c${col}\\3c&H000000&\\bord0\\shad0\\fscx150\\fscy150\\blur10\\alpha&H60&\\t(0,140,\\fscx100\\fscy100\\blur0\\alpha&H00&)\\t(140,${d},\\fscx107\\fscy107)}${t}`));
      L.push(ev(layer + 1, a + 0.12, a + 0.26, "T", `{\\an7\\pos(0,0)\\c&HFFFFFF&\\bord0\\shad0\\alpha&H70&\\t(0,140,\\alpha&HFF&)}${box(W, H)}`));
      break;
    }
    case "cinematic": {
      // Huruf berjarak luas yang mengembang perlahan, cahaya lembut, pudar masuk/keluar
      L.push(ev(layer, a, b, "T", `{${pos}\\fs${size}\\c${col}\\3c${acc}\\3a&HB0&\\bord${Math.max(2, Math.round(size / 14))}\\blur${Math.round(size / 6)}\\shad0\\fsp${Math.round(size * 0.12)}\\t(0,${d},\\fsp${Math.round(size * 0.32)})\\fad(${Math.min(600, d / 3)},${Math.min(350, d / 4)})}${t}`));
      L.push(ev(layer + 1, a, b, "T", `{${pos}\\fs${size}\\c${col}\\bord0\\shad0\\fsp${Math.round(size * 0.12)}\\t(0,${d},\\fsp${Math.round(size * 0.32)})\\fad(${Math.min(600, d / 3)},${Math.min(350, d / 4)})}${t}`));
      break;
    }
    case "glitch": {
      // Pecahan RGB (merah/sian) yang bergetar pada awal & tengah, kemudian stabil; kelipan
      const off = Math.max(3, Math.round(size * 0.06));
      const j = [[-off, 0], [off, -2], [-off * 2, 2], [off, 1], [0, 0]];
      const seg = 0.07;
      j.forEach(([dx, dy], k) => {
        const s0 = a + k * seg, s1 = k === j.length - 1 ? b : s0 + seg;
        L.push(ev(layer, s0, s1, "T", `{\\an5\\pos(${x + dx - off},${y + dy})\\fs${size}\\c&H0000FF&\\bord0\\shad0\\alpha&H50&}${t}`));
        L.push(ev(layer, s0, s1, "T", `{\\an5\\pos(${x - dx + off},${y - dy})\\fs${size}\\c&HFFFF00&\\bord0\\shad0\\alpha&H50&}${t}`));
        L.push(ev(layer + 1, s0, s1, "T", `{\\an5\\pos(${x + (k % 2 ? dx / 2 : 0)},${y})\\fs${size}\\c${col}\\bord0\\shad0${k === 1 ? "\\alpha&H90&" : ""}}${t}`));
      });
      // gangguan kedua di tengah
      const mid = a + (b - a) * 0.6;
      L.push(ev(layer + 2, mid, mid + 0.06, "T", `{\\an5\\pos(${x + off * 2},${y + 3})\\fs${size}\\c${acc}\\bord0\\shad0\\alpha&H30&\\fscx104}${t}`));
      // garisan imbasan nipis
      L.push(ev(layer + 3, a, a + 0.18, "T", `{\\an7\\pos(0,${Math.round(y + size * 0.1)})\\c${acc}\\bord0\\shad0\\alpha&H70&}{\\p1}m 0 0 l ${W} 0 ${W} 3 0 3{\\p0}`));
      break;
    }
    case "neon": {
      // Tiub neon menyala berkelip: cahaya kabur besar + teras putih-merah jambu
      const flick = `\\t(0,60,\\alpha&HFF&)\\t(60,120,\\alpha&H00&)\\t(120,170,\\alpha&HC0&)\\t(170,260,\\alpha&H00&)`;
      L.push(ev(layer, a, b, "T", `{${pos}\\fs${size}\\c${col}\\3c${col}\\bord${Math.round(size / 10)}\\blur${Math.round(size / 3)}\\shad0\\alpha&H00&${flick}\\fad(0,200)}${t}`));
      L.push(ev(layer + 1, a, b, "T", `{${pos}\\fs${size}\\c&HFFFFFF&\\3c${col}\\bord${Math.max(1, Math.round(size / 28))}\\blur1\\shad0${flick}\\fad(0,200)}${t}`));
      break;
    }
    default: {
      // Bersih: naik perlahan + pudar, bayang lembut
      L.push(ev(layer, a, b, "T", `{\\an5\\move(${x},${y + Math.round(size * 0.5)},${x},${y},0,450)\\fs${size}\\fsp${Math.round(size * 0.06)}\\c${col}\\bord0\\shad${Math.max(1, Math.round(size / 18))}\\4c&H000000&\\4a&H60&\\fad(350,300)}${t}`));
    }
  }
  return L;
}

function buildAss(o: TeaserCardOpts, W: number, H: number, dur: number, times: { a: number; b: number }[]): string {
  const st = o.style, end = dur + TEASER_END_SEC;
  const lb = st.grade.letterbox && W > H && !o.keepLook ? Math.round(H * 0.11) : 0;
  const L: string[] = [];
  // Tagline di atas footage: gelapkan footage, teks, potong pada shot seterusnya
  times.forEach(({ a, b }, k) => {
    const text = o.lines[k];
    if (!text) return;
    L.push(ev(1, a, b, "T", `{\\an7\\pos(0,0)\\c&H000000&\\bord0\\shad0\\alpha&H48&\\fad(220,0)}${box(W, H)}`));
    L.push(...animText(st, a + 0.05, b, text.toUpperCase(), Math.round(W / 2), Math.round(H / 2), fontSize(st.look, H, text, W), W, H));
  });
  // Kad hujung: latar hitam + cahaya lembut warna gaya
  const t0 = dur, tTitle = t0 + 0.35, tRel = t0 + 3.3;
  L.push(ev(0, t0, end, "T", `{\\an7\\pos(0,0)\\c&H000000&\\bord0\\shad0}${box(W, H)}`));
  L.push(ev(1, tTitle, tRel - 0.15, "T", `{\\an5\\pos(${W / 2},${H / 2})\\c${ass(st.accent)}\\bord0\\shad0\\alpha&HD8&\\blur${Math.round(H / 8)}\\fad(400,300)}{\\p1}m ${-W * 0.3} ${-H * 0.06} l ${W * 0.3} ${-H * 0.06} ${W * 0.3} ${H * 0.06} ${-W * 0.3} ${H * 0.06}{\\p0}`));
  if (o.credit?.trim()) {
    // "… PRESENTS" pada pembukaan, di atas shot pertama
    const c = clean(o.credit).toUpperCase();
    const fs = Math.round(Math.min(H * 0.04, (W * 0.8) / Math.max(1, c.length * 0.85)));
    const cf = st.look === "cinematic" ? st.font : st.look === "glitch" ? "Orbitron" : "Inter";
    L.push(ev(3, 0.5, Math.min(2.7, dur - 0.5), "T", `{\\an5\\pos(${W / 2},${H / 2})\\fn${cf}\\fs${fs}\\fsp${Math.round(fs * 0.45)}\\c&HE8E8E8&\\bord0\\shad${Math.max(1, Math.round(fs / 12))}\\4a&H40&\\fad(500,400)}${c}`));
  }
  const title = clean(o.title).toUpperCase();
  L.push(...animText(st, tTitle + 0.1, tRel - 0.15, title, Math.round(W / 2), Math.round(H / 2), fontSize(st.look, H, title, W, true), W, H, 4));
  if (o.release?.trim()) {
    const r = clean(o.release).toUpperCase();
    const rf = st.look === "cinematic" ? st.font : st.look === "glitch" ? "Orbitron" : "Inter";
    const fs = Math.round(Math.min(H * 0.058, (W * 0.84) / Math.max(1, r.length * (rf === "Inter" ? 0.95 : 1.05))));
    L.push(ev(4, tRel, end - 0.05, "T", `{\\an5\\pos(${W / 2},${Math.round(H * 0.5)})\\fn${rf}\\fs${fs}\\fsp${Math.round(fs * 0.35)}\\c${ass(st.color)}\\bord0\\shad0\\fad(380,500)}${r}`));
    L.push(ev(4, tRel + 0.2, end - 0.05, "T", `{\\an5\\pos(${W / 2},${Math.round(H * 0.5 + fs * 1.1)})\\c${ass(st.accent)}\\bord0\\shad0\\fad(500,500)}{\\p1}m ${-W * 0.06} 0 l ${W * 0.06} 0 ${W * 0.06} 2 ${-W * 0.06} 2{\\p0}`));
  }
  // Letterbox 2.39:1 di atas semua (kecuali kad hujung yang sudah hitam)
  if (lb) {
    L.push(ev(9, 0, dur, "T", `{\\an7\\pos(0,0)\\c&H000000&\\bord0\\shad0}{\\p1}m 0 0 l ${W} 0 ${W} ${lb} 0 ${lb}{\\p0}`));
    L.push(ev(9, 0, dur, "T", `{\\an7\\pos(0,${H - lb})\\c&H000000&\\bord0\\shad0}{\\p1}m 0 0 l ${W} 0 ${W} ${lb} 0 ${lb}{\\p0}`));
  }
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 2", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: T,${st.font},${Math.round(H * 0.1)},${ass(st.color)},&H00FFFFFF&,&H00000000&,&H00000000&,${st.font === "Inter" ? -1 : 0},0,0,0,100,100,0,0,1,0,0,5,0,0,0,1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...L,
  ].join("\n");
}

// ── Kesan bunyi (disintesis) ──
async function synth(file: string, expr: string, dur: number, post = "") {
  await run("ffmpeg", ["-y", "-f", "lavfi", "-i", `aevalsrc=${expr}:s=44100:d=${dur}`, ...(post ? ["-af", post] : []), "-ac", "2", file], { timeout: 60000 });
}
async function sfxKit(dir: string, kit: SfxKit) {
  await mkdir(dir, { recursive: true });
  const f = (n: string) => path.join(dir, `${n}.wav`);
  // Boom: sinus turun 95→38 Hz + hentakan hingar rendah, reput eksponen
  if (!existsSync(f("boom"))) await synth(f("boom"), "'0.95*sin(2*PI*(38*t+(57/5)*(1-exp(-5*t))))*exp(-1.6*t)+0.5*(random(0)*2-1)*exp(-18*t)'", 3.2, "lowpass=f=220,volume=1.6,alimiter=limit=0.95");
  // Braam lebih epik: dua sinus berlapis + harmonik sawtooth lembut
  if (!existsSync(f("braam"))) await synth(f("braam"), "'(0.6*sin(2*PI*55*t)+0.35*sin(2*PI*82.5*t)+0.25*(2*mod(110*t,1)-1))*min(1,t*12)*exp(-0.9*t)'", 3.6, "lowpass=f=900,volume=1.3,alimiter=limit=0.95");
  // Whoosh: hingar dengan sampul naik lalu putus (menuju hentaman)
  if (!existsSync(f("whoosh"))) await synth(f("whoosh"), "'(random(0)*2-1)*pow(t/1.1,2.6)*lt(t,1.1)'", 1.15, "bandpass=f=1800:width_type=o:w=2.2,volume=0.55");
  // Glitch: letusan digital pendek
  if (!existsSync(f("glitch"))) await synth(f("glitch"), "'(random(0)*2-1)*lt(mod(floor(t*90),3),2)*exp(-9*t)+0.4*sin(2*PI*1200*t)*(mod(floor(t*40),2))*exp(-14*t)'", 0.45, "acrusher=bits=6:mode=log:aa=0,volume=0.7");
  // Zap neon: sapuan sinus turun pantas
  if (!existsSync(f("zap"))) await synth(f("zap"), "'0.6*sin(2*PI*(2400*t-1800*t*t))*exp(-7*t)'", 0.5, "volume=0.6");
  // Sentuhan lembut (piano-like): sinus dengan harmonik, reput panjang
  if (!existsSync(f("soft"))) await synth(f("soft"), "'(0.5*sin(2*PI*110*t)+0.25*sin(2*PI*220*t)+0.12*sin(2*PI*330*t))*exp(-1.3*t)+0.35*sin(2*PI*(40*t+(30/6)*(1-exp(-6*t))))*exp(-2*t)'", 3, "lowpass=f=1500,volume=1.2");
  const hit = kit === "epic" ? "braam" : kit === "glitch" ? "glitch" : kit === "neon" ? "zap" : kit === "soft" ? "soft" : "boom";
  return { whoosh: f("whoosh"), hit: f(hit), boom: f(kit === "soft" ? "soft" : kit === "epic" ? "braam" : "boom") };
}

function gradeFilter(st: TeaserStyle) {
  const g = st.grade;
  const tint = { teal: "colorbalance=rs=-0.06:bs=0.07:rh=0.07:bh=-0.05", warm: "colorbalance=rs=0.05:bs=-0.05:rm=0.04:bm=-0.03", cold: "colorbalance=rs=-0.05:bs=0.08:bm=0.04", mono: "hue=s=0", none: "" }[g.tint || "none"];
  return [`eq=contrast=${g.contrast}:saturation=${g.saturation}${g.gamma ? `:gamma=${g.gamma}` : ""}`, tint, "vignette=angle=PI/5", g.grain ? `noise=alls=${g.grain}:allf=t` : ""].filter(Boolean).join(",");
}

/** Proses `file` (video teaser yang sudah dicantum) di tempat: gred, tagline, kad hujung & bunyi. */
export async function renderTeaserCards(file: string, work: string, o: TeaserCardOpts): Promise<{ total: number }> {
  await mkdir(work, { recursive: true });
  const p = await probe(file);
  const W = p.w % 2 ? p.w - 1 : p.w, H = p.h % 2 ? p.h - 1 : p.h, dur = p.dur;
  const times = cardTimes(o.cuts, dur, o.lines.length, 1.8, o.credit?.trim() ? 2.7 : 0);
  const assFile = path.join(work, "cards.ass");
  await writeFile(assFile, buildAss(o, W, H, dur, times));
  const kit = await sfxKit(path.join(work, "sfx"), o.style.sfx);
  // Senarai bunyi: whoosh menuju setiap tagline, hentaman pada tagline; boom besar pada tajuk, sentuhan pada tarikh
  const events: { f: string; at: number; vol: number }[] = [];
  for (const t of times) {
    if (o.style.sfx !== "soft") events.push({ f: kit.whoosh, at: Math.max(0, t.a - 1.05), vol: 0.8 });
    events.push({ f: kit.hit, at: t.a + 0.03, vol: 0.9 });
  }
  events.push({ f: kit.whoosh, at: Math.max(0, dur + 0.45 - 1.1), vol: 0.9 });
  events.push({ f: kit.boom, at: dur + 0.45, vol: 1.1 });
  if (o.release?.trim()) events.push({ f: kit.hit, at: dur + 3.3, vol: 0.55 });
  const total = dur + TEASER_END_SEC;
  const inputs = ["-i", file, "-f", "lavfi", "-t", total.toFixed(2), "-i", "anullsrc=r=44100:cl=stereo"];
  events.forEach((e) => inputs.push("-i", e.f));
  const sfx = events.map((e, k) => `[${k + 2}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${e.vol},adelay=${Math.round(e.at * 1000)}:all=1[s${k}]`).join(";");
  const esc = (s: string) => s.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  // Audio asal footage diperlahankan sedikit supaya muzik & bunyi teaser menonjol; dipanjangkan untuk kad hujung
  const base = p.audio ? `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${o.baseVol ?? 0.75},apad=whole_dur=${total.toFixed(2)}[base]` : `[1:a]anull[base]`;
  const graph = [
    `[0:v]scale=${W}:${H},setsar=1,${o.keepLook ? "null" : gradeFilter(o.style)},tpad=stop_mode=add:stop_duration=${TEASER_END_SEC}:color=black,subtitles='${esc(assFile)}':fontsdir='${esc(FONTS())}',format=yuv420p[v]`,
    base,
    sfx,
    `[base]${events.map((_, k) => `[s${k}]`).join("")}amix=inputs=${events.length + 1}:normalize=0:duration=first,atrim=0:${total.toFixed(2)},alimiter=limit=0.95[a]`,
  ].filter(Boolean).join(";");
  const g = path.join(work, "graph.txt");
  await writeFile(g, graph);
  const tmp = path.join(work, "teaser.mp4");
  await run("ffmpeg", ["-y", ...inputs, "-filter_complex_script", g, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp], { timeout: 900000 });
  await rename(tmp, file);
  await rm(assFile, { force: true });
  return { total };
}
