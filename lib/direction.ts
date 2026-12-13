// Arahan pengarah setiap babak: senarai shot, pencahayaan, lakonan, bunyi, muzik, VFX.
// Diisi automatik ikut genre, masa, kedudukan babak dalam cerita dan kata kunci babak; pengguna boleh ubah.

export interface Direction { shots: string; light: string; acting: string; sfx: string; music: string; vfx: string }
export const DIR_FIELDS: { key: keyof Direction; label: string; hint: string }[] = [
  { key: "shots", label: "🎥 Shots & camera angles", hint: "E.g. wide establishing, drone descending → medium dolly-in → close-up" },
  { key: "light", label: "💡 Lighting & colour", hint: "E.g. golden hour, warm light from the window, soft shadows" },
  { key: "acting", label: "🎭 Acting & blocking", hint: "E.g. Amir walks slowly to the window, eyes welling up" },
  { key: "sfx", label: "🔊 SFX & ambience", hint: "E.g. rain on the roof, distant motorbike engine, ticking clock" },
  { key: "music", label: "🎵 Music", hint: "E.g. soft piano fades in, swelling at the end" },
  { key: "vfx", label: "✨ VFX", hint: "E.g. thin mist, floating dust, slow-motion — or 'none'" },
];
export const emptyDir = (): Direction => ({ shots: "", light: "", acting: "", sfx: "", music: "", vfx: "" });

type Role = "opening" | "intro" | "conflict" | "twist" | "climax" | "ending";
function roleOf(i: number, n: number): Role {
  if (i === 0) return "opening";
  if (i === n - 1) return "ending";
  const r = i / (n - 1);
  if (r >= 0.68) return "climax";
  if (r >= 0.5) return "twist";
  if (r >= 0.3) return "conflict";
  return "intro";
}

const SHOTS: Record<Role, string[]> = {
  opening: ["extreme wide establishing shot, slow drone/crane descending into the location", "wide shot, slow dolly-in toward the main character", "medium close-up introducing the character's face, shallow depth of field"],
  intro: ["medium two-shot at eye level, steady tripod", "over-the-shoulder shot during the conversation", "insert close-up on a meaningful detail (hands, object)"],
  conflict: ["medium shot, handheld with subtle shake", "low-angle shot on the source of pressure or threat", "tight close-up on worried eyes"],
  twist: ["slow push-in on the face as realisation hits", "reveal shot using rack focus from foreground to background", "slightly tilted (Dutch angle) reaction shot"],
  climax: ["dynamic handheld tracking shot following the action", "low-angle hero shot", "extreme close-up on the eyes, quick intercut between characters"],
  ending: ["static close-up on the emotional reaction", "slow pull-back to a wide shot", "high-angle crane/drone rising away, hold on the final frame"],
};
const GENRE_LIGHT: Record<string, string> = {
  Drama: "soft motivated natural light, warm skin tones, gentle contrast",
  Romance: "warm golden backlight, soft bloom, creamy shallow depth of field",
  Comedy: "bright even high-key lighting, saturated cheerful colours",
  Thriller: "low-key lighting, hard shadows, cool teal tones",
  Action: "high-contrast lighting, strong rim light, punchy colours",
  Horror: "very low-key light, flickering practical lamps, cold blue-green tint, deep shadows",
  Inspirational: "bright hopeful sunlight, gentle lens flare, warm tones",
  Family: "warm cosy practical light, soft and natural",
};
const GENRE_MUSIC: Record<string, string> = {
  Drama: "soft piano with strings", Romance: "gentle acoustic guitar and piano", Comedy: "light bouncy pizzicato",
  Thriller: "pulsing low synth, rising tension", Action: "driving percussion and epic orchestra", Horror: "dissonant drones, no clear melody",
  Inspirational: "uplifting orchestral build", Family: "warm acoustic melody",
};
const MUSIC_CHOICE: Record<string, string> = {
  "No music": "no music, natural sound only",
  "Sad piano & strings": "melancholic piano and strings",
  "Cinematic orchestra": "cinematic orchestral score",
  "Traditional Malay": "traditional Malay instruments (gambus, rebana, seruling)",
  "Modern / electronic": "modern electronic beat",
};
const GENRE_VFX: Record<string, string> = {
  Horror: "subtle drifting mist, flickering lights, a faint shadow at the edge of frame",
  Action: "dust and debris, sparks, brief slow-motion on the key impact",
  Thriller: "subtle lens distortion at moments of tension",
  Inspirational: "light rays through the air, gentle lens flare",
};
const GENRE_SFX: Record<string, string> = {
  Horror: "creaking wood, distant whispers, low rumbling drone",
  Action: "whooshes, impacts, heavy footsteps",
  Comedy: "playful light stingers on the funny beats",
  Thriller: "ticking clock, tense breathing",
};
const ACTING: Record<Role, string> = {
  opening: "natural, relaxed performance that shows who the character is",
  intro: "warm natural interaction, small believable gestures",
  conflict: "tense body language, restless hands, avoiding eye contact",
  twist: "frozen moment of shock, breath catches, slow realisation",
  climax: "raw emotion at its peak — trembling voice, tears or anger, fast breathing",
  ending: "quiet, lingering emotion; let the moment breathe",
};

// Kata kunci dalam babak → bunyi, cahaya & kesan yang sesuai
const KEYS: { re: RegExp; sfx?: string; light?: string; vfx?: string }[] = [
  { re: /hujan|ribut|rain/i, sfx: "rain on rooftops, distant thunder", light: "wet reflections, overcast diffused light", vfx: "falling rain" },
  { re: /malam|night|gelap/i, light: "night scene, moonlight with warm practical lamps" },
  { re: /senja|maghrib|sunset/i, light: "golden-hour sunset glow" },
  { re: /pantai|laut|beach|sea/i, sfx: "waves and seagulls, sea breeze" },
  { re: /kampung|sawah|hutan|kebun/i, sfx: "birds, crickets, rustling leaves" },
  { re: /\bkl\b|kuala lumpur|bandar|jalan raya|trafik|city/i, sfx: "city traffic, horns in the distance" },
  { re: /mamak|kedai|pasar|restoran|kafe|cafe/i, sfx: "crowd chatter, clinking cups and plates" },
  { re: /hospital|wad|klinik/i, sfx: "heart monitor beeps, quiet corridor echo", light: "cold fluorescent light" },
  { re: /kereta|motor|lori|car/i, sfx: "engine idling, car doors closing" },
  { re: /pejabat|office/i, sfx: "keyboard typing, air-conditioner hum", light: "cool overhead office light" },
  { re: /masjid|surau|azan/i, sfx: "distant azan echoing" },
  { re: /lari|kejar|bergaduh|lawan|run|chase|fight/i, sfx: "running footsteps, heavy breathing" },
  { re: /menangis|sedih|cry/i, sfx: "soft sobbing, quiet room tone" },
  { re: /api|terbakar|letupan|fire|explosion/i, sfx: "crackling fire", vfx: "fire, smoke and embers" },
  { re: /mimpi|imbas kembali|flashback|kenangan/i, vfx: "dreamy soft glow, slightly desaturated flashback look", light: "hazy diffused light" },
  { re: /pintu|door/i, sfx: "door creak and close" },
];

const join = (...a: (string | undefined | false)[]) => a.filter(Boolean).join("; ");

export function autoDirect(o: { text: string; i: number; n: number; sec: number; answers: Partial<Record<string, string>> }): Direction {
  const a = o.answers;
  const genre = (a.genre || "Drama").trim();
  const role = roleOf(o.i, o.n);
  const count = o.sec >= 20 ? 3 : 2;
  let list = SHOTS[role].slice(0, count);
  if (genre === "Horror" && role !== "opening") list = [...list.slice(0, count - 1), "slow creeping POV shot"];
  if (genre === "Comedy" && role !== "climax") list = [list[0], "static wide framing to let the comic timing play", ...list.slice(1)].slice(0, count);
  const per = Math.round(o.sec / count);
  const shots = list.map((s, k) => `Shot ${k + 1} (${k * per}-${k === count - 1 ? o.sec : (k + 1) * per}s): ${s}`).join(" → ");

  const hits = KEYS.filter((k) => k.re.test(o.text));
  const time = (a.time || "").trim();
  const timeLight = time === "Day" ? "daylight" : time === "Dusk" ? "golden-hour sunset" : time === "Night" ? "night with moonlight and practical lamps"
    : time.startsWith("Mixed") ? (role === "climax" || role === "ending" ? "night with practical lamps" : "daylight") : "";
  const ending = (a.ending || "").trim();
  const roleLight = role === "climax" ? "contrast pushed higher" : role === "ending"
    ? (ending === "Sad" ? "fading, desaturated light" : ending === "Happy" ? "light brightening and warming" : "soft lingering light") : "";
  const light = join(hits.find((h) => h.light)?.light, timeLight, GENRE_LIGHT[genre] || GENRE_LIGHT.Drama, roleLight);

  const roleSfx = role === "climax" ? "heartbeat rising under the action" : role === "twist" ? "sudden silence, then a low boom on the reveal" : role === "opening" ? "establishing ambience of the place" : "";
  const sfx = join(...hits.filter((h) => h.sfx).slice(0, 2).map((h) => h.sfx), GENRE_SFX[genre], roleSfx) || "natural room tone and subtle foley";

  const pick = (a.music || "").trim();
  const base = MUSIC_CHOICE[pick] || GENRE_MUSIC[genre] || GENRE_MUSIC.Drama;
  const music = pick === "No music" ? base : join(base, role === "opening" ? "fading in gently" : role === "climax" ? "swelling to its peak" : role === "ending" ? "resolving and fading out" : "kept low under the scene");

  const vfx = join(...hits.filter((h) => h.vfx).slice(0, 2).map((h) => h.vfx), GENRE_VFX[genre]) || "none — practical, realistic look";
  const acting = join(ACTING[role], genre === "Comedy" ? "expressive faces and comic timing" : "");
  return { shots, light, acting, sfx, music, vfx };
}

// Nota pengarah untuk prompt model video
export function directionPrompt(d?: Partial<Direction>, audio = true) {
  if (!d) return "";
  const p = [
    d.shots?.trim() && `Shot list & camera: ${d.shots.trim()}.`,
    d.light?.trim() && `Lighting & colour: ${d.light.trim()}.`,
    d.acting?.trim() && `Performance & blocking: ${d.acting.trim()}.`,
    d.vfx?.trim() && !/^(none|tiada|-)/i.test(d.vfx.trim()) && `Visual effects: ${d.vfx.trim()}.`,
    audio && d.sfx?.trim() && `Sound design: ${d.sfx.trim()}.`,
    // Muzik TIDAK dihantar kepada model video — muzik latar hanya dari SWD Music (ElevenLabs), guna nota ini
  ].filter(Boolean);
  return p.length ? `Director's notes — ${p.join(" ")}` : "";
}

// "Shot: … | Cahaya: … | SFX: …" dari rancangan Claude/ChatGPT
const ALIAS: [RegExp, keyof Direction][] = [
  [/^(shot|shots|kamera|camera|sudut|angle)$/i, "shots"],
  [/^(cahaya|pencahayaan|lighting|light|warna)$/i, "light"],
  [/^(lakonan|acting|blocking|aksi watak)$/i, "acting"],
  [/^(sfx|bunyi|sound|ambien|ambience)$/i, "sfx"],
  [/^(muzik|music|lagu)$/i, "music"],
  [/^(vfx|kesan|kesan khas|effects?)$/i, "vfx"],
];
export function splitDirection(seg: string): { key: keyof Direction; value: string } | null {
  const m = /^\s*([\p{L} ]{2,20}?)\s*[:\-–]\s*(.+)$/u.exec(seg);
  if (!m) return null;
  const hit = ALIAS.find(([re]) => re.test(m[1].trim()));
  return hit ? { key: hit[1], value: m[2].trim() } : null;
}

export function cleanDir(x: unknown): Direction {
  const d = emptyDir();
  if (x && typeof x === "object") for (const f of DIR_FIELDS) d[f.key] = String((x as any)[f.key] || "").trim().slice(0, 400);
  return d;
}

// Prompt SWD Voice untuk satu babak: dialog bertempoh, SFX, ambien & muzik dalam satu campuran
export function audioPrompt(o: { sec: number; text: string; line?: string; dir?: Partial<Direction>; lang?: string; voices?: { name: string }[]; voiceNotes?: string; i: number; n: number }) {
  const lang = o.lang || "the same language the lines are written in";
  const voices = (o.voices || []).filter((v) => v.name.trim());
  const parts = (o.line || "").split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
  const start = 1, end = Math.max(start + 1, o.sec - 1.5);
  const step = parts.length ? (end - start) / parts.length : 0;
  const speech = parts.map((p, k) => {
    const m = /^([^:："]{1,30})\s*[:：]\s*(.+)$/.exec(p);
    const who = m ? m[1].trim() : "";
    const said = (m ? m[2] : p).trim();
    const vi = voices.findIndex((v) => who && v.name.trim().toLowerCase() === who.toLowerCase());
    const narr = /narator|narrator|naratif|suara latar/i.test(who);
    const speaker = narr ? "An off-screen narrator (calm, clear voice-over)" : who ? `${who}${vi >= 0 ? ` (voice @audio${vi + 1})` : ""}` : "The character";
    const a = (start + k * step).toFixed(1), b = (start + (k + 1) * step - 0.3).toFixed(1);
    return `[${a}s:${b}s] ${speaker} says in ${lang}: ${said}`;
  });
  return [
    `Audio for scene ${o.i + 1} of ${o.n} of a short film, exactly ${o.sec} seconds, as one natural mix.`,
    `Scene: ${o.text.slice(0, 700)}`,
    speech.length ? `Dialogue (natural native pronunciation for the language, emotion matching the scene; say only these lines, each inside its time window):\n${speech.join("\n")}` : "No speech in this scene.",
    o.voiceNotes?.trim() ? `Keep every character's voice identical in all scenes: ${o.voiceNotes.trim().slice(0, 400)}` : "",
    o.dir?.sfx?.trim() ? `Sound effects & ambience: ${o.dir.sfx.trim()}.` : "Subtle natural ambience and foley.",
    "No music, no score, no song — voices, sound effects and ambience only (music is added separately).",
  ].filter(Boolean).join("\n").slice(0, 3000);
}
