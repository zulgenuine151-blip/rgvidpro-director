import { saveFilmKey } from "./filmKeys";
import { userKey, withKey } from "./userkey";
import { swapSongVoice, swapCredits } from "./myVoice";
import { teaserBeat, teaserStyle, TEASER_END_SEC } from "./teaserStyles";
// Template dengan durasi lebih panjang daripada had model: dijana sebagai beberapa shot lalu dicantum,
// menggunakan enjin filem (lib/film.ts) — termasuk SWD Voice, lip-sync dan penyelarasan bibir automatik.
import { createJob, updateJob } from "./db";
import { uploadImage, audioRefParam, type VideoModel } from "./swdbot";
import { publicOrigin, publishAudio } from "./publicAudio";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, writeFile } from "fs/promises";
import { isolateVoice } from "./elevenlabs";
// ElevenLabs Voice Isolator: ≈1,000 aksara seminit audio × USD 0.08 / 1K aksara
const VOCAL_USD_PER_MIN = 0.08;
import path from "path";
import { MEDIA_DIR } from "./media";
const run = promisify(execFile);

// Music Video: setiap shot disambung frame ke frame dengan shot sebelumnya
export const CHAINED = new Set(["music-video"]);
import { saveFilm, filmTick, audioCapable, musicCues, chargeHouse, chargeHouseCredits, NO_MODEL_MUSIC, type Film } from "./film";
import { elKey } from "./elevenlabs";
import { audioPrompt } from "./direction";
import { refRules, refRulesPhased, arrangeRefs, NO_SWD_VOICE, type Roles } from "./refs";
import { planStory, shotPart, storyField } from "./storyPlan";
import { dialogLines, placeLines, shotBeat, splitDialogShots, splitNote, type ShotPlan } from "./shots";
import { analyzeSong, bestWindow, beatShots, sectionDirection, vocalPresence, type BeatShot } from "./songMap";
import type { LyricStyle } from "./captions";

export type SongPart = "start" | "best" | "full";
// myVoice: id suara klon pengguna (Suara Saya) — vokal lagu ditukar kepada suara ini
export interface SongOpt { file: string; dur: number; part?: SongPart; lyrics?: LyricStyle; lyricsText?: string; myVoice?: string }

// Music Video dengan lagu: pilih bahagian lagu, kesan beat & bahagian, rancang shot yang dipotong tepat pada bar.
async function planSong(jobId: number, song: SongOpt, m: VideoModel, plan: ShotPlan) {
  const dir = path.join(MEDIA_DIR, "songs", String(jobId));
  await mkdir(dir, { recursive: true });
  const map = await analyzeSong(song.file).catch((e) => { console.log(`[song] analysis failed: ${e?.message || e}`); return null; });
  const want = song.part === "full" ? 180 : plan.total || plan.shots * plan.sec;
  const len = Math.max(3, Math.min(want, song.dur));
  const win = song.part === "best" && map ? bestWindow(map, len) : { start: 0, end: len };
  const start = win.start, L = Math.min(len, song.dur - start);
  const section = path.join(dir, "section.mp3");
  await run("ffmpeg", ["-y", "-ss", start.toFixed(3), "-t", L.toFixed(3), "-i", song.file, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", section], { timeout: 120000 });
  // Shot: durasi model yang boleh terima rujukan audio (Seedance ≤ 15 s), sekurang-kurangnya 4 s
  let durs = m.durations.filter((d) => d >= 4 && (!/seedance/i.test(m.id) || d <= 15));
  if (!durs.length) durs = [plan.sec];
  const target = Math.min(plan.sec, Math.max(...durs));
  let shots: BeatShot[] = map ? beatShots(map, start, start + L, durs, target) : [];
  if (!shots.length) {
    // Tiada beat yang jelas: potongan sama rata (cara lama)
    const genFor = (x: number) => durs.slice().sort((a, b) => a - b).find((d) => d >= x - 0.05) ?? Math.max(...durs);
    for (let t = 0; L - t > 0.4; t += target) { const cut = Math.min(target, L - t); shots.push({ start: t, cut, gen: genFor(cut), kind: "verse", vocal: true }); }
  }
  return { map, section, start, len: L, shots, dir };
}

const NO_TEXT = "No on-screen text, subtitles, logos or watermarks.";

function shotPrompt(o: { base: string; k: number; n: number; sec: number; total: number; refs: number; roles?: Roles; line: string; shotsMode: boolean; lang: string; beat: string; solo?: string; phased?: boolean }) {
  const speaker = o.line.match(/^\s*([^:"“]{1,30})\s*:/)?.[1]?.trim();
  return [
    o.base,
    `This is shot ${o.k + 1} of ${o.n} (${o.sec} seconds) of one continuous ${o.total}-second video.`,
    o.beat,
    o.solo || "",
    o.sec >= 20 ? `Within these ${o.sec} seconds use 2–3 consecutive camera set-ups with natural cuts so the shot never feels static.` : "",
    o.k > 0 ? "Continue smoothly from the previous shot." : "",
    o.phased
      ? "Keep the same person's identity (face, age, glasses) in every shot; her look, outfit, world and setting follow THIS part of the story only — do not show other parts of the story in this shot."
      : "Keep the same people (face, age, hair, clothing), products, place, lighting, colour grade and style in every shot.",
    o.phased && o.roles && (o.roles.chars || o.roles.places) ? refRulesPhased(o.roles.chars, o.roles.places, o.roles.names, o.roles.placeNames)
    : o.roles && (o.roles.chars || o.roles.places) ? refRules(o.roles.chars, o.roles.places, true, o.roles.names, o.roles.placeNames) : o.refs ? "Match the people, products and places in the reference images exactly." : "",
    o.line
      ? (o.shotsMode || o.solo) && speaker && !/NARRAT/i.test(speaker)
        ? `${speaker} speaks on camera, face clearly visible, lips in sync, in ${o.lang}: ${o.line}. Nobody else talks.`
        : `Spoken audio in ${o.lang}, lips in sync for on-screen characters (a narrator line is an off-screen voice-over): ${o.line}`
      : o.shotsMode ? "No dialogue in this shot: nobody speaks, mouths stay closed." : "",
    NO_TEXT,
  ].filter(Boolean).join(" ");
}

export async function startTemplateFilm(o: {
  owner: string; slug: string; name: string; prompt: string; inputs: Record<string, string>; images: string[]; places?: string[]; charNames?: string[]; placeNames?: string[];
  model: VideoModel; aspect: string; resolution: string; plan: ShotPlan; dialog: string; nereo: boolean; music?: boolean;
  // Jana semula (pentadbir): guna semula gambar rujukan yang sudah dimuat naik
  reuse?: { imageUrls: string[]; chars: number; places: number };
  // Music Video: lagu pengguna (fail mp3 tempatan + panjang dalam saat) + bahagian lagu & gaya lirik
  song?: SongOpt;
  // Teaser Styles: tajuk, tagline, tarikh & kredit untuk kad tajuk
  teaser?: { slug: string; title: string; lines: string[]; release?: string; credit?: string };
}): Promise<{ id: number; error?: string }> {
  const { model: m, plan } = o;
  const lang = "the same language the lines are written in";
  const lines = placeLines(dialogLines(o.dialog), plan.shots);
  // SWD Voice + lip-sync: shot yang ada dua watak bercakap dipecah — satu shot 5–8 s bagi setiap giliran bercakap
  const lipOk = o.nereo && !!audioRefParam(m);
  const subs = lipOk ? splitDialogShots(lines, m.durations) : lines.map((line, src) => ({ src, line, sec: undefined as number | undefined, who: undefined as string | undefined, part: 0, parts: 1 }));
  const total = subs.reduce((t, x) => t + (x.sec || plan.sec), 0);
  const shotsMode = plan.dialog && o.nereo;
  const sound: "video" | "nereo" = o.nereo ? "nereo" : "video";
  const title = `${o.name} (${total}s)`;
  const job = await createJob({
    template: "long-film", model: m.id, aspect: o.aspect, owner: o.owner, prompt: o.prompt,
    inputs: { ...o.inputs, title, tpl: o.slug, scenes: String(subs.length) },
  });
  // Kerja penyediaan (muat naik gambar, analisis lagu, Suara Saya) — untuk Music Video berlagu dijalankan di latar
  const work = async (): Promise<{ id: number; error?: string }> => { try {
    const ar = o.reuse ? { urls: o.reuse.imageUrls, chars: o.reuse.chars, places: o.reuse.places } : arrangeRefs(o.images, o.places || [], Math.max(0, m.maxImages || 0));
    const imageUrls = o.reuse ? o.reuse.imageUrls : await Promise.all(ar.urls.map((img, i) => uploadImage(img, `tpl-${job.id}-ref-${i + 1}.jpg`)));
    const roles: Roles = { chars: ar.chars, places: ar.places, names: o.charNames?.slice(0, ar.chars), placeNames: o.placeNames?.slice(0, ar.places) };
    const n = subs.length, sec = plan.sec, N0 = plan.shots;
    // Cerita berperingkat ("before the final chorus … on the chorus …"): setiap shot hanya dapat bahagiannya
    const story = n >= 3 ? storyField(o.inputs, o.prompt) : null;
    const sp = story ? planStory(story) : null;
    const baseFor = (i: number) => (sp && story ? o.prompt.replace(story, () => shotPart(sp, i, n).text) : o.prompt);
    const chain = CHAINED.has(o.slug);
    const sp2 = o.song ? await planSong(job.id, o.song, m, plan) : null;
    const film: Film = {
      id: job.id, model: m.id, aspect: o.aspect, resolution: o.resolution, duration: sec, imageUrls, refChars: ar.chars, refPlaces: ar.places, stage: "scenes", created: new Date().toISOString(),
      title, story: o.prompt.slice(0, 4000), character: "", style: "Cinematic", lang,
      audio: sound === "video" && audioCapable(m), sound, voices: [], voiceNotes: "",
      lipsync: sound === "nereo" || o.song ? audioRefParam(m) || undefined : undefined, origin: publicOrigin(), mode: shotsMode ? "shots" : undefined,
      song: sp2?.section || o.song?.file,
      lyrics: o.song?.lyrics, lyricsText: o.song?.lyricsText?.slice(0, 6000),
      songInfo: sp2 ? { bpm: sp2.map?.bpm, start: Math.round(sp2.start * 100) / 100, end: Math.round((sp2.start + sp2.len) * 100) / 100,
        sections: sp2.map?.sections.filter((x) => x.end > sp2.start && x.start < sp2.start + sp2.len).map((x) => x.kind).join(" → ") } : undefined,
      // Drama (suara model video): kesan bunyi & suasana baharu oleh SWD Music (ElevenLabs) jika kunci disambung
      elSfx: sound === "video" && !!elKey() && NO_SWD_VOICE.has(o.slug),
      scenes: subs.map((x, i) => {
        const line = x.line || "", s2 = x.sec || sec;
        const solo = x.parts > 1 ? splitNote(x.who || "", x.part, x.parts) : "";
        const beat = o.teaser ? teaserBeat(i, n) : x.part > 0 ? "Continue the same moment, cut to the next speaker." : shotBeat(x.src, N0) || "The whole video in one shot.";
        const text = `${beat}${solo ? ` ${solo}` : ""}${!line && shotsMode ? " No dialogue in this shot: nobody speaks, mouths stay closed." : ""}`;
        return {
          i, text, line: line || undefined, tries: 0, status: "pending" as const, sec: x.sec, ...(chain && i > 0 ? { chain: true } : {}),
          ...(x.parts > 1 ? { from: x.src, part: x.part, parts: x.parts } : {}),
          aud: sound === "nereo" && (!shotsMode || line)
            ? { status: "pending" as const, tries: 0, prompt: audioPrompt({ sec: s2, text: `${o.prompt.slice(0, 600)} — ${text}`, line, lang, voices: [], voiceNotes: "", i, n }) }
            : undefined,
          prompt: shotPrompt({ base: baseFor(i), k: i, n, sec: s2, total, refs: imageUrls.length, roles, line, shotsMode, lang, beat, solo, phased: !!sp }),
        };
      }),
    };
    // Music Video + lagu: shot dirancang ikut beat & bahagian lagu (menggantikan shot sama rata)
    let voiceNote = "";
    if (sp2) {
      const elk = elKey();
      let src = sp2.section;
      // Suara Saya: asingkan lagu (vokal + muzik), tukar vokal kepada suara klon pengguna, campur semula.
      // Lagu baharu menjadi runut bunyi; vokal baharu menjadi @Audio1 (lip-sync) dan sumber lirik.
      if (elk && o.song?.myVoice) {
        await updateJob(job.id, { status: "processing", progress: 1, error: "Preparing your song · separating the vocals and singing them in your voice (1–3 minutes)…" });
        try {
          const r = await swapSongVoice(elk, o.song.myVoice, sp2.section, path.join(sp2.dir, "myvoice"));
          film.song = r.mix; src = r.vocals; film.songVocals = true; film.songVocalFile = r.vocals;
          const c = swapCredits(sp2.len);
          await chargeHouseCredits(film, c, `My Voice · song sung in your voice · film #${job.id}`, `rgvid-myvoice-swap-${job.id}`);
          voiceNote = " · sung in your voice";
        } catch (e: any) {
          console.log(`[myvoice] film ${job.id}: ${e?.message || e}`);
          voiceNote = ` · your voice could not be applied (${String(e?.message || e).slice(0, 120)}), the original singer was kept and nothing was charged for it`;
        }
      }
      // Lip-sync: asingkan VOKAL bahagian lagu yang dipakai sahaja (ElevenLabs Voice Isolator) — @Audio1 setiap shot
      // ialah vokal penyanyi, supaya bibir ikut suara (bukan dram/gitar). Video akhir tetap guna lagu penuh.
      if (elk && !film.songVocalFile) {
        try {
          const voc = path.join(sp2.dir, "vocals.mp3");
          await writeFile(voc, await isolateVoice(elk, await readFile(sp2.section), "song.mp3"));
          src = voc; film.songVocals = true; film.songVocalFile = voc;
          await chargeHouse(film, (sp2.len / 60) * VOCAL_USD_PER_MIN, `Vocal isolation for lip-sync · film #${job.id}`, `rgvid-voc-${job.id}`);
        } catch (e: any) { console.log(`[song] vocal isolation failed, using full mix: ${e?.message || e}`); }
      }
      const shots = sp2.shots;
      const vocal = film.songVocalFile ? await vocalPresence(film.songVocalFile, shots.map((x) => ({ start: x.start, len: x.cut }))).catch(() => shots.map((x) => x.vocal)) : shots.map((x) => x.vocal);
      const N = shots.length, totalL = Math.round(sp2.len);
      film.title = `${o.name} (${totalL}s)`;
      film.duration = Math.max(...shots.map((x) => x.gen));
      const mids = ["Medium shot from a new angle, smooth camera move.", "Close-up on the face, hands or a key detail.", "Low-angle or over-the-shoulder shot that shows movement.", "Wide moving shot of the artist in the setting."];
      film.scenes = shots.map((x, i) => {
        const same = i > 0 && shots[i - 1].kind === x.kind;
        // kedudukan shot ini dalam bahagian lagu (1 = shot kedua) → sudut kamera berbeza setiap shot
        const back = same ? shots.slice(0, i).reverse().findIndex((y) => y.kind !== x.kind) : 0;
        const pos = back < 0 ? i : back;
        const text = `${sectionDirection(x.kind, vocal[i], i === 0, i === N - 1)}${same ? ` ${mids[(pos - 1) % mids.length]}` : ""}`;
        return {
          i, text, tries: 0, status: "pending" as const, sec: x.gen, trimTo: x.cut < x.gen - 0.02 ? x.cut : undefined, section: x.kind,
          // Dalam bahagian yang sama: bersambung frame ke frame. Bahagian baharu (verse → chorus): potongan tegas pada downbeat,
          // pakaian & dunia kekal sama (bingkai terakhir sebagai rujukan kesinambungan sahaja)
          ...(i > 0 ? (same ? { chain: true } : { link: true }) : {}),
          prompt: shotPrompt({ base: baseFor(i), k: i, n: N, sec: x.gen, total: totalL, refs: imageUrls.length, roles, line: "", shotsMode: false, lang, beat: text, phased: !!sp }),
        };
      });
      if (film.lipsync) for (const [i, sc] of film.scenes.entries()) {
        const x = shots[i];
        const part = path.join(sp2.dir, `${i}.mp3`);
        await run("ffmpeg", ["-y", "-ss", x.start.toFixed(3), "-t", String(x.gen), "-i", src, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", part], { timeout: 120000 });
        sc.aud = { status: "done", prompt: "", tries: 0, url: await publishAudio(part, film.origin || publicOrigin(), x.gen), fit: true, checked: true };
      }
      console.log(`[song] film ${job.id}: ${sp2.map ? `${sp2.map.bpm} BPM` : "no beat map"}, ${sp2.start.toFixed(1)}–${(sp2.start + sp2.len).toFixed(1)}s, ${N} shots ${shots.map((x) => `${x.kind[0]}${x.cut.toFixed(1)}/${x.gen}`).join(" ")}`);
    }
    // Pilihan: satu lagu latar SWD Voice untuk keseluruhan video (drama dengan suara model)
    if (o.music) for (const sc of film.scenes) sc.prompt = `${sc.prompt}\n${NO_MODEL_MUSIC}`;
    const tst = o.teaser ? teaserStyle(o.teaser.slug) : undefined;
    if (o.music) film.cues = musicCues({ texts: [o.prompt.slice(0, 600)], secs: [total + (tst ? TEASER_END_SEC : 0)], whole: true, musics: tst ? [tst.music] : undefined });
    if (tst && o.teaser) { film.teaser = o.teaser; film.captions = false; film.musicGain = 0.62; }
    await saveFilm(film);
    const nn = film.scenes.length;
    const songNote = sp2 ? ` · cut on the beat${sp2.map ? ` (${sp2.map.bpm} BPM${film.songInfo?.sections ? `: ${film.songInfo.sections}` : ""})` : ""}` : "";
    await updateJob(job.id, { status: "processing", progress: 1, error: `Shot 0/${nn} done · ${nn} shots will be stitched into one ${sp2 ? Math.round(sp2.len) : total}s video${songNote}${voiceNote}${!sp2 && n > N0 ? ` (two characters talk: each speaker gets their own shot)` : ""}…` });
    await saveFilmKey(job.id, userKey() || "").catch(() => {});
    await filmTick(job.id);
    return { id: job.id };
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return { id: job.id, error: e.message };
  } };
  if (o.song) {
    // Lagu: analisis, pengasingan vokal & Suara Saya boleh ambil beberapa minit — pulangkan id serta-merta
    await updateJob(job.id, { status: "processing", progress: 1, error: "Preparing your song · finding the beat and the chorus…" });
    const key = userKey() || "";
    void withKey(key, work).catch(async (e) => { await updateJob(job.id, { status: "failed", error: String(e?.message || e).slice(0, 500) }); });
    return { id: job.id };
  }
  return work();
}
