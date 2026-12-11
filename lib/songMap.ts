// Music Video: analisis lagu di pelayan (tanpa perpustakaan luar) — tempo, beat, bar (downbeat) dan bahagian lagu
// (intro / verse / chorus / bridge / outro), kemudian rancang shot supaya setiap potongan jatuh TEPAT pada bar,
// lebih-lebih lagi pada sempadan bahagian lagu. Klip dijana pada durasi model (5/10/15 s…) dan dipotong ke
// panjang bar semasa dicantum, jadi potongan sentiasa ikut muzik, bukan ikut jam.
import { execFile } from "child_process";
import { promisify } from "util";

const run = promisify(execFile);

export type SectionKind = "intro" | "verse" | "chorus" | "bridge" | "outro";
export interface Section { start: number; end: number; kind: SectionKind; vocal?: boolean }
export interface SongMap { dur: number; bpm: number; beats: number[]; bars: number[]; barEnergy: number[]; sections: Section[] }
export interface BeatShot { start: number; cut: number; gen: number; kind: SectionKind; vocal: boolean }

const SR = 11025, HOP = 256, WIN = 1024, FPS = SR / HOP;

async function pcm(file: string, maxSec = 240): Promise<Float32Array> {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-t", String(maxSec), "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"],
    { encoding: "buffer", maxBuffer: 256 * 1024 * 1024, timeout: 120000 }) as unknown as { stdout: Buffer };
  const n = Math.floor(stdout.length / 2), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = stdout.readInt16LE(i * 2) / 32768;
  return out;
}

// FFT radix-2 (tempat), cukup untuk tetingkap 1024
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Sampul onset (spectral flux), flux bass (<150 Hz) dan tenaga RMS setiap frame. */
function features(x: Float32Array) {
  const frames = Math.max(0, Math.floor((x.length - WIN) / HOP));
  const onset = new Float64Array(frames), bass = new Float64Array(frames), rms = new Float64Array(frames);
  const han = new Float64Array(WIN).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  const bins = WIN / 2, bassTop = Math.ceil((150 / SR) * WIN);
  let prev = new Float64Array(bins);
  const re = new Float64Array(WIN), im = new Float64Array(WIN);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = 0; i < WIN; i++) { const v = x[f * HOP + i]; re[i] = v * han[i]; im[i] = 0; e += v * v; }
    rms[f] = Math.sqrt(e / WIN);
    fft(re, im);
    const cur = new Float64Array(bins);
    let fl = 0, fb = 0;
    for (let k = 1; k < bins; k++) {
      cur[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
      const d = cur[k] - prev[k];
      if (d > 0) { fl += d; if (k <= bassTop) fb += d; }
    }
    onset[f] = fl; bass[f] = fb; prev = cur;
  }
  // Buang purata bergerak (≈0.5 s) dan normalkan
  const W = Math.round(FPS * 0.25);
  const norm = (a: Float64Array) => {
    const out = new Float64Array(a.length);
    let mx = 0;
    for (let i = 0; i < a.length; i++) {
      let s = 0, c = 0;
      for (let j = Math.max(0, i - W); j <= Math.min(a.length - 1, i + W); j++) { s += a[j]; c++; }
      out[i] = Math.max(0, a[i] - s / c); if (out[i] > mx) mx = out[i];
    }
    if (mx > 0) for (let i = 0; i < out.length; i++) out[i] /= mx;
    return out;
  };
  return { onset: norm(onset), bass: norm(bass), rms };
}

/** Tempo melalui autokorelasi sampul onset (70–180 BPM, dengan keutamaan sekitar 115 BPM). Pulangkan tempoh dalam frame. */
function tempo(on: Float64Array): number {
  const lo = Math.floor((60 / 180) * FPS), hi = Math.ceil((60 / 70) * FPS);
  let best = 0, bestLag = Math.round((60 / 120) * FPS);
  const ac: number[] = [];
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0;
    for (let i = lag; i < on.length; i++) s += on[i] * on[i - lag];
    ac[lag] = s;
    const bpm = (60 * FPS) / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2));
    if (s * w > best) { best = s * w; bestLag = lag; }
  }
  // Interpolasi parabola untuk tempoh pecahan frame
  const a = ac[bestLag - 1], b = ac[bestLag], c = ac[bestLag + 1];
  if (a != null && c != null && a - 2 * b + c !== 0) {
    const d = (0.5 * (a - c)) / (a - 2 * b + c);
    if (Math.abs(d) < 1) return bestLag + d;
  }
  return bestLag;
}

/** Penjejakan beat (pengaturcaraan dinamik, gaya Ellis 2007). Pulangkan indeks frame beat. */
function trackBeats(on: Float64Array, P: number): number[] {
  const n = on.length, score = new Float64Array(n), back = new Int32Array(n).fill(-1), alpha = 100;
  for (let t = 0; t < n; t++) {
    let best = 0, arg = -1;
    for (let p = Math.max(0, Math.round(t - 2 * P)); p <= t - Math.round(P / 2); p++) {
      const v = score[p] - alpha * Math.pow(Math.log((t - p) / P), 2);
      if (v > best || arg < 0) { best = v; arg = p; }
    }
    score[t] = on[t] + (arg >= 0 ? best : 0);
    back[t] = arg;
  }
  let t = n - 1, mx = -Infinity;
  for (let k = Math.max(0, Math.round(n - P)); k < n; k++) if (score[k] > mx) { mx = score[k]; t = k; }
  const out: number[] = [];
  while (t >= 0) { out.push(t); t = back[t]; }
  return out.reverse();
}

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };
const db = (v: number) => 20 * Math.log10(Math.max(1e-6, v));

/** Analisis lagu: beat, bar & bahagian. `vocals` (pilihan) = fail vokal terasing untuk mengesan bahagian instrumental. */
export async function analyzeSong(file: string, vocals?: string): Promise<SongMap | null> {
  const x = await pcm(file);
  const dur = x.length / SR;
  if (dur < 6) return null;
  const { onset, bass, rms } = features(x);
  // Kick/bass diberi berat lebih supaya beat tidak terkunci pada hi-hat "off-beat"
  const drive = onset.map((v, i) => 0.6 * v + bass[i]);
  const P = tempo(drive);
  let bf = trackBeats(drive, P);
  if (bf.length < 8) return null;
  // Semak beat vs separuh beat: jika bass lebih kuat di tengah-tengah, anjak separuh tempoh
  const at = (a: Float64Array, f: number) => { let m = 0; for (let j = Math.max(0, f - 2); j <= Math.min(a.length - 1, f + 2); j++) m = Math.max(m, a[j]); return m; };
  const onB = bf.reduce((s, f) => s + at(bass, f), 0), offB = bf.reduce((s, f) => s + at(bass, Math.round(f + P / 2)), 0);
  if (offB > onB * 1.25) bf = bf.map((f) => Math.round(f + P / 2)).filter((f) => f < drive.length);
  // Downbeat: fasa (0–3) yang paling kuat pada flux bass (kick biasanya jatuh pada ketukan pertama bar)
  let phase = 0, pb = -1;
  for (let ph = 0; ph < 4; ph++) {
    let s = 0, c = 0;
    for (let k = ph; k < bf.length; k += 4) { s += at(bass, bf[k]) + 0.5 * at(onset, bf[k]); c++; }
    if (c && s / c > pb) { pb = s / c; phase = ph; }
  }
  // Masa frame = tengah tetingkap analisis
  const beats = bf.map((f) => Math.max(0, (f * HOP + WIN / 2) / SR));
  const bars: number[] = [];
  for (let k = phase; k < beats.length; k += 4) bars.push(beats[k]);
  if (bars.length < 3) return null;
  // Tenaga setiap bar (dB) — lagu penuh
  const frameAt = (t: number) => Math.min(rms.length - 1, Math.max(0, Math.round((t * SR) / HOP)));
  const barEnergy = bars.map((b, k) => {
    const e = k + 1 < bars.length ? bars[k + 1] : Math.min(dur, b + (bars[1] - bars[0]));
    let s = 0, c = 0;
    for (let f = frameAt(b); f < frameAt(e); f++) { s += rms[f] * rms[f]; c++; }
    return db(Math.sqrt(s / Math.max(1, c)));
  });
  // Vokal setiap bar (jika ada fail vokal terasing)
  let barVocal: boolean[] | null = null;
  if (vocals) {
    try {
      const v = await pcm(vocals);
      const ve = bars.map((b, k) => {
        const e = k + 1 < bars.length ? bars[k + 1] : Math.min(dur, b + (bars[1] - bars[0]));
        let s = 0, c = 0;
        for (let i = Math.floor(b * SR); i < Math.min(v.length, Math.floor(e * SR)); i += 4) { s += v[i] * v[i]; c++; }
        return db(Math.sqrt(s / Math.max(1, c)));
      });
      const top = pct(ve, 0.9);
      barVocal = ve.map((e) => e > top - 22);
    } catch { barVocal = null; }
  }
  // Frasa 4 bar → label. Chorus = frasa paling bertenaga; intro/outro = frasa lemah di hujung; bridge = frasa
  // tenang selepas sekurang-kurangnya dua chorus yang diikuti chorus lagi.
  const PH = 4, phrases: { a: number; b: number; e: number; v: boolean }[] = [];
  for (let k = 0; k < bars.length; k += PH) {
    const idx = bars.slice(k, k + PH).map((_, j) => k + j);
    phrases.push({ a: bars[k], b: k + PH < bars.length ? bars[k + PH] : dur, e: idx.reduce((s, j) => s + barEnergy[j], 0) / idx.length, v: barVocal ? idx.filter((j) => barVocal![j]).length >= 2 : true });
  }
  const es = phrases.map((p) => p.e), med = median(es), hiE = Math.max(pct(es, 0.65), med + 1.5);
  const kinds: SectionKind[] = phrases.map((p) => (p.e >= hiE ? "chorus" : "verse"));
  for (let k = 0; k < kinds.length && kinds[k] !== "chorus" && phrases[k].e < med - 1 && k < 3; k++) kinds[k] = "intro";
  for (let k = kinds.length - 1; k > 0 && kinds[k] !== "chorus" && phrases[k].e < med - 1 && kinds.length - k <= 3; k--) kinds[k] = "outro";
  let seen = 0;
  for (let k = 0; k < kinds.length; k++) {
    if (kinds[k] === "chorus" && (k === 0 || kinds[k - 1] !== "chorus")) seen++;
    if (kinds[k] === "verse" && seen >= 2 && kinds.slice(k + 1).includes("chorus") && phrases[k].e < med) kinds[k] = "bridge";
  }
  const sections: Section[] = [];
  phrases.forEach((p, k) => {
    const last = sections[sections.length - 1];
    if (last && last.kind === kinds[k]) { last.end = p.b; last.vocal = last.vocal || p.v; }
    else sections.push({ start: k === 0 ? 0 : p.a, end: p.b, kind: kinds[k], vocal: p.v });
  });
  if (sections.length) sections[sections.length - 1].end = dur;
  return { dur, bpm: Math.round((60 * FPS) / P), beats, bars, barEnergy, sections };
}

/** Bahagian terbaik sepanjang `len` saat (purata tenaga tertinggi, bermula pada bar — utamakan permulaan chorus). */
export function bestWindow(map: SongMap, len: number): { start: number; end: number } {
  if (len >= map.dur - 0.5) return { start: 0, end: map.dur };
  const chorusStarts = new Set(map.sections.filter((s) => s.kind === "chorus").map((s) => s.start.toFixed(2)));
  let best = -Infinity, at = 0;
  map.bars.forEach((b, k) => {
    if (b + len > map.dur + 0.05) return;
    let s = 0, c = 0;
    for (let j = k; j < map.bars.length && map.bars[j] < b + len; j++) { s += map.barEnergy[j]; c++; }
    // Mula sedikit sebelum chorus (1 bar) juga dikira sebagai "mula chorus"
    const bonus = chorusStarts.has(b.toFixed(2)) || (map.bars[k + 1] != null && chorusStarts.has(map.bars[k + 1].toFixed(2))) ? 1.5 : 0;
    const v = s / Math.max(1, c) + bonus;
    if (v > best) { best = v; at = b; }
  });
  return { start: at, end: Math.min(map.dur, at + len) };
}

const kindAt = (map: SongMap, t: number): Section => map.sections.find((s) => t >= s.start - 0.05 && t < s.end - 0.05) || map.sections[map.sections.length - 1];

/**
 * Rancang shot dalam tetingkap [A, B] (saat lagu): setiap potongan pada bar, utamakan sempadan bahagian lagu,
 * panjang hampir `target`, dan sedikit pembaziran (klip dijana pada durasi model terkecil ≥ panjang shot).
 */
export function beatShots(map: SongMap, A: number, B: number, durations: number[], target: number, maxShots = 40): BeatShot[] {
  const D = [...new Set(durations)].filter((d) => d > 0).sort((a, b) => a - b);
  if (!D.length) return [];
  const Lmax = D[D.length - 1], Lmin = Math.min(Math.max(3, D[0] * 0.6), Lmax);
  const genFor = (len: number) => D.find((d) => d >= len - 0.05) ?? Lmax;
  const bounds = new Set(map.sections.map((s) => s.start.toFixed(2)));
  const barIdx = new Map(map.bars.map((b, k) => [b.toFixed(2), k]));
  const shots: BeatShot[] = [];
  let t = A;
  while (B - t > 0.4 && shots.length < maxShots) {
    const left = B - t;
    let cut: number;
    if (left <= Lmax + 0.05) cut = left;
    else {
      let best = -Infinity, pick = Math.min(target, Lmax);
      for (const b of map.bars) {
        const len = b - t;
        if (len < Lmin || len > Lmax + 0.05) continue;
        const rest = B - b;
        const gen = genFor(len);
        let s = -Math.abs(len - target) * 0.35 - (gen - len) * 0.6;
        if (bounds.has(b.toFixed(2))) s += 4; // sempadan bahagian lagu (verse → chorus)
        const k = barIdx.get(b.toFixed(2)) ?? 0;
        if (k % 4 === 0) s += 1; // sempadan frasa 4 bar
        if (rest > 0.4 && rest < Lmin) s -= 6; // jangan tinggalkan baki terlalu pendek
        if (s > best) { best = s; pick = len; }
      }
      cut = pick;
    }
    const sec = kindAt(map, t + Math.min(cut, 1));
    shots.push({ start: t - A, cut: Math.round(cut * 1000) / 1000, gen: genFor(cut), kind: sec.kind, vocal: sec.vocal !== false });
    t += cut;
  }
  return shots;
}

/** Arahan visual mengikut bahagian lagu (Persembahan untuk chorus, cerita untuk verse). */
export function sectionDirection(k: SectionKind, vocal: boolean, first: boolean, last: boolean): string {
  const v = vocal ? "" : " This part of the song is instrumental: nobody sings, mouths stay closed.";
  const base: Record<SectionKind, string> = {
    intro: "SONG SECTION — INTRO: atmospheric establishing shot that slowly reveals the world and the artist; calm, building anticipation, the singer is not singing yet.",
    verse: "SONG SECTION — VERSE: intimate storytelling moment — follow the visual idea as a story (B-roll, small actions, close details); calmer camera, the singer can appear inside the story and sing softly to camera.",
    chorus: "SONG SECTION — CHORUS: peak-energy PERFORMANCE shot — the singer performs powerfully to camera, bigger movement and choreography, dynamic camera (push-ins, orbits, whip pans), brighter lights and more atmosphere than the verses.",
    bridge: "SONG SECTION — BRIDGE: change of mood — a new angle or variation of the place, slower and more emotional, expressive close-ups.",
    outro: "SONG SECTION — OUTRO: closing moment — slower movement, the energy settles, hold a beautiful final image.",
  };
  return `${base[k]}${first && k !== "intro" ? " This is the opening shot of the music video." : ""}${last && k !== "outro" ? " This is the final shot of the music video: end on a strong held image." : ""}${v}`;
}

/** Ada nyanyian dalam setiap span? (fail vokal terasing; ambang relatif kepada bahagian paling kuat) */
export async function vocalPresence(vocals: string, spans: { start: number; len: number }[]): Promise<boolean[]> {
  const v = await pcm(vocals);
  const lv = spans.map(({ start, len }) => {
    // tenaga 0.5 s paling kuat dalam span (frasa pendek pun dikira)
    const a = Math.floor(start * SR), b = Math.min(v.length, Math.floor((start + len) * SR)), w = Math.floor(SR / 2);
    let best = 0;
    for (let i = a; i + w <= b; i += Math.floor(w / 2)) {
      let s = 0;
      for (let j = i; j < i + w; j += 4) s += v[j] * v[j];
      best = Math.max(best, s / (w / 4));
    }
    return db(Math.sqrt(best));
  });
  const top = Math.max(...lv);
  return lv.map((e) => e > top - 20 && e > -50);
}
