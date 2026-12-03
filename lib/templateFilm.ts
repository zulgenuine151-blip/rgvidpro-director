// Template dengan durasi lebih panjang daripada had model: dijana sebagai beberapa shot lalu dicantum,
// menggunakan enjin filem (lib/film.ts) — termasuk Seed Audio, lip-sync dan penyelarasan bibir automatik.
import { createJob, updateJob } from "./db";
import { uploadImage, audioRefParam, type VideoModel } from "./swdbot";
import { publicOrigin } from "./publicAudio";
import { saveFilm, filmTick, audioCapable, type Film } from "./film";
import { audioPrompt } from "./direction";
import { dialogLines, placeLines, shotBeat, type ShotPlan } from "./shots";

const NO_TEXT = "No on-screen text, subtitles, logos or watermarks.";

function shotPrompt(o: { base: string; k: number; n: number; sec: number; total: number; refs: number; line: string; shotsMode: boolean; lang: string }) {
  const speaker = o.line.match(/^\s*([^:"“]{1,30})\s*:/)?.[1]?.trim();
  return [
    o.base,
    `This is shot ${o.k + 1} of ${o.n} (${o.sec} seconds) of one continuous ${o.total}-second video.`,
    shotBeat(o.k, o.n),
    o.sec >= 20 ? `Within these ${o.sec} seconds use 2–3 consecutive camera set-ups with natural cuts so the shot never feels static.` : "",
    o.k > 0 ? "Continue smoothly from the previous shot." : "",
    "Keep the same people (face, age, hair, clothing), products, place, lighting, colour grade and style in every shot.",
    o.refs ? "Match the people, products and places in the reference images exactly." : "",
    o.line
      ? o.shotsMode && speaker && !/NARRAT/i.test(speaker)
        ? `${speaker} speaks on camera, face clearly visible, lips in sync, in ${o.lang}: ${o.line}. Nobody else talks.`
        : `Spoken audio in ${o.lang}, lips in sync for on-screen characters (a narrator line is an off-screen voice-over): ${o.line}`
      : o.shotsMode ? "No dialogue in this shot: nobody speaks, mouths stay closed." : "",
    NO_TEXT,
  ].filter(Boolean).join(" ");
}

export async function startTemplateFilm(o: {
  owner: string; slug: string; name: string; prompt: string; inputs: Record<string, string>; images: string[];
  model: VideoModel; aspect: string; resolution: string; plan: ShotPlan; dialog: string; nereo: boolean;
}): Promise<{ id: number; error?: string }> {
  const { model: m, plan } = o;
  const lang = "the same language the lines are written in";
  const lines = placeLines(dialogLines(o.dialog), plan.shots);
  const shotsMode = plan.dialog && o.nereo;
  const sound: "video" | "nereo" = o.nereo ? "nereo" : "video";
  const title = `${o.name} (${plan.total}s)`;
  const job = await createJob({
    template: "long-film", model: m.id, aspect: o.aspect, owner: o.owner, prompt: o.prompt,
    inputs: { ...o.inputs, title, tpl: o.slug, scenes: String(plan.shots) },
  });
  try {
    const imageUrls = await Promise.all(o.images.slice(0, Math.max(0, m.maxImages || 0)).map((img, i) => uploadImage(img, `tpl-${job.id}-ref-${i + 1}.jpg`)));
    const n = plan.shots, sec = plan.sec;
    const film: Film = {
      id: job.id, model: m.id, aspect: o.aspect, resolution: o.resolution, duration: sec, imageUrls, stage: "scenes", created: new Date().toISOString(),
      title, story: o.prompt.slice(0, 4000), character: "", style: "Cinematic", lang,
      audio: sound === "video" && audioCapable(m), sound, voices: [], voiceNotes: "",
      lipsync: sound === "nereo" ? audioRefParam(m) || undefined : undefined, origin: publicOrigin(), mode: shotsMode ? "shots" : undefined,
      scenes: Array.from({ length: n }, (_, i) => {
        const line = lines[i] || "";
        const text = `${shotBeat(i, n) || "The whole video in one shot."}${!line && shotsMode ? " No dialogue in this shot: nobody speaks, mouths stay closed." : ""}`;
        return {
          i, text, line: line || undefined, tries: 0, status: "pending" as const,
          aud: sound === "nereo" && (!shotsMode || line)
            ? { status: "pending" as const, tries: 0, prompt: audioPrompt({ sec, text: `${o.prompt.slice(0, 600)} — ${text}`, line, lang, voices: [], voiceNotes: "", i, n }) }
            : undefined,
          prompt: shotPrompt({ base: o.prompt, k: i, n, sec, total: plan.total, refs: imageUrls.length, line, shotsMode, lang }),
        };
      }),
    };
    await saveFilm(film);
    await updateJob(job.id, { status: "processing", progress: 1, error: `Shot 0/${n} done · ${n} shots × ${sec}s will be stitched into one ${plan.total}s video…` });
    await filmTick(job.id);
    return { id: job.id };
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return { id: job.id, error: e.message };
  }
}
