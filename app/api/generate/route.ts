import { VIDEO_FEE } from "@/lib/swdPrice";
import { elKey } from "@/lib/elevenlabs";
import { NextResponse } from "next/server";
import { getTemplate, localizeInputs, MODEL_CHOICES, isFullPrompt, mainField } from "@/lib/templates";
const QUALITY_TAIL = "Smooth natural motion, coherent anatomy, stable consistent subject, high detail, no text artifacts, no watermark.";
import { generate, uploadImage, videoModels, audioRefParam } from "@/lib/swdbot";
import { publicOrigin } from "@/lib/publicAudio";
import { createJob, updateJob } from "@/lib/db";
import { allowedChoices, resolveModel, isUgcTemplate, UGC_ONLY } from "@/lib/models";
import { currentOwner, NO_KEY } from "@/lib/userkey";
import { saveSound } from "@/lib/sound";
import { TEMPLATE_DURATIONS, templateLayout } from "@/lib/shots";
import { arrangeRefs, refRules, MAX_PLACE_IMAGES, PLACE_REQUIRED, NO_PLACE_SLOT, NO_SWD_VOICE } from "@/lib/refs";
import { startTemplateFilm, CHAINED } from "@/lib/templateFilm";
import { saveSong } from "@/lib/song";
import { isTeaser } from "@/lib/teaserStyles";
import { creditGate, estimateClips } from "@/lib/creditGate";
import { getMyVoice, swapCredits } from "@/lib/myVoice";
import { youtubeId } from "@/lib/youtube";
import type { SongOpt } from "@/lib/templateFilm";
import { isCin, cinDraftModel, cinKey, NO_CIN } from "@/lib/cinapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ASPECTS = ["9:16", "16:9", "1:1"];

function estimateReply(credits: number | null, o: Record<string, unknown>) {
  return { estimateOnly: true, credits: credits == null ? null : Math.ceil(credits * 100) / 100, ...o,
    note: credits == null ? "No exact price for this model; it is charged at the Swdbot system price." : "Estimate in Swdbot credits. Nothing was charged." };
}

export async function POST(req: Request) {
  try {
    const owner = currentOwner();
    if (!owner) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
    const body = await req.json();
    const t = getTemplate(String(body.template || ""));
    if (!t) return NextResponse.json({ error: "Template not found" }, { status: 400 });
    // Teaser filem dibina daripada video pengguna sendiri (POST /api/teaser), bukan dijana AI
    if (isTeaser(t.slug)) return NextResponse.json({ error: "Film teasers are made from your own video — open the template again to upload it" }, { status: 400 });

    const inputs: Record<string, string> = {};
    for (const f of t.fields) {
      if (f.type === "image") continue; // gambar dihantar dalam body.images
      const v = typeof body.inputs?.[f.key] === "string" ? body.inputs[f.key].slice(0, f.key === "prompt" || f.type === "textarea" ? 4000 : 600) : "";
      if (f.required && !v.trim()) return NextResponse.json({ error: `Please fill in: ${f.label}` }, { status: 400 });
      inputs[f.key] = v;
    }

    // Sehingga 9 gambar rujukan (format lama: inputs.image)
    const raw: unknown[] = Array.isArray(body.images) ? body.images : typeof body.inputs?.image === "string" && body.inputs.image ? [body.inputs.image] : [];
    const images = raw.filter((x): x is string => typeof x === "string" && x.startsWith("data:image/") && x.length < 8_000_000).slice(0, 9);
    const imgField = t.fields.find((f) => f.type === "image");
    if (imgField?.required && !images.length) return NextResponse.json({ error: `Please upload: ${imgField.label}` }, { status: 400 });

    const choices = (await allowedChoices()).filter((m) => isUgcTemplate(t) || !UGC_ONLY.has(m.id));
    const model = choices.some((m) => m.id === body.model) ? body.model : resolveModel(t.defaults.model, choices)!;
    const aspect = ASPECTS.includes(body.aspect) ? body.aspect : t.defaults.aspect;
    const want = (t.durations || TEMPLATE_DURATIONS).includes(Number(body.duration)) ? Number(body.duration) : t.defaults.duration;
    let duration = want;
    // Sesuaikan durasi & resolusi dengan apa yang model ini sokong
    let resolution = typeof body.resolution === "string" && /^\d{3,4}p$/.test(body.resolution) ? body.resolution : t.defaults.resolution;
    // Seedance 2.5 Draft (kunci SWD Fix): bukan model katalog Swdbot — sentiasa melalui enjin filem (lib/film.ts)
    const cin = isCin(model);
    if (cin && !cinKey()) return NextResponse.json({ error: NO_CIN, needFix: true }, { status: 400 });
    const info = cin ? cinDraftModel() : (await videoModels().catch(() => [])).find((m) => m.id === model);
    if (info?.resolutions.length && !info.resolutions.includes(resolution))
      resolution = info.resolutions.includes("720p") ? "720p" : info.resolutions[0];
    const durs = info?.durations.length ? info.durations : model.startsWith("veo-") ? [8] : [5, 10];
    const dialogIn = typeof body.dialog === "string" ? body.dialog.trim().slice(0, 1500) : "";
    // SWD Voice audio-dahulu (lip-sync ke audio SWD Voice) telah dibuang: suara daripada model video sendiri
    const nereoOn = false;
    // Lebih panjang daripada had model (atau dialog lip-sync Seedance > 15 s): pecah kepada beberapa shot dan cantum
    // Dua watak bercakap + lip-sync: sentiasa dipecah kepada shot (satu penutur satu shot) walaupun video pendek
    let { plan } = templateLayout(model, durs, want, !!(info && nereoOn && audioRefParam(info)), dialogIn);
    // Drama dengan muzik latar SWD Voice: guna enjin filem (walaupun satu shot) supaya muzik boleh dicampur
    // Template drama: dialog daripada model video, muzik & SFX daripada SWD Music sahaja (tiada SWD Voice)
    const music = NO_SWD_VOICE.has(t.slug) && body.music === true && !!elKey() && !!info;
    // Music Video: lagu rujukan pengguna (hanya template ini) — sentiasa melalui enjin filem supaya lagu dipotong ikut shot
    // dan dipasang semula sebagai runut bunyi penuh selepas dicantum
    let song: SongOpt | undefined;
    if (t.slug === "music-video" && typeof body.song === "string" && body.song.startsWith("data:audio/") && info) {
      try { song = await saveSong(body.song); }
      catch (e: any) { return NextResponse.json({ error: e.message || "Could not read the song file." }, { status: 400 }); }
      // Bahagian lagu: dari awal / bahagian terbaik (chorus) / lagu penuh (sehingga 3 minit). Lirik: karaoke / minimal / tiada
      song.part = (["start", "best", "full"] as const).find((x) => x === body.songPart) || "start";
      song.lyrics = body.lyrics === "karaoke" || body.lyrics === "minimal" ? body.lyrics : undefined;
      if (song.lyrics && typeof body.lyricsText === "string") song.lyricsText = body.lyricsText.slice(0, 6000);
      // Lip-sync automatik shot yang bibirnya tak ikut lagu (lalai: hidup; dicaj hanya bagi shot yang perlu)
      song.lipFix = body.lipFix !== false;
      // Suara Saya: nyanyi lagu dengan suara klon pengguna (mesti sudah diklon)
      if (body.myVoice === true) {
        const v = await getMyVoice(owner);
        if (!v) return NextResponse.json({ error: "Clone your voice first (My Voice), then try again." }, { status: 400 });
        if (!elKey()) return NextResponse.json({ error: "My Voice is not available right now — please contact the admin." }, { status: 503 });
        song.myVoice = v.voiceId;
      }
    }
    if ((music || cin || song) && !plan.multi) plan = { ...plan, multi: true };
    if (!plan.multi || !info) duration = plan.sec;
    // Gambar tempat (lokasi tetap) dihantar berasingan; wajib untuk template cerita/drama
    const places = (Array.isArray(body.places) ? body.places : []).filter((x: unknown): x is string => typeof x === "string" && x.startsWith("data:image/") && x.length < 8_000_000).slice(0, MAX_PLACE_IMAGES);
    if (PLACE_REQUIRED.has(t.slug) && !places.length) return NextResponse.json({ error: "Please upload a location image (the place where the story happens) so every shot stays in the same place." }, { status: 400 });
    // Drama: setiap watak & lokasi wajib ada gambar sendiri, dengan nama (peta pelakon dalam prompt)
    if (NO_SWD_VOICE.has(t.slug) && !images.length) return NextResponse.json({ error: "Every character and location needs a photo (upload or Create photo)." }, { status: 400 });
    const nm = (a: unknown, n: number) => Array.isArray(a) && a.length >= n && a.slice(0, n).every((x) => typeof x === "string" && x.trim()) ? a.slice(0, n).map((x) => String(x).trim().slice(0, 40)) : undefined;
    const charNames = nm(body.charNames, images.length), placeNames = nm(body.placeNames, places.length);
    const ar = arrangeRefs(images, NO_PLACE_SLOT.has(t.slug) ? [] : places, info ? Math.max(0, info.maxImages || 0) : 9);
    // Lagu rujukan (Music Video): link YouTube untuk didengar sahaja (pemain rasmi dibenam) — tiada muat turun
    const ytId = t.slug === "music-video" ? youtubeId(String(body.refSong || "")) : null;
    const textInputs = { ...inputs, ...(images.length ? { refs: String(images.length) } : {}), ...(ar.places ? { place: String(ar.places) } : {}), ...(ytId ? { refSong: `https://www.youtube.com/watch?v=${ytId}` } : {}) };
    const mk = mainField(t), pasted = mk ? (inputs[mk] || "").trim() : "";
    let prompt = mk && isFullPrompt(pasted) ? (/no watermark/i.test(pasted) ? pasted : `${pasted} ${QUALITY_TAIL}`) : t.buildPrompt(localizeInputs(t, inputs));
    // Satu shot: peraturan watak & tempat terus dalam prompt (berbilang shot: ditambah pada setiap shot oleh templateFilm)
    if (!(plan.multi && info) && ar.urls.length && t.slug !== "photo-animate") prompt += " " + refRules(ar.chars, ar.places, true, charNames?.slice(0, ar.chars), placeNames?.slice(0, ar.places));
    // Semak baki kredit Swdbot dahulu — tiada job "failed" untuk akaun tanpa kredit yang cukup
    if (info && !cin) {
      const songLen = song ? Math.min(song.part === "full" ? 180 : plan.total || plan.shots * plan.sec, song.dur) : 0;
      const secs = song ? Array(Math.max(1, Math.ceil((songLen * 1.1) / plan.sec))).fill(plan.sec) : plan.multi ? Array(plan.shots).fill(plan.sec) : [duration];
      const est = estimateClips(info, secs, resolution);
      const need = est == null ? null : est + VIDEO_FEE + (song?.myVoice ? swapCredits(songLen) : 0);
      // MCP (Dis 2026): harga dahulu, tiada job dicipta dan tiada caj
      if (body.estimateOnly === true) return NextResponse.json(estimateReply(need, { template: t.slug, model, aspect, resolution, duration: want, shots: secs.length }));
      const gate = await creditGate(need, `this ${t.name} video`);
      if (gate) return gate;
    }
    if (body.estimateOnly === true) return NextResponse.json(estimateReply(null, { template: t.slug, model, aspect, resolution, duration: want, shots: plan.multi ? plan.shots : 1 }));
    if (plan.multi && info) {
      const r = await startTemplateFilm({ owner, slug: t.slug, name: t.name, prompt, inputs: textInputs, images, places: NO_PLACE_SLOT.has(t.slug) ? [] : places, charNames, placeNames, model: info, aspect, resolution, plan, dialog: dialogIn, nereo: nereoOn, music, song });
      return NextResponse.json(r, { status: r.error ? 502 : 200 });
    }
    const job = await createJob({ template: t.slug, model, prompt, inputs: textInputs, aspect, owner });

    try {
      const image_urls = await Promise.all(ar.urls.map((img, i) => uploadImage(img, `ref-${job.id}-${i + 1}.jpg`)));

      const gen = { model, prompt, duration, aspect_ratio: aspect, resolution, image_urls,
        negative_prompt: "blurry, distorted face, extra fingers, watermark, text, logo artifacts, low quality",
        // HappyWan: suara & bunyi daripada model sendiri (parameter "audio"; ditapis jika model tiada parameter ini)
        extra: { audio: true } as Record<string, unknown> };
      // Bunyi SWD Voice automatik jika kunci SWD Voice disambung (boleh dimatikan dengan sound:false)
      if (nereoOn) {
        const dialog = dialogIn.slice(0, 600);
        const ctx = { template: t.slug, prompt, inputs, dialog, lang: "the same language the lines are written in" };
        const param = info ? audioRefParam(info) : null;
        if (param) {
          // Lip-sync: jana audio DAHULU, video kemudian dijana mengikut audio itu (@Audio1)
          await saveSound(job.id, { status: "pending", tries: 0, ctx, first: true, gen, param, origin: publicOrigin() });
          await updateJob(job.id, { status: "processing", progress: 2, error: "Generating SWD Voice first so the video can lip-sync to it…" });
          return NextResponse.json({ id: job.id });
        }
        await saveSound(job.id, { status: "pending", tries: 0, ctx }).catch(() => {});
      }
      const { jobId } = await generate({ idempotencyKey: `rgvid-${job.id}`, ...gen });
      await updateJob(job.id, { provider_job_id: jobId, status: "processing" });
      return NextResponse.json({ id: job.id });
    } catch (e: any) {
      await updateJob(job.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
      return NextResponse.json({ id: job.id, error: e.message }, { status: 502 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Server error" }, { status: 500 });
  }
}
