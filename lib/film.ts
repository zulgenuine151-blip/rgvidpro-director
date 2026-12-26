import { createHash } from "node:crypto";
// Enjin filem panjang: jana babak satu demi satu (maks 3 serentak), simpan, kemudian cantum jadi satu filem.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, writeFile, rename, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "./media";
import { generate, jobStatus, downloadResult, videoModels, audioRefParam, audioRefOk, AUDIO_REF_ERROR, type VideoModel, lipsyncJob, uploadFile, LIPSYNC_MODELS, LIPSYNC_MAX_TRIES, LIPSYNC_CREDITS_PER_SEC, MUSE2, MUSE_S1 } from "./swdbot";
import { publishAudio, publishVideo, lipsyncPrompt } from "./publicAudio";
import { updateJob } from "./db";
import { probe } from "./editing";
import { SCENE_SEC, LONG_SCENE_SEC, scenePrompt, NO_REPEAT, cleanPrevInPrompt, speakersRule, compactForModel } from "./filmPlan";
import { audioPrompt, type Direction } from "./direction";
import { estimateCredits } from "./cost";
import { allocate, shotNote, beatPlan, screenSides, dramaticStage, presencePlan, sceneMusicPrompt, type Measured, type ShotKind } from "./dynPlan";
import { analyzeClip, decideEdits, type ClipFacts, type EditDecision } from "./editor";
import { uploadImage } from "./swdbot";
import { planSfx, type SfxPlan } from "./sfxPlan";
import { isActionScene } from "./dynPlan";
import { elKey, composeMusic, transcribe, cloneVoice, deleteVoice, speak, NO_EL, dubKey, dubCredits, isolateVoice, soundEffect } from "./elevenlabs";
import { userKey } from "./userkey";
import { credits as swdCredits, chargeCredits } from "./swdbot";
import { cinKey, submitFix, fixStatus, downloadFix, NO_CIN, fixCredits, FIX_MIN, FIX_MAX, type FixMode, type FixRes, isCin, cinDraftModel, submitDraft, draftStatus, draftCredits, CIN_USD, RETRYABLE } from "./cinapi";
import { usdToCredits, currentOwner } from "./userkey";
import { notify } from "./notices";
import { captionVideo, lyricVideo } from "./captions";
import { uaiKey, submitUaiEdit, uaiStatus, downloadUai, uaiEstimateRp } from "./universe";
import { idrToCredits } from "./userkey";
import { fitToClip, nereoEditReady, startNereoEdit, tickNereoEdit, assembleNereoEdit, cleanNereoEdit, nereoEditUsd, nereoEditCost, type NereoEdit } from "./nereoEdit";
import { AUDIO_PER_SEC_USD, nereoKey, submitAudio, audioStatus, downloadAudio, NO_NEREO, submitLipsync, videoStatus, estimateLipsync, submitStems } from "./nereo";

const run = promisify(execFile);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const CONCURRENT = 3;
// "Regenerate sampai jadi": babak yang gagal dijana semula secara automatik sehingga berjaya (had keselamatan sahaja)
const MAX_TRIES = 6;
// Seedance 2.5 Draft (cinAPI): kadar berjaya lebih rendah, kegagalan dipulangkan kredit → lebih banyak percubaan automatik
const MAX_TRIES_CIN = 12;
// Babak Seedance Draft yang tersangkut "submitted" terlalu lama → hantar semula secara automatik
const CIN_STUCK_MS = 20 * 60000;
const triesFor = (f: { model: string }) => (isCin(f.model) ? MAX_TRIES_CIN : MAX_TRIES);

export interface SceneAudio { status: "pending" | "submitted" | "done" | "failed"; prompt: string; statusUrl?: string; tries: number; error?: string; url?: string; fit?: boolean; checked?: boolean }
export interface Scene { i: number; text: string; chain?: boolean; link?: boolean; via?: "cin"; cin?: number; at?: number; rep?: number; line?: string; dir?: Direction; aud?: SceneAudio; prompt: string; status: "pending" | "submitted" | "done" | "failed"; job?: string; charged?: number; tries: number; error?: string; noLip?: boolean; lipUsed?: boolean; retry?: number; mute?: boolean; drift?: boolean; sec?: number; from?: number; part?: number; parts?: number; kind?: ShotKind; frame?: string; safe?: boolean; cut?: boolean; flip?: boolean;
  // Music Video: panjang sebenar di skrin (dipotong tepat pada bar lagu); klip dijana pada durasi model `sec`
  trimTo?: number; section?: string;
  // SWD Fix: shot siap dibina semula dengan watak/prop daripada gambar (klip asal disimpan untuk Undo)
  fix?: { status: "submitted" | "done" | "failed"; call?: string; mode: FixMode; res: FixRes; images: string[]; prompt?: string; est: number; cinEst?: number; charged?: number; video?: string; tries?: number; error?: string; since?: number; backup?: boolean; via?: "uai" | "cin" | "nereo"; ne?: NereoEdit; uaiRp?: number };
  // SWD Dub: betulkan sebutan suara model video, satu giliran bercakap pada satu masa (klip asal disimpan untuk Undo)
  dub?: { status?: "working" | "done" | "failed"; error?: string; since?: number; turns?: DubTurn[]; heardSec?: number; charged?: number; est?: number };
  lip?: { status: "pending" | "submitted" | "done" | "failed"; statusUrl?: string; tries: number; error?: string };
  // Music Video: lip-sync automatik (Swdbot /lipsync) bagi shot yang bibirnya tak ikut vokal (korelasi < 0.3); klip asal disimpan sebagai {i}.prelip.mp4
  slip?: { status: "pending" | "submitted" | "done" | "failed"; job?: string; model?: string; tries: number; error?: string; corr?: number; sec?: number; charged?: number } }
export interface DubTurn { speaker: string; who?: string; start: number; end: number; heard: string; bad: number[]; want?: string; fixed?: boolean }
// Panjang satu babak/shot: shot pecahan dialog (dua penutur) ada panjang sendiri, selebihnya ikut filem
export const secOf = (f: { duration: number }, s: { sec?: number }) => s.sec || f.duration;

export interface Film {
  id: number; model: string; aspect: string; resolution?: string; duration: number;
  imageUrls: string[]; refChars?: number; refPlaces?: number; refNames?: string[]; placeNames?: string[]; scenes: Scene[]; stage: "voice" | "scenes" | "lipsync" | "songlip" | "stitching" | "isolating" | "fixing" | "dubbing" | "done" | "failed"; created: string;
  title?: string; story?: string; character?: string; style?: string; lang?: string; audio?: boolean;
  // Music Video: lagu yang dimuat naik pengguna (fail tempatan) — dipotong ikut shot sebagai @Audio1 dan dipasang semula selepas cantum
  song?: string;
  // true = @Audio1 setiap shot ialah VOKAL penyanyi sahaja (diasingkan daripada muzik)
  songVocals?: boolean;
  // Music Video: fail vokal terasing (bahagian lagu yang dipakai, bermula 0:00) & gaya lirik di skrin
  // Music Video: betulkan bibir secara automatik (lip-sync) shot yang tak ikut lagu — kredit pengguna, hanya shot yang perlu
  songLip?: boolean;
  songVocalFile?: string; lyrics?: "karaoke" | "minimal"; lyricsText?: string; songInfo?: { bpm?: number; start: number; end: number; sections?: string };
  sound?: "video" | "nereo"; voices?: { name: string; url: string }[]; voiceNotes?: string; // bunyi oleh SWD Voice
  // Lip-sync: audio SWD Voice dijana DAHULU, kemudian dihantar sebagai rujukan audio (@Audio1) kepada model video
  lipsync?: string; origin?: string;
  // Mod "shots": satu ayat satu shot; suara bersih ayat demi ayat, suara watak diambil daripada ayat pertama watak itu
  mode?: "shots"; autoVoice?: Record<string, string>;
  // AI Director dinamik: suara dirakam DAHULU (peringkat "voice"), kemudian shot dirancang ikut panjang audio sebenar
  dyn?: { target: number; targets: number[]; texts: string[]; dirs: (Direction | undefined)[]; context?: string; notes?: string[] };
  // Editor sinematik: muzik latar filem & laporan suntingan (rough cut → trim → audio master → QC)
  score?: { status: "pending" | "submitted" | "done" | "failed"; tries: number; sec: number; prompt: string; statusUrl?: string; error?: string };
  edit?: { decisions: EditDecision[]; notes: string[]; length: number };
  // Caj kredit Swdbot untuk ciri yang guna kunci pentadbir (SWD Cinema, Smart Edit, Music, Voice): idem → kredit
  house?: Record<string, number>; houseErr?: string;
  captions?: boolean; // kapsyen automatik (lalai: hidup)
  // Muzik latar ikut babak (satu cue SWD Voice bagi setiap babak, disambung dengan crossfade)
  // Asingkan muzik yang dijana model video daripada dialog & kesan bunyi (supaya hanya muzik latar SWD Voice digunakan)
  iso?: { status: "submitted" | "done" | "failed"; statusUrl?: string; error?: string; since?: number; via?: "el" };
  // Drama / Long Film: dialog kekal daripada model video; muzik & kesan bunyi baharu oleh SWD Music (ElevenLabs)
  elSfx?: boolean;
  cues?: { scene: number; status: "pending" | "submitted" | "done" | "failed"; tries: number; sec: number; prompt: string; statusUrl?: string; error?: string; stem?: "submitted" | "done" | "skipped"; stemUrl?: string; via?: "el" | "seed"; since?: number }[];
}

const file = (id: number) => path.join(DATA_DIR, "films", `${id}.json`);
const clipDir = (id: number) => path.join(MEDIA_DIR, "films", String(id));

export async function saveFilm(f: Film) {
  await mkdir(path.dirname(file(f.id)), { recursive: true });
  await writeFile(file(f.id) + ".tmp", JSON.stringify(f));
  await rename(file(f.id) + ".tmp", file(f.id));
}
export async function loadFilm(id: number): Promise<Film | null> {
  try { return JSON.parse(await readFile(file(id), "utf8")); } catch { return null; }
}

// Model yang sesuai untuk filem: boleh jana 15 saat daripada teks, tanpa input wajib lain
export function filmCapable(m: VideoModel) {
  return m.id !== MUSE2 && m.id !== MUSE_S1 && m.params.includes("prompt") && !m.params.includes("model") && !/motion|avatar|swap|omnihuman|lipsync/.test(m.id)
    && m.durations.some((d) => d >= SCENE_SEC) && !m.required.some((r) => /image|video|audio/.test(r));
}
export async function filmModels() {
  // Seedance 2.5 Draft (kunci SWD Fix) disenaraikan jika kunci itu disambung — dipilih secara lalai untuk Drama & Long Film
  const cin: VideoModel[] = cinKey() ? [cinDraftModel()] : [];
  const sw = await videoModels().catch((e) => { if (cin.length) return [] as VideoModel[]; throw e; });
  return [...cin, ...sw.filter(filmCapable).sort((a, b) => (sceneCost(a, 15) ?? 9e9) - (sceneCost(b, 15) ?? 9e9))];
  // (paparan dikumpul ikut keluarga di route plan; susunan di sini termurah dahulu)
}

// Model yang boleh hasilkan suara: ada pilihan generate_audio / audio (cth HappyWan), atau keluarga yang menjana audio sendiri (Seedance 2.x, Veo)
export function audioCapable(m: VideoModel) {
  return m.params.includes("generate_audio") || m.params.includes("audio") || /^seedance-2/.test(m.id) || /^veo/.test(m.id) || isCin(m.id);
}

// Panjang babak: ikut pilihan pengguna (15/30) jika model sokong, jika tidak yang terpanjang ≤ pilihan
export function sceneDuration(m: VideoModel, want = SCENE_SEC) {
  const ok = m.durations.filter((d) => d <= want).sort((a, b) => b - a);
  return ok[0] ?? SCENE_SEC;
}
export const maxSceneSec = (m: VideoModel) => sceneDuration(m, LONG_SCENE_SEC);

// Anggaran kredit satu babak: guna jadual harga model jika ada, jika tidak skala harga asas ikut durasi
export function sceneCost(m: VideoModel, sec: number, resolution?: string): number | null {
  return estimateCredits(m, sec, resolution);
}

const g = globalThis as any;
const busy: Set<number> = g.__rgFilmBusy || (g.__rgFilmBusy = new Set());
const last: Map<number, number> = g.__rgFilmLast || (g.__rgFilmLast = new Map());

function report(f: Film) {
  const n = f.scenes.length;
  const done = f.scenes.filter((s) => s.status === "done").length;
  const act = f.scenes.filter((s) => s.status === "submitted").length;
  const bad = f.scenes.filter((s) => s.status === "failed").length;
  return { n, done, act, bad, progress: Math.round((done / n) * 90) };
}

// Dipanggil setiap kali halaman projek bertanya status (kunci API pengguna ada dalam cookie permintaan)
export async function filmTick(id: number) {
  if (busy.has(id) || Date.now() - (last.get(id) || 0) < 12000) return;
  busy.add(id); last.set(id, Date.now());
  try {
    const f = await loadFilm(id);
    if (!f || f.stage === "done" || f.stage === "failed") return;
    if (f.stage === "fixing") { await fixTick(f); return; }
    if (f.stage === "dubbing") {
      // Kerja SWD Dub berjalan dalam proses ini; jika pelayan dimulakan semula, kembalikan filem seperti asal
      const s = f.scenes.find((x) => x.dub?.status === "working");
      if (!s || (!dubJobs.has(`${id}:${s.i}`) && Date.now() - (s.dub!.since || 0) > 90000)) {
        if (s) { s.dub!.status = "failed"; s.dub!.error = "Interrupted — please try again"; }
        f.stage = "done"; await saveFilm(f);
        await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: s ? `Voice fix for shot ${s.i + 1} was interrupted. The film was not changed.` : null });
      }
      return;
    }
    // Lip-sync semula (SWD Voice video lip sync) bagi klip yang sudah siap
    if (f.stage === "lipsync") {
      const note = await lipTick(f);
      const waiting = f.scenes.some((s) => s.lip && (s.lip.status === "pending" || s.lip.status === "submitted"));
      if (!waiting) f.stage = "stitching";
      await saveFilm(f);
      if (waiting) {
        const L = f.scenes.filter((s) => s.lip), ok = L.filter((s) => s.lip!.status === "done").length;
        await updateJob(id, { status: "processing", progress: 50 + Math.round((ok / Math.max(1, L.length)) * 40), error: `Lip-syncing scenes to the dialogue: ${ok}/${L.length} done${note}` });
        return;
      }
    }
    // Music Video: lip-sync automatik shot yang bibirnya tak ikut lagu, kemudian cantum semula
    if (f.stage === "songlip") {
      const note = await songLipTick(f);
      const L = f.scenes.filter((s) => s.slip);
      const waiting = L.some((s) => s.slip!.status === "pending" || s.slip!.status === "submitted");
      if (!waiting) f.stage = "stitching";
      await saveFilm(f);
      if (waiting) {
        const ok = L.filter((s) => s.slip!.status === "done").length;
        await updateJob(id, { status: "processing", progress: 92 + Math.round((ok / Math.max(1, L.length)) * 5), error: `Lip-sync: matching the singer's lips to the song in shot ${L.map((s) => s.i + 1).join(", ")} · ${ok}/${L.length} done${note}` });
        return;
      }
    }
    // Asingkan muzik model video: tunggu hasil pemisahan trek, bina semula audio = dialog + kesan bunyi, kemudian siap
    if (f.stage === "isolating") {
      const key = nereoKey();
      let st: Awaited<ReturnType<typeof audioStatus>> = { state: "failed", error: NO_NEREO };
      try { if (key && f.iso?.statusUrl) st = await audioStatus(key, f.iso.statusUrl); } catch (e: any) { st = { state: "failed", error: e.message }; }
      if (st.state === "running" && Date.now() - (f.iso?.since || 0) < 8 * 60000) {
        await updateJob(id, { status: "processing", progress: 95, error: "Removing the video model's own music (keeping dialogue & sound effects)…" });
        return;
      }
      if (st.state === "completed" && (st.urls?.length || 0) >= 2) {
        try {
          const dir = clipDir(id), urls = st.urls!;
          const voc = path.join(dir, "iso-vocals.mp3"), sfx = path.join(dir, "iso-sfx.mp3");
          await writeFile(voc, await downloadAudio(key!, urls[0]));
          const hasSfx = urls.length >= 3;
          if (hasSfx) await writeFile(sfx, await downloadAudio(key!, urls[2]));
          const film = path.join(MEDIA_DIR, `${id}.mp4`), tmp = path.join(dir, "iso-film.mp4");
          const args = ["-y", "-i", film, "-i", voc, ...(hasSfx ? ["-i", sfx] : []),
            "-filter_complex", hasSfx ? "[1:a][2:a]amix=inputs=2:normalize=0:duration=longest[a]" : "[1:a]anull[a]",
            "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", tmp];
          await run("ffmpeg", args, { timeout: 240000 });
          await rename(tmp, film);
          f.iso = { status: "done" };
        } catch (e: any) { f.iso = { status: "failed", error: e.message }; }
      } else f.iso = { status: "failed", error: `${st.state}: ${st.error || ""} · outputs=${st.urls?.length ?? 0} ${(st.urls || []).map((u) => u.split("?")[0].split("/").pop()).join(",")}`.slice(0, 400) };
      await finishClassic(f, true);
      return;
    }
    // AI Director dinamik — langkah 1: rakam semua dialog dahulu, ukur panjang sebenar, kemudian rancang shot
    if (f.stage === "voice") {
      const note = await audioTick(f);
      // Ayat yang mungkin terpotong (suara sampai ke hujung tempoh rakaman): rakam semula dengan tempoh lebih panjang
      for (const s of f.scenes) {
        const a = s.aud, mp3 = path.join(clipDir(id), `${s.i}.mp3`);
        if (!a || a.status !== "done" || a.checked || !existsSync(mp3)) continue;
        a.checked = true;
        const sp = await speechSpan(mp3);
        if (sp && sp.end > secOf(f, s) - 0.6 && a.tries < MAX_TRIES && secOf(f, s) < 60) { s.sec = secOf(f, s) + 10; a.status = "pending"; a.checked = false; a.error = "Line may have been cut off — recording again with more time"; }
      }
      const A = f.scenes.filter((s) => s.aud), ok = A.filter((s) => s.aud!.status === "done").length;
      if (A.some((s) => s.aud!.status === "pending" || s.aud!.status === "submitted")) {
        await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 3 + Math.round((ok / Math.max(1, A.length)) * 22), error: `Step 1/3 · Recording the dialogue first with SWD Voice: ${ok}/${A.length} lines${note.replace(/ · sound \d+\/\d+/, "")}. Each shot's length is then planned from the real length of its line.` });
        return;
      }
      const sum = await allocateDyn(f);
      await saveFilm(f);
      await updateJob(id, { status: "processing", progress: 28, error: `Step 2/3 · Shots planned from the recorded dialogue: ${sum}. Generating the video shots…` });
      return;
    }
    if (f.stage === "scenes") {
      // 1) semak babak yang sedang dijana
      for (const s of f.scenes.filter((x) => x.status === "submitted")) {
        // Seedance 2.5 Draft (cinAPI, kunci SWD Fix)
        if (s.via === "cin") {
          try {
            const key = cinKey();
            if (!key) { s.error = NO_CIN; continue; }
            const st = await draftStatus(key, s.job!);
            if (st.state === "done") {
              await mkdir(clipDir(id), { recursive: true });
              await writeFile(path.join(clipDir(id), `${s.i}.mp4`), await downloadFix(key, st.url!));
              // Setiap ambilan yang berjaya dijana dicaj ke akaun pengguna (termasuk penjanaan semula automatik)
              await chargeHouse(f, (st.charged || draftCredits(secOf(f, s))) * CIN_USD, `SWD Cinema · film #${id} scene ${s.i + 1}${s.rep ? " (regenerated)" : ""}`, `rgvid-cin-${id}-${s.i}-${s.retry || 0}${s.rep ? `-rep${s.rep}` : ""}`);
              // Semak dialog berulang (model kadang-kadang mengulang ayat untuk mengisi 30 s) → jana semula (maks 2 kali)
              const rep = (s.rep || 0) < 2 ? await repeatedSpeech(f, s).catch(() => null) : null;
              if (rep) {
                s.rep = (s.rep || 0) + 1; s.status = "pending"; s.tries = Math.max(0, s.tries - 1);
                s.error = `Repeated dialogue ("${rep.slice(0, 60)}") — regenerating (${s.rep}/2)`;
                continue;
              }
              s.status = "done"; s.error = undefined; s.cin = st.charged;
            } else if (st.state === "failed") {
              if (SENSITIVE_ERROR.test(st.error || "") && !s.safe) { s.safe = true; s.tries = Math.max(0, s.tries - 1); s.status = "pending"; s.error = undefined; continue; }
              if (f.lipsync && !s.noLip && AUDIO_REF_ERROR.test(st.error || "")) { s.noLip = true; s.tries = Math.max(0, s.tries - 1); s.status = "pending"; s.error = undefined; continue; }
              s.error = st.error; s.status = s.tries >= triesFor(f) ? "failed" : "pending";
            } else {
              s.error = st.error;
              // Tersangkut (tiada siap / gagal selepas 20 min) → jana semula automatik
              if (Date.now() - (s.at ?? Date.parse(f.created)) > CIN_STUCK_MS) {
                s.status = s.tries >= triesFor(f) ? "failed" : "pending";
                s.error = s.status === "failed" ? "SWD Cinema took too long on every try" : undefined;
              }
            }
          } catch (e: any) { s.error = e.message; }
          continue;
        }
        try {
          const st = await jobStatus(s.job!);
          if (st.state === "completed") {
            const res = await downloadResult(s.job!, st.mediaPath);
            // (lip-sync) video dijana daripada audio yang sama, jadi masa bermula 0:00 sepadan
            await mkdir(clipDir(id), { recursive: true });
            await writeFile(path.join(clipDir(id), `${s.i}.mp4`), Buffer.from(await res.arrayBuffer()));
            s.status = "done"; s.error = undefined;
            if (st.charged != null && st.settled) { s.charged = st.charged; notify(currentOwner(), st.charged, `Film #${id} · scene ${s.i + 1}`, `scene:${s.job}`); }
          } else if (st.state === "failed") {
            // Model tolak rujukan audio selepas dihantar: jana semula tanpa lip-sync (suara digabung selepas itu), tanpa kira percubaan
            // Penapis teks model ("sensitive information"): hantar semula sekali dengan prompt ringkas & selamat
            if (SENSITIVE_ERROR.test(st.error || "") && !s.safe) { s.safe = true; s.tries = Math.max(0, s.tries - 1); s.status = "pending"; s.error = undefined; continue; }
            if (f.lipsync && !s.noLip && AUDIO_REF_ERROR.test(st.error || "")) { s.noLip = true; s.tries = Math.max(0, s.tries - 1); s.status = "pending"; s.error = undefined; continue; }
            s.error = st.error; s.status = s.tries >= MAX_TRIES ? "failed" : "pending";
          }
        } catch (e: any) { s.error = e.message; }
      }
      // 2) SWD Voice: mod lip-sync jana audio DAHULU; mod biasa jana selepas video siap
      let audNote = "";
      if (f.sound === "nereo") audNote = await audioTick(f);
      // 3) hantar babak seterusnya (ikut turutan), maks 3 serentak
      let active = f.scenes.filter((x) => x.status === "submitted").length;
      const audioReady = (x: Scene) => !f.lipsync || !x.aud || x.aud.status === "done" || x.aud.status === "failed";
      for (const s of f.scenes.filter((x) => x.status === "pending" && audioReady(x))) {
        if (active >= CONCURRENT) break;
        // Klip sambungan: tunggu klip sebelumnya siap, kemudian guna bingkai terakhirnya sebagai rujukan (kesinambungan visual)
        let imgs = f.imageUrls;
        if (s.kind === "cont" || s.chain || s.link) {
          const prev = f.scenes[s.i - 1];
          if (prev && (prev.status === "pending" || prev.status === "submitted")) continue;
          if (prev?.status === "done" && !s.frame) s.frame = await lastFrame(f, prev.i).catch(() => undefined);
          if (s.frame) {
            // Had gambar rujukan model: beri ruang untuk bingkai (gambar tempat terakhir digugurkan dahulu)
            const max = (await filmModels().catch(() => [])).find((x) => x.id === f.model)?.maxImages ?? 9;
            if (max >= 1) imgs = [...f.imageUrls.slice(0, Math.max(0, Math.min(8, max - 1))), s.frame];
          }
        }
        // Sambungan frame ke frame (Music Video): shot ini mesti bermula tepat pada frame terakhir shot sebelumnya
        const chainNote = s.chain && s.frame ? `${CHAIN_NOTE(imgs.length)}\n` : s.link && s.frame ? `${LINK_NOTE(imgs.length)}\n` : "";
        const syncP = (p: string) => (f.song ? songSyncPrompt(p, !!f.songVocals) : lipsyncPrompt(p, !!s.line?.trim()));
        const lip = !!(f.lipsync && s.aud?.url && !s.noLip && audioRefOk(f.model, secOf(f, s), f.imageUrls.length));
        try {
          // Audio lama (sebelum had 30 saat dikuatkuasa): terbit semula versi yang dipotong
          const mp3 = path.join(clipDir(id), `${s.i}.mp3`);
          if (lip && !s.aud!.fit && existsSync(mp3)) { s.aud!.url = await publishAudio(mp3, f.origin || "https://director.rgvidpro.com", secOf(f, s)); s.aud!.fit = true; }
          s.tries++;
          const extra: Record<string, unknown> = {};
          // generate_audio (kebanyakan model) atau audio (HappyWan) — generate() hanya hantar yang ada dalam skema model
          if (f.audio || lip) { extra.generate_audio = true; extra.audio = true; }
          if (lip) extra[f.lipsync!] = f.lipsync === "audio_url" ? s.aud!.url : [s.aud!.url];
          if (isCin(f.model)) {
            // Seedance 2.5 Draft: menjana suara sendiri; rujukan audio (lip-sync) dihantar sebagai audio_urls
            const key = cinKey();
            if (!key) throw new Error(NO_CIN + " (401)");
            const { id: call } = await submitDraft(key, {
              prompt: chainNote + cleanPrevInPrompt(lip ? syncP(s.safe ? safePrompt(s.prompt) : s.prompt) : s.safe ? safePrompt(s.prompt) : s.prompt)
                + (s.prompt.includes("speak ONLY this scene") ? "" : ` ${NO_REPEAT}`)
                + ` ${speakersRule(`${s.text} ${s.line || ""}`)}`
                + (s.rep ? " IMPORTANT: the previous take repeated the same dialogue several times — say each line ONLY ONCE and keep every shot different." : ""),
              images: imgs, audio: lip ? [s.aud!.url!] : [], duration: secOf(f, s), aspect: f.aspect,
              idem: `rgvid-film-${id}-${s.i}-${s.retry || 0}-${s.tries}${s.rep ? `-rep${s.rep}` : ""}`,
            });
            s.job = call; s.via = "cin"; s.at = Date.now(); s.status = "submitted"; s.error = undefined; s.lipUsed = lip; active++;
            continue;
          }
          const { jobId } = await generate({
            idempotencyKey: `rgvid-film-${id}-${s.i}-${s.tries}${lip ? "" : "-n"}${s.retry ? `-r${s.retry}` : ""}${s.safe ? "-s" : ""}${s.frame ? "-f" : ""}${s.rep ? `-rep${s.rep}` : ""}`, model: f.model,
            // Sama seperti SWD Cinema: tiada dialog babak lalu, hanya penutur babak ini, tiada ulangan
            prompt: chainNote + compactForModel(cleanPrevInPrompt(lip ? syncP(s.safe ? safePrompt(s.prompt) : s.prompt) : s.safe ? safePrompt(s.prompt) : s.prompt)
              + (s.prompt.includes("speak ONLY this scene") ? "" : ` ${NO_REPEAT}`) + ` ${speakersRule(`${s.text} ${s.line || ""}`)}`
              + " IMPORTANT: show ONLY the events of 'Scene action' — do not replay the events of earlier scenes.", (await filmModels().catch(() => [])).find((x) => x.id === f.model)?.promptMax || 5000),
            duration: secOf(f, s), aspect_ratio: f.aspect, resolution: f.resolution, image_urls: imgs,
            extra: Object.keys(extra).length ? extra : undefined,
          });
          s.job = jobId; s.via = undefined; s.status = "submitted"; s.error = undefined; s.lipUsed = lip; active++;
        } catch (e: any) {
          s.error = e.message;
          if (/429|concurrent/i.test(e.message)) { s.tries--; break; } // cuba lagi kemudian
          if (SENSITIVE_ERROR.test(e.message) && !s.safe) { s.safe = true; s.tries--; continue; }
          if (/402|Insufficient|rejected|401/i.test(e.message)) { s.status = "failed"; break; }
          // Model menolak rujukan audio: cuba semula tanpa lip-sync (audio masih digabung selepas itu)
          if (lip && /400|422|audio|image|reference/i.test(e.message)) { s.noLip = true; s.tries--; continue; }
          if (s.tries >= triesFor(f)) s.status = "failed";
        }
      }
      if (f.score) await scoreTick(f);
      if (f.cues) await cuesTick(f);
      const r = report(f);
      const audioWaiting = f.sound === "nereo" && f.scenes.some((s) => s.status === "done" && s.aud && (s.aud.status === "pending" || s.aud.status === "submitted"));
      if (r.done + r.bad === r.n && !audioWaiting) f.stage = r.done ? "stitching" : "failed";
      await saveFilm(f);
      const failNote = r.bad ? ` · ${r.bad} scene(s) failed` : "";
      if (f.stage === "failed") {
        await updateJob(id, { status: "failed", error: `All scenes failed: ${f.scenes.find((s) => s.error)?.error || "error"}`.slice(0, 500) });
        return;
      }
      if (f.stage === "scenes") {
        // Nota babak yang sedang dijana (cth status Seedance 2.5 Draft / ralat muat turun) supaya masalah kelihatan
        const wait = f.scenes.find((x) => x.status === "submitted" && x.error)?.error;
        await updateJob(id, { status: "processing", progress: r.progress, error: `Scene ${r.done}/${r.n} done · ${r.act} generating${audNote}${failNote}${wait ? ` · ${wait.slice(0, 220)}` : ""}` });
        return;
      }
    }
    // 3) cantum semua babak — filem AI Director melalui AI Cinematic Editor (tunggu muzik latar maks ~6 minit)
    if (f.dyn && !f.cues && f.sound === "nereo") f.cues = sceneCues(f, f.scenes.filter((s) => s.status === "done"));
    if (f.cues?.some((c) => c.status === "pending" || c.status === "submitted")) {
      await cuesTick(f);
      const since = (f as any).cueWait || ((f as any).cueWait = Date.now());
      if (f.cues.some((c) => c.status === "pending" || c.status === "submitted") && Date.now() - since < 6 * 60000) {
        await saveFilm(f);
        const ok = f.cues.filter((c) => c.status === "done").length;
        await updateJob(id, { status: "processing", progress: 91, error: `All shots done · composing background music for each scene (${ok}/${f.cues.length})…` });
        return;
      }
    }
    if (f.dyn && f.score && (f.score.status === "pending" || f.score.status === "submitted")) {
      await scoreTick(f);
      const since = (f as any).scoreWait || ((f as any).scoreWait = Date.now());
      if ((f.score.status === "pending" || f.score.status === "submitted") && Date.now() - since < 6 * 60000) {
        await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 91, error: "All shots done · composing the background music before the final edit…" });
        return;
      }
    }
    if (f.dyn) {
      await updateJob(id, { status: "processing", progress: 93, error: "AI Cinematic Editor: analysing the rough cut, trimming, mixing dialogue, ambience and music…" });
      const { drift, edit } = await editFilm(f, path.join(MEDIA_DIR, `${id}.mp4`));
      f.edit = edit;
      for (const s of f.scenes) s.drift = s.status === "done" && !s.mute && !!s.line?.trim() && drift.has(s.i);
      f.stage = "done"; await saveFilm(f);
      const bad = f.scenes.filter((s) => s.status === "failed").map((s) => s.i + 1);
      const sugg = edit.decisions.filter((d) => d.suggest).map((d) => `shot ${d.i + 1} (${d.flags[0] || "issue"})`);
      const notes = [...(f.dyn.notes || []), ...edit.notes, bad.length ? `Shot ${bad.join(", ")} failed and was skipped.` : "", sugg.length ? `Suggested fixes: ${sugg.join("; ")} — use Regenerate on those shots only.` : ""].filter(Boolean).join(" ");
      await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: notes || null });
      return;
    }
    await updateJob(id, { status: "processing", progress: 92, error: "Stitching all scenes into one film…" });
    const clips = f.scenes.filter((s) => s.status === "done")
      .map((s) => ({ i: s.i, video: path.join(clipDir(id), `${s.i}.mp4`), audio: path.join(clipDir(id), `${s.i}.mp3`), mute: !!s.mute,
        // Babak yang dijana DARI audio SWD Voice (lip-sync): model menjana semula suara itu serentak dengan gerak bibir,
        // jadi audio klip sendiri ialah yang paling tepat — jangan gantikan.
        keep: !!(s.lipUsed ?? (f.lipsync && s.aud?.url && !s.noLip && audioRefOk(f.model, secOf(f, s), f.imageUrls.length))) }))
      .filter((c) => existsSync(c.video))
      .map((c) => ({ i: c.i, video: c.video, mute: c.mute, keep: c.keep, audio: f.sound === "nereo" && existsSync(c.audio) ? c.audio : undefined, trim: f.scenes[c.i]?.trimTo }));
    // Music Video: slot tepat ikut lagu, rujukan audio setiap shot untuk selaras bibir, shot gagal diisi bingkai beku (masa kekal)
    let songClips: { i?: number; video: string; audio?: string; mute?: boolean; keep?: boolean; trim?: number; slot?: number; ref?: string; freeze?: boolean }[] | null = null;
    if (f.song && existsSync(f.song)) {
      const dirs = [path.dirname(f.song), path.dirname(path.dirname(f.song))];
      const byI = new Map(clips.map((c) => [c.i, c]));
      let prev: string | null = null;
      songClips = [];
      for (const s of f.scenes) {
        const slot = s.trimTo ?? s.sec ?? secOf(f, s);
        const c = byI.get(s.i);
        const ref = dirs.map((d) => path.join(d, `${s.i}.mp3`)).find((x) => existsSync(x));
        // Klip hasil lip-sync sudah bermula tepat pada slot lagu (audio input = vokal slot ini) — tiada anjakan
        const synced = s.slip?.status === "done";
        if (c) { songClips.push({ ...c, slot, ref: s.lipUsed && !synced ? ref : undefined }); prev = c.video; }
        else if (prev) songClips.push({ i: s.i, video: prev, slot, freeze: true });
      }
    }
    const offsets = new Map<number, { d: number; corr: number }>();
    const drift = await stitch(songClips || clips, path.join(MEDIA_DIR, `${id}.mp4`), path.join(clipDir(id), "norm"), offsets);
    for (const s of f.scenes) { const o = offsets.get(s.i); if (o) (s as any).songOffset = o; }
    // Music Video: shot yang bibirnya tak ikut vokal → lip-sync automatik (sekali sahaja bagi setiap ambilan), kemudian cantum semula
    if (f.song && f.songLip && queueSongLip(f, offsets)) {
      f.stage = "songlip"; await saveFilm(f); last.set(id, 0);
      const L = f.scenes.filter((s) => s.slip?.status === "pending");
      await updateJob(id, { status: "processing", progress: 92, error: `Lip-sync: the singer's lips did not follow the song in shot ${L.map((s) => s.i + 1).join(", ")} — fixing them now…` });
      return;
    }
    // Music Video: lagu asal pengguna menjadi runut bunyi penuh (tiada putus di sempadan shot)
    if (f.song && existsSync(f.song)) await muxSong(path.join(MEDIA_DIR, `${id}.mp4`), f.song).catch(() => {});
    // Babak yang bibirnya mungkin tak sepadan dengan suara → pengguna diberi pilihan jana semula babak itu sahaja
    for (const s of f.scenes) s.drift = s.status === "done" && !s.mute && !!s.line?.trim() && drift.has(s.i);
    // SWD Music (ElevenLabs): asingkan dialog sahaja, kemudian tambah kesan bunyi & suasana baharu bagi setiap babak
    if (f.elSfx && f.sound !== "nereo") {
      const key = elKey();
      if (key) {
        await updateJob(id, { status: "processing", progress: 93, error: "SWD Music: keeping the dialogue and adding new sound effects & ambience for every scene…" });
        try {
          await elSoundBed(f, key, path.join(MEDIA_DIR, `${id}.mp4`)); f.iso = { status: "done", via: "el" };
          const mins = f.scenes.filter((s) => s.status === "done" && !s.cut).reduce((a, s) => a + secOf(f, s), 0) / 60;
          await chargeHouse(f, mins * SFX_USD_MIN, `SWD Music sound effects · film #${id}`, `rgvid-sfx-${id}`);
        }
        catch (e: any) { f.iso = { status: "failed", via: "el", error: String(e.message || e).slice(0, 300) }; }
      } else f.iso = { status: "failed", via: "el", error: NO_EL };
    }
    // Muzik latar SWD Voice: asingkan dahulu muzik yang dijana model video (kekalkan dialog + kesan bunyi)
    // (dimatikan untuk filem suara model video: tiada SWD Voice dalam Long Film / drama)
    if (f.cues?.some((c) => c.status === "done") && f.sound !== "nereo" && f.sound !== "video" && !f.elSfx) {
      const key = nereoKey();
      try {
        if (!key) throw new Error(NO_NEREO);
        const wav = path.join(clipDir(id), "film-audio.mp3");
        await run("ffmpeg", ["-y", "-i", path.join(MEDIA_DIR, `${id}.mp4`), "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", wav], { timeout: 120000 });
        const pub = await publishAudio(wav, f.origin || "https://director.rgvidpro.com", 360);
        const { statusUrl } = await submitStems(key, pub, "Separate this audio into three tracks: all vocals, background music, and sound effects.");
        f.iso = { status: "submitted", statusUrl, since: Date.now() }; f.stage = "isolating";
        await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 94, error: "Removing the video model's own music (keeping dialogue & sound effects)…" });
        return;
      } catch (e: any) { f.iso = { status: "failed", error: e.message }; }
    }
    return await finishClassic(f, drift.size >= 0);
  } catch (e: any) {
    await updateJob(id, { error: `Temporary error: ${e.message}`.slice(0, 500) });
  } finally {
    busy.delete(id);
  }
}

// Dialog berulang dalam klip: dengar klip (transkripsi SWD Music), cari rangkaian ≥5 perkataan yang muncul ≥2 kali
export async function heardText(f: Film, s: Scene): Promise<string> {
  const key = elKey(), clip = path.join(clipDir(f.id), `${s.i}.mp4`);
  if (!key || !existsSync(clip)) return "";
  const mp3 = path.join(clipDir(f.id), `${s.i}.dbg.mp3`);
  await run("ffmpeg", ["-y", "-i", clip, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "64k", mp3], { timeout: 60000 });
  try { return (await transcribe(key, await readFile(mp3), isMalay(f.lang, s.text) ? "msa" : undefined)).words.map((w) => w.text).join(" "); }
  finally { await rm(mp3, { force: true }); }
}
async function repeatedSpeech(f: Film, s: Scene): Promise<string | null> {
  const key = elKey();
  const clip = path.join(clipDir(f.id), `${s.i}.mp4`);
  if (!key || !existsSync(clip)) return null;
  const mp3 = path.join(clipDir(f.id), `${s.i}.rep.mp3`);
  await run("ffmpeg", ["-y", "-i", clip, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "64k", mp3], { timeout: 60000 });
  try {
    const heard = await transcribe(key, await readFile(mp3), isMalay(f.lang, s.text) ? "msa" : undefined);
    // (kos semakan sangat kecil ≈$0.003 sebabak — tidak dicaj kepada pengguna supaya tiada notis bising)
    const norm = (t: string) => t.toLowerCase().split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
    const w = heard.words.flatMap((x) => norm(x.text));
    // (a) dialog babak LAIN disebut dalam babak ini
    const lines = (t: string) => [...(t || "").matchAll(/["“]([^"”]{4,})["”]/g)].map((m) => norm(m[1]));
    const own = new Set(lines(`${s.text} ${s.line || ""}`).flatMap((l) => l.map((_, k) => l.slice(k, k + 4).join(" ")).filter((g) => g.split(" ").length === 4)));
    const heardGrams = new Set(w.map((_, k) => w.slice(k, k + 4).join(" ")).filter((g) => g.split(" ").length === 4));
    for (const o of f.scenes) {
      if (o.i === s.i) continue;
      for (const l of lines(`${o.text} ${o.line || ""}`)) {
        const grams = l.map((_, k) => l.slice(k, k + 4).join(" ")).filter((g) => g.split(" ").length === 4 && !own.has(g));
        const hit = grams.filter((g) => heardGrams.has(g));
        if (hit.length >= 2 || (hit.length && grams.length <= 2)) return `${hit[0]} (from scene ${o.i + 1})`;
      }
    }
    // (b) ayat yang sama diulang dalam babak ini
    const N = 5, seen = new Map<string, number>();
    for (let k = 0; k + N <= w.length; k++) {
      const g = w.slice(k, k + N).join(" ");
      const at = seen.get(g);
      if (at != null && k - at >= N) return g; // muncul semula (tidak bertindih)
      if (at == null) seen.set(g, k);
    }
    return null;
  } finally { await rm(mp3, { force: true }); }
}

// Caj kredit Swdbot pengguna untuk kos pembekal (kunci pentadbir) + markup. Idempoten ikut `idem`.
// Caj terus dalam kredit Swdbot (kos pembekal bukan USD)
export async function chargeHouseCredits(f: Film, credits: number, note: string, idem: string): Promise<number> {
  if (!(credits > 0)) return 0;
  f.house = f.house || {};
  if (f.house[idem] != null) return f.house[idem];
  const key = userKey();
  if (!key) return 0;
  try {
    const r = await chargeCredits(key, credits, note, idem);
    f.house[idem] = r.charged; f.houseErr = undefined;
    return r.charged;
  } catch (e: any) { f.houseErr = String(e.message || e).slice(0, 200); return 0; }
}
export async function chargeHouse(f: Film, usd: number, note: string, idem: string): Promise<number> {
  if (!(usd > 0)) return 0;
  f.house = f.house || {};
  if (f.house[idem] != null) return f.house[idem];
  const key = userKey();
  if (!key) return 0;
  try {
    const r = await chargeCredits(key, usdToCredits(usd), note, idem);
    f.house[idem] = r.charged; f.houseErr = undefined;
    return r.charged;
  } catch (e: any) { f.houseErr = String(e.message || e).slice(0, 200); return 0; }
}
const houseTotal = (f: Film) => Math.round(Object.values(f.house || {}).reduce((a, b) => a + b, 0) * 100) / 100;
// Anggaran kos audio (USD seminit) — boleh ubah melalui env
const MUSIC_USD_MIN = Number(process.env.SWD_MUSIC_USD_PER_MIN) > 0 ? Number(process.env.SWD_MUSIC_USD_PER_MIN) : 0.8;
const STT_USD_HOUR = Number(process.env.SWD_STT_USD_PER_HOUR) > 0 ? Number(process.env.SWD_STT_USD_PER_HOUR) : 0.4;
const SFX_USD_MIN = Number(process.env.SWD_SFX_USD_PER_MIN) > 0 ? Number(process.env.SWD_SFX_USD_PER_MIN) : 0.3;

// Ringkasan kos SWD Cinema (kredit Swdbot)
function cinNote(f: Film): string {
  const c = f.scenes.filter((s) => s.status === "done" && s.via === "cin");
  if (!c.length && !houseTotal(f)) return "";
  const t = houseTotal(f);
  return `${c.length ? `${c.length} scene(s) made with SWD Cinema (480p). ` : ""}${t ? `${t} Swdbot credits used for SWD Cinema / Music / Voice.` : ""}${f.houseErr ? ` (billing note: ${f.houseErr})` : ""}`.trim();
}

// Peringkat akhir aliran biasa: (pilihan) buang muzik model, campur muzik latar SWD Voice, kemudian siap
async function finishClassic(f: Film, _ok: boolean) {
  const id = f.id;
  {
    const music = f.cues?.length ? await mixMusic(f, path.join(MEDIA_DIR, `${id}.mp4`)).catch((e) => { console.log(`[music] ${e.message}`); return false; }) : false;
    for (const c of f.cues || []) if (c.status === "done")
      await chargeHouse(f, (c.sec / 60) * (c.via === "el" ? MUSIC_USD_MIN : 60 * AUDIO_PER_SEC_USD), `SWD Music · film #${id}`, `rgvid-music-${id}-${c.scene}-${c.tries}-${c.via || "seed"}`);
    if (f.sound === "nereo") for (const s of f.scenes) if (s.status === "done" && s.aud?.status === "done")
      await chargeHouse(f, secOf(f, s) * AUDIO_PER_SEC_USD, `SWD Voice · film #${id} scene ${s.i + 1}`, `rgvid-voice-${id}-${s.i}-${s.retry || 0}-${s.aud.tries}`);
    // Kapsyen automatik (boleh dimatikan di halaman projek)
    let capNote = "";
    // Music Video: lirik di skrin daripada vokal terasing (karaoke / minimal); tiada kapsyen biasa untuk lagu
    if (f.song && f.lyrics && f.captions !== false) {
      const src = f.songVocalFile && existsSync(f.songVocalFile) ? f.songVocalFile : f.song;
      const c = await lyricVideo(id, { audio: src, style: f.lyrics, lyrics: f.lyricsText, userKey: userKey(), note: `music video #${id}` });
      capNote = c.ok ? `Lyrics added (${f.lyrics}).` : c.error === "no singing heard" ? "No singing was heard, so no lyrics were added." : `Lyrics could not be added (${c.error}).`;
    } else if (f.song) {
      // tiada lirik dipilih
    } else if (f.captions !== false) {
      // Skrip dialog (petikan dalam babak + baris dialog) untuk membetulkan ejaan kapsyen
      const script = f.scenes.filter((x) => x.status === "done" && !x.cut && !x.mute).map((x) => [...`${x.text} ${x.line || ""}`.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]).join(" ")).join(" ");
      const c = await captionVideo(id, { lang: isMalay(f.lang, f.scenes[0]?.text) ? "msa" : undefined, userKey: userKey(), note: `film #${id}`, script });
      capNote = c.ok ? "Captions added." : c.error === "no speech heard" ? "" : `Captions could not be added (${c.error}).`;
    }
    f.stage = "done"; await saveFilm(f);
    const bad = f.scenes.filter((s) => s.status === "failed").map((s) => s.i + 1);
    const noAud = f.sound === "nereo" ? f.scenes.filter((s) => s.status === "done" && s.aud?.status === "failed").map((s) => s.i + 1) : [];
    const lipBad = f.scenes.filter((s) => s.lip?.status === "failed").map((s) => s.i + 1);
    const off = f.scenes.filter((s) => s.drift).map((s) => s.i + 1);
    const elBed = f.iso?.via === "el" ? (f.iso.status === "done" ? "Dialogue kept from the video model; sound effects & ambience for every scene made by SWD Music." : `New sound effects could not be added (${(f.iso.error || "error").slice(0, 160)}), so the video model's own sound was kept.`) : "";
    const notes = [elBed, music ? `Background music (${f.cues?.some((c) => c.via === "el" && c.status === "done") ? "SWD Music" : "SWD Voice"}) added${f.iso?.via === "el" ? "" : f.iso?.status === "done" ? "; the video model's own music was removed (dialogue & sound effects kept)" : f.iso?.status === "failed" ? "; the video model's own music could not be separated, so it is still underneath" : ""} — music is lowered when characters speak.` : f.cues?.length ? `Background music could not be generated${f.cues.find((c) => c.error)?.error ? ` (${f.cues.find((c) => c.error)!.error!.slice(0, 160)})` : ""}.` : "", bad.length ? `Scene ${bad.join(", ")} failed and was skipped.` : "", lipBad.length ? `Lip-sync failed for scene ${lipBad.join(", ")} (${f.scenes.find((s) => s.lip?.error)?.lip?.error || "error"}); the original clip was kept.` : "", capNote, off.length ? `Lips may not match the voice in scene ${off.join(", ")} — regenerate that scene from the storyboard below, or mute it.` : "", noAud.length ? `SWD Voice sound failed for scene ${noAud.join(", ")} (${f.scenes.find((s) => s.aud?.error)?.aud?.error || "error"}).` : "", cinNote(f)].filter(Boolean).join(" ");
    await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: notes || null });
  }
}

// Cuba semula babak yang gagal (kunci idempotensi baharu), kemudian filem dicantum semula
export async function retryFailed(id: number): Promise<number> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f) return 0;
    let n = 0;
    for (const s of f.scenes) {
      if (s.status !== "failed") continue;
      if (SENSITIVE_ERROR.test(s.error || "")) s.safe = true;
      s.status = "pending"; s.tries = 0; s.retry = (s.retry || 0) + 1; s.error = undefined; s.noLip = false; n++;
      if (s.aud && s.aud.status === "failed") { s.aud.status = "pending"; s.aud.tries = 0; s.aud.error = undefined; }
    }
    if (!n) return 0;
    f.stage = "scenes";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 50, error: `Retrying ${n} failed scene(s)…` });
    return n;
  } finally { busy.delete(id); }
}

// ===== Lip-sync semula: klip siap + audio SWD Voice yang sama → SWD Voice video lip sync =====
const LIP_CONCURRENT = 3;
const lipClips = (f: Film) => f.scenes.filter((s) => s.status === "done" && existsSync(path.join(clipDir(f.id), `${s.i}.mp4`)) && existsSync(path.join(clipDir(f.id), `${s.i}.mp3`)));

async function lipInputs(f: Film, s: Scene) {
  const dir = clipDir(f.id);
  const orig = path.join(dir, `${s.i}.orig.mp4`);
  if (!existsSync(orig)) await run("cp", [path.join(dir, `${s.i}.mp4`), orig]);
  const dur = (await probe(orig)).duration || secOf(f, s);
  const origin = f.origin || "https://director.rgvidpro.com";
  return { video_url: await publishVideo(orig, origin), audio_url: await publishAudio(path.join(dir, `${s.i}.mp3`), origin, dur + 0.25) };
}

export async function lipsyncEstimate(id: number): Promise<{ scenes: number; usd: number | null }> {
  const f = await loadFilm(id);
  const key = nereoKey();
  if (!f || !key) throw new Error(key ? "Film not found" : NO_NEREO);
  const list = lipClips(f);
  if (!list.length) throw new Error("No finished scenes with SWD Voice to lip-sync");
  const one = await estimateLipsync(key, await lipInputs(f, list[0])).catch(() => null);
  return { scenes: list.length, usd: one == null ? null : Math.round(one * list.length * 100) / 100 };
}

export async function startLipsync(id: number): Promise<number> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || (f.stage !== "done" && f.stage !== "failed")) return 0;
    const list = lipClips(f);
    if (!list.length) return 0;
    // Caj kredit Swdbot (anggaran pembekal × bilangan babak + markup) sebelum mula
    const key = nereoKey();
    const one = key ? await estimateLipsync(key, await lipInputs(f, list[0])).catch(() => null) : null;
    if (one) {
      const n = Object.keys(f.house || {}).filter((k) => k.startsWith(`rgvid-lip-${id}-`)).length;
      await chargeHouse(f, one * list.length, `SWD Voice lip-sync · film #${id}`, `rgvid-lip-${id}-${n}`);
    }
    for (const s of list) s.lip = { status: "pending", tries: 0 };
    f.stage = "lipsync";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 50, error: `Lip-syncing ${list.length} scene(s) to the dialogue…` });
    return list.length;
  } finally { busy.delete(id); }
}

async function lipTick(f: Film): Promise<string> {
  const key = nereoKey();
  const L = f.scenes.filter((s) => s.lip);
  if (!key) { for (const s of L) if (s.lip!.status !== "done") { s.lip!.status = "failed"; s.lip!.error = NO_NEREO; } return ""; }
  for (const s of L.filter((x) => x.lip!.status === "submitted")) {
    const l = s.lip!;
    try {
      const st = await videoStatus(key, l.statusUrl!);
      if (st.state === "completed") {
        const out = path.join(clipDir(f.id), `${s.i}.mp4`);
        await writeFile(out + ".lip.mp4", await downloadAudio(key, st.url!));
        await rename(out + ".lip.mp4", out);
        l.status = "done"; l.error = undefined;
      } else if (st.state === "failed") { l.error = st.error; l.status = l.tries >= MAX_TRIES ? "failed" : "pending"; }
    } catch (e: any) { l.error = e.message; if (/rejected/i.test(e.message)) l.status = "failed"; }
  }
  let active = L.filter((x) => x.lip!.status === "submitted").length;
  for (const s of L.filter((x) => x.lip!.status === "pending")) {
    if (active >= LIP_CONCURRENT) break;
    const l = s.lip!;
    try {
      l.tries++;
      const { statusUrl } = await submitLipsync(key, await lipInputs(f, s));
      l.statusUrl = statusUrl; l.status = "submitted"; l.error = undefined; active++;
    } catch (e: any) {
      l.error = e.message;
      if (/Insufficient|rejected/i.test(e.message) || l.tries >= MAX_TRIES) l.status = "failed";
    }
  }
  const bad = L.filter((s) => s.lip!.status === "failed").length;
  return bad ? ` · ${bad} failed` : "";
}

// ===== Music Video: lip-sync automatik (Swdbot /lipsync) =====
// Model video kadang-kadang tidak mengikut rujukan vokal (bibir "menyanyi" sendiri). Selepas cantuman, korelasi audio klip
// dengan vokal slotnya disemak (refOffset); shot di bawah ambang dihantar ke model lip-sync bersama vokal slot itu.
export const SONG_LIP_CORR = 0.3;
const SLIP_CONCURRENT = 3;
export const songRef = (f: Film, s: Scene) => f.song ? [path.dirname(f.song), path.dirname(path.dirname(f.song))].map((d) => path.join(d, `${s.i}.mp3`)).find((x) => existsSync(x)) : undefined;
export const slotOf = (f: Film, s: Scene) => s.trimTo ?? s.sec ?? secOf(f, s);

/** Tanda shot yang perlu lip-sync. `offsets` daripada cantuman terkini; tanpanya guna songOffset tersimpan. Pulangkan bilangan. */
export function queueSongLip(f: Film, offsets?: Map<number, { d: number; corr: number }>): number {
  let n = 0;
  for (const s of f.scenes) {
    if (s.slip || s.status !== "done" || s.cut || !s.lipUsed || !songRef(f, s)) continue;
    const o = offsets?.get(s.i) ?? (s as any).songOffset as { corr: number } | undefined;
    if (!o || !(o.corr < SONG_LIP_CORR)) continue;
    s.slip = { status: "pending", tries: 0, corr: o.corr, sec: Math.round(slotOf(f, s) * 100) / 100 };
    n++;
  }
  return n;
}

/** Anggaran kredit lip-sync bagi shot yang sudah ditanda (model utama). */
export const songLipEstimate = (f: Film) => Math.ceil(f.scenes.filter((s) => s.slip && s.slip.status !== "done").reduce((a, s) => a + (s.slip!.sec || slotOf(f, s)) * (LIPSYNC_CREDITS_PER_SEC[LIPSYNC_MODELS[0]] ?? 2.94), 0) * 100) / 100;

async function songLipTick(f: Film): Promise<string> {
  const dir = clipDir(f.id);
  const L = f.scenes.filter((s) => s.slip);
  for (const s of L.filter((x) => x.slip!.status === "submitted")) {
    const l = s.slip!;
    try {
      const st = await jobStatus(l.job!);
      if (st.state === "completed") {
        const out = path.join(dir, `${s.i}.mp4`);
        const res = await downloadResult(l.job!, st.mediaPath);
        await writeFile(out + ".lip.mp4", Buffer.from(await res.arrayBuffer()));
        if (!(await probe(out + ".lip.mp4").catch(() => null))?.duration) throw new Error("Lip-sync result is not a playable video");
        await rename(out + ".lip.mp4", out);
        l.status = "done"; l.error = undefined; l.charged = st.charged ?? undefined;
      } else if (st.state === "failed") {
        l.error = st.error;
        // Cuba sekali lagi (model sama); selepas itu kekalkan klip asal
        l.status = l.tries < LIPSYNC_MAX_TRIES ? "pending" : "failed";
      }
    } catch (e: any) { l.error = String(e.message || e).slice(0, 300); if (/not a playable/.test(l.error)) l.status = l.tries < LIPSYNC_MAX_TRIES ? "pending" : "failed"; }
  }
  let active = L.filter((x) => x.slip!.status === "submitted").length;
  for (const s of L.filter((x) => x.slip!.status === "pending")) {
    if (active >= SLIP_CONCURRENT) break;
    const l = s.slip!;
    const ref = songRef(f, s);
    const clip = path.join(dir, `${s.i}.mp4`), pre = path.join(dir, `${s.i}.prelip.mp4`);
    if (!ref || (!existsSync(clip) && !existsSync(pre))) { l.status = "failed"; l.error = "Shot or its vocal part is missing"; continue; }
    try {
      if (!existsSync(pre)) await run("cp", [clip, pre]);
      const slot = slotOf(f, s);
      // Video input = klip asal yang memenuhi slot lagu tepat (bingkai akhir dibekukan jika pendek); audio = vokal slot itu
      const vIn = path.join(dir, `${s.i}.lipin.mp4`), aIn = path.join(dir, `${s.i}.lipin.mp3`);
      await run("ffmpeg", ["-nostdin", "-y", "-i", pre, "-vf", `scale=-2:'min(720,ih)',tpad=stop_mode=clone:stop_duration=${(slot + 1).toFixed(2)}`, "-an", "-t", slot.toFixed(3),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", vIn], { timeout: 240000 });
      await run("ffmpeg", ["-nostdin", "-y", "-i", ref, "-af", "apad", "-t", slot.toFixed(3), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", aIn], { timeout: 60000 });
      const model = LIPSYNC_MODELS[Math.min(l.tries, LIPSYNC_MODELS.length - 1)];
      l.tries++;
      const [video, audio] = await Promise.all([
        readFile(vIn).then((b) => uploadFile(b, "video/mp4", "video", `mv${f.id}-shot${s.i + 1}.mp4`)),
        readFile(aIn).then((b) => uploadFile(b, "audio/mpeg", "audio", `mv${f.id}-shot${s.i + 1}-vocals.mp3`)),
      ]);
      const { jobId } = await lipsyncJob({ idempotencyKey: `rgvid-slip-${f.id}-${s.i}-${s.retry || 0}-${l.tries}`, model, video, audio });
      l.job = jobId; l.model = model; l.status = "submitted"; l.error = undefined; active++;
      await rm(vIn, { force: true }); await rm(aIn, { force: true });
    } catch (e: any) {
      l.error = String(e.message || e).slice(0, 300);
      if (/Insufficient|rejected|\(4(00|02|03|13|15)/i.test(l.error) || l.tries >= LIPSYNC_MAX_TRIES) l.status = "failed";
    }
  }
  const bad = L.filter((s) => s.slip!.status === "failed");
  return bad.length ? ` · shot ${bad.map((s) => s.i + 1).join(", ")} kept as generated (${bad[0].slip!.error || "lip-sync failed"})` : "";
}

/** Pentadbir: jalankan lip-sync automatik pada filem Music Video yang sudah siap (guna songOffset tersimpan). */
export async function startSongLip(id: number): Promise<{ queued: number; credits: number } | { error: string }> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || !f.song) return { error: "Not a Music Video film" };
    if (f.stage !== "done" && f.stage !== "failed") return { error: "Film busy — wait until it is finished" };
    f.songLip = true;
    const n = queueSongLip(f);
    if (!n) { await saveFilm(f); return { error: "No shot below the lip-sync threshold (or no lip-sync data yet — re-stitch first)" }; }
    f.stage = "songlip"; await saveFilm(f); last.set(id, 0);
    const L = f.scenes.filter((s) => s.slip?.status === "pending");
    await updateJob(id, { status: "processing", progress: 92, error: `Lip-sync: fixing the singer's lips in shot ${L.map((s) => s.i + 1).join(", ")}…` });
    return { queued: n, credits: songLipEstimate(f) };
  } finally { busy.delete(id); }
}

// Matikan / hidupkan dialog satu babak, kemudian cantum semula (tanpa jana semula)
// Suntingan percuma satu shot (filem AI Director): buang dari filem, atau cermin mendatar (betulkan arah 180°), kemudian sunting semula
export async function setShotEdit(id: number, i: number, o: { cut?: boolean; flip?: boolean }): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || (f.stage !== "done" && f.stage !== "stitching") || !f.dyn) return false;
    const s = f.scenes.find((x) => x.i === i && x.status === "done");
    if (!s) return false;
    if (typeof o.cut === "boolean") s.cut = o.cut;
    if (typeof o.flip === "boolean") s.flip = o.flip;
    if (f.scenes.every((x) => x.status !== "done" || x.cut)) { s.cut = false; return false; }
    f.stage = "stitching";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 92, error: "Re-editing the film…" });
    return true;
  } finally { busy.delete(id); }
}

// Tambah / buang muzik latar SWD Voice pada filem yang sudah siap (suara model kekal), kemudian cantum semula
export async function setFilmMusic(id: number, on: boolean): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || f.stage !== "done" || f.dyn) return false;
    const done = f.scenes.filter((x) => x.status === "done");
    if (on) {
      if (!elKey() && (f.sound === "video" || !nereoKey())) return false;
      const groups = [...new Set(done.map((x) => x.from ?? x.i))];
      f.cues = musicCues({ texts: groups.map((g) => done.filter((x) => (x.from ?? x.i) === g).map((x) => x.text).join(" ")), secs: groups.map((g) => done.filter((x) => (x.from ?? x.i) === g).reduce((t, x) => t + secOf(f, x), 0)), musics: groups.map((g) => done.find((x) => (x.from ?? x.i) === g)?.dir?.music), context: (f as any).context });
      f.cues.forEach((c, k) => { if (c.scene >= 0) c.scene = groups[k]; });
      (f as any).cueWait = undefined;
    } else f.cues = undefined;
    f.stage = "stitching";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 90, error: on ? "Composing background music for each scene…" : "Re-stitching without background music…" });
    return true;
  } finally { busy.delete(id); }
}

export async function setMute(id: number, i: number, mute: boolean): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || f.stage !== "done") return false;
    const s = f.scenes.find((x) => x.i === i && x.status === "done");
    if (!s) return false;
    s.mute = mute;
    f.stage = "stitching";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 92, error: "Re-stitching the film…" });
    return true;
  } finally { busy.delete(id); }
}

// Jana semula SATU babak yang sudah siap (cth. bibir tak sepadan) — kunci idempotensi baharu, kemudian filem dicantum semula.
// Suara SWD Voice babak itu dikekalkan, jadi hanya video babak itu yang dikenakan kredit.
// ── SWD Fix: bina semula satu shot siap dengan watak/prop daripada gambar rujukan ──
// Bahagian filem untuk Slot Editing: masa mula/tamat setiap babak dalam video akhir (diskalakan ke tempoh sebenar)
export async function filmParts(id: number, total: number): Promise<{ label: string; start: number; end: number; text: string }[] | null> {
  const f = await loadFilm(id).catch(() => null);
  if (!f || !f.scenes?.length) return null;
  const rows: { label: string; text: string; len: number }[] = [];
  for (const s of f.scenes) {
    const d = f.edit?.decisions?.find((x) => x.i === s.i);
    if (s.status !== "done" || s.cut || d?.drop) continue;
    const clip = path.join(clipDir(id), `${s.i}.mp4`);
    let len = d && d.out > d.in ? d.out - d.in : 0;
    if (!len) len = existsSync(clip) ? await mediaDur(clip).catch(() => secOf(f, s)) : secOf(f, s);
    rows.push({ label: `Scene ${s.i + 1}`, text: (s.text || "").replace(/\s+/g, " ").slice(0, 140), len });
  }
  const sum = rows.reduce((a, r) => a + r.len, 0);
  if (!sum) return null;
  const k = total > 0 ? total / sum : 1;
  let t = 0;
  return rows.map((r) => { const start = Math.round(t * k * 10) / 10; t += r.len; return { label: r.label, text: r.text, start, end: Math.min(total, Math.round(t * k * 10) / 10) }; });
}

export async function fixInfo(id: number, i: number) {
  const f = await loadFilm(id);
  const s = f?.scenes.find((x) => x.i === i && x.status === "done");
  if (!f || !s) return null;
  const clip = path.join(clipDir(id), `${i}.mp4`);
  const sec = existsSync(clip) ? await mediaDur(clip) : secOf(f, s);
  // Anggaran enjin utama (Universe SD2.5) untuk paparan harga di butang Smart Edit / Fix shot
  const est = uaiKey() ? { "480p": idrToCredits(uaiEstimateRp(sec, "480p", f.aspect)), "720p": idrToCredits(uaiEstimateRp(sec, "720p", f.aspect)) } : null;
  return { sec, ok: sec >= FIX_MIN - 0.05 && sec <= FIX_MAX + 0.05, est };
}

// Prompt untuk enjin sandaran (edit video sebenar): ikut mod pembaikan
function backupPrompt(mode: FixMode, prompt?: string) {
  const p = (prompt || "").trim();
  if (mode === "object_swap") return `Replace the matching person, outfit or object in this video with the one shown in the reference image(s).${p ? " " + p : ""}`;
  if (mode === "creative_remix") return p || "Refresh this shot so it matches the reference image(s).";
  return p;
}
async function startBackupFix(f: Film, s: Scene, clip: string, o: { images: string[]; prompt?: string; mode: FixMode; res: FixRes }, need: number, why?: string) {
  const ne = await startNereoEdit(clip, path.join(clipDir(f.id), `nefix-${s.i}`), f.origin || "https://director.rgvidpro.com", { prompt: backupPrompt(o.mode, o.prompt), images: o.images, aspect: f.aspect });
  s.fix = { status: "submitted", via: "nereo", ne, mode: o.mode, res: o.res, images: o.images.slice(0, 4), prompt: o.prompt, est: need, since: Date.now(), backup: s.fix?.backup, tries: 1, error: why };
}
const KEEP_RULE = " Keep the exact same people, faces, movements, camera motion, framing, timing and spoken dialogue as the uploaded video; change only what is described. No text, captions, logos or watermarks.";
type FixOpts = { images: string[]; prompt?: string; mode: FixMode; res: FixRes };
// Rantaian enjin: Universe SD2.5 (utama) → cinai → enjin sandaran (Kling/Gemini). Pulangkan ralat terakhir jika semua gagal.
async function startFixChain(f: Film, s: Scene, clip: string, video: string, o: FixOpts, need: number, from: "start" | "uai" | "cin", why = ""): Promise<string | null> {
  const backup = s.fix?.backup;
  if (from === "start") {
    const k = uaiKey();
    if (k) {
      try {
        const sec = await mediaDur(clip);
        const r = await submitUaiEdit(k, { video: `${video}.mp4`, prompt: backupPrompt(o.mode, o.prompt) + KEEP_RULE, images: o.images, sec, res: o.res, aspect: f.aspect, idem: `fix-${f.id}-${s.i}-${Date.now()}` });
        s.fix = { status: "submitted", via: "uai", call: r.id, uaiRp: r.costRp, mode: o.mode, res: o.res, images: o.images.slice(0, 4), prompt: o.prompt, est: need, since: Date.now(), backup, video, tries: 1 };
        return null;
      } catch (e: any) { why = e.message; }
    }
  }
  if (from !== "cin") {
    const k = cinKey();
    if (k) {
      try {
        const r = await submitFix(k, { video, images: o.images, prompt: o.prompt, mode: o.mode, res: o.res });
        const est = fixCredits(await mediaDur(clip), o.mode, o.res);
        s.fix = { status: "submitted", via: "cin", call: r.id, mode: o.mode, res: o.res, images: o.images.slice(0, 4), prompt: o.prompt, est: need, cinEst: Math.max(r.price || 0, est), since: Date.now(), backup, video, tries: 1, error: why || undefined };
        return null;
      } catch (e: any) { why = e.message; }
    }
  }
  if (nereoEditReady()) {
    try { await startBackupFix(f, s, clip, o, need, why); return null; } catch (e: any) { why = e.message || why; }
  }
  return why || NO_CIN;
}
const editReady = () => !!uaiKey() || !!cinKey() || nereoEditReady();

export async function startFix(id: number, i: number, o: FixOpts): Promise<{ ok: true; est: number } | { ok: false; error: string }> {
  if (!editReady()) return { ok: false, error: NO_CIN };
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || f.stage !== "done") return { ok: false, error: "Wait until the film is finished, then try again" };
    const s = f.scenes.find((x) => x.i === i && x.status === "done");
    const clip = path.join(clipDir(id), `${i}.mp4`);
    if (!s || !existsSync(clip)) return { ok: false, error: "This shot has no finished clip" };
    const sec = await mediaDur(clip);
    if (sec < FIX_MIN - 0.05 || sec > FIX_MAX + 0.05) return { ok: false, error: `Shot fixing needs a shot of ${FIX_MIN}–${FIX_MAX} seconds (this one is ${sec.toFixed(1)} s)` };
    if (o.mode === "smart_edit") { if (!o.prompt?.trim()) return { ok: false, error: "Describe what Smart Edit should change" }; }
    else if (!o.images.length) return { ok: false, error: "Choose at least one character or prop image" };
    // Anggaran = enjin utama; semakan baki ikut enjin utama yang tersedia
    const need = uaiKey() ? idrToCredits(uaiEstimateRp(sec, o.res, f.aspect))
      : Math.max(usdToCredits(fixCredits(sec, o.mode, o.res) * (o.mode === "smart_edit" ? CIN_USD : CIN_USD * 2)), nereoEditReady() ? usdToCredits(nereoEditUsd(sec)) : 0);
    try { const bal = await swdCredits(); if (bal != null && bal < need) return { ok: false, error: `Not enough Swdbot credits — this needs about ${need} credits (balance ${bal}). Nothing was charged.` }; } catch {}
    const video = await publishVideo(clip, f.origin || "https://director.rgvidpro.com");
    const err = await startFixChain(f, s, clip, video, o, need, "start");
    if (err) return { ok: false, error: err };
    f.stage = "fixing";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 93, error: `${o.mode === "smart_edit" ? "Smart-editing" : "Fixing"} shot ${i + 1} (about ${need} Swdbot credits)… this takes a few minutes.` });
    return { ok: true, est: need };
  } finally { busy.delete(id); }
}

// Dipanggil oleh filmTick semasa peringkat "fixing"
async function fixTick(f: Film) {
  const id = f.id, key = cinKey();
  const s = f.scenes.find((x) => x.fix?.status === "submitted");
  const back = async (msg: string) => {
    f.stage = "done"; await saveFilm(f);
    await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: msg });
  };
  if (!s) return back("");
  const fx = s.fix!;
  const label = fx.mode === "smart_edit" ? "SWD Smart Edit" : "Fix shot";
  const dir0 = clipDir(id), clip0 = path.join(dir0, `${s.i}.mp4`), work = path.join(dir0, `nefix-${s.i}`);
  // ── Enjin utama: Universe SD2.5 video-to-video ──
  if (fx.via === "uai") {
    const k = uaiKey();
    let st: Awaited<ReturnType<typeof uaiStatus>>;
    try { st = k ? await uaiStatus(k, fx.call!) : { state: "failed", error: "engine not available" }; }
    catch (e: any) { st = Date.now() - (fx.since || 0) > 20 * 60000 ? { state: "failed", error: e.message } : { state: "running" }; }
    if (st.state === "running" && Date.now() - (fx.since || 0) > 20 * 60000) st = { state: "failed", error: "the edit took too long" };
    if (st.state === "running") {
      const min = Math.round((Date.now() - (fx.since || Date.now())) / 60000);
      await updateJob(id, { status: "processing", progress: 94, error: `${fx.mode === "smart_edit" ? "Smart-editing" : "Fixing"} shot ${s.i + 1}… ${min} min so far (usually 4–8 min).` });
      return;
    }
    if (st.state === "failed") {
      const why = st.error || "edit failed";
      const err = existsSync(clip0) && fx.video ? await startFixChain(f, s, clip0, fx.video, { images: fx.images, prompt: fx.prompt, mode: fx.mode, res: fx.res }, fx.est, "uai", why) : why;
      if (!err) {
        await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 94, error: `Retrying shot ${s.i + 1} with another engine…` });
        return;
      }
      fx.status = "failed"; fx.error = `${err} (nothing was charged)`;
      return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
    }
    try {
      const keep = path.join(dir0, `${s.i}.prefix.mp4`), tmp = path.join(dir0, `${s.i}.fixtmp.mp4`), raw = path.join(dir0, `${s.i}.fixraw.mp4`);
      await writeFile(raw, await downloadUai(k!, st.url!));
      await fitToClip(raw, clip0, tmp);
      await rm(raw, { force: true });
      if (!existsSync(keep)) await rename(clip0, keep);
      await rename(tmp, clip0);
      fx.status = "done"; fx.backup = true; fx.error = undefined;
      const rp = st.costRp || fx.uaiRp || 0;
      fx.charged = rp > 0 ? (await chargeHouseCredits(f, idrToCredits(rp), `${label} · film #${id} shot ${s.i + 1}`, `rgvid-fixu-${id}-${s.i}-${fx.call}`)) || undefined : undefined;
    } catch (e: any) {
      fx.status = "failed"; fx.error = String(e.message || e).slice(0, 200);
      return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
    }
    f.stage = "stitching"; f.edit = undefined;
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 96, error: `Shot ${s.i + 1} fixed — putting the film back together…` });
    return;
  }
  // ── Enjin sandaran ──
  if (fx.via === "nereo" && fx.ne) {
    const r = await tickNereoEdit(fx.ne);
    await saveFilm(f);
    if (r.state === "running") {
      const min = Math.round((Date.now() - (fx.since || Date.now())) / 60000);
      const done = fx.ne.parts.filter((p) => p.done).length;
      await updateJob(id, { status: "processing", progress: 94, error: `${fx.mode === "smart_edit" ? "Smart-editing" : "Fixing"} shot ${s.i + 1} with the backup engine… part ${done}/${fx.ne.parts.length} done, ${min} min so far.` });
      return;
    }
    if (r.state === "failed") {
      fx.status = "failed"; fx.error = `${r.error || "edit failed"} (credits refunded)`;
      await cleanNereoEdit(work);
      return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
    }
    try {
      const keep = path.join(dir0, `${s.i}.prefix.mp4`), tmp = path.join(dir0, `${s.i}.fixtmp.mp4`);
      await assembleNereoEdit(fx.ne, clip0, work, tmp);
      if (!existsSync(keep)) await rename(clip0, keep);
      await rename(tmp, clip0);
      fx.status = "done"; fx.backup = true; fx.error = undefined;
      fx.charged = await chargeHouse(f, nereoEditCost(fx.ne), `${label} · film #${id} shot ${s.i + 1}`, `rgvid-fixb-${id}-${s.i}-${fx.ne.since}`) || undefined;
      await cleanNereoEdit(work);
    } catch (e: any) {
      fx.status = "failed"; fx.error = String(e.message || e).slice(0, 200);
      return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
    }
    f.stage = "stitching"; f.edit = undefined;
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 96, error: `Shot ${s.i + 1} fixed — putting the film back together…` });
    return;
  }
  // Enjin utama: jika enjin sandaran ada, tunggu paling lama 15 min sebelum beralih
  const limit = (nereoEditReady() ? 15 : 25) * 60000;
  let st: Awaited<ReturnType<typeof fixStatus>>;
  try { st = key ? await fixStatus(key, fx.call!) : { state: "failed", error: NO_CIN }; }
  catch (e: any) { st = Date.now() - (fx.since || 0) > limit ? { state: "failed", error: e.message } : { state: "running" }; }
  if (st.state === "running" && Date.now() - (fx.since || 0) < limit) {
    const min = Math.round((Date.now() - (fx.since || Date.now())) / 60000);
    await updateJob(id, { status: "processing", progress: 94, error: `${fx.mode === "smart_edit" ? "Smart-editing" : "Fixing"} shot ${s.i + 1}… ${min} min so far (usually 3–10 min).` });
    return;
  }
  if (st.state !== "done") {
    const err = st.state === "running" ? "the edit took too long" : st.error || "";
    // Enjin utama gagal → terus guna enjin sandaran (edit video sebenar), bukan cuba semula berulang kali
    if (nereoEditReady() && existsSync(clip0)) {
      try {
        await startBackupFix(f, s, clip0, { images: fx.images, prompt: fx.prompt, mode: fx.mode, res: fx.res }, fx.est, err);
        await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 94, error: `Main engine busy — ${fx.mode === "smart_edit" ? "smart-editing" : "fixing"} shot ${s.i + 1} with the backup engine…` });
        return;
      } catch {}
    }
    // "Regenerate sampai jadi": ralat sementara / hak cipta muzik → hantar semula (maks 4 percubaan, gagal dipulangkan)
    if (key && fx.video && RETRYABLE.test(err) && (fx.tries || 1) < 4) {
      try {
        const r = await submitFix(key, { video: fx.video, images: fx.images, prompt: fx.prompt, mode: fx.mode, res: fx.res });
        fx.call = r.id; fx.since = Date.now(); fx.tries = (fx.tries || 1) + 1; fx.error = undefined; await saveFilm(f);
        await updateJob(id, { status: "processing", progress: 94, error: `Retrying shot ${s.i + 1} (try ${fx.tries})…` });
        return;
      } catch {}
    }
    fx.status = "failed"; fx.error = err;
    return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
  }
  try {
    const dir = clipDir(id), clip = path.join(dir, `${s.i}.mp4`), keep = path.join(dir, `${s.i}.prefix.mp4`);
    const raw = path.join(dir, `${s.i}.fixraw.mp4`), tmp = path.join(dir, `${s.i}.fixtmp.mp4`);
    await writeFile(raw, await downloadFix(key!, st.url!));
    // Gambar baharu + suara/bunyi asal shot (dialog kekal sama), panjang ikut klip asal
    const len = await mediaDur(clip);
    await run("ffmpeg", ["-y", "-i", raw, "-i", clip, "-map", "0:v:0", "-map", "1:a:0?", "-t", len.toFixed(3),
      "-vf", `scale=trunc(iw/2)*2:trunc(ih/2)*2,tpad=stop_mode=clone:stop_duration=2`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp], { timeout: 300000 });
    if (!existsSync(keep)) await rename(clip, keep); // simpan klip asal sekali sahaja (untuk Undo)
    await rename(tmp, clip);
    await rm(raw, { force: true });
    fx.status = "done"; fx.backup = true; fx.error = undefined;
    fx.charged = await chargeHouse(f, (st.charged || fx.cinEst || 0) * (fx.mode === "smart_edit" ? CIN_USD : CIN_USD * 2), `${fx.mode === "smart_edit" ? "SWD Smart Edit" : "Fix shot"} · film #${id} shot ${s.i + 1}`, `rgvid-fix-${id}-${s.i}-${fx.call}`) || undefined;
  } catch (e: any) {
    fx.status = "failed"; fx.error = String(e.message || e).slice(0, 200);
    return back(`Shot ${s.i + 1} could not be fixed: ${fx.error}. The film was not changed.`);
  }
  f.stage = "stitching"; f.edit = undefined;
  await saveFilm(f);
  last.set(id, 0);
  await updateJob(id, { status: "processing", progress: 96, error: `Shot ${s.i + 1} fixed — putting the film back together…` });
}

// Batalkan pembaikan yang sedang berjalan (tiada caj; klip asal kekal)
export async function cancelFix(id: number, i: number): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    const s = f?.scenes.find((x) => x.i === i && x.fix?.status === "submitted");
    if (!f || !s || f.stage !== "fixing") return false;
    s.fix!.status = "failed"; s.fix!.error = "cancelled";
    await cleanNereoEdit(path.join(clipDir(id), `nefix-${i}`));
    f.stage = "done"; await saveFilm(f);
    await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: `Fix for shot ${i + 1} was cancelled. The film was not changed.` });
    return true;
  } finally { busy.delete(id); }
}
// Guna tugasan Universe sedia ada (contoh: dihantar tetapi sambungan terputus) untuk babak ini
export async function adoptUaiFix(id: number, i: number, task: string, o: FixOpts): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    const s = f?.scenes.find((x) => x.i === i && x.status === "done");
    if (!f || !s || (f.stage !== "done" && f.stage !== "fixing")) return false;
    const clip = path.join(clipDir(id), `${i}.mp4`);
    if (f.stage === "fixing") { const cur = f.scenes.find((x) => x.fix?.status === "submitted"); if (cur && cur.i !== i) return false; await cleanNereoEdit(path.join(clipDir(id), `nefix-${i}`)); }
    const sec = await mediaDur(clip);
    s.fix = { status: "submitted", via: "uai", call: task, uaiRp: uaiEstimateRp(sec, o.res, f.aspect), mode: o.mode, res: o.res, images: o.images, prompt: o.prompt, est: idrToCredits(uaiEstimateRp(sec, o.res, f.aspect)), since: Date.now(), backup: s.fix?.backup, tries: 1 };
    f.stage = "fixing"; await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 94, error: `Smart-editing shot ${i + 1}…` });
    return true;
  } finally { busy.delete(id); }
}

// Kembalikan klip asal shot yang dibaiki, kemudian cantum semula (percuma)
export async function undoFix(id: number, i: number): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    const s = f?.scenes.find((x) => x.i === i);
    const keep = path.join(clipDir(id), `${i}.prefix.mp4`);
    if (!f || !s || f.stage !== "done" || !existsSync(keep)) return false;
    await rename(keep, path.join(clipDir(id), `${i}.mp4`));
    s.fix = undefined;
    f.stage = "stitching"; f.edit = undefined;
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 96, error: `Putting back the original shot ${i + 1}…` });
    return true;
  } finally { busy.delete(id); }
}

// ── SWD Dub: semak & betulkan sebutan dialog yang dijana model video ──
const dubJobs: Set<string> = g.__rgDubJobs || (g.__rgDubJobs = new Set());
const MALAY_WORDS = /\b(tak|nak|dengan|abang|mak|ayah|hang|aku|kita|sayang|dah|lagi|apa|mana|ni|tu|pun|kat|dulu|sudah|tidak|saya|awak)\b/gi;
// Bahasa dialog: ikut tetapan filem; jika tidak dinyatakan, teka daripada perkataan dalam skrip
const isMalay = (l?: string, sample = "") => /malay|melayu|kedah|kelantan|terengganu|utara|negeri|johor|sabah|sarawak|perak|pahang|bahasa/i.test(l || "")
  || (!/english|indonesia|chinese|mandarin|tamil|arab|japan|korea|thai/i.test(l || "") && ((sample.match(MALAY_WORDS) || []).length >= 2 || !l));
// Giliran dialog dalam skrip: NAMA: "…" atau NAMA (nota): "…", sebaris atau dipisah " ; "
function scriptTurns(line: string): { who: string; text: string }[] {
  const re = /(?:^|[\s;"”.!?])([A-Z][A-Z0-9 '\-]{0,30}?(?:\s*\([^)]{0,40}\))?)\s*[:：]\s*/g;
  const marks: { who: string; at: number; end: number }[] = [];
  for (let m; (m = re.exec(line));) marks.push({ who: m[1].trim(), at: m.index + m[0].indexOf(m[1]), end: m.index + m[0].length });
  if (!marks.length) return line.trim() ? [{ who: "", text: spokenText(line) }] : [];
  return marks.map((m, k) => ({ who: m.who, text: line.slice(m.end, k + 1 < marks.length ? marks[k + 1].at : undefined).replace(/["“”]/g, "").replace(/\s*;\s*$/, "").trim() }))
    .filter((x) => x.text && !/^NARRAT|^NARAT/i.test(x.who));
}
const overlap = (a: string, b: string) => { const A = a.split(/\s+/).map(norm).filter(Boolean), B = new Set(b.split(/\s+/).map(norm).filter(Boolean)); return A.length ? A.filter((w) => B.has(w)).length / A.length : 0; };
const norm = (w: string) => w.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
// Perkataan yang didengar tetapi tidak sepadan dengan skrip (LCS ikut perkataan)
function badWords(heard: string[], want: string[]): number[] {
  const a = heard.map(norm), b = want.map(norm), n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = new Set<number>();
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] && a[i] === b[j]) { ok.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return heard.map((_, k) => k).filter((k) => !ok.has(k) && a[k]);
}
async function clipAudio(f: Film, i: number, out: string) {
  await run("ffmpeg", ["-y", "-i", path.join(clipDir(f.id), `${i}.mp4`), "-vn", "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", out], { timeout: 60000 });
}

// Langkah 1 (segerak): dengar semula shot, pecah ikut penutur, bandingkan dengan skrip
export async function dubCheck(id: number, i: number): Promise<{ ok: true; turns: DubTurn[]; lang: string; heardSec: number } | { ok: false; error: string }> {
  const dk = dubKey(), key = dk?.key;
  if (!key) return { ok: false, error: NO_EL.replace("SWD Music", "SWD Music / Dub") };
  const f = await loadFilm(id);
  const s = f?.scenes.find((x) => x.i === i && x.status === "done");
  if (!f || !s || f.dyn || !existsSync(path.join(clipDir(id), `${i}.mp4`))) return { ok: false, error: "This shot cannot be voice-fixed" };
  if (f.stage !== "done") return { ok: false, error: "Wait until the film is finished, then try again" };
  const mp3 = path.join(clipDir(id), `${i}.dub-src.mp3`);
  await clipAudio(f, i, mp3);
  let heard: Awaited<ReturnType<typeof transcribe>>;
  try { heard = await transcribe(key!, await readFile(mp3), isMalay(f.lang, s.line) ? "msa" : undefined); }
  catch (e: any) { return { ok: false, error: e.message }; }
  // "Listen" (transkripsi SWD Music) guna kunci pentadbir → caj kredit Swdbot pengguna
  try {
    const uk = userKey(), secs = await mediaDur(mp3);
    if (uk) await chargeCredits(uk, usdToCredits((secs / 3600) * STT_USD_HOUR), `Listen · film #${id} shot ${i + 1}`, `rgvid-listen-${id}-${i}-${Math.floor(Date.now() / 60000)}`);
  } catch {}
  if (!heard.words.length) return { ok: false, error: "No speech was heard in this shot" };
  // Giliran = perkataan berturutan oleh penutur yang sama (atau jeda > 1.5 s)
  const raw: { speaker: string; words: typeof heard.words }[] = [];
  for (const w of heard.words) {
    const cur = raw[raw.length - 1], prev = cur?.words[cur.words.length - 1];
    if (cur && cur.speaker === (w.speaker || "s0") && w.start - prev!.end < 1.5) cur.words.push(w);
    else raw.push({ speaker: w.speaker || "s0", words: [w] });
  }
  const want = scriptTurns(s.line || "");
  const one = want.length === 1 && raw.length > 1;
  const groups = one ? [{ speaker: raw[0].speaker, words: raw.flatMap((r) => r.words) }] : raw;
  const paired = want.length === groups.length;
  // Bilangan berbeza: padankan setiap giliran yang didengar dengan baris skrip yang paling banyak perkataan sama
  const best = (heard: string) => { let k = -1, sc = 0.25; want.forEach((w, q) => { const o = overlap(heard, w.text); if (o > sc) { sc = o; k = q; } }); return k >= 0 ? want[k] : undefined; };
  const turns: DubTurn[] = groups.map((r, k) => {
    const words = r.words.map((w) => w.text);
    const w = paired ? want[k] : best(words.join(" "));
    return { speaker: r.speaker, who: w?.who || undefined, start: r.words[0].start, end: r.words[r.words.length - 1].end, heard: words.join(" "), bad: w ? badWords(words, w.text.split(/\s+/)) : [], want: w?.text };
  });
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f2 = await loadFilm(id), s2 = f2?.scenes.find((x) => x.i === i);
    if (f2 && s2) { s2.dub = { ...(s2.dub || {}), turns, heardSec: await mediaDur(mp3), status: s2.dub?.status === "working" ? "working" : s2.dub?.status }; await saveFilm(f2); }
  } finally { busy.delete(id); }
  return { ok: true, turns, lang: f.lang || "", heardSec: await mediaDur(mp3) };
}

// Langkah 2 (latar belakang): klon suara setiap penutur daripada klip, jana semula giliran yang dibetulkan, gantikan suara lama
export async function dubFix(id: number, i: number, edits: { k: number; text: string }[]): Promise<{ ok: true; est: number } | { ok: false; error: string }> {
  const dk = dubKey(), key = dk?.key, swd = userKey();
  if (!key) return { ok: false, error: NO_EL };
  // Kunci pemilik: caj kredit Swdbot (kos pembekal + 20%) — semak baki dahulu, caj selepas berjaya
  let est = 0;
  if (dk!.house) {
    const f0 = await loadFilm(id), s0 = f0?.scenes.find((x) => x.i === i);
    est = dubCredits(edits.reduce((n, e) => n + e.text.trim().length, 0), s0?.dub?.heardSec || 15);
    if (!swd) return { ok: false, error: "Connect your Swdbot API key first" };
    try { if ((await swdCredits()) < est) return { ok: false, error: `Insufficient Swdbot credits (needs ≈${est} credits)` }; }
    catch (e: any) { return { ok: false, error: e.message }; }
  }
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  let f: Film | null, s: Scene | undefined;
  try {
    f = await loadFilm(id); s = f?.scenes.find((x) => x.i === i && x.status === "done");
    if (!f || !s || f.stage !== "done") return { ok: false, error: "Wait until the film is finished, then try again" };
    const turns = s.dub?.turns || [];
    const todo = edits.filter((e) => turns[e.k] && e.text.trim());
    if (!todo.length) return { ok: false, error: "Nothing to fix — check the shot first and edit a line" };
    s.dub = { ...s.dub, status: "working", error: undefined, since: Date.now(), est: dk!.house ? est : undefined, charged: undefined };
    f.stage = "dubbing";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 94, error: `Fixing the voice in shot ${i + 1} with SWD Dub (${todo.length} line${todo.length > 1 ? "s" : ""}${dk!.house ? `, ≈${est} credits` : ""})…` });
  } finally { busy.delete(id); }
  const tag = `${id}:${i}`;
  dubJobs.add(tag);
  (async () => {
    const dir = clipDir(id), work = path.join(dir, `dub-${i}`), clip = path.join(dir, `${i}.mp4`);
    let error: string | undefined;
    const voices: string[] = [];
    try {
      await rm(work, { recursive: true, force: true }); await mkdir(work, { recursive: true });
      const turns = s!.dub!.turns!, src = path.join(work, "src.wav"), len = await mediaDur(clip);
      await run("ffmpeg", ["-y", "-i", clip, "-vn", "-ac", "2", "-ar", "44100", src], { timeout: 60000 });
      const lang = isMalay(f!.lang, s!.line) ? "ms" : undefined;
      const made: { start: number; end: number; file: string }[] = [];
      const cloned = new Map<string, string>();
      for (const e of edits.filter((x) => turns[x.k] && x.text.trim())) {
        const t = turns[e.k];
        // Sampel suara penutur ini: semua giliran mereka dalam klip
        let voice = cloned.get(t.speaker);
        if (!voice) {
          const segs = turns.filter((x) => x.speaker === t.speaker);
          const sample = path.join(work, `sample-${t.speaker}.mp3`);
          const fc = segs.map((x, q) => `[0:a]atrim=start=${Math.max(0, x.start - 0.08).toFixed(2)}:end=${Math.min(len, x.end + 0.12).toFixed(2)},asetpts=PTS-STARTPTS[a${q}]`).join(";") + `;${segs.map((_, q) => `[a${q}]`).join("")}concat=n=${segs.length}:v=0:a=1[o]`;
          await run("ffmpeg", ["-y", "-i", src, "-filter_complex", fc, "-map", "[o]", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", sample], { timeout: 60000 });
          voice = await cloneVoice(key!, await readFile(sample), `${id}-${i}-${t.speaker}`);
          voices.push(voice); cloned.set(t.speaker, voice);
        }
        const raw = path.join(work, `tts-${e.k}.mp3`), cut = path.join(work, `cut-${e.k}.wav`), fit = path.join(work, `fit-${e.k}.wav`);
        await writeFile(raw, await speak(key!, voice, e.text.trim(), { lang, prev: turns[e.k - 1]?.want || turns[e.k - 1]?.heard, next: turns[e.k + 1]?.want || turns[e.k + 1]?.heard }));
        // Buang senyap di hujung, kemudian regang/mampat supaya sama panjang dengan giliran asal (bibir kekal hampir sepadan)
        await run("ffmpeg", ["-y", "-i", raw, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", "-ac", "2", "-ar", "44100", cut], { timeout: 60000 });
        const target = Math.max(0.4, t.end - t.start + 0.12), got = await mediaDur(cut);
        let r = got / target; r = Math.min(1.3, Math.max(0.8, r));
        await run("ffmpeg", ["-y", "-i", cut, "-af", `atempo=${r.toFixed(3)}`, fit], { timeout: 60000 });
        made.push({ start: t.start, end: Math.min(len, t.start + Math.max(target, (await mediaDur(fit)))), file: fit });
      }
      // Suara lama diperlahankan dalam tempoh giliran yang dibetulkan; suara baharu diletakkan pada masa yang sama
      const duck = made.map((x) => `between(t,${Math.max(0, x.start - 0.06).toFixed(2)},${(x.end + 0.08).toFixed(2)})`).join("+");
      const fc = [`[0:a]volume='if(${duck},0.05,1)':eval=frame[bed]`, ...made.map((x, q) => `[${q + 1}:a]adelay=${Math.round(x.start * 1000)}:all=1[v${q}]`),
        `[bed]${made.map((_, q) => `[v${q}]`).join("")}amix=inputs=${made.length + 1}:normalize=0:duration=first[out]`].join(";");
      const audio = path.join(work, "new.m4a"), tmp = path.join(work, "clip.mp4"), keep = path.join(dir, `${i}.predub.mp4`);
      await run("ffmpeg", ["-y", "-i", src, ...made.flatMap((x) => ["-i", x.file]), "-filter_complex", fc, "-map", "[out]", "-c:a", "aac", "-b:a", "160k", audio], { timeout: 120000 });
      await run("ffmpeg", ["-y", "-i", clip, "-i", audio, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "copy", "-shortest", "-movflags", "+faststart", tmp], { timeout: 120000 });
      if (!existsSync(keep)) await rename(clip, keep); // klip asal disimpan sekali sahaja (Undo)
      await rename(tmp, clip);
      for (const e of edits) if (turns[e.k]) { turns[e.k].fixed = true; turns[e.k].want = e.text.trim(); turns[e.k].bad = []; }
    } catch (e: any) { error = String(e.message || e).slice(0, 240); }
    for (const v of voices) await deleteVoice(key!, v);
    // Caj hanya selepas suara berjaya dibaiki
    let charged: number | undefined, chargeNote = "";
    if (!error && dk!.house && swd && est > 0) {
      try { charged = (await chargeCredits(swd, est, `Fix voice · film #${id} shot ${i + 1}`, `rgvid-dub-${id}-${i}-${s!.dub!.since}`)).charged; }
      catch (e: any) { chargeNote = ` (not charged: ${e.message})`; console.log(`[dub] charge ${id}/${i}: ${e.message}`); }
    }
    await rm(work, { recursive: true, force: true }).catch(() => null);
    for (let k = 0; busy.has(id) && k < 100; k++) await new Promise((r) => setTimeout(r, 200));
    busy.add(id);
    try {
      const f2 = await loadFilm(id), s2 = f2?.scenes.find((x) => x.i === i);
      if (f2 && s2) {
        s2.dub = { ...s2.dub, turns: error ? s2.dub?.turns : s!.dub!.turns, status: error ? "failed" : "done", error, charged };
        if (error) {
          f2.stage = "done"; await saveFilm(f2);
          await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: `Voice fix for shot ${i + 1} failed: ${error}. The film was not changed.` });
        } else {
          f2.stage = "stitching"; f2.edit = undefined; await saveFilm(f2); last.set(id, 0);
          await updateJob(id, { status: "processing", progress: 96, error: `Voice fixed in shot ${i + 1}${charged ? ` (${charged} credits)` : chargeNote} — putting the film back together…` });
        }
      }
    } finally { busy.delete(id); dubJobs.delete(tag); }
  })();
  return { ok: true, est };
}

// Kembalikan suara asal shot (percuma), kemudian cantum semula
export async function dubUndo(id: number, i: number): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id), s = f?.scenes.find((x) => x.i === i);
    const keep = path.join(clipDir(id), `${i}.predub.mp4`);
    if (!f || !s || f.stage !== "done" || !existsSync(keep)) return false;
    await rename(keep, path.join(clipDir(id), `${i}.mp4`));
    s.dub = undefined;
    f.stage = "stitching"; f.edit = undefined;
    await saveFilm(f); last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 96, error: `Putting back the original voice in shot ${i + 1}…` });
    return true;
  } finally { busy.delete(id); }
}

// Semak semua babak yang siap untuk dialog berulang; jana semula babak yang berulang (hanya bila filem siap)
export async function fixRepeats(id: number): Promise<{ ok: boolean; scenes: number[]; error?: string }> {
  const f0 = await loadFilm(id);
  if (!f0 || f0.stage !== "done") return { ok: false, scenes: [], error: "Wait until the film is finished, then try again" };
  const bad: number[] = [];
  for (const s of f0.scenes.filter((x) => x.status === "done" && !x.cut)) if (await repeatedSpeech(f0, s).catch(() => null)) bad.push(s.i);
  if (!bad.length) return { ok: true, scenes: [] };
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f || f.stage !== "done") return { ok: false, scenes: [], error: "The film changed — try again" };
    for (const s of f.scenes.filter((x) => bad.includes(x.i))) {
      s.status = "pending"; s.tries = 0; s.retry = (s.retry || 0) + 1; s.rep = 1; s.error = undefined; s.charged = undefined; s.cin = undefined;
      s.noLip = false; s.lipUsed = undefined; s.job = undefined; s.lip = undefined; s.drift = false; s.slip = undefined;
      for (const x of ["orig", "prefix", "predub", "prelip"]) await rm(path.join(clipDir(id), `${s.i}.${x}.mp4`), { force: true });
      s.fix = undefined; s.dub = undefined;
    }
    f.stage = "scenes"; await saveFilm(f); last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 50, error: `Regenerating scene(s) ${bad.map((i) => i + 1).join(", ")} — the dialogue was repeated…` });
    return { ok: true, scenes: bad };
  } finally { busy.delete(id); }
}

export async function regenScene(id: number, i: number): Promise<boolean> {
  for (let k = 0; busy.has(id) && k < 50; k++) await new Promise((r) => setTimeout(r, 200));
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f) return false;
    const stuck = f.stage === "scenes" && f.scenes.find((x) => x.i === i && x.status === "submitted" && x.via === "cin");
    // Babak lain boleh dimasukkan dalam giliran semasa filem masih menjana babak (cantuman dibuat sekali di akhir)
    const queue = f.stage === "scenes" && f.scenes.some((x) => x.i === i && (x.status === "done" || x.status === "failed"));
    if (f.stage !== "done" && !stuck && !queue) return false;
    const s = f.scenes.find((x) => x.i === i && (x.status === "done" || x.status === "failed" || (!!stuck && x === stuck)));
    if (!s) return false;
    s.status = "pending"; s.tries = 0; s.retry = (s.retry || 0) + 1; s.error = undefined; s.charged = undefined; s.cin = undefined;
    s.noLip = false; s.lipUsed = undefined; s.job = undefined; s.lip = undefined; s.drift = false; s.mute = false; s.slip = undefined;
    await rm(path.join(clipDir(id), `${i}.prelip.mp4`), { force: true });
    s.rep = undefined; // semakan ulangan dijalankan semula untuk ambilan baharu
    await rm(path.join(clipDir(id), `${i}.orig.mp4`), { force: true });
    await rm(path.join(clipDir(id), `${i}.prefix.mp4`), { force: true }); s.fix = undefined;
    await rm(path.join(clipDir(id), `${i}.predub.mp4`), { force: true }); s.dub = undefined;
    f.stage = "scenes";
    await saveFilm(f);
    last.set(id, 0);
    await updateJob(id, { status: "processing", progress: 50, error: `Regenerating scene ${i + 1}…` });
    return true;
  } finally { busy.delete(id); }
}

const AUD_CONCURRENT = 3;
export const speakerOf = (line: string) => (/^\s*([^:："]{1,30})\s*[:：]/.exec(line)?.[1] || "").trim().toUpperCase();
const spokenText = (line: string) => line.replace(/^\s*[^:："]{1,30}\s*[:：]\s*/, "").replace(/["“”]/g, "").trim();

// Suara bersih satu ayat (tanpa muzik/SFX) — untuk lip-sync shot demi shot
export function cleanSpeechPrompt(line: string, lang: string | undefined, hasVoice: boolean, notes: string | undefined, sec: number) {
  const who = speakerOf(line), text = spokenText(line);
  const narr = /NARRATOR|NARATOR/.test(who);
  const words = text.split(/\s+/).length;
  const end = Math.min(sec - 0.4, 0.3 + words / 2.4 + 0.6);
  return [
    `Dry, clean dialogue recording only: ONE voice, no music, no sound effects, no ambience, no reverb.`,
    `${narr ? "An adult narrator (calm, warm voice-over)" : who || "The character"}${hasVoice ? " — use exactly the same voice as @audio1" : ""} says the following line in ${lang || "Malay (Bahasa Melayu)"}, clearly and completely, every word, natural emotion, starting at 0.3s and finishing by about ${end.toFixed(1)}s, then silence:`,
    `"${text}"`,
    notes?.trim() ? `Voice description: ${notes.trim().slice(0, 300)}` : "",
  ].filter(Boolean).join("\n");
}

// Ukur tempoh suara sebenar (bukan senyap) dalam fail audio
async function speechCheck(file: string, line: string): Promise<{ speech: number; expected: number }> {
  const words = spokenText(line).split(/\s+/).filter(Boolean).length;
  const expected = Math.max(0.8, words / 2.6);
  try {
    const { stderr } = await run("ffmpeg", ["-i", file, "-af", "silencedetect=noise=-35dB:d=0.35", "-f", "null", "-"], { timeout: 60000 });
    const total = await mediaDur(file);
    const silent = [...stderr.matchAll(/silence_duration: ([\d.]+)/g)].reduce((x, m) => x + Number(m[1]), 0);
    const open = /silence_start: [\d.]+\s*$/.test(stderr.trim()) ? 0 : 0;
    return { speech: Math.max(0, total - silent - open), expected };
  } catch { return { speech: expected, expected }; }
}
// Bila suara tamat & di mana jeda semula jadi dalam rakaman (untuk tempoh shot dan titik potong klip sambungan)
async function speechSpan(file: string): Promise<{ end: number; pauses: [number, number][] } | null> {
  // Berasaskan tenaga suara sebenar (bingkai 20 ms): lebih tepat daripada silencedetect, yang gagal apabila
  // rakaman Seed tamat sedikit sebelum tempoh fail (senyap terakhir tidak "sampai ke hujung").
  try {
    const raw = await execBuf(["-v", "error", "-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]);
    const n = Math.floor(raw.length / 2), hop = 160, db: number[] = [];
    for (let k = 0; k + hop <= n; k += hop) {
      let e = 0;
      for (let q = k; q < k + hop; q++) { const v = raw.readInt16LE(q * 2) / 32768; e += v * v; }
      db.push(10 * Math.log10(e / hop + 1e-12));
    }
    if (!db.length) return null;
    const peak = Math.max(...db), th = Math.max(peak - 32, -52);
    const segs: [number, number][] = [];
    let st = -1;
    db.forEach((v, k) => { if (v > th && st < 0) st = k; if (v <= th && st >= 0) { segs.push([st, k]); st = -1; } });
    if (st >= 0) segs.push([st, db.length]);
    const sec = (f: number) => f * 0.02;
    const merged: [number, number][] = [];
    for (const g of segs.filter(([a, b]) => b - a >= 4)) { const l = merged[merged.length - 1]; if (l && sec(g[0] - l[1]) < 0.3) l[1] = g[1]; else merged.push([...g] as [number, number]); }
    if (!merged.length) return null;
    const end = sec(merged[merged.length - 1][1]);
    const pauses: [number, number][] = [];
    for (let k = 1; k < merged.length; k++) if (sec(merged[k][0] - merged[k - 1][1]) >= 0.25) pauses.push([sec(merged[k - 1][1]), sec(merged[k][0])]);
    return { end: Math.max(0.5, end), pauses };
  } catch { return null; }
}

// Bingkai terakhir klip sebelumnya → gambar rujukan klip sambungan
// Frame terakhir shot sebelumnya dihantar sebagai gambar rujukan TERAKHIR
const CHAIN_NOTE = (n: number) => `FRAME CONTINUITY (most important): reference image ${n} is the exact last frame of the previous shot. The very FIRST frame of this shot must be identical to it — same people, pose, position, camera angle, framing, lighting and colour — and the first second continues that exact movement with NO cut, jump or reset. If this shot's scene takes place somewhere else, do not jump there: move from that frame into the new place with one smooth, continuous camera transition during the first 1–2 seconds (e.g. the camera pushes through or past something in the frame, a whip pan, a slow tilt to the sky and back down, a light flare or a soft dissolve), so the two shots read as one flowing take.`;
// Long Film: bingkai terakhir babak sebelumnya (lokasi sama) = rujukan kesinambungan pakaian, prop & cahaya — bukan frame permulaan yang mesti sama
const LINK_NOTE = (n: number) => `CONTINUITY REFERENCE (most important): reference image ${n} is the last frame of the previous scene, which takes place in the same location. Use it ONLY for continuity: every character wears exactly the same clothes, hair and accessories as in that frame (unless this scene's action clearly says they changed), each person keeps the same role, and the set, props, lighting and time of day stay the same. This scene may open on a new camera angle. Never show that image itself, as a still, an inset or a split screen.`;
// Music Video: @Audio1 ialah bahagian lagu untuk shot ini
function songSyncPrompt(prompt: string, vocalsOnly = false) {
  if (vocalsOnly) return `LIP-SYNC TO SINGING: @Audio1 is the isolated lead VOCAL of the song for exactly this shot (starting at 0:00, music removed). The lead singer must be clearly visible with the face toward the camera, and their mouth must open, close and shape every sung word in perfect sync with @Audio1 — same start, same pauses, same held notes. When @Audio1 is silent, the singer's mouth stays closed (no singing, no mouthing). Nobody else sings. Move and dance with the rhythm as one continuous flowing take — no hard cuts.\n${prompt}`;
  return `MUSIC SYNC: @Audio1 is the exact section of the song that plays during this shot (starting at 0:00). Time every movement and camera move to its beat and rhythm, as one continuous flowing take — no hard cuts. If the singer or artist is on screen and @Audio1 has vocals, their lips must sing those lyrics in perfect sync; when the section is instrumental, nobody sings.\n${prompt}`;
}
// Gantikan audio video yang dicantum dengan lagu asal (dipotong ikut panjang video, fade-out 1.5 s)
async function muxSong(video: string, song: string) {
  const dur = (await probe(video).catch(() => null))?.duration || 0;
  if (!dur) return;
  const tmp = video.replace(/\.mp4$/, ".song.mp4");
  const fade = Math.max(0, dur - 1.5).toFixed(2);
  await run("ffmpeg", ["-y", "-i", video, "-i", song, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
    "-af", `apad,atrim=0:${dur.toFixed(2)},afade=t=out:st=${fade}:d=1.5`, "-c:a", "aac", "-b:a", "192k", "-t", dur.toFixed(2), "-movflags", "+faststart", tmp], { timeout: 300000 });
  await rename(tmp, video);
}
async function lastFrame(f: Film, i: number): Promise<string> {
  const jpg = path.join(clipDir(f.id), `${i}.last.jpg`);
  const tt = f.scenes[i]?.trimTo;
  // Shot Music Video dipotong pada bar: shot seterusnya bersambung dari frame di titik potong, bukan hujung klip
  const seek = tt ? ["-ss", Math.max(0, tt - 0.06).toFixed(3)] : ["-sseof", "-0.08"];
  await run("ffmpeg", ["-y", ...seek, "-i", path.join(clipDir(f.id), `${i}.mp4`), "-frames:v", "1", "-q:v", "3", jpg], { timeout: 60000 });
  return uploadImage(`data:image/jpeg;base64,${(await readFile(jpg)).toString("base64")}`, `film-${f.id}-frame-${i}.jpg`);
}

// Penapis teks model video menolak sesetengah prompt sebagai "sensitive information" (cth senarai ciri fizikal yang panjang).
// Versi selamat: buang konteks babak sebelumnya & ringkaskan kunci watak/tempat kepada ayat pendek.
export const SENSITIVE_ERROR = /sensitive information|sensitive content|re-enter|policy violation|content policy|flagged by|moderation/i;
export function safePrompt(p: string): string {
  return p
    .replace(/CHARACTER LOCK[^]*?(?=LOCATION LOCK|Any product|This scene continues|This is the opening scene|Scene action:|$)/, "Keep every character exactly as in the reference images, with the same outfit and accessories in every shot. ")
    .replace(/LOCATION LOCK[^]*?(?=Any product|This scene continues|This is the opening scene|Scene action:|$)/, "The scene takes place in the location shown in the reference image, with the same furniture and props. ")
    .replace("Recurring characters — keep their face, age, hair, body and clothing IDENTICAL in every scene:", "Characters:")
    .replace(/This scene continues directly from the previous scene:[^]*?(?=Scene action:)/, "")
    .replace(/ALREADY HAPPENED[^]*?(?=Scene action:)/, "")
    .replace(/SCREEN DIRECTION[^\n]*/, "")
    .replace(/Every character keeps the same face, outfit and accessories in this scene as in all other scenes\. ?/, "")
    // Ditolak oleh penapis kandungan: kekalkan cerita, tetapi nada lebih lembut & tidak grafik
    + " Keep this scene suitable for a general TV audience: tense but non-graphic — no weapons aimed at people, no blood, no injuries, no detailed instructions; show conflict through acting, looks and dialogue.";
}

const KIND_LABEL: Record<ShotKind, string> = { est: "Opening shot", line: "Dialogue", cont: "Dialogue (continues)", react: "Reaction", action: "Action" };
// Langkah 2: rancang shot daripada panjang audio sebenar, potong audio kepada segmen klip, bina senarai shot akhir
async function allocateDyn(f: Film): Promise<string> {
  const d = f.dyn!, dir = clipDir(f.id), origin = f.origin || "https://director.rgvidpro.com";
  const lines = [...f.scenes];
  const measured: Measured[] = [];
  for (const s of lines) {
    const mp3 = path.join(dir, `${s.i}.mp3`);
    const ok = s.aud?.status === "done" && existsSync(mp3);
    const sp = ok ? await speechSpan(mp3) : null;
    const words = spokenText(s.line || "").split(/\s+/).filter(Boolean).length;
    measured.push({ scene: s.from ?? 0, who: speakerOf(s.line || ""), line: s.line || "", end: sp?.end ?? Math.max(1.5, words / 2.4 + 0.6), pauses: sp?.pauses ?? [], hasAudio: ok });
  }
  const plan = allocate(d.targets, measured);
  const beats = beatPlan(plan.shots, d.texts);
  const sides = screenSides(measured);
  // Watak dalam bingkai: penutur + nama dalam penerangan watak (cth "AINA — wanita…")
  const named = [...(f.character || "").matchAll(/(?:^|[.;\n]\s*)([A-Z][A-Za-z'-]{1,20})\s*[—:–-]/g)].map((m) => m[1].toUpperCase());
  const cast = [...new Set([...measured.map((m) => m.who), ...named].filter((w) => w && !/NARRAT|NARAT/i.test(w)))];
  const presence = presencePlan(plan.shots, beats, d.texts, cast);
  const tmp = path.join(dir, "dyn");
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const roles = f.refChars != null ? { chars: f.refChars, places: f.refPlaces || 0, names: f.refNames, placeNames: f.placeNames } : undefined;
  const out: Scene[] = [];
  for (let j = 0; j < plan.shots.length; j++) {
    const x = plan.shots[j];
    const src = x.turn != null ? lines[x.turn] : undefined;
    let aud: SceneAudio | undefined;
    if (src && measured[x.turn!].hasAudio) {
      const seg = path.join(tmp, `${j}.mp3`), len = Math.max(0.5, x.to! - x.from!);
      await run("ffmpeg", ["-y", "-i", path.join(dir, `${src.i}.mp3`), "-ss", x.from!.toFixed(2), "-t", len.toFixed(2),
        "-af", `afade=t=in:d=0.03,afade=t=out:st=${Math.max(0, len - 0.06).toFixed(2)}:d=0.06`, "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", seg], { timeout: 60000 });
      aud = { status: "done", prompt: "", tries: 1, url: await publishAudio(seg, origin, x.sec), fit: true, checked: true };
    }
    const spoken = x.kind === "line" || x.kind === "cont";
    const whole = spoken && (x.pieces || 1) === 1;
    // Kesinambungan aksi: shot ini menunjukkan beat aksi seterusnya sahaja; yang sudah berlaku tidak diulang
    const bt = beats[j], texts = [...d.texts];
    texts[x.scene] = x.kind === "cont" ? `${bt.now} (the same moment continues)` : bt.now || d.texts[x.scene];
    const finalShot = j === plan.shots.length - 1;
    const prompt = [
      scenePrompt({ style: f.style || "Cinematic", character: f.character || "", scenes: texts, i: x.scene, refs: f.imageUrls.length, roles, prev: bt.before, title: f.title, context: d.context, line: whole ? x.line : undefined, lang: f.lang, sec: x.sec, dir: d.dirs[x.scene], audio: false }),
      shotNote(x),
      presence[j],
      `DRAMATIC STAGE: ${dramaticStage(x.scene, d.texts.length)}`,
      sides,
      finalShot ? "FINAL SHOT OF THE FILM: after the last action, hold on the characters for a quiet moment (slow push-in or still frame) so the audience can feel the ending; no new action." : "",
    ].filter(Boolean).join("\n");
    out.push({ i: j, text: `${KIND_LABEL[x.kind]}${x.kind === "react" && x.listener ? ` — ${x.listener}` : ""} · ${d.texts[x.scene] || ""}`, line: spoken ? x.line : undefined,
      dir: d.dirs[x.scene], aud, prompt, status: "pending", tries: 0, sec: x.sec, from: x.scene, kind: x.kind });
  }
  // Label babak: SC 02a, 02b… (shot dalam babak yang sama)
  for (const s of out) { const same = out.filter((y) => y.from === s.from); s.parts = same.length; s.part = same.indexOf(s); }
  for (const s of lines) await rm(path.join(dir, `${s.i}.mp3`), { force: true });
  for (let j = 0; j < out.length; j++) if (existsSync(path.join(tmp, `${j}.mp3`))) await rename(path.join(tmp, `${j}.mp3`), path.join(dir, `${j}.mp3`));
  await rm(tmp, { recursive: true, force: true });
  f.scenes = out; f.stage = "scenes"; d.notes = plan.notes;
  // Muzik latar + room tone untuk keseluruhan filem (dijana serentak dengan video, dicampur dengan ducking semasa suntingan)
  if (f.sound === "nereo") f.cues = sceneCues(f, out);
  const mm = (x: number) => { const r = Math.round(x); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
  console.log(`[dyn] film ${f.id}: ${out.length} shots, ${plan.total}s (target ${plan.target}s, dialogue ${plan.dialogue}s) ${out.map((x) => `${x.kind}${x.sec}`).join(" ")}`);
  return `${out.length} shots, ${mm(plan.total)} (target ${mm(plan.target)}, dialogue ${mm(plan.dialogue)})${plan.notes.length ? ` · ${plan.notes.join(" ")}` : ""}`;
}

// Hantar / semak bunyi SWD Voice bagi setiap babak yang videonya sudah siap
async function audioTick(f: Film): Promise<string> {
  const key = nereoKey();
  // Mod lip-sync: audio dijana untuk babak yang belum dihantar ke model video; mod biasa: selepas video siap
  const ready = f.scenes.filter((s) => s.aud && (s.status === "done" || ((f.lipsync || f.mode === "shots") && s.status === "pending")));
  if (!key) {
    for (const s of ready) if (s.aud!.status === "pending" || s.aud!.status === "submitted") { s.aud!.status = "failed"; s.aud!.error = NO_NEREO; }
    return "";
  }
  for (const s of ready.filter((x) => x.aud!.status === "submitted")) {
    const a = s.aud!;
    try {
      const st = await audioStatus(key, a.statusUrl!);
      if (st.state === "completed") {
        await mkdir(clipDir(f.id), { recursive: true });
        const mp3 = path.join(clipDir(f.id), `${s.i}.mp3`);
        await writeFile(mp3, await downloadAudio(key, st.url!));
        if (f.mode === "shots") {
          // Pastikan ayat disebut penuh: panjang suara sebenar mesti munasabah berbanding bilangan perkataan
          const { speech, expected } = await speechCheck(mp3, s.line || "");
          if (speech < expected * 0.6 && a.tries < MAX_TRIES) { a.status = "pending"; a.error = `Speech too short (${speech.toFixed(1)}s of ~${expected.toFixed(1)}s) — regenerating`; continue; }
          const who = speakerOf(s.line || "");
          f.autoVoice = f.autoVoice || {};
          if (who && !f.autoVoice[who] && !/NARRATOR|NARATOR/.test(who)) f.autoVoice[who] = await publishAudio(mp3, f.origin || "https://director.rgvidpro.com", 8);
        }
        if (f.lipsync) { a.url = await publishAudio(mp3, f.origin || "https://director.rgvidpro.com", secOf(f, s)); a.fit = true; }
        a.status = "done"; a.error = undefined;
      } else if (st.state === "failed") {
        a.error = st.error; a.status = a.tries >= MAX_TRIES ? "failed" : "pending";
      }
    } catch (e: any) { a.error = e.message; if (/rejected/i.test(e.message)) a.status = "failed"; }
  }
  let active = ready.filter((x) => x.aud!.status === "submitted").length;
  for (const s of ready.filter((x) => x.aud!.status === "pending")) {
    if (active >= AUD_CONCURRENT) break;
    const a = s.aud!;
    let prompt = a.prompt, refs = (f.voices || []).map((v) => v.url);
    if (f.mode === "shots") {
      // Suara watak konsisten: ayat pertama watak menetapkan suaranya, ayat lain menunggu dan guna suara itu (@audio1)
      const who = speakerOf(s.line || "");
      const voice = (f.voices || []).find((v) => v.name.toUpperCase() === who)?.url || f.autoVoice?.[who];
      const earlier = f.scenes.some((x) => x.i < s.i && x.aud && speakerOf(x.line || "") === who && x.aud.status !== "failed" && !(x.aud.status === "done"));
      if (!voice && earlier) continue;
      refs = voice ? [voice] : [];
      prompt = cleanSpeechPrompt(s.line || "", f.lang, !!voice, f.voiceNotes, secOf(f, s));
    }
    try {
      a.tries++;
      const { statusUrl } = await submitAudio(key, { prompt, duration: secOf(f, s), reference_audio_urls: refs });
      a.statusUrl = statusUrl; a.status = "submitted"; a.error = undefined; active++;
    } catch (e: any) {
      a.error = e.message;
      if (/Insufficient|rejected/i.test(e.message) || a.tries >= MAX_TRIES) a.status = "failed";
    }
  }
  const withAud = f.scenes.filter((s) => s.aud);
  const ok = withAud.filter((s) => s.aud!.status === "done").length;
  return ` · sound ${ok}/${withAud.length}`;
}


// ===== AI Cinematic Editor 2.0 (filem AI Director) =====
function scorePrompt(f: Film, total: number): string {
  const d = f.dyn, peak = Math.round(total * 0.7);
  return [
    `Instrumental film score for a ${total}-second short film${f.title ? ` titled "${f.title}"` : ""}.`,
    d?.context ? `Genre and mood: ${d.context}.` : "",
    `Emotional arc: calm, gentle opening; tension slowly rising; emotional peak around ${peak} seconds; then a warm, hopeful resolution that settles and ends softly in the last 8 seconds.`,
    `Subtle, low-volume underscore (soft piano, light strings, warm pads) that sits under dialogue, plus a very quiet natural room tone throughout so there are no dead silences.`,
    `Strictly no vocals, no singing, no humming, no speech, no lyrics.`,
  ].filter(Boolean).join(" ");
}

async function scoreTick(f: Film) {
  const sc = f.score;
  if (!sc || sc.status === "done" || sc.status === "failed") return;
  const key = nereoKey();
  if (!key) { sc.status = "failed"; sc.error = NO_NEREO; return; }
  try {
    if (sc.status === "submitted") {
      const st = await audioStatus(key, sc.statusUrl!);
      if (st.state === "completed") {
        await mkdir(clipDir(f.id), { recursive: true });
        await writeFile(path.join(clipDir(f.id), "score.mp3"), await downloadAudio(key, st.url!));
        sc.status = "done"; sc.error = undefined;
      } else if (st.state === "failed") { sc.error = st.error; sc.status = sc.tries >= 2 ? "failed" : "pending"; }
    } else {
      sc.tries++;
      const { statusUrl } = await submitAudio(key, { prompt: sc.prompt, duration: sc.sec, reference_audio_urls: [] });
      sc.statusUrl = statusUrl; sc.status = "submitted"; sc.error = undefined;
    }
  } catch (e: any) { sc.error = e.message; if (sc.tries >= 2 || /Insufficient|rejected/i.test(e.message)) sc.status = "failed"; }
}

// Arahan kepada model video bila muzik latar datang daripada SWD Voice (elak muzik model bertindih)
export const NO_MODEL_MUSIC = "AUDIO: absolutely NO background music, no score, no song, no instruments — only the characters' voices, natural sound effects and room ambience (music is added separately in editing).";

// Muzik latar sahaja (drama / Long Film dengan suara model): satu cue bagi setiap babak, atau satu cue untuk keseluruhan video (scene -1)
export function musicCues(o: { texts: string[]; secs: number[]; context?: string; whole?: boolean; musics?: (string | undefined)[] }): NonNullable<Film["cues"]> {
  if (o.whole) {
    const sec = o.secs.reduce((a, b) => a + b, 0);
    return [{ scene: -1, status: "pending", tries: 0, sec: Math.min(240, Math.ceil(sec + 4)), prompt: sceneMusicPrompt({ scene: 0, n: 1, text: o.texts.join(" "), context: o.context, music: o.musics?.filter(Boolean).join(" ") || undefined, sec: Math.round(sec) }) }];
  }
  return o.texts.map((text, k) => ({ scene: k, status: "pending" as const, tries: 0, sec: Math.min(120, Math.ceil(o.secs[k] + 4)), prompt: sceneMusicPrompt({ scene: k, n: o.texts.length, text, context: o.context, music: o.musics?.[k], sec: Math.round(o.secs[k]) }) }));
}

// SWD Music (ElevenLabs): dialog sahaja (Voice Isolator) + bunyi suasana setiap babak + kesan bunyi khusus pada
// detik aksi / impak emosi (lib/sfxPlan.ts), ganti audio filem. SFX dikuatkan; muzik latar dicampur kemudian dengan perlahan.
const sfxHash = (prompt: string, dur: number) => createHash("sha1").update(`${prompt}|${dur}`).digest("hex").slice(0, 12);
async function elSoundBed(f: Film, key: string, file: string) {
  const dir = clipDir(f.id), work = path.join(dir, "elsfx");
  await mkdir(work, { recursive: true });
  const raw = path.join(work, "film.mp3"), voc = path.join(work, "voice.mp3");
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", raw], { timeout: 180000 });
  // Masa mula setiap babak dalam filem = jumlah tempoh klip sebelumnya (sama seperti cantuman)
  const spans: { s: Scene; a: number; d: number; plan: SfxPlan; action: boolean }[] = [];
  let t = 0;
  for (const s of f.scenes.filter((x) => x.status === "done" && existsSync(path.join(dir, `${x.i}.mp4`)))) {
    const d = (await probe(path.join(dir, `${s.i}.mp4`))).duration || secOf(f, s);
    // Bunyi aksi yang dijana dengan masa anggaran tidak sync dengan gambar → lalai: bunyi asal model video untuk SEMUA babak
    // (SWD_SFX_ACTION_HITS=1 untuk hidupkan semula bunyi aksi tambahan pada babak pertarungan)
    const action = process.env.SWD_SFX_ACTION_HITS === "1" && isActionScene(s.text);
    const plan = planSfx({ text: s.text, sfxNote: s.dir?.sfx, shotsNote: s.dir?.shots, dur: d });
    // Drama / babak bukan aksi: bunyi asal model (pintu, ketukan… sudah sync dengan gambar) DIKEKALKAN;
    // hanya suasana latar + stinger emosi lembut ditambah — tiada bunyi aksi/tapak kaki yang dianggar masanya
    if (!action) plan.events = plan.events.filter((e) => e.kind === "stinger" && /emotional|swell/i.test(e.prompt)).map((e) => ({ ...e, gain: 0.7 }));
    spans.push({ s, a: t, d, plan, action });
    t += d;
  }
  const total = t;
  // Suara sahaja (Voice Isolator) hanya untuk babak aksi, di mana bunyi aksi dijana semula
  const anyAction = spans.some((x) => x.action);
  if (anyAction) await writeFile(voc, await isolateVoice(key, await readFile(raw)));
  // Senarai fail bunyi untuk dijana (disimpan ikut prompt+tempoh, jadi bunyi yang sama dikongsi antara babak), 3 serentak
  const want = new Map<string, { prompt: string; dur: number }>();
  for (const x of spans) {
    if (x.s.mute) continue;
    want.set(path.join(work, `amb-${x.s.i}.mp3`), { prompt: x.plan.ambience, dur: Math.min(30, x.d) });
    for (const e of x.plan.events) want.set(path.join(work, `ev-${sfxHash(e.prompt, e.dur)}.mp3`), { prompt: e.prompt, dur: e.dur });
  }
  const todo = [...want].filter(([fp]) => !existsSync(fp));
  for (let k = 0; k < todo.length; k += 3) {
    await Promise.allSettled(todo.slice(k, k + 3).map(async ([fp, w]) => writeFile(fp, await soundEffect(key, w.prompt, w.dur))));
  }
  const inputs = ["-i", file, ...(anyAction ? ["-i", voc] : [])], amb: string[] = [], ev: string[] = [];
  const add = (fp: string) => { inputs.push("-i", fp); return inputs.filter((v) => v === "-i").length - 1; };
  for (const x of spans) {
    if (x.s.mute) continue;
    const ap = path.join(work, `amb-${x.s.i}.mp3`);
    if (existsSync(ap)) {
      const n = add(ap);
      amb.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${x.d.toFixed(2)},afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, x.d - 0.7).toFixed(2)}:d=0.7,adelay=${Math.round(x.a * 1000)}:all=1,apad=whole_dur=${total.toFixed(2)}[a${amb.length}]`);
    }
    for (const e of x.plan.events) {
      const fp = path.join(work, `ev-${sfxHash(e.prompt, e.dur)}.mp3`);
      if (!existsSync(fp)) continue;
      const n = add(fp), at = Math.max(0, x.a + e.t), len = Math.max(0.3, Math.min(e.dur, total - at));
      ev.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${len.toFixed(2)},afade=t=out:st=${Math.max(0, len - 0.25).toFixed(2)}:d=0.25,volume=${(e.gain * 1.3).toFixed(2)},adelay=${Math.round(at * 1000)}:all=1,apad=whole_dur=${total.toFixed(2)}[e${ev.length}]`);
    }
  }
  // Trek asas: setiap babak aksi guna suara terasing, babak lain guna audio asal model (dialog + bunyi yang sync)
  const segs = spans.map((x, q) => `[${x.action ? 1 : 0}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=${x.a.toFixed(3)}:${(x.a + x.d).toFixed(3)},asetpts=PTS-STARTPTS[g${q}]`);
  const voice = `${segs.join(";")};${spans.map((_, q) => `[g${q}]`).join("")}concat=n=${spans.length}:v=0:a=1,apad=whole_dur=${total.toFixed(2)},atrim=0:${total.toFixed(2)}[v]`;
  const parts = [voice];
  const mixIn = ["[v]"];
  if (amb.length) { parts.push(...amb, `${amb.map((_, q) => `[a${q}]`).join("")}amix=inputs=${amb.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(2)},volume=0.5[amb]`); mixIn.push("[amb]"); }
  if (ev.length) { parts.push(...ev, `${ev.map((_, q) => `[e${q}]`).join("")}amix=inputs=${ev.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(2)}[hits]`); mixIn.push("[hits]"); }
  const graph = `${parts.join(";")};${mixIn.join("")}amix=inputs=${mixIn.length}:normalize=0:duration=first,alimiter=limit=0.95[out]`;
  const g = path.join(work, "graph.txt"), tmp = path.join(work, "out.mp4");
  await writeFile(g, graph);
  await run("ffmpeg", ["-y", ...inputs, "-filter_complex_script", g, "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp], { timeout: 300000 });
  await rename(tmp, file);
}

// Campur muzik latar ke dalam filem yang sudah dicantum (audio model kekal; muzik di-"duck" bila ada suara)
async function mixMusic(f: Film, file: string) {
  const dir = clipDir(f.id), work = path.join(dir, "music");
  const cues = (f.cues || []).filter((c) => c.status === "done" && existsSync(path.join(dir, `cue-${c.scene}.mp3`)));
  if (!cues.length) return false;
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  // Masa mula setiap babak dalam filem = jumlah tempoh klip sebelumnya (sama seperti cantuman)
  const span = new Map<number, [number, number]>();
  let t = 0;
  for (const s of f.scenes.filter((x) => x.status === "done" && existsSync(path.join(dir, `${x.i}.mp4`)))) {
    const d = (await probe(path.join(dir, `${s.i}.mp4`))).duration || secOf(f, s);
    const k = s.from ?? s.i, p = span.get(k);
    span.set(k, [p ? p[0] : t, t + d]); t += d;
  }
  const total = t;
  const inputs = ["-i", file], cl: string[] = [];
  cues.forEach((c, q) => {
    const [a, b] = c.scene === -1 ? [0, total] : span.get(c.scene) || [0, 0];
    if (b <= a) return;
    const at = Math.max(0, a - 0.8), len = Math.min(c.sec, b - a + 1.6);
    inputs.push("-i", path.join(dir, `cue-${c.scene}.mp3`));
    const n = inputs.filter((x) => x === "-i").length - 1;
    cl.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${len.toFixed(2)},afade=t=in:d=1.2,afade=t=out:st=${Math.max(0, len - 1.8).toFixed(2)}:d=1.8,adelay=${Math.round(at * 1000)}:all=1,apad=whole_dur=${total.toFixed(2)}[c${cl.length}]`);
  });
  if (!cl.length) return false;
  const graph = `${cl.join(";")};${cl.map((_, q) => `[c${q}]`).join("")}amix=inputs=${cl.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(2)},volume=0.32[bed];` +
    `[0:a]aresample=44100,aformat=channel_layouts=stereo,asplit=2[film][key];[bed][key]sidechaincompress=threshold=0.05:ratio=6:attack=20:release=450[duck];` +
    `[film][duck]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${Math.max(0, total - 2).toFixed(2)}:d=2,alimiter=limit=0.95[out]`;
  const g = path.join(work, "graph.txt");
  await writeFile(g, graph);
  const tmp = path.join(work, "out.mp4");
  await run("ffmpeg", ["-y", ...inputs, "-filter_complex_script", g, "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp], { timeout: 300000 });
  await rename(tmp, file);
  await rm(work, { recursive: true, force: true });
  return true;
}

// Muzik latar ikut babak: satu cue bagi setiap babak, panjang = jumlah shot babak itu (+4 s untuk crossfade)
function sceneCues(f: Film, scenes: Scene[]): NonNullable<Film["cues"]> {
  const d = f.dyn!, n = d.texts.length;
  return d.texts.map((text, k) => {
    const sec = scenes.filter((x) => x.from === k && !x.cut).reduce((t, x) => t + secOf(f, x), 0);
    return { scene: k, status: "pending" as const, tries: 0, sec: Math.min(120, Math.ceil(sec + 4)), prompt: sceneMusicPrompt({ scene: k, n, text, context: d.context, music: d.dirs[k]?.music, sec: Math.round(sec) }) };
  }).filter((c) => c.sec > 4);
}

// SWD Music: gubahan berjalan di latar belakang dalam proses ini (API segerak), keputusan dibaca pada tick seterusnya
const elJobs: Map<string, { done?: boolean; error?: string }> = g.__rgElJobs || (g.__rgElJobs = new Map());
const elTag = (f: Film, c: { scene: number; tries: number }) => `${f.id}:${c.scene}:${c.tries}`;
const elPrompt = (p: string) => p.replace(/\[\d+s:\d+s\]\s*/g, "");
function startEl(f: Film, c: NonNullable<Film["cues"]>[number], key: string) {
  c.tries++; c.via = "el"; c.status = "submitted"; c.since = Date.now(); c.error = undefined; c.stem = undefined;
  const tag = elTag(f, c), file = path.join(clipDir(f.id), `cue-${c.scene}.mp3`);
  elJobs.set(tag, {});
  (async () => {
    try {
      const buf = await composeMusic(key, elPrompt(c.prompt), c.sec);
      await mkdir(clipDir(f.id), { recursive: true });
      await writeFile(file + ".tmp", buf); await rename(file + ".tmp", file);
      elJobs.set(tag, { done: true });
    } catch (e: any) { elJobs.set(tag, { error: String(e.message || e) }); }
  })();
}

async function cuesTick(f: Film) {
  // Long Film & template drama (suara model video): muzik HANYA daripada SWD Music — tiada audio SWD Voice
  const key = f.sound === "video" ? null : nereoKey(), el = elKey();
  // 1) SWD Music (keutamaan): instrumental sahaja, tiada pemisahan trek diperlukan
  for (const c of f.cues || []) {
    if (c.via !== "el" || c.status !== "submitted") continue;
    const j = elJobs.get(elTag(f, c));
    if (j?.done) { c.status = "done"; c.error = undefined; elJobs.delete(elTag(f, c)); }
    else if (j?.error) {
      c.error = j.error; elJobs.delete(elTag(f, c));
      if (c.tries < 2 && !/rejected|permission|credits/i.test(j.error)) c.status = "pending";
      else if (key) { c.via = "seed"; c.tries = 0; c.status = "pending"; } // sandaran: SWD Voice
      else c.status = "failed";
    } else if (!j && Date.now() - (c.since || 0) > 60000) c.status = "pending"; // pelayan dimulakan semula
    else if (Date.now() - (c.since || 0) > 8 * 60000) { c.status = c.tries >= 2 ? "failed" : "pending"; c.error = "SWD Music took too long"; }
  }
  if (el) {
    let running = (f.cues || []).filter((c) => c.via === "el" && c.status === "submitted").length;
    for (const c of (f.cues || []).filter((x) => x.status === "pending" && x.via !== "seed")) {
      if (running >= 3) break;
      startEl(f, c, el); running++;
    }
  }
  // 2) SWD Voice (bila tiada kunci SWD Music, atau sebagai sandaran)
  for (const c of f.cues || []) {
    if (c.status === "done" || c.status === "failed" || c.via === "el") continue;
    if (!key) { if (!el) { c.status = "failed"; c.error = NO_NEREO; } continue; }
    try {
      if (c.status === "submitted" && c.stem === "submitted") {
        // Langkah 2: pisah trek — simpan trek MUZIK LATAR sahaja (trek vokal dibuang)
        const st = await audioStatus(key, c.stemUrl!);
        if (st.state === "completed") {
          const urls = st.urls?.length ? st.urls : [st.url!];
          const pick = urls.length > 1 ? urls[1] : urls[0];
          await writeFile(path.join(clipDir(f.id), `cue-${c.scene}.mp3`), await downloadAudio(key, pick));
          c.stem = "done"; c.status = "done"; c.error = undefined;
        } else if (st.state === "failed") { c.stem = "skipped"; c.status = "done"; c.error = `stem separation failed: ${st.error}`; }
      } else if (c.status === "submitted") {
        const st = await audioStatus(key, c.statusUrl!);
        if (st.state === "completed") {
          await mkdir(clipDir(f.id), { recursive: true });
          const raw = path.join(clipDir(f.id), `cue-${c.scene}.mp3`);
          await writeFile(raw, await downloadAudio(key, st.url!));
          try {
            const pub = await publishAudio(raw, f.origin || "https://director.rgvidpro.com", 360);
            c.stemUrl = (await submitStems(key, pub)).statusUrl; c.stem = "submitted";
          } catch (e: any) { c.stem = "skipped"; c.status = "done"; c.error = `stem separation unavailable: ${e.message}`; }
        } else if (st.state === "failed") { c.error = st.error; c.status = c.tries >= 2 ? "failed" : "pending"; }
      }
    } catch (e: any) { c.error = e.message; }
  }
  let active = (f.cues || []).filter((c) => c.status === "submitted" && c.via !== "el").length;
  for (const c of (f.cues || []).filter((x) => x.status === "pending" && (!el || x.via === "seed"))) {
    if (active >= 3 || !key) break;
    try {
      c.tries++;
      const { statusUrl } = await submitAudio(key, { prompt: c.prompt, duration: c.sec, reference_audio_urls: [] });
      c.statusUrl = statusUrl; c.status = "submitted"; c.error = undefined; active++;
    } catch (e: any) { c.error = e.message; if (c.tries >= 2 || /Insufficient|rejected/i.test(e.message)) c.status = "failed"; }
  }
}

// Selaraskan suara SWD Voice dengan bibir klip (sama seperti cantuman biasa); pulangkan fail audio sejajar 0:00
async function alignVoice(video: string, aud: string, work: string, k: number, dur: number): Promise<{ file: string; warped: boolean }> {
  const plan = await syncPlan(video, aud);
  if (!plan || plan.score < 0.3) return { file: aud, warped: false };
  const D = (dur + 0.2).toFixed(2), N = plan.pieces.length;
  const chains = plan.pieces.map((q, n) => `[x${n}]atrim=start=${q.s.toFixed(2)}:end=${q.e.toFixed(2)},asetpts=PTS-STARTPTS${Math.abs(q.tempo - 1) > 0.03 ? `,atempo=${q.tempo}` : ""},adelay=${Math.round(q.at * 1000)}:all=1,apad=whole_dur=${D}[p${n}]`);
  const fc = `[0:a]aresample=44100,asplit=${N}${plan.pieces.map((_, n) => `[x${n}]`).join("")};${chains.join(";")};${plan.pieces.map((_, n) => `[p${n}]`).join("")}amix=inputs=${N}:normalize=0:duration=longest[aout]`;
  const wav = path.join(work, `${k}.sync.wav`);
  try { await run("ffmpeg", ["-y", "-i", aud, "-filter_complex", fc, "-map", "[aout]", "-t", D, wav], { timeout: 60000 }); return { file: wav, warped: true }; }
  catch { return { file: aud, warped: false }; }
}

// Tempoh fail audio/video (probe() hanya untuk video)
const mediaDur = async (file: string) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { timeout: 30000 }).catch(() => ({ stdout: "0" }))).stdout) || 0;

// Rough cut → analisis → trim → audio master (dialog + bunyi klip dengan L/J-cut & crossfade, muzik latar di-"duck") → penutup
async function editFilm(f: Film, out: string): Promise<{ drift: Set<number>; edit: NonNullable<Film["edit"]> }> {
  const dir = clipDir(f.id), work = path.join(dir, "edit");
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  const shots = f.scenes.filter((s) => s.status === "done" && !s.cut && existsSync(path.join(dir, `${s.i}.mp4`)));
  if (!shots.length) throw new Error("No scenes to stitch");
  const drift = new Set<number>();
  const first = await probe(path.join(dir, `${shots[0].i}.mp4`));
  const W = first.width - (first.width % 2), H = first.height - (first.height % 2);

  // 1) Sumber audio setiap shot + bila dialog tamat
  type Src = { s: Scene; video: string; dur: number; aud?: string; clipAudio: boolean; vol: number; speechEnd?: number; flags: string[] };
  const srcs: Src[] = [];
  for (let k = 0; k < shots.length; k++) {
    const s = shots[k], video = path.join(dir, `${s.i}.mp4`), mp3 = path.join(dir, `${s.i}.mp3`);
    const p = await probe(video);
    const src: Src = { s, video, dur: p.duration || secOf(f, s), clipAudio: !!p.audio, vol: 1, flags: [] };
    const dialog = s.kind === "line" || s.kind === "cont";
    if (s.mute) { src.clipAudio = false; }
    else if (f.sound === "nereo" && existsSync(mp3) && dialog) {
      let use: string | undefined = mp3;
      if (s.lipUsed && p.audio) {
        const [pc, ps] = await Promise.all([voicePitch(video), voicePitch(mp3)]);
        if (pc != null && ps != null && pc / ps > 0.75 && pc / ps < 1.33) use = undefined; else drift.add(s.i);
      }
      if (use && p.audio) { const a = await alignVoice(video, use, work, k, src.dur); use = a.file; if (!a.warped) drift.add(s.i); }
      if (use) { src.aud = use; src.clipAudio = false; }
    } else if (!dialog && p.audio) {
      // Shot tanpa dialog: audio klip model selalunya ada gumaman/bisikan orang — buang; muzik latar + room tone bersih mengisinya
      src.clipAudio = false;
      if ((await voicePitch(video)) != null) src.flags.push("background murmuring removed");
    }
    if (dialog && existsSync(mp3)) {
      // Akhir dialog diukur pada rakaman SWD Voice yang bersih (audio klip ada bunyi latar); +0.6 s jika klip guna suara janaan semula model
      const sp = await speechSpan(src.aud && src.aud !== mp3 ? src.aud : mp3);
      if (sp) src.speechEnd = sp.end + (src.aud ? 0 : 0.6);
    } else if (dialog) {
      const a = src.aud || (src.clipAudio ? path.join(work, `${k}.clip.wav`) : undefined);
      if (a && !src.aud) await run("ffmpeg", ["-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", a], { timeout: 60000 }).catch(() => {});
      const sp = a && existsSync(a) ? await speechSpan(a) : null;
      if (sp) src.speechEnd = sp.end;
    }
    srcs.push(src);
  }

  // 2) Analisis rough cut & keputusan suntingan
  const facts: ClipFacts[] = [];
  for (const x of srcs) facts.push(await analyzeClip(x.video));
  const dec = decideEdits(srcs.map((x, k) => ({
    i: x.s.i, kind: x.s.kind || "action", scene: x.s.from ?? 0, facts: facts[k], speechEnd: x.speechEnd,
    contNext: srcs[k + 1]?.s.kind === "cont", isCont: x.s.kind === "cont",
    onlyInScene: srcs.filter((y) => y.s.from === x.s.from).length === 1,
  })));
  dec.decisions.forEach((d, k) => { d.flags.push(...srcs[k].flags); if (drift.has(d.i)) { d.flags.push("lips may not match the voice"); d.suggest = d.suggest || "regenerate this shot, or mute its dialogue"; } });

  // 3) Render bahagian video (dipotong) + bahagian audio dengan ruang L/J-cut
  const keep = dec.decisions.map((d, k) => ({ d, x: srcs[k] })).filter((y) => !y.d.drop);
  const vparts: string[] = [], aparts: { file: string; at: number }[] = [];
  const span = new Map<number, [number, number]>();
  let t = 0;
  for (let k = 0; k < keep.length; k++) {
    const { d, x } = keep[k], len = Math.max(0.5, d.out - d.in), lastPart = k === keep.length - 1;
    const v = `${x.s.flip ? "hflip," : ""}scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=24,format=yuv420p${k === 0 ? ",fade=t=in:st=0:d=0.5" : ""}${lastPart ? `,fade=t=out:st=${Math.max(0, len - 1.2).toFixed(2)}:d=1.2` : ""}`;
    const vo = path.join(work, `${k}.v.mp4`);
    await run("ffmpeg", ["-y", "-ss", d.in.toFixed(2), "-i", x.video, "-t", len.toFixed(2), "-vf", v, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", vo], { timeout: 240000 });
    vparts.push(vo);
    const realLen = (await probe(vo)).duration || len;
    const srcFile = x.aud || (x.clipAudio ? x.video : undefined);
    if (srcFile) {
      // L-cut / J-cut: guna audio yang dipotong di sekeliling shot (maks 0.4 s) dengan fade, supaya bunyi bertindih lancar
      const srcDur = x.aud ? ((await mediaDur(x.aud)) || x.dur) : x.dur;
      const dialog = x.s.kind === "line" || x.s.kind === "cont";
      const pre = dialog ? 0 : Math.min(d.in, 0.4), post = Math.max(0, Math.min(srcDur - d.out, 0.4));
      const alen = realLen + pre + post, fin = Math.max(0.05, pre), fout = Math.max(0.08, post);
      const ao = path.join(work, `${k}.a.wav`);
      // Suara dialog daripada audio klip model: buang hingar & bisikan latar di antara perkataan (denoise + gate ikut paras suara klip)
      let clean = "";
      if (dialog && !x.aud) {
        const max = await run("ffmpeg", ["-hide_banner", "-i", srcFile, "-vn", "-af", "volumedetect", "-f", "null", "-"], { timeout: 60000 })
          .then((r) => Number(/max_volume: (-?[\d.]+)/.exec(r.stderr)?.[1])).catch(() => NaN);
        const thr = Math.pow(10, ((Number.isFinite(max) ? max : -6) - 24) / 20);
        clean = `highpass=f=80,afftdn=nr=14:nf=-40,agate=threshold=${thr.toFixed(4)}:ratio=8:attack=8:release=220:range=0.04,`;
      }
      await run("ffmpeg", ["-y", "-ss", Math.max(0, d.in - pre).toFixed(2), "-i", srcFile, "-t", alen.toFixed(2), "-vn", "-ac", "2", "-ar", "44100",
        "-af", `${clean}volume=${x.vol},afade=t=in:d=${fin.toFixed(2)},afade=t=out:st=${Math.max(0, alen - fout).toFixed(2)}:d=${fout.toFixed(2)}`, ao], { timeout: 60000 }).catch(() => {});
      if (existsSync(ao)) aparts.push({ file: ao, at: Math.max(0, t - pre) });
    }
    const sc = x.s.from ?? 0, sp0 = span.get(sc);
    span.set(sc, [sp0 ? sp0[0] : t, t + realLen]);
    t += realLen;
  }
  const total = t;

  // 4) Video: cantum tanpa encode semula
  const list = path.join(work, "list.txt");
  await writeFile(list, vparts.map((p) => `file '${p}'`).join("\n"));
  const vid = path.join(work, "video.mp4");
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", vid], { timeout: 240000 });

  // 5) Audio master: semua bahagian diletak pada garis masa (bertindih untuk L/J-cut), muzik latar di-"duck" di bawah dialog
  const inputs: string[] = [], chains: string[] = [];
  aparts.forEach((a, n) => { inputs.push("-i", a.file); chains.push(`[${n}:a]adelay=${Math.round(a.at * 1000)}:all=1,apad=whole_dur=${total.toFixed(2)}[a${n}]`); });
  const N = aparts.length;
  const score = path.join(dir, "score.mp3");
  // Muzik ikut babak: setiap cue diletak di awal babaknya dalam garis masa akhir, bertindih ~0.8 s dengan babak sebelumnya (crossfade)
  const cues = (f.cues || []).filter((c) => c.status === "done" && span.has(c.scene) && existsSync(path.join(dir, `cue-${c.scene}.mp3`)));
  const hasCues = cues.length > 0, hasScore = !hasCues && f.score?.status === "done" && existsSync(score);
  let graph = chains.join(";") + ";";
  graph += N ? `${aparts.map((_, n) => `[a${n}]`).join("")}amix=inputs=${N}:normalize=0:duration=longest,atrim=0:${total.toFixed(2)}[dlg]` : `anullsrc=r=44100:cl=stereo,atrim=0:${total.toFixed(2)}[dlg]`;
  if (hasCues) {
    const cl: string[] = [];
    cues.forEach((c, q) => {
      const [a, b] = span.get(c.scene)!, at = Math.max(0, a - 0.8), len = Math.min(c.sec, b - a + 1.6);
      inputs.push("-i", path.join(dir, `cue-${c.scene}.mp3`));
      cl.push(`[${N + q}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${len.toFixed(2)},afade=t=in:d=1.2,afade=t=out:st=${Math.max(0, len - 1.8).toFixed(2)}:d=1.8,adelay=${Math.round(at * 1000)}:all=1,apad=whole_dur=${total.toFixed(2)}[c${q}]`);
    });
    graph += `;${cl.join(";")};${cues.map((_, q) => `[c${q}]`).join("")}amix=inputs=${cues.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(2)},volume=0.78[bed]`;
    graph += `;[dlg]asplit=2[dmix][key];[bed][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[duck];[dmix][duck]amix=inputs=2:normalize=0:duration=first[mix]`;
  } else if (hasScore) {
    inputs.push("-stream_loop", "-1", "-i", score);
    graph += `;[dlg]asplit=2[dmix][key];[${N}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${total.toFixed(2)},volume=0.78[bed];[bed][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=400[duck];[dmix][duck]amix=inputs=2:normalize=0:duration=first[mix]`;
  } else graph += `;[dlg]anull[mix]`;
  graph += `;[mix]afade=t=out:st=${Math.max(0, total - 2).toFixed(2)}:d=2,alimiter=limit=0.95[out]`;
  const gfile = path.join(work, "graph.txt");
  await writeFile(gfile, graph);
  const master = path.join(work, "master.wav");
  await run("ffmpeg", ["-y", ...inputs, "-filter_complex_script", gfile, "-map", "[out]", "-ac", "2", "-ar", "44100", "-t", total.toFixed(2), master], { timeout: 300000 });

  // 6) Gabung & siap
  await run("ffmpeg", ["-y", "-i", vid, "-i", master, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out + ".part.mp4"], { timeout: 240000 });
  await rename(out + ".part.mp4", out);
  await rm(work, { recursive: true, force: true });
  const mm = (x: number) => { const r = Math.round(x); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
  const notes = [...dec.notes, hasCues ? `Background music composed for each scene (${cues.length}/${span.size}), crossfaded between scenes and ducked under the dialogue.` : hasScore ? "Background music + room tone mixed under the dialogue with automatic ducking." : f.cues || f.score ? "Background music could not be generated." : "", `Final length ${mm(total)}.`].filter(Boolean);
  return { drift, edit: { decisions: dec.decisions, notes, length: Math.round(total) } };
}

// Seragamkan semua klip (saiz, fps, audio) kemudian cantum tanpa encode semula
// ===== Penyelarasan masa: bandingkan audio asal klip (yang bibirnya dijana ikut audio itu) dengan audio SWD Voice =====
const execBuf = (args: string[]) => new Promise<Buffer>((res, rej) =>
  execFile("ffmpeg", args, { encoding: "buffer", maxBuffer: 64 * 1024 * 1024, timeout: 60000 }, (e, out) => (e ? rej(e) : res(out as Buffer))));
// Tenaga log setiap 10 ms (8 kHz mono)
async function logEnergy(file: string): Promise<number[]> {
  const raw = await execBuf(["-v", "error", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]);
  const n = Math.floor(raw.length / 2), hop = 80, env: number[] = [];
  for (let i = 0; i + hop <= n; i += hop) {
    let e = 0;
    for (let k = i; k < i + hop; k++) { const v = raw.readInt16LE(k * 2) / 32768; e += v * v; }
    env.push(Math.log10(e / hop + 1e-9));
  }
  return env;
}
const pct = (x: number[], q: number) => [...x].sort((a, b) => a - b)[Math.min(x.length - 1, Math.floor(x.length * q))] ?? 0;
function znorm(x: number[]) {
  const lo = pct(x, 0.1), hi = pct(x, 0.98);
  return x.map((v) => Math.max(0, Math.min(1, (v - lo) / Math.max(0.3, hi - lo))));
}
// Potong audio Seed kepada frasa (bahagian bercakap), dipisahkan oleh senyap >= 0.15 s
function phrases(env: number[]): [number, number][] {
  const lo = pct(env, 0.1), hi = pct(env, 0.98), th = lo + (hi - lo) * 0.35;
  const segs: [number, number][] = [];
  let s = -1;
  env.forEach((v, i) => { if (v > th && s < 0) s = i; if (v <= th && s >= 0) { segs.push([s, i]); s = -1; } });
  if (s >= 0) segs.push([s, env.length]);
  const m: [number, number][] = [];
  for (const g of segs) { const l = m[m.length - 1]; if (l && g[0] - l[1] < 15) l[1] = g[1]; else m.push([...g] as [number, number]); }
  return m.filter(([a, b]) => b - a >= 8);
}
// DTW antara audio Seed (b) dan audio asal klip (a): pulangkan peta indeks b -> a
function dtwMap(b: number[], a: number[], band = 300): { lo: number[]; hi: number[] } {
  const n = b.length, m = a.length, INF = 1e18;
  const D = new Float64Array((n + 1) * (m + 1)).fill(INF), W = m + 1;
  D[0] = 0;
  for (let i = 1; i <= n; i++) {
    const jc = Math.round((i * m) / n), j0 = Math.max(1, jc - band), j1 = Math.min(m, jc + band);
    for (let j = j0; j <= j1; j++) {
      const c = (b[i - 1] - a[j - 1]) ** 2;
      D[i * W + j] = c + Math.min(D[(i - 1) * W + j - 1], D[(i - 1) * W + j] + 0.02, D[i * W + j - 1] + 0.02);
    }
  }
  // untuk setiap b: j terkecil & terbesar pada laluan
  const lo = new Array(n).fill(m - 1), hi = new Array(n).fill(0);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    lo[i - 1] = Math.min(lo[i - 1], j - 1); hi[i - 1] = Math.max(hi[i - 1], j - 1);
    const d = D[(i - 1) * W + j - 1], u = D[(i - 1) * W + j], l = D[i * W + j - 1];
    if (d <= u && d <= l) { i--; j--; } else if (u <= l) i--; else j--;
  }
  return { lo, hi };
}
// Anggaran pic suara (Hz, median) — untuk semak sama ada audio klip mengandungi suara watak yang sama
export async function voicePitch(file: string): Promise<number | null> {
  try {
    const raw = await execBuf(["-v", "error", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"]);
    const n = Math.floor(raw.length / 2), fr = 640, lo = 40, hi = 228, ps: number[] = [];
    const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = raw.readInt16LE(i * 2);
    for (let i = 0; i + fr < n; i += 640) {
      let m = 0, e = 0; for (let k = 0; k < fr; k++) m += x[i + k]; m /= fr;
      for (let k = 0; k < fr; k++) e += (x[i + k] - m) ** 2;
      if (Math.sqrt(e / fr) < 1500) continue;
      let best = 0, bk = 0;
      for (let lag = lo; lag < hi; lag++) { let c = 0; for (let k = 0; k + lag < fr; k++) c += (x[i + k] - m) * (x[i + k + lag] - m); if (c > best) { best = c; bk = lag; } }
      if (bk && best > 0.4 * e) ps.push(16000 / bk);
    }
    if (ps.length < 10) return null;
    ps.sort((a, b) => a - b); return ps[Math.floor(ps.length / 2)];
  } catch { return null; }
}

export interface SyncPiece { s: number; e: number; at: number; tempo: number }
// Rancang di mana setiap frasa Seed patut diletakkan supaya ikut gerak bibir klip
export async function syncPlan(video: string, audio: string): Promise<{ pieces: SyncPiece[]; score: number } | null> {
  try {
    const [ra, rb] = await Promise.all([logEnergy(video), logEnergy(audio)]);
    if (ra.length < 20 || rb.length < 20) return null;
    const a = znorm(ra), b = znorm(rb);
    const { lo, hi } = dtwMap(b, a);
    // kualiti padanan: korelasi selepas diselaraskan
    const wa = b.map((_, i) => a[lo[i]]);
    const mean = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length;
    const ma = mean(wa), mb = mean(b);
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < b.length; i++) { const x = wa[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    const score = sab / Math.sqrt(saa * sbb || 1);
    const pieces: SyncPiece[] = [];
    let cursor = 0;
    const PAD = 5;
    for (const [s0, e0] of phrases(rb)) {
      // mula & tamat frasa dipetakan ke klip, kemudian diberi sedikit ruang
      const ts = hi[s0], te = lo[Math.min(e0, b.length) - 1] + 1;
      const tempo = Math.max(0.75, Math.min(1.33, (e0 - s0) / Math.max(1, te - ts)));
      const s = Math.max(0, s0 - PAD), e = Math.min(rb.length, e0 + PAD);
      let at = Math.max(cursor, ts - Math.round(PAD / tempo));
      at = Math.min(at, Math.max(0, a.length - Math.round((e - s) / tempo)));
      pieces.push({ s: s / 100, e: e / 100, at: at / 100, tempo: +tempo.toFixed(3) });
      cursor = at + Math.round((e - s) / tempo);
    }
    return pieces.length ? { pieces, score } : null;
  } catch { return null; }
}

// Music Video: anjakan masa antara audio klip lip-sync (yang model nyanyikan semula) dan potongan lagu rujukan.
// d > 0 = klip lewat (nyanyian dalam klip bermula selepas rujukan) → buang d saat dari awal klip; d < 0 = klip awal → tangguh.
export async function refOffset(video: string, ref: string): Promise<{ d: number; corr: number } | null> {
  try {
    const [ra, rb] = await Promise.all([logEnergy(video), logEnergy(ref)]);
    if (ra.length < 100 || rb.length < 100) return null;
    const on = (x: number[]) => { const z = znorm(x); return z.map((v, i) => (i ? Math.max(0, v - z[i - 1]) : 0) + 0.5 * v); };
    const a = on(ra), b = on(rb);
    const M = 150; // ±1.5 s
    let best = { d: 0, corr: -1 };
    for (let L = -M; L <= M; L++) {
      let sab = 0, saa = 0, sbb = 0, ma = 0, mb = 0, n = 0;
      for (let i = Math.max(0, -L); i < b.length && i + L < a.length; i++) { ma += a[i + L]; mb += b[i]; n++; }
      if (n < 100) continue;
      ma /= n; mb /= n;
      for (let i = Math.max(0, -L); i < b.length && i + L < a.length; i++) { const x = a[i + L] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
      const c = sab / Math.sqrt(saa * sbb || 1);
      if (c > best.corr) best = { d: L / 100, corr: c };
    }
    return best;
  } catch { return null; }
}

async function stitch(clips: { i?: number; video: string; audio?: string; mute?: boolean; keep?: boolean; trim?: number; slot?: number; ref?: string; freeze?: boolean }[], out: string, work: string, offsets?: Map<number, { d: number; corr: number }>): Promise<Set<number>> {
  const drift = new Set<number>();
  if (!clips.length) throw new Error("No scenes to stitch");
  await mkdir(work, { recursive: true });
  const first = await probe(clips[0].video);
  const W = first.width - (first.width % 2), H = first.height - (first.height % 2);
  const parts: string[] = [];
  for (let k = 0; k < clips.length; k++) {
    const c = clips[k];
    const p = await probe(c.video);
    const o = path.join(work, `${k}.mp4`);
    const v = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=24,format=yuv420p`;
    // Bunyi SWD Voice menggantikan audio klip; dipanjangkan dengan senyap jika lebih pendek, dipotong ikut panjang video
    // Dialog dimatikan (bibir tak sepadan): klip tanpa bunyi
    // Selaraskan audio Seed dengan bibir: guna audio asal klip sebagai rujukan masa
    // Selaraskan audio Seed dengan bibir: setiap frasa diletak (dan dilaras tempo) ikut audio asal klip
    // Klip lip-sync yang ada audio sendiri: guna audio klip (sudah sepadan dengan bibir)
    // Music Video: setiap shot menduduki slot tepat dalam lagu (tiada hanyutan terkumpul); bibir diselaraskan dengan lagu
    if (c.slot) {
      let d = 0;
      if (!c.freeze && c.ref && p.audio && existsSync(c.ref)) {
        const r = await refOffset(c.video, c.ref);
        if (r && r.corr >= 0.3 && Math.abs(r.d) <= 1.5) d = r.d;
        if (r && c.i != null) offsets?.set(c.i, { d: Math.round(d * 100) / 100, corr: Math.round(r.corr * 100) / 100 });
        console.log(`[song-sync] ${c.video} offset=${r?.d} corr=${r?.corr?.toFixed(2)} applied=${d}`);
      }
      const pre = c.freeze ? ["-sseof", "-0.15"] : d > 0.04 ? ["-ss", d.toFixed(3)] : [];
      const vf = `${!c.freeze && d < -0.04 ? `tpad=start_duration=${(-d).toFixed(3)}:start_mode=clone,` : ""}${v},tpad=stop_mode=clone:stop_duration=${(c.slot + 2).toFixed(2)}`;
      await run("ffmpeg", ["-y", ...pre, "-i", c.video, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-vf", vf, "-map", "0:v", "-map", "1:a",
        "-t", c.slot.toFixed(3), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "128k", o], { timeout: 240000 });
      parts.push(o);
      continue;
    }
    let aud = c.audio;
    if (c.keep && p.audio && c.audio && !c.mute) {
      const [pc, ps] = await Promise.all([voicePitch(c.video), voicePitch(c.audio)]);
      const same = pc != null && ps != null && pc / ps > 0.75 && pc / ps < 1.33;
      console.log(`[sync] ${c.video} lip clip pitch=${pc?.toFixed(0)} voice pitch=${ps?.toFixed(0)} ${same ? "keep clip audio" : "use SWD Voice"}`);
      if (same) aud = undefined; else if (c.i != null) drift.add(c.i);
    }
    if (aud && p.audio && !c.mute) {
      const plan = await syncPlan(c.video, aud);
      let warped = false;
      if (plan && plan.score >= 0.3) {
        const D = ((p.duration || 5) + 0.2).toFixed(2), N = plan.pieces.length;
        const chains = plan.pieces.map((q, n) => `[x${n}]atrim=start=${q.s.toFixed(2)}:end=${q.e.toFixed(2)},asetpts=PTS-STARTPTS${Math.abs(q.tempo - 1) > 0.03 ? `,atempo=${q.tempo}` : ""},adelay=${Math.round(q.at * 1000)}:all=1,apad=whole_dur=${D}[p${n}]`);
        const fc = `[0:a]aresample=44100,asplit=${N}${plan.pieces.map((_, n) => `[x${n}]`).join("")};${chains.join(";")};${plan.pieces.map((_, n) => `[p${n}]`).join("")}amix=inputs=${N}:normalize=0:duration=longest[aout]`;
        const wav = path.join(work, `${k}.sync.wav`);
        try {
          await run("ffmpeg", ["-y", "-i", aud, "-filter_complex", fc, "-map", "[aout]", "-t", D, wav], { timeout: 60000 });
          aud = wav; warped = true;
        } catch (e: any) { console.log(`[sync] warp failed: ${e.message?.slice(0, 200)}`); }
      }
      console.log(`[sync] ${c.video} score=${plan?.score.toFixed(2)} ${warped ? "warped" : "kept"} ${JSON.stringify(plan?.pieces || [])}`);
      if (!warped && c.i != null) drift.add(c.i);
    }
    const args = c.mute
      ? ["-y", "-i", c.video, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-vf", v, "-map", "0:v", "-map", "1:a", "-t", String(p.duration || 5)]
      : aud
      ? ["-y", "-i", c.video, "-i", aud, "-vf", v, "-map", "0:v", "-map", "1:a", "-af", "aresample=44100,apad", "-ac", "2", "-t", String(p.duration || 30)]
      : p.audio
      ? ["-y", "-i", c.video, "-vf", v, "-af", "aresample=44100", "-ac", "2"]
      : ["-y", "-i", c.video, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-vf", v, "-map", "0:v", "-map", "1:a", "-shortest"];
    // Potong tepat pada bar lagu (Music Video) — pilihan -t terakhir digunakan oleh ffmpeg
    const trim = c.trim && p.duration && c.trim < p.duration - 0.02 ? ["-t", c.trim.toFixed(3)] : [];
    await run("ffmpeg", [...args, ...trim, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "128k", o], { timeout: 240000 });
    parts.push(o);
  }
  const list = path.join(work, "list.txt");
  await writeFile(list, parts.map((p) => `file '${p}'`).join("\n"));
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out + ".part.mp4"], { timeout: 240000 });
  await rename(out + ".part.mp4", out);
  await rm(work, { recursive: true, force: true });
  return drift;
}

// Kredit sebenar filem = jumlah charged_credits Swdbot bagi setiap babak yang siap.
// Babak yang belum "settled" disemak semula (maks 4 setiap panggilan, tidak lebih kerap daripada 20 saat).
const lastBill: Map<number, number> = g.__rgFilmBill || (g.__rgFilmBill = new Map());
export async function filmCredits(id: number): Promise<number | null> {
  const f = await loadFilm(id);
  if (!f) return null;
  // Babak Seedance 2.5 Draft dibayar daripada baki SWD Fix (bukan Swdbot) → tidak dikira dalam kredit Swdbot
  const done = f.scenes.filter((s) => s.status === "done" && s.job && s.via !== "cin");
  if (!done.length && f.scenes.some((s) => s.status === "done" && s.via === "cin")) { const t = houseTotal(f); await updateJob(id, { credits: t }); return t; }
  const open = done.filter((s) => s.charged == null);
  if (open.length && Date.now() - (lastBill.get(id) || 0) > 20000) {
    lastBill.set(id, Date.now());
    let changed = false;
    for (const s of open.slice(0, 4)) {
      try { const st = await jobStatus(s.job!); if (st.settled && st.charged != null) { s.charged = st.charged; changed = true; notify(currentOwner(), st.charged, `Film #${id} · scene ${s.i + 1}`, `scene:${s.job}`); } } catch {}
    }
    if (changed) await saveFilm(f);
  }
  if (!done.length || done.some((s) => s.charged == null)) return null;
  const total = Math.round((done.reduce((a, s) => a + (s.charged || 0), 0) + houseTotal(f)) * 100) / 100;
  await updateJob(id, { credits: total });
  return total;
}

// Tukar model untuk babak yang BELUM dihantar (pending/failed) — cth bila server satu model sesak.
// Babak yang sedang dijana atau siap tidak disentuh. Dikunci bersama filmTick supaya fail filem tidak bertindih.
export async function switchFilmModel(id: number, modelId: string): Promise<{ ok: boolean; error?: string; changed?: number[] }> {
  for (let i = 0; i < 40 && busy.has(id); i++) await new Promise((r) => setTimeout(r, 250));
  if (busy.has(id)) return { ok: false, error: "Film is busy, try again in a few seconds" };
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f) return { ok: false, error: "Film not found" };
    const m = (await filmModels()).find((x) => x.id === modelId);
    if (!m) return { ok: false, error: "This model is not available for your API key" };
    if (m.durations.length && !m.durations.includes(f.duration) && Math.max(...m.durations) < f.duration)
      return { ok: false, error: `${m.name} cannot make ${f.duration}-second scenes` };
    const res = f.resolution && m.resolutions.includes(f.resolution) ? f.resolution : m.resolutions.includes("720p") ? "720p" : m.resolutions[0];
    const lip = f.lipsync ? audioRefParam(m) || undefined : undefined;
    const changed = f.scenes.filter((s) => s.status === "pending" || s.status === "failed").map((s) => s.i);
    f.model = m.id; f.resolution = res; if (f.lipsync) f.lipsync = lip;
    for (const s of f.scenes) if (s.status === "failed") { s.status = "pending"; s.tries = 0; s.error = undefined; }
    await saveFilm(f);
    await updateJob(id, { error: `Switched to ${m.name} for scene(s) ${changed.map((i) => i + 1).join(", ") || "—"}` });
    return { ok: true, changed };
  } finally { busy.delete(id); }
}

// Betulkan dialog babak filem yang sedang berjalan (cth dialog yang tertinggal).
// Babak "pending": audio + prompt dibina semula. Babak "done"/"failed": dijana semula (kredit baru).
// Babak "submitted" (sedang dijana) tidak disentuh — dipulangkan dalam `busyScenes` supaya boleh dicuba lagi kemudian.
export async function setFilmDialog(id: number, lines: (string | null)[]): Promise<{ ok: boolean; error?: string; updated?: number[]; regenerate?: number[]; busyScenes?: number[] }> {
  for (let i = 0; i < 40 && busy.has(id); i++) await new Promise((r) => setTimeout(r, 250));
  if (busy.has(id)) return { ok: false, error: "Film is busy, try again in a few seconds" };
  busy.add(id);
  try {
    const f = await loadFilm(id);
    if (!f) return { ok: false, error: "Film not found" };
    if (f.dyn) return { ok: false, error: "This film's shot timing was planned from the recorded dialogue, so lines can't be edited here — use Regenerate scene on the storyboard, or make a new film." };
    if (f.stage !== "scenes") return { ok: false, error: "Film is already being stitched or finished" };
    const updated: number[] = [], regenerate: number[] = [], busyScenes: number[] = [];
    const texts = f.scenes.map((x) => x.text);
    f.scenes.forEach((sc, i) => {
      const want = lines[i];
      if (want == null) return;
      const line = String(want).trim().slice(0, 800);
      if ((sc.line || "") === line) return;
      if (sc.status === "submitted") { busyScenes.push(i); return; }
      sc.line = line || undefined;
      sc.prompt = scenePrompt({ style: f.style || "Cinematic", character: f.character || "", scenes: texts, i, refs: f.imageUrls.length, roles: f.refChars != null ? { chars: f.refChars, places: f.refPlaces || 0, names: f.refNames, placeNames: f.placeNames } : undefined, title: f.title, line: sc.line, lang: f.lang, sec: secOf(f, sc), dir: sc.dir, audio: !!f.audio });
      if (f.sound === "nereo") sc.aud = { status: "pending", tries: 0, prompt: audioPrompt({ sec: secOf(f, sc), text: sc.text, line: sc.line, dir: sc.dir, lang: f.lang, voices: f.voices || [], voiceNotes: f.voiceNotes, i, n: f.scenes.length }) };
      if (sc.status === "done" || sc.status === "failed") { sc.status = "pending"; sc.tries = 0; sc.error = undefined; sc.charged = undefined; regenerate.push(i); }
      updated.push(i);
    });
    await saveFilm(f);
    return { ok: true, updated, regenerate, busyScenes };
  } finally { busy.delete(id); }
}
