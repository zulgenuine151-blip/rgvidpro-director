"use client";
import MyVoice from "@/components/MyVoice";
import SongMaker from "@/components/SongMaker";
import { youtubeId } from "@/lib/youtube";
import { useEffect, useState } from "react";
import { fmtRM, voiceRM, usdToRM } from "@/lib/voicePrice";
import { musicCredits, sfxCredits, LIP_RATE, VIDEO_FEE } from "@/lib/swdPrice";
import { estimateCredits } from "@/lib/cost";
import { setLivePrices, type Price } from "@/lib/prices";
import { useRouter } from "next/navigation";
import type { Field } from "@/lib/templates";
import { cn } from "@/lib/cn";
import ShimmerButton from "@/components/magic/ShimmerButton";
import RefImages from "@/components/RefImages";
import CastPlaceRefs from "@/components/CastPlaceRefs";
import NamedRefs, { slotsReady, slotsProblem, type Slot } from "@/components/NamedRefs";
import { stripFences } from "@/lib/refs";
import { PLACE_REQUIRED, NO_PLACE_SLOT, NO_SWD_VOICE } from "@/lib/refs";
import Icon3D from "@/components/Icon3D";
import { TEMPLATE_DURATIONS, templateLayout, durLabel } from "@/lib/shots";

interface Tpl {
  slug: string; name: string; emoji: string; tagline: string;
  defaults: { model: string; aspect: string; duration: number; resolution: string };
  durations?: number[];
  fields: Field[];
  skeleton: string;
}

// Kecilkan gambar di browser (maks 1280px) supaya upload laju
function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1280;
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.9));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// Arahan untuk ChatGPT/Claude user: AI mereka jadi "pengarah" yang tanya soalan, bina prompt dan jana video
function buildBrief(tpl: Tpl, vals: Record<string, string>, aspect: string, voice?: { sec: number }) {
  const ratio = aspect === "16:9" ? "16:9" : "9:16";
  const info = tpl.fields
    .filter((f) => f.type !== "image")
    .map((f) => `- ${f.label}: ${vals[f.key]?.trim() || "(not filled in yet, ask me)"}`)
    .join("\n");
  return [
    `You are the AI Video Director for SWD Vid Pro. Help me make a "${tpl.name}" video (${tpl.tagline}).`,
    ``,
    `What I have so far:`,
    info,
    ``,
    `How to work:`,
    `1. Ask me at most 3 short questions to fill in what's missing — ONE question per message. Wait for my answer before asking the next one, and don't write the prompt until I've answered them all. Don't ask about technical details.`,
    `2. Write one English video prompt (max 1,500 characters) based on this outline, replacing every {{...}} with my details and refining it to fit my story:`,
    `"""${tpl.skeleton}"""`,
    `   15-second video, ${ratio} ratio. Split it into 2-3 shots with clear camera movement.`,
    ...(voice ? [
      `   Also write the spoken DIALOGUE for this ${voice.sec}-second video (it will be voiced by SWD Voice and lip-synced shot by shot):`,
      `   - One speaker per line, format NAME: "line", one line per row. Never put two characters in the same line.`,
      `   - Each line is one short shot of 5–8 seconds: about 12–16 words, natural and conversational.`,
      `   - Write about ${Math.max(1, Math.round(voice.sec / 6.5))} lines in total so no shot feels empty or silent; when two characters talk, alternate their lines.`,
      `   - Use the language/dialect I ask for. Give the dialogue in a second code block labelled DIALOGUE so I can paste it into the Dialogue box.`,
    ] : []),
    ...(NO_SWD_VOICE.has(tpl.slug) ? [
      `   Also give a second code block labelled CAST listing every character who appears and every place used, one per line, so I can make one reference photo of each:`,
      `   CHARACTERS:`,
      `   NAME — age, face, hair or hijab, exact outfit with colours, shoes, accessories`,
      `   LOCATIONS:`,
      `   Place name — type of place, layout, furniture, props, colours, time of day`,
      `   Use exactly these names in the prompt and dialogue. Keep it to the few characters and 1–3 places the video really needs.`,
    ] : []),
    `3. Give the final prompt in one code block labelled PROMPT${NO_SWD_VOICE.has(tpl.slug) ? ", then the CAST code block" : ""}, and ask for my confirmation. Every part I must copy goes in its OWN code block (so I can press the Copy button), with a short heading above it saying exactly where to paste it in Director, e.g. "Copy this into the ${tpl.fields.find((f) => f.type === "textarea")?.label || "prompt"} box". Put ONLY the text to paste inside each code block — no explanations, notes or markdown inside it.`,
    `4. Do NOT generate the video or any image yourself, even if a SWDBOT tool is connected — the video is generated in SWD Vid Pro Director. If a SWDBOT tool is connected you may use it only to check which video models are available and their credit prices, and suggest one.`,
    `5. When I agree, repeat the final code block(s) once more (unchanged) so they are easy to copy, then tell me the next steps in Director: paste PROMPT into the "${tpl.fields.find((f) => f.type === "textarea")?.label || "first"}" box${NO_SWD_VOICE.has(tpl.slug) ? `, paste CAST into "Paste the CHARACTERS & LOCATIONS list", press Make photo slots, add a photo for each slot (upload or Create photo)` : ""}, then press Generate Video.`,
  ].join("\n");
}

export default function CreateForm({ tpl, models, prices }: { tpl: Tpl; prices?: Record<string, Price> | null; models: { id: string; label: string; group?: string; credits?: number | null; wallet?: string; maxImages?: number; lipsync?: boolean; durations?: number[]; resolutions?: string[]; pricing?: Record<string, number> }[] }) {
  setLivePrices(prices); // harga terkini dari Swdbot (dihantar oleh pelayan)
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(tpl.fields.map((f) => [f.key, f.type === "select" ? f.options?.[0] || "" : ""]))
  );
  const [model, setModel] = useState(() => {
    if (models.some((m) => m.id === tpl.defaults.model)) return tpl.defaults.model;
    const w = tpl.defaults.model.toLowerCase().replace(/\./g, "-");
    return models.find((m) => m.id.toLowerCase().replace(/\./g, "-").startsWith(w))?.id || models[0]?.id || tpl.defaults.model;
  });
  const [aspect, setAspect] = useState(tpl.defaults.aspect);
  const [duration, setDuration] = useState(tpl.defaults.duration);
  // Music Video sahaja: lagu rujukan (dipotong ikut shot sebagai @Audio1, kemudian jadi runut bunyi penuh)
  const songOn = tpl.slug === "music-video";
  const [song, setSong] = useState<{ data: string; name: string; dur: number } | null>(null);
  const [songErr, setSongErr] = useState("");
  // Bahagian lagu & lirik di skrin
  const [songPart, setSongPart] = useState<"best" | "start" | "full">("best");
  const [lyrics, setLyrics] = useState<"off" | "karaoke" | "minimal">("off");
  const [lyricsText, setLyricsText] = useState("");
  const [lipFix, setLipFix] = useState(true);
  const [myVoice, setMyVoice] = useState(false);
  const [refSong, setRefSong] = useState("");
  const refId = youtubeId(refSong);
  function pickSong(file?: File | null) {
    setSongErr("");
    if (!file) return;
    if (!file.type.startsWith("audio/")) { setSongErr("Please choose an audio file (MP3, WAV, M4A)."); return; }
    if (file.size > 20 * 1024 * 1024) { setSongErr("The song file is too large (max 20 MB)."); return; }
    const url = URL.createObjectURL(file), a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => {
      const dur = a.duration; URL.revokeObjectURL(url);
      const r = new FileReader();
      r.onload = () => {
        setSong({ data: String(r.result), name: file.name, dur });
        // Lalai: lagu penuh (sehingga 3 minit) jika ada pilihan durasi yang muat; jika tidak, bahagian terbaik
        const all = tpl.durations || TEMPLATE_DURATIONS;
        const fit = all.find((d) => d >= Math.min(dur, 180) - 0.5);
        if (fit) { setDuration(fit); setSongPart("full"); }
        else { const opts = all.filter((d) => d <= dur + 0.5); if (opts.length) setDuration(opts[opts.length - 1]); setSongPart("best"); }
      };
      r.readAsDataURL(file);
    };
    a.onerror = () => { URL.revokeObjectURL(url); setSongErr("Could not read this audio file."); };
    a.src = url;
  }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [placeMiss, setPlaceMiss] = useState(false);
  // Drama: satu slot bernama bagi setiap watak & lokasi (wajib)
  const [cast, setCast] = useState<Slot[]>([]);
  const [locs, setLocs] = useState<Slot[]>([]);
  const placeSlot = !NO_PLACE_SLOT.has(tpl.slug), placeReq = PLACE_REQUIRED.has(tpl.slug);
  const modelMax = models.find((m) => m.id === model)?.maxImages;
  const cur = models.find((m) => m.id === model);
  const lipOk = !!cur?.lipsync;
  // Resolusi: 480p ditawarkan hanya untuk model yang menyokongnya; lalai 720p
  const [res, setRes] = useState("720p");
  const resFor = (m?: { resolutions?: string[] }) => !m?.resolutions?.length ? undefined : m.resolutions.includes(res) ? res : m.resolutions.includes("720p") ? "720p" : m.resolutions[0];
  const resChoices = (cur?.resolutions || []).filter((r) => r === "480p" || r === "720p");

  const set = (k: string, v: string) => setVals((p) => ({ ...p, [k]: v }));
  // SWD Voice audio-dahulu telah dibuang: suara & bunyi daripada model video sendiri
  const nereoOn = false, sound = false, dialog = "";
  // Template drama/filem: suara daripada model video sendiri (tiada SWD Voice)
  const noVoice = NO_SWD_VOICE.has(tpl.slug);
  const [music, setMusic] = useState(false);
  const [elOn, setElOn] = useState<boolean | null>(null);
  useEffect(() => { fetch("/api/key/music", { cache: "no-store" }).then((r) => r.json()).then((d) => { setElOn(!!d.connected); if (d.connected) setMusic(true); }).catch(() => setElOn(false)); }, []);

  // Durasi lebih panjang daripada had model → beberapa shot dicantum
  const durs = cur?.durations?.length ? cur.durations : model.startsWith("veo-") ? [8] : [5, 10];
  const layout = templateLayout(model, durs, duration, !!(!noVoice && nereoOn && sound && lipOk), !noVoice && sound ? dialog : "");
  const plan = layout.plan;
  // Kredit untuk semua shot (shot pecahan dialog dua watak lebih pendek daripada shot biasa)
  const creditsFor = (m: (typeof models)[number] | undefined, r?: string) => {
    if (!m) return null;
    let t = 0;
    for (const sc of layout.secs) { const c = estimateCredits({ ...m, durations: m.durations?.length ? m.durations : durs }, sc, r); if (c == null) return null; t += c; }
    return t;
  };
  // Resolusi sebenar yang dijana oleh pelayan untuk templat (720p jika model sokong)
  const genRes = resFor(cur);
  const estCredits = creditsFor(cur, genRes);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (noVoice && (!slotsReady(cast) || !slotsReady(locs))) { setPlaceMiss(true); setErr(slotsProblem(cast, locs)); document.getElementById("tpl-refs")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (!noVoice && placeReq && !places.length) { setPlaceMiss(true); setErr("Please upload a location photo so every shot stays in the same place."); document.getElementById("tpl-refs")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: tpl.slug, inputs: Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, typeof v === "string" ? stripFences(v) : v])), ...(noVoice ? { images: cast.map((x) => x.img), places: locs.map((x) => x.img), charNames: cast.map((x) => x.name.trim()), placeNames: locs.map((x) => x.name.trim()) } : { images, places: placeSlot ? places : [] }), model, aspect, duration, resolution: genRes, sound: !noVoice && !!nereoOn && sound, dialog: !noVoice && sound ? dialog : "", music: noVoice && music && !!(nereoOn || elOn), ...(tpl.slug === "music-video" && refId ? { refSong: refSong.trim() } : {}),
          ...(songOn && song ? { song: song.data, songPart, lyrics: lyrics === "off" ? undefined : lyrics, lyricsText: lyrics === "off" ? undefined : lyricsText, myVoice, lipFix } : {}) }),
      });
      const d = await r.json();
      if (d.id) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Failed to start");
    } catch (e: any) {
      setErr(e.message); setBusy(false);
    }
  }

  const chips = (opts: string[][], cur: string, pick: (v: string) => void) => (
    <div className="flex flex-wrap gap-2">
      {opts.map(([v, l]) => (
        <button type="button" key={v} className={cn("chip", cur === v && "chip-on")} onClick={() => pick(v)}>{l}</button>
      ))}
    </div>
  );

  return (
    <form onSubmit={submit} className="mx-auto mt-10 grid max-w-5xl gap-8 lg:grid-cols-[1fr_340px]">
      <div>
        <a href="/?tab=templat" className="text-sm text-muted hover:text-white">← Templates</a>
        <div className="mb-6 mt-3 flex items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/25 via-brand-3/15 to-transparent text-4xl shadow-glow"><Icon3D slug={tpl.slug} emoji={tpl.emoji} className="h-11 w-11 text-4xl" /></span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-brand-2">Template</p>
            <h1 className="font-display text-3xl font-bold tracking-tight">{tpl.name}</h1>
            <p className="mt-0.5 text-muted">{tpl.tagline}</p>
          </div>
        </div>

        <div className="panel space-y-6 p-5 sm:p-6">
          {tpl.fields.map((f) => (
            <div key={f.key}>
              <label className="field-label">{f.type === "image" && tpl.slug !== "photo-animate" ? (placeSlot ? "Character, product & location photos" : "Character & product photos") : f.label}{f.required && <span className="text-brand"> *</span>}</label>
              {f.type === "text" && <input className="input" value={vals[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} maxLength={200} />}
              {f.type === "textarea" && <textarea className="input min-h-[110px]" rows={f.key === "prompt" ? 8 : 3} value={vals[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} maxLength={f.key === "prompt" || f.key === tpl.fields.find((x) => x.type === "textarea")?.key ? 4000 : 500} />}
              {f.type === "select" && !f.cards && chips(f.options!.map((o) => [o, o]), vals[f.key], (v) => set(f.key, v))}
              {f.type === "select" && f.cards && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {f.options!.map((o) => (
                    <button type="button" key={o} onClick={() => set(f.key, o)}
                      className={cn("group overflow-hidden rounded-2xl border text-left transition", vals[f.key] === o ? "border-brand ring-2 ring-brand/60" : "border-white/10 hover:border-white/30")}>
                      <div className="aspect-video overflow-hidden bg-white/5">
                        <img src={f.cards![o]?.img} alt={o} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                      </div>
                      <div className="px-3 py-2">
                        <div className={cn("text-sm font-medium", vals[f.key] === o ? "text-white" : "text-zinc-200")}>{o}</div>
                        {f.cards![o]?.tags && <div className="truncate text-xs text-zinc-500">{f.cards![o].tags}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {f.type === "image" && (
                tpl.slug === "photo-animate" ? (
                <div className="rounded-2xl border border-dashed border-brand/25 bg-brand/[.03] p-4">
                  <RefImages value={images} onChange={setImages}
                    hint={modelMax === 1 ? "this model only uses the first image (start frame)" : modelMax && modelMax < 9 ? `this model uses up to ${modelMax} images` : "characters, product, place or style"} />
                </div>
                ) : (
                <div id="tpl-refs">
                  {noVoice ? (
                  <NamedRefs chars={cast} setChars={(v) => { setCast(v); setPlaceMiss(false); }} places={locs} setPlaces={(v) => { setLocs(v); setPlaceMiss(false); }}
                    charMax={Math.max(1, (modelMax || 9) - 1)} missing={placeMiss} style={vals.style || ""}
                    suggest={[(vals.character || vals.who) && `CHARACTERS: ${(vals.character || vals.who).replace(/\.\s+(?=[A-Z])/g, " ; ")}`, (vals.location || vals.setting || vals.place) && `LOCATIONS: ${vals.location || vals.setting || vals.place}`].filter(Boolean).join("\n")} />
                  ) : (
                  <CastPlaceRefs chars={images} setChars={setImages} places={places} setPlaces={(v) => { setPlaces(v); if (v.length) setPlaceMiss(false); }}
                    showPlace={placeSlot} placeRequired={placeReq} maxImages={modelMax || undefined} missingPlace={placeMiss}
                    charLabel="Characters & product" charHint={modelMax === 1 ? "this model only uses the first image (start frame)" : "full-body photo per character, plus product photos"}
                    charDesc={vals.character || vals.who || vals.wearer || vals.talent || ""} placeDesc={vals.location || vals.setting || vals.place || ""} style={vals.style || ""} />
                  )}
                </div>
                )
              )}
            </div>
          ))}
          {songOn && (
            <div>
              <label className="field-label">Reference song (YouTube link) <span className="text-zinc-500">· optional, for listening only</span></label>
              <input className="input" value={refSong} maxLength={300} onChange={(e) => setRefSong(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
              {refSong.trim() && !refId && <p className="mt-1 text-xs text-red-400">This doesn&apos;t look like a YouTube link.</p>}
              {refId && (
                <div className="mt-2 aspect-video w-full max-w-md overflow-hidden rounded-xl border border-white/10">
                  <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${refId}`} title="Reference song" allow="encrypted-media; picture-in-picture" allowFullScreen />
                </div>
              )}
              <p className="mt-1 text-xs text-zinc-500">Plays in YouTube&apos;s own player and is saved with the project as a reference. It is not downloaded or used as the soundtrack — upload a song you own or have permission to use below.</p>
            </div>
          )}
          {songOn && (
            <div>
              <label className="field-label">Song (audio reference) <span className="text-zinc-500">· optional</span></label>
              <div className="rounded-2xl border border-dashed border-brand/25 bg-brand/[.03] p-4 text-sm">
                {song ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="truncate font-medium">🎵 {song.name}</span>
                    <span className="text-zinc-400">{Math.floor(song.dur / 60)}:{String(Math.round(song.dur % 60)).padStart(2, "0")}</span>
                    <audio controls src={song.data} className="h-8 max-w-full" />
                    <button type="button" className="text-zinc-400 underline" onClick={() => setSong(null)}>Remove</button>
                  </div>
                ) : (
                  <>
                    <input type="file" accept="audio/*" onChange={(e) => pickSong(e.target.files?.[0])} className="block w-full text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-brand/20 file:px-3 file:py-1.5 file:text-white" />
                    <SongMaker refId={refId} onUse={async (data) => { const b = await (await fetch(data)).blob(); pickSong(new File([b], "Original song (SWD Music).mp3", { type: "audio/mpeg" })); }} />
                  </>
                )}
                <p className="mt-2 text-zinc-400">Upload your song (MP3, WAV or M4A, max 20 MB). Shots are cut exactly on the beat and follow the song&apos;s structure — calmer story shots on the verses, big performance shots on the chorus. The singer&apos;s voice is separated from the music so the character&apos;s lips follow the vocals, and the original song becomes the soundtrack.{song ? ` Vocal separation ≈${Math.max(0.1, Math.ceil((Math.min(song.dur, songPart === "full" ? 180 : duration) / 60) * 1.7 * 10) / 10)} credits.` : " Vocal separation ≈1.7 credits per minute of song."}</p>
                {song && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field-label">Part of the song</label>
                      <select className="input" value={songPart} onChange={(e) => {
                        const v = e.target.value as typeof songPart; setSongPart(v);
                        if (v === "full") { const all = tpl.durations || TEMPLATE_DURATIONS; const fit = all.find((d) => d >= Math.min(song.dur, 180) - 0.5) ?? all[all.length - 1]; setDuration(fit); }
                      }}>
                        <option value="full">Whole song ({Math.floor(Math.min(song.dur, 180) / 60)}:{String(Math.round(Math.min(song.dur, 180) % 60)).padStart(2, "0")}{song.dur > 180 ? ", first 3 min" : ""})</option>
                        <option value="best">Best part — chorus ({duration}s, for TikTok / Reels)</option>
                        <option value="start">From the start ({duration}s)</option>
                      </select>
                      <p className="mt-1 text-xs text-zinc-500">{songPart === "full" ? "The video is as long as the song." : songPart === "best" ? "We find the most energetic part (usually the chorus) and start it on the beat. Change the length under Format." : "Uses the first part of the song. Change the length under Format."}</p>
                    </div>
                    <div>
                      <label className="field-label">Lyrics on screen</label>
                      <select className="input" value={lyrics} onChange={(e) => setLyrics(e.target.value as typeof lyrics)}>
                        <option value="off">Off</option>
                        <option value="karaoke">Karaoke — words light up as they are sung</option>
                        <option value="minimal">Minimal — soft lines at the bottom</option>
                      </select>
                      <p className="mt-1 text-xs text-zinc-500">{lyrics === "off" ? "No text on the video." : "Lyrics are heard from the separated vocals and timed word by word (≈0.4 credits per hour of audio). You can switch them off later on the project page."}</p>
                    </div>
                    <label className="sm:col-span-2 flex items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={lipFix} onChange={(e) => setLipFix(e.target.checked)} />
                      <span><b>👄 Auto lip-sync fix</b> <span className="text-zinc-400">— after the video is made, every shot is checked against the vocals. Shots where the singer&apos;s lips don&apos;t follow the song are lip-synced again automatically, then the video is put back together. Only the mouth is changed — face, outfit and scene stay the same. Only those shots are charged: ≈{LIP_RATE} Swdbot credits per second of shot (at most ≈{Math.ceil((songPart === "full" ? Math.min(song.dur, 180) : Math.min(song.dur, duration)) * LIP_RATE)} credits if every shot needs it).</span></span>
                    </label>
                    <div className="sm:col-span-2"><MyVoice songSec={Math.round(songPart === "full" ? song.dur : Math.min(song.dur, duration))} on={myVoice} setOn={setMyVoice} /></div>
                    {lyrics !== "off" && (
                      <div className="sm:col-span-2">
                        <label className="field-label">Song lyrics <span className="text-zinc-500">· optional, for correct spelling</span></label>
                        <textarea className="input min-h-[90px]" value={lyricsText} maxLength={6000} onChange={(e) => setLyricsText(e.target.value)} placeholder="Paste the lyrics here so every word is spelled exactly as you wrote it" />
                      </div>
                    )}
                  </div>
                )}
                {songErr && <p className="mt-1 text-red-400">{songErr}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="glass space-y-5 rounded-3xl p-5">
          <div>
            <label className="field-label">Format</label>
            {chips([["9:16", "Vertical"], ["16:9", "Landscape"], ["1:1", "Square"]], aspect, setAspect)}
          </div>
          <div>
            <label className="field-label">Duration</label>
            {chips((tpl.durations || TEMPLATE_DURATIONS).map((d) => [String(d), durLabel(d)]), String(duration), (v) => setDuration(Number(v)))}
            <p className="mt-2 text-[11px] text-zinc-400">
              {plan.multi
                ? layout.split
                  ? <>🎞️ {layout.secs.length} shots ({layout.secs.join(" + ")} sec = {layout.total} sec), stitched into one video · two characters talk, so each speaker gets their own short shot and the lips match.</>
                  : <>🎞️ {plan.shots} shots × {plan.sec} sec{plan.total !== duration ? ` (= ${plan.total} sec)` : ""}, rendered separately and stitched into one video{plan.dialog ? " · one dialogue line per shot for lip-sync" : ""}.</>
                : plan.sec !== duration ? <>This engine makes {plan.sec} sec in one shot.</> : <>One shot of {plan.sec} sec.</>}
              {estCredits != null && (cur?.wallet
                ? <> ≈<b className="text-zinc-200">{Math.ceil(estCredits)} credits @ 480p</b> (SWD Cinema; failed shots are retried automatically at no cost).</>
                : <> ≈<b className="text-zinc-200">{Number(estCredits.toFixed(2))} credits{genRes ? ` @ ${genRes}` : ""}</b> (Swdbot price list; a larger amount is held briefly while generating and the difference is refunded).</>)}
              {estCredits != null && <> + <b className="text-zinc-200">{VIDEO_FEE} credits</b> Director service fee, charged once when the finished video is ready (not charged if it fails).</>}
            </p>
          </div>
          {resChoices.includes("480p") && resChoices.length > 1 && (
            <div>
              <label className="field-label">Resolution</label>
              {chips(resChoices.map((r) => [r, r === "480p" ? "480p · cheaper" : r]), genRes || "720p", setRes)}
            </div>
          )}
          <div>
            <label className="field-label">AI engine</label>
            <select className="input [color-scheme:dark]" value={model} onChange={(e) => setModel(e.target.value)}>
              {Array.from(new Set(models.map((m) => m.group || "Model"))).map((g) => (
                <optgroup key={g} label={g}>
                  {models.filter((m) => (m.group || "Model") === g).map((m) => <option key={m.id} value={m.id}>{m.label}{(() => { const r = resFor(m); const c = creditsFor(m, r); return c != null ? ` · ≈${m.wallet ? Math.ceil(c) : Number(c.toFixed(2))} ${m.wallet ? m.wallet + " " : ""}credits${r ? ` @ ${r}` : ""}` : ""; })()}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          {noVoice ? (
            <div className="space-y-2">
              <p className="rounded-2xl border border-sky-400/25 bg-sky-400/[.06] p-3 text-[12px] text-sky-100">🔊 Drama videos use the <b>video model&apos;s own voices</b>, sound effects and ambience — generated together with the picture for the most consistent result. Write the dialogue in the story/prompt above.</p>
              {elOn ? (
                <label className="flex items-start gap-2 rounded-2xl border border-brand/25 bg-brand/[.06] p-3 text-sm">
                  <input type="checkbox" className="mt-1" checked={music} onChange={(e) => setMusic(e.target.checked)} />
                  <span><b>🎵 Background music by SWD Music</b> <span className="text-zinc-400">— one instrumental-only track composed for the video&apos;s mood, lowered automatically when characters speak{elOn ? "; new sound effects & ambience for every shot are made by SWD Music too, keeping only the dialogue from the video model" : ""} (≈{Math.round((musicCredits(layout.total) + sfxCredits(layout.total)) * 100) / 100} Swdbot credits).</span></span>
                </label>
              ) : elOn === false ? (
                <p className="text-xs text-zinc-500">🎵 Background music is not available right now.</p>
              ) : null}
            </div>
          ) : null}
          {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
          <ShimmerButton disabled={busy}>{busy ? "Sending…" : "🎬 Generate Video"}</ShimmerButton>
        </div>

        {tpl.skeleton && (
          <div className="panel border-dashed border-brand/30 p-5">
            <p className="font-semibold">💬 Want to discuss it first?</p>
            <p className="mt-1 text-sm text-muted">ChatGPT asks you a few questions one at a time and builds the prompt (and CAST list) — then paste it back here and press Generate Video. <a href="/sambung" className="text-brand-2 underline-offset-4 hover:underline">How to connect</a></p>
            <div className="mt-4 grid gap-2">
              <button type="button" className="btn-ghost" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(buildBrief(tpl, vals, aspect, nereoOn && sound ? { sec: duration } : undefined))}`, "_blank")}>Discuss with ChatGPT</button>
              <button type="button" className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(buildBrief(tpl, vals, aspect, nereoOn && sound ? { sec: duration } : undefined)); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "✓ Copied" : "Copy instructions"}</button>
            </div>
          </div>
        )}
      </aside>
    </form>
  );
}
