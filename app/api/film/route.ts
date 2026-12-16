import { saveFilmKey } from "@/lib/filmKeys";
import { elKey } from "@/lib/elevenlabs";
import { NextResponse } from "next/server";
import { createJob, updateJob } from "@/lib/db";
import { uploadImage, audioRefParam, credits as swdCredits } from "@/lib/swdbot";
import { isCin, cinToSwd, draftCredits } from "@/lib/cinapi";
import { publicOrigin } from "@/lib/publicAudio";
import { audioCapable, filmModels, sceneDuration, saveFilm, filmTick, type Film } from "@/lib/film";
import { FILM_STYLES, MAX_SCENES, SCENE_TEXT_MAX, STORY_MAX_CHARS, scenePrompt, extractDialog, sameLocation } from "@/lib/filmPlan";
import { currentOwner, NO_KEY, userKey } from "@/lib/userkey";
import { audioPrompt, cleanDir } from "@/lib/direction";
import { nereoKey, NO_NEREO } from "@/lib/nereo";
import { splitDialogShots, splitNote, speakerTurns } from "@/lib/shots";
import { sceneTargets, sceneWeights, voiceRequestSec } from "@/lib/dynPlan";
import { musicCues, NO_MODEL_MUSIC } from "@/lib/film";
import { arrangeRefs, MAX_PLACE_IMAGES } from "@/lib/refs";
import { vipGate } from "@/lib/vipGate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Body: { title, story, character, style, aspect, model, resolution, scenes: string[], images: string[], confirm: true }
export async function POST(req: Request) {
  const owner = currentOwner();
  if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const notVip = await vipGate(); // Long Film: swdbot.io VIP members only
  if (notVip) return notVip;
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm the scenes and cost first" }, { status: 400 });

  const scenes: string[] = (Array.isArray(b.scenes) ? b.scenes : []).map((s: unknown) => String(s || "").trim().slice(0, SCENE_TEXT_MAX)).filter(Boolean).slice(0, MAX_SCENES);
  if (scenes.length < 2) return NextResponse.json({ error: "A film needs at least 2 scenes" }, { status: 400 });
  const title = String(b.title || "").trim().slice(0, 100);
  const character = String(b.character || "").trim().slice(0, 1500);
  const context = String(b.context || "").trim().slice(0, 800);
  const lang = String(b.lang || "").trim().slice(0, 60) || "the same language the lines are written in";
  // Mod "shots": satu ayat satu shot pendek (5/10 saat) supaya lip-sync tepat
  const shots = b.mode === "shots";
  // Drama & Long Film: babak 15 s secara lalai (lebih banyak plot, kualiti stabil); 30 s jika pengguna memilihnya.
  // sceneDuration memendekkan untuk model yang tidak menyokong panjang itu.
  const want = shots ? (Number(b.sceneSec) === 10 ? 10 : 5) : Number(b.sceneSec) === 30 ? 30 : 15;
  // Dialog kosong tetapi teks babak mengandungi NAMA: "ayat" → ambil dialog itu supaya SWD Voice menyuarakannya
  const lines: string[] = scenes.map((t, i) => (String((Array.isArray(b.lines) ? b.lines[i] : "") || "").trim() || (shots ? "" : extractDialog(t, want))).slice(0, 800));
  const hasDialog = lines.some(Boolean);
  const dirs = scenes.map((_, i) => cleanDir(Array.isArray(b.dirs) ? b.dirs[i] : null));
  // Bunyi oleh SWD Voice: suara watak dari contoh suara yang dimuat naik (@audio1…@audio6)
  // Long Film / drama: sentiasa guna suara model video (keputusan pemilik — lebih konsisten); SWD Voice untuk template lain sahaja
  const sound = "video" as "video" | "nereo";
  if (sound === "nereo" && !nereoKey()) return NextResponse.json({ error: NO_NEREO, needNereo: true }, { status: 400 });
  const voices = (Array.isArray(b.voices) ? b.voices : [])
    .map((v: any) => ({ name: String(v?.name || "").trim().slice(0, 30), url: String(v?.url || "") }))
    .filter((v: { name: string; url: string }) => v.name && /^https:\/\/[^/]+\/api\/voice\/[a-f0-9]{32}$/.test(v.url))
    .slice(0, 6);
  const voiceNotes = String(b.voiceNotes || "").trim().slice(0, 400);
  const style = FILM_STYLES[b.style] ? String(b.style) : "Cinematic";
  const aspect = ["16:9", "9:16", "1:1"].includes(b.aspect) ? String(b.aspect) : "16:9";
  // Gambar + nama (satu nama bagi setiap gambar): disaring berpasangan supaya nama kekal sepadan dengan gambarnya
  const pairs = (imgs: unknown, names: unknown, max: number) => (Array.isArray(imgs) ? imgs : [])
    .map((x: unknown, k: number) => ({ img: x, name: Array.isArray(names) ? String(names[k] ?? "").trim().slice(0, 40) : "" }))
    .filter((p): p is { img: string; name: string } => typeof p.img === "string" && p.img.startsWith("data:image/")).slice(0, max);
  const cp = pairs(b.images, b.charNames, 9), pp = pairs(b.places, b.placeNames, MAX_PLACE_IMAGES);
  const images = cp.map((x) => x.img), places = pp.map((x) => x.img);
  // Filem: setiap watak & lokasi wajib ada gambar sendiri
  if (!images.length || !places.length) return NextResponse.json({ error: "Every character and location needs a photo (upload or Create photo)." }, { status: 400 });

  const models = await filmModels().catch(() => []);
  const m = models.find((x) => x.id === b.model) || models[0];
  if (!m) return NextResponse.json({ error: "No model can generate film scenes for your API key" }, { status: 502 });
  const resolution = m.resolutions.includes(b.resolution) ? String(b.resolution) : m.resolutions[0];
  const sec = sceneDuration(m, want);
  if (shots && sound !== "nereo") return NextResponse.json({ error: "Shot mode needs SWD Voice for the dialogue" }, { status: 400 });

  // AI Director dinamik (SWD Voice + model lip-sync + ada dialog): rakam semua ayat DAHULU, kemudian durasi babak & shot
  // dirancang ikut panjang audio sebenar (unit 5 s), bukan dibahagi sama rata
  const dyn = sound === "nereo" && !shots && !!audioRefParam(m) && lines.some((l) => l.trim());
  // SWD Voice + lip-sync: babak yang ada dua watak bercakap dipecah — satu shot 5–8 s bagi setiap giliran bercakap
  let S = scenes, L = lines, D = dirs, secs: (number | undefined)[] = scenes.map(() => undefined), parts: { from: number; part: number; parts: number }[] | null = null;
  if (!dyn && sound === "nereo" && !shots && audioRefParam(m)) {
    const subs = splitDialogShots(lines, m.durations);
    if (subs.length > scenes.length) {
      S = subs.map((x) => x.parts > 1 ? `${scenes[x.src]}\n${splitNote(x.who || "", x.part, x.parts)}` : scenes[x.src]);
      L = subs.map((x) => x.line); D = subs.map((x) => dirs[x.src]); secs = subs.map((x) => x.sec); parts = subs.map((x) => ({ from: x.src, part: x.part, parts: x.parts }));
    }
  }
  if (S.length > MAX_SCENES * 2) return NextResponse.json({ error: `Too many shots after splitting the dialogue (${S.length}). Shorten the film or the dialogue.` }, { status: 400 });

  // SWD Cinema dibayar dengan kredit Swdbot: pastikan baki cukup sebelum mula
  if (isCin(m.id)) {
    const need = Math.ceil(S.reduce((a, _, k) => a + cinToSwd(draftCredits(secs[k] || sec)), 0));
    try { const bal = await swdCredits(); if (bal != null && bal < need) return NextResponse.json({ error: `Not enough Swdbot credits — this film needs about ${need} credits (balance ${bal}). Nothing was charged.` }, { status: 402 }); } catch {}
  }

  const job = await createJob({
    template: "long-film", model: m.id, aspect, owner,
    prompt: `${title ? title + " — " : ""}${String(b.story || "").slice(0, 3000)}`,
    inputs: { title, style, scenes: String(scenes.length), character: character.slice(0, 500) },
  });
  try {
    const ar = arrangeRefs(images, places, Math.max(0, m.maxImages || 0));
    const imageUrls = await Promise.all(ar.urls.map((img, i) => uploadImage(img, `film-${job.id}-ref-${i + 1}.jpg`)));
    const names = cp.every((x) => x.name) ? cp.slice(0, ar.chars).map((x) => x.name) : undefined;
    const placeNames = pp.every((x) => x.name) ? pp.slice(0, ar.places).map((x) => x.name) : undefined;
    const roles = { chars: ar.chars, places: ar.places, names, placeNames };
    const film: Film = {
      id: job.id, model: m.id, aspect, resolution, duration: sec, imageUrls, refChars: ar.chars, refPlaces: ar.places, refNames: names, placeNames, stage: "scenes", created: new Date().toISOString(),
      title, story: String(b.story || "").slice(0, STORY_MAX_CHARS), character, style, lang, audio: sound === "video" && hasDialog, sound, voices, voiceNotes,
      // Lip-sync: model terima rujukan audio → SWD Voice dijana dahulu dan video dijana mengikut audio itu
      lipsync: sound === "nereo" ? audioRefParam(m) || undefined : undefined, origin: publicOrigin(), mode: shots ? "shots" : undefined,
      // Dialog kekal daripada model video; kesan bunyi & suasana baharu oleh SWD Music (ElevenLabs) jika kunci disambung
      elSfx: sound === "video" && !!elKey() && b.sfx !== false,
      scenes: S.map((text, i) => ({ i, text: shots && !L[i] ? `${text} No dialogue in this shot: nobody speaks, mouths stay closed.` : text, line: L[i] || undefined, dir: D[i], tries: 0, sec: secs[i], ...(parts && parts[i].parts > 1 ? parts[i] : {}),
        // Lokasi sama dengan babak sebelumnya → tunggu babak itu siap & guna bingkai terakhirnya (pakaian/prop/cahaya berterusan)
        ...(i > 0 && !shots && !parts && sameLocation(S[i - 1], text, placeNames) ? { link: true } : {}),
        aud: sound === "nereo" && (!shots || L[i]) ? { status: "pending" as const, tries: 0, prompt: audioPrompt({ sec: secs[i] || sec, text, line: L[i], dir: D[i], lang, voices, voiceNotes, i, n: S.length }) } : undefined, status: "pending", prompt: scenePrompt({ style, character, scenes: S, i, refs: imageUrls.length, roles, title, context, line: L[i], lang, sec: secs[i] || sec, dir: D[i], audio: sound === "video" && audioCapable(m) }) })),
    };
    if (dyn) {
      // Langkah 1 sahaja dibina sekarang: satu shot "line" bagi setiap giliran bercakap (satu penutur); shot lain dirancang selepas audio siap
      const turns = scenes.flatMap((_, k) => speakerTurns(lines[k] || "").map((t) => ({ scene: k, line: t.line })));
      // Sasaran filem: jumlah saat yang diminta (cth 120 s untuk 5 babak), lalai = babak × saat
      const tgt = Number(b.targetSec), target = Number.isFinite(tgt) && tgt >= 20 && tgt <= 600 ? Math.round(tgt / 5) * 5 : scenes.length * sec;
      const targets = sceneTargets(target, sceneWeights(scenes, lines.map((l) => l.split(/\s+/).filter(Boolean).length)));
      film.mode = "shots"; film.stage = "voice";
      film.dyn = { target, targets, texts: scenes, dirs, context };
      film.scenes = turns.map((t, i) => ({ i, text: `Dialogue · ${scenes[t.scene]}`, line: t.line, dir: dirs[t.scene], tries: 0, status: "pending" as const, prompt: "",
        sec: voiceRequestSec(t.line), from: t.scene, kind: "line" as const, aud: { status: "pending" as const, tries: 0, prompt: "" } }));
      await saveFilm(film);
      await updateJob(job.id, { status: "processing", progress: 1, error: `Step 1/3 · Recording the dialogue first with SWD Voice (${turns.length} lines). Scene and shot lengths are then planned from the real length of each line.` });
      await saveFilmKey(job.id, userKey() || "").catch(() => {});
      await filmTick(job.id);
      return NextResponse.json({ id: job.id });
    }
    // Pilihan: muzik latar SWD Voice untuk setiap babak (suara & bunyi lain kekal daripada model video)
    // Muzik latar: hidup secara lalai jika kunci SWD Music (ElevenLabs) disambung, kecuali pengguna mematikannya
    // Muzik latar Long Film: SWD Music sahaja (tiada SWD Voice)
    const musicOn = b.music !== false && !!elKey();
    // Model video TIDAK PERNAH menjana muzik: muzik latar hanya daripada SWD Music (ElevenLabs), atau tiada muzik langsung
    for (const sc of film.scenes) if (!sc.prompt.includes(NO_MODEL_MUSIC)) sc.prompt = `${sc.prompt}\n${NO_MODEL_MUSIC}`;
    if (musicOn) film.cues = musicCues({ texts: film.scenes.map((x) => x.text), secs: film.scenes.map((x) => x.sec || sec), context, musics: film.scenes.map((x) => x.dir?.music) });
    await saveFilm(film);
    await updateJob(job.id, { status: "processing", progress: 1, error: `Scene 0/${S.length} done · starting…${S.length > scenes.length ? ` (${S.length - scenes.length} extra shot(s): scenes where two characters talk were split so each speaker gets their own shot)` : ""}` });
    await saveFilmKey(job.id, userKey() || "").catch(() => {});
    await filmTick(job.id); // hantar 3 babak pertama terus
    return NextResponse.json({ id: job.id });
  } catch (e: any) {
    await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
  }
}
