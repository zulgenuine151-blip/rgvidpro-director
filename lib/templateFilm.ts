import { saveFilmKey } from "./filmKeys";
import { userKey } from "./userkey";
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
import { saveFilm, filmTick, audioCapable, musicCues, chargeHouse, NO_MODEL_MUSIC, type Film } from "./film";
import { elKey } from "./elevenlabs";
import { audioPrompt } from "./direction";
import { refRules, refRulesPhased, arrangeRefs, NO_SWD_VOICE, type Roles } from "./refs";
import { planStory, shotPart, storyField } from "./storyPlan";
import { dialogLines, placeLines, shotBeat, splitDialogShots, splitNote, type ShotPlan } from "./shots";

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
  // Music Video: lagu pengguna (fail mp3 tempatan + panjang dalam saat)
  song?: { file: string; dur: number };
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
  try {
    const ar = o.reuse ? { urls: o.reuse.imageUrls, chars: o.reuse.chars, places: o.reuse.places } : arrangeRefs(o.images, o.places || [], Math.max(0, m.maxImages || 0));
    const imageUrls = o.reuse ? o.reuse.imageUrls : await Promise.all(ar.urls.map((img, i) => uploadImage(img, `tpl-${job.id}-ref-${i + 1}.jpg`)));
    const roles: Roles = { chars: ar.chars, places: ar.places, names: o.charNames?.slice(0, ar.chars), placeNames: o.placeNames?.slice(0, ar.places) };
    const n = subs.length, sec = plan.sec, N0 = plan.shots;
    // Cerita berperingkat ("before the final chorus … on the chorus …"): setiap shot hanya dapat bahagiannya
    const story = n >= 3 ? storyField(o.inputs, o.prompt) : null;
    const sp = story ? planStory(story) : null;
    const baseFor = (i: number) => (sp && story ? o.prompt.replace(story, () => shotPart(sp, i, n).text) : o.prompt);
    const chain = CHAINED.has(o.slug);
    const film: Film = {
      id: job.id, model: m.id, aspect: o.aspect, resolution: o.resolution, duration: sec, imageUrls, refChars: ar.chars, refPlaces: ar.places, stage: "scenes", created: new Date().toISOString(),
      title, story: o.prompt.slice(0, 4000), character: "", style: "Cinematic", lang,
      audio: sound === "video" && audioCapable(m), sound, voices: [], voiceNotes: "",
      lipsync: sound === "nereo" || o.song ? audioRefParam(m) || undefined : undefined, origin: publicOrigin(), mode: shotsMode ? "shots" : undefined,
      song: o.song?.file,
      // Drama (suara model video): kesan bunyi & suasana baharu oleh SWD Music (ElevenLabs) jika kunci disambung
      elSfx: sound === "video" && !!elKey() && NO_SWD_VOICE.has(o.slug),
      scenes: subs.map((x, i) => {
        const line = x.line || "", s2 = x.sec || sec;
        const solo = x.parts > 1 ? splitNote(x.who || "", x.part, x.parts) : "";
        const beat = x.part > 0 ? "Continue the same moment, cut to the next speaker." : shotBeat(x.src, N0) || "The whole video in one shot.";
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
    // Music Video: potong lagu ikut masa setiap shot → @Audio1 (rujukan audio) bagi shot itu
    if (o.song && film.lipsync) {
      const dir = path.join(MEDIA_DIR, "songs", String(job.id));
      await mkdir(dir, { recursive: true });
      // Lip-sync: asingkan VOKAL penyanyi daripada muzik (ElevenLabs Voice Isolator) — setiap shot dapat vokal sahaja
      // sebagai @Audio1, supaya bibir watak ikut suara penyanyi (bukan dram/gitar). Video akhir tetap guna lagu penuh.
      let src = o.song.file;
      const elk = elKey();
      if (elk) {
        try {
          const voc = path.join(dir, "vocals.mp3");
          await writeFile(voc, await isolateVoice(elk, await readFile(o.song.file), "song.mp3"));
          src = voc; film.songVocals = true;
          await chargeHouse(film, (o.song.dur / 60) * VOCAL_USD_PER_MIN, `Vocal isolation for lip-sync · film #${job.id}`, `rgvid-voc-${job.id}`);
        } catch (e: any) { console.log(`[song] vocal isolation failed, using full mix: ${e?.message || e}`); }
      }
      let t0 = 0;
      for (const sc of film.scenes) {
        const len = sc.sec || sec;
        if (t0 < o.song.dur - 0.5) {
          const part = path.join(dir, `${sc.i}.mp3`);
          await run("ffmpeg", ["-y", "-ss", t0.toFixed(2), "-t", String(len), "-i", src, "-vn", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", part], { timeout: 120000 });
          const url = await publishAudio(part, film.origin || publicOrigin(), len);
          sc.aud = { status: "done", prompt: "", tries: 0, url, fit: true, checked: true };
        }
        t0 += len;
      }
    }
    // Pilihan: satu lagu latar SWD Voice untuk keseluruhan video (drama dengan suara model)
    if (o.music) for (const sc of film.scenes) sc.prompt = `${sc.prompt}\n${NO_MODEL_MUSIC}`;
    if (o.music) film.cues = musicCues({ texts: [o.prompt.slice(0, 600)], secs: [total], whole: true });
    await saveFilm(film);
    await updateJob(job.id, { status: "processing", progress: 1, error: `Shot 0/${n} done · ${n} shots will be stitched into one ${total}s video${n > N0 ? ` (two characters talk: each speaker gets their own shot)` : ""}…` });
    await saveFilmKey(job.id, userKey() || "").catch(() => {});
    await filmTick(job.id);
    return { id: job.id };
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return { id: job.id, error: e.message };
  }
}
