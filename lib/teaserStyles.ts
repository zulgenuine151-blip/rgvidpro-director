// Teaser Styles — 12 gaya teaser/trailer ASLI kita sendiri (diilhamkan daripada JENIS teaser yang popular;
// tiada template, footage, nama atau reka bentuk pihak ketiga disalin). Setiap gaya: arah footage AI,
// rupa kad tajuk (tipografi animasi di pelayan), gred warna, kit bunyi & skor muzik.
import type { Field, Template } from "./templates";

export type CardLook = "slam" | "cinematic" | "glitch" | "neon" | "clean";
export type SfxKit = "impact" | "epic" | "glitch" | "neon" | "soft";

export interface TeaserStyle {
  slug: string; name: string; emoji: string; tagline: string;
  look: CardLook; sfx: SfxKit;
  font: string; color: string; accent: string; // warna #RRGGBB
  grade: { contrast: number; saturation: number; gamma?: number; tint?: "teal" | "warm" | "cold" | "mono" | "none"; grain: number; letterbox: boolean };
  shot: number; // panjang shot pilihan (s) — teaser laju guna shot pendek
  footage: string; // arah visual footage AI
  music: string; // skor SWD Music
  lines: string[]; // tagline lalai jika pengguna tidak menulis
  release: string;
}

export const TEASER_STYLES: TeaserStyle[] = [
  { slug: "teaser-action", name: "Action Teaser", emoji: "💥", tagline: "Hard cuts, heavy impacts, unstoppable momentum",
    look: "slam", sfx: "impact", font: "Anton", color: "#FFFFFF", accent: "#FF3B1F",
    grade: { contrast: 1.14, saturation: 0.92, tint: "teal", grain: 7, letterbox: true }, shot: 5,
    footage: "high-octane action teaser: fast dynamic camera, explosive moments, sparks and debris, running, fighting and chasing, shaky handheld energy, speed ramps, dramatic slow-motion impacts, gritty urban or industrial setting",
    music: "aggressive hybrid action trailer score: pounding taiko and synth drums, distorted bass hits, rising tension, brutal braams on the cuts, big final hit then silence",
    lines: ["NO RULES", "NO MERCY", "NO WAY BACK"], release: "COMING SOON" },
  { slug: "teaser-glitch", name: "Crack & Glitch Teaser", emoji: "⚡", tagline: "Fractured, glitching, electric — tension that breaks the screen",
    look: "glitch", sfx: "glitch", font: "Orbitron", color: "#FFFFFF", accent: "#00E5FF",
    grade: { contrast: 1.16, saturation: 0.8, tint: "cold", grain: 9, letterbox: true }, shot: 5,
    footage: "edgy glitch teaser: unstable flickering light, cracked glass and fractured surfaces, strobing neon, distorted reflections, characters in tense close-ups, fast unsettling camera moves, dark contemporary setting",
    music: "dark glitch-hop trailer score: stuttering digital beats, bit-crushed bass, sharp glitch hits, rising static, a final distorted impact",
    lines: ["SOMETHING IS WRONG", "THE SYSTEM IS BREAKING", "AND IT'S COMING FOR YOU"], release: "COMING SOON" },
  { slug: "teaser-mystery", name: "Mystery Trailer", emoji: "🕯️", tagline: "Fog, silhouettes and secrets — reveal almost nothing",
    look: "cinematic", sfx: "soft", font: "Cinzel", color: "#EDE6D6", accent: "#9DB4C0",
    grade: { contrast: 1.1, saturation: 0.7, tint: "cold", grain: 8, letterbox: true }, shot: 6,
    footage: "mysterious thriller teaser: thick fog, silhouettes in doorways, flickering lamps, a hand reaching for an old object, a partial face in shadow, slow ominous push-ins, empty corridors and forests at night, reveal very little",
    music: "mysterious minimal trailer score: low drones, distant music box, heartbeat pulses, eerie silences, one sharp hit before a cut to black",
    lines: ["EVERY HOUSE HAS A SECRET", "THIS ONE", "REMEMBERS"], release: "COMING SOON" },
  { slug: "teaser-epic", name: "Epic Fire Blockbuster", emoji: "🔥", tagline: "Massive scale, fire and embers, a hero rising",
    look: "cinematic", sfx: "epic", font: "Cinzel", color: "#FFE3B0", accent: "#FF7A1A",
    grade: { contrast: 1.15, saturation: 1.05, tint: "warm", grain: 6, letterbox: true }, shot: 6,
    footage: "epic blockbuster teaser: massive scale, burning battlefield or city, flying embers and sparks, a lone hero silhouetted against fire, sweeping crane and drone shots, dramatic slow motion, volumetric light through smoke",
    music: "epic orchestral blockbuster trailer: huge choir, brass, massive percussion, rising strings, thunderous braams, a colossal final hit",
    lines: ["ONE WARRIOR", "ONE PROMISE", "ONE LAST STAND"], release: "IN CINEMAS SOON" },
  { slug: "teaser-drama", name: "Dramatic Teaser", emoji: "🎭", tagline: "Emotional close-ups, piano and strings, a story that hurts",
    look: "cinematic", sfx: "soft", font: "Cinzel", color: "#F4EFE6", accent: "#C9A46B",
    grade: { contrast: 1.06, saturation: 0.88, tint: "warm", grain: 6, letterbox: true }, shot: 7,
    footage: "emotional drama teaser: intimate close-ups of faces and hands, tears held back, rain on a window, a family table, golden hour light, quiet meaningful glances, slow gentle camera, natural realistic performances",
    music: "emotional drama trailer score: solo piano building with soft strings, swelling to a heartfelt peak, then a quiet final note",
    lines: ["SOME PROMISES", "ARE MEANT TO BE KEPT", "NO MATTER THE COST"], release: "COMING SOON" },
  { slug: "teaser-vengeance", name: "Vengeance Thriller", emoji: "🗡️", tagline: "Rain, shadows and a debt to be paid",
    look: "slam", sfx: "impact", font: "Bebas Neue", color: "#F2F2F2", accent: "#B3001B",
    grade: { contrast: 1.18, saturation: 0.6, tint: "cold", grain: 8, letterbox: true }, shot: 5,
    footage: "dark revenge thriller teaser: night rain, neon reflections on wet streets, a determined figure lacing up boots or walking slowly through the rain, intense stares, a burning photograph, tense standoffs, deep shadows",
    music: "dark revenge thriller score: brooding cello, ticking clock, low pulses, sudden heavy hits, a final deafening impact",
    lines: ["THEY TOOK EVERYTHING", "NOW", "IT'S HIS TURN"], release: "COMING SOON" },
  { slug: "teaser-titles", name: "Titles Teaser", emoji: "🔠", tagline: "Bold words hit on every beat — the typography is the star",
    look: "slam", sfx: "impact", font: "Bebas Neue", color: "#FFFFFF", accent: "#FFD400",
    grade: { contrast: 1.12, saturation: 0.95, tint: "none", grain: 5, letterbox: false }, shot: 4,
    footage: "punchy title-driven teaser footage: quick striking single images, strong silhouettes, dramatic light flashes, bold graphic compositions with clean negative space for text, each shot one clear powerful moment",
    music: "punchy rhythmic trailer score: tight drums and stomps, hard hits on every beat, risers into each hit, a big final slam",
    lines: ["THIS YEAR", "ONE STORY", "WILL CHANGE", "EVERYTHING"], release: "COMING SOON" },
  { slug: "teaser-tech", name: "Digital Tech Teaser", emoji: "💠", tagline: "Data, HUDs and neon blue — the future is loading",
    look: "glitch", sfx: "glitch", font: "Orbitron", color: "#E8FBFF", accent: "#2EA8FF",
    grade: { contrast: 1.1, saturation: 0.95, tint: "cold", grain: 4, letterbox: false }, shot: 5,
    footage: "futuristic technology teaser: holographic interfaces, flowing data particles, circuit macro shots, a person in a dark room lit by blue screens, sleek devices, server corridors, smooth precise camera moves",
    music: "futuristic tech trailer score: pulsing synth arpeggios, deep sub bass, digital glitches, rising build to a clean powerful hit",
    lines: ["THE FUTURE", "IS ALREADY HERE", "ARE YOU READY?"], release: "LAUNCHING SOON" },
  { slug: "teaser-event", name: "Event Teaser", emoji: "🎤", tagline: "Lights, crowd and countdown — build the hype for your event",
    look: "slam", sfx: "impact", font: "Anton", color: "#FFFFFF", accent: "#7C4DFF",
    grade: { contrast: 1.1, saturation: 1.12, tint: "none", grain: 3, letterbox: false }, shot: 4,
    footage: "big event hype teaser: stage lights sweeping a cheering crowd, performers backstage getting ready, confetti, spotlights, close-ups of excited faces, drone shot of the venue, energetic fast camera",
    music: "high-energy event hype music: big drums, risers and drops, crowd cheers, hard hits on the cuts",
    lines: ["ONE NIGHT", "ONE STAGE", "BE THERE"], release: "TICKETS ON SALE NOW" },
  { slug: "teaser-neon", name: "Neon Party Teaser", emoji: "🪩", tagline: "Glowing neon, dancing crowd, the night comes alive",
    look: "neon", sfx: "neon", font: "Bebas Neue", color: "#FF4FD8", accent: "#3DF5FF",
    grade: { contrast: 1.12, saturation: 1.25, tint: "none", grain: 3, letterbox: false }, shot: 4,
    footage: "neon party teaser: glowing pink and cyan neon lights, dancers in silhouette, mirror ball reflections, smoke and lasers, slow-motion hair flips, DJ hands on the deck, vibrant nightlife energy",
    music: "neon nightlife party track: groovy synthwave and house beat, filtered build, euphoric drop, sparkling synth stabs",
    lines: ["THE NIGHT", "BELONGS TO US"], release: "THIS SATURDAY" },
  { slug: "teaser-travel", name: "Travel Teaser", emoji: "🌍", tagline: "Drone views, golden light and wanderlust",
    look: "clean", sfx: "soft", font: "Inter", color: "#FFFFFF", accent: "#FFC857",
    grade: { contrast: 1.05, saturation: 1.12, tint: "warm", grain: 2, letterbox: true }, shot: 5,
    footage: "cinematic travel teaser: sweeping drone shots over beaches, mountains and old towns, a traveller walking into golden light, local food and markets, waves and sunsets, smooth gimbal moves and quick whip transitions",
    music: "uplifting adventurous travel music: driving acoustic guitar and drums, warm build, joyful peak",
    lines: ["NEW PLACES", "NEW STORIES", "YOUR NEXT ADVENTURE"], release: "COMING SOON" },
  { slug: "teaser-inspire", name: "Inspire Trailer", emoji: "🌅", tagline: "Sunrise, struggle and triumph — a story that lifts people up",
    look: "clean", sfx: "epic", font: "Inter", color: "#FFFFFF", accent: "#FFB703",
    grade: { contrast: 1.07, saturation: 1.0, tint: "warm", grain: 4, letterbox: true }, shot: 6,
    footage: "inspirational trailer: sunrise over a city or hills, someone training or working hard before dawn, failing and getting back up, hands and determined eyes in close-up, community cheering, a triumphant final moment in golden light",
    music: "inspirational trailer score: hopeful piano and strings growing into full orchestra with drums, triumphant climax",
    lines: ["EVERY DREAM", "STARTS WITH", "ONE STEP"], release: "COMING SOON" },
];

export const TEASER_SLUGS = new Set(TEASER_STYLES.map((s) => s.slug));
export const teaserStyle = (slug: string) => TEASER_STYLES.find((s) => s.slug === slug);
export const TEASER_GROUP = "Teaser Styles";
export const TEASER_DURATIONS = [15, 20, 30, 45, 60];
/** Kad penutup (tajuk + tarikh tayangan) ditambah selepas footage */
export const TEASER_END_SEC = 5.6;

export function teaserLines(v: Record<string, string>, st: TeaserStyle): string[] {
  const own = (v.taglines || "").split(/\n|\/|\|/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
  return (own.length ? own : st.lines).map((x) => x.slice(0, 48));
}

const QUALITY = "Smooth natural motion, coherent anatomy, stable consistent subject, high detail, no text, no letters, no captions, no logos, no watermark.";

function build(st: TeaserStyle): Template & { group: string } {
  const fields: Field[] = [
    { key: "title", label: "Title (film, show, event or product)", type: "text", placeholder: "e.g. Bayangan Kampung Lama", required: true },
    { key: "story", label: "What is it about? (what we should glimpse)", type: "textarea", placeholder: "e.g. a girl returns to her late grandmother's village and finds a door that should not exist", required: true },
    { key: "taglines", label: "Title cards — one line each, up to 4 (optional)", type: "textarea", placeholder: st.lines.join("\n") },
    { key: "release", label: "Release / date line", type: "text", placeholder: `e.g. ${st.release} · RAYA 2027` },
    { key: "credit", label: "Presented by (optional)", type: "text", placeholder: "e.g. SWD STUDIOS PRESENTS" },
    { key: "image", label: "Character & location images (optional)", type: "image" },
  ];
  return {
    slug: st.slug, name: st.name, emoji: st.emoji, tagline: st.tagline, group: TEASER_GROUP, badge: "New", cover: `/api/tpl-img/${st.slug}`,
    defaults: { model: "happywan-pe", aspect: "16:9", duration: 30, resolution: "720p" },
    durations: TEASER_DURATIONS,
    fields,
    buildPrompt: (v) =>
      `${st.footage}. Teaser footage for "${v.title}": ${v.story}. ` +
      `Show fragments, not the whole story: striking moments that build curiosity. Leave the frame free of any written words — title cards are added later. ` +
      `Cinematic look, anamorphic lens, rich grading, film grain. ${QUALITY}`,
  };
}

export const TEASER_TEMPLATES = TEASER_STYLES.map(build);

/** Teaser: shot pendek & banyak (rentak laju) — durasi model terkecil yang ≥ 4 s, sekurang-kurangnya 3 shot. */
export function teaserPlan(durations: number[], want: number, shot: number) {
  const ds = (durations.length ? durations : [5, 10]).filter((d) => d >= 4).sort((a, b) => a - b);
  const sec = ds.find((d) => d >= Math.min(shot, 5)) ?? ds[0] ?? 5;
  const shots = Math.max(3, Math.round(want / sec));
  return { shots, sec, total: shots * sec, multi: true, dialog: false };
}

/** Arah setiap shot teaser: serpihan yang membina rasa ingin tahu, bukan cerita penuh. */
export function teaserBeat(k: number, n: number): string {
  if (k === 0) return "TEASER SHOT 1 — atmospheric establishing image of the world: slow, mysterious, sets the mood.";
  if (k === n - 1) return "FINAL TEASER SHOT — the single most striking, iconic image of the whole teaser (the main subject in a powerful moment), held strong before the cut to black.";
  const mids = [
    "TEASER SHOT — a striking close-up detail that hints at the story (hands, eyes, an object).",
    "TEASER SHOT — movement and rising tension: the main subject in motion, dynamic camera.",
    "TEASER SHOT — a wide, beautiful composition that shows the scale of the world.",
    "TEASER SHOT — a sudden dramatic moment or reveal, then cut.",
    "TEASER SHOT — an emotional reaction or intense stare in close-up.",
    "TEASER SHOT — a fast energetic action beat with speed and impact.",
  ];
  return mids[(k - 1) % mids.length];
}
