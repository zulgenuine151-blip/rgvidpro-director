// Jana Lagu Asli (Music Video): gaya lagu → tag gaya (Bahasa Inggeris, tanpa nama artis) & pelan komposisi berlirik.
// Gaya boleh dipadankan dengan lagu rujukan; melodi & lirik sentiasa baharu.

/** Harga lagu asli (kredit Swdbot seminit) — boleh diubah melalui env SONG_CREDITS_PER_MIN */
export const SONG_CREDITS_PER_MIN = Number(process.env.SONG_CREDITS_PER_MIN) > 0 ? Number(process.env.SONG_CREDITS_PER_MIN) : 4;
export const songCost = (sec: number, perMin = SONG_CREDITS_PER_MIN) => Math.max(0.5, Math.ceil((sec / 60) * perMin * 10) / 10);

export const SONG_GENRES: { id: string; label: string; styles: string[] }[] = [
  { id: "balada-melayu", label: "Balada Melayu", styles: ["Malay ballad", "Malaysian pop ballad", "emotional", "piano", "lush strings"] },
  { id: "dangdut", label: "Dangdut / Joget", styles: ["dangdut", "Malay joget", "kendang hand drums", "bouncy syncopated rhythm", "suling flute", "festive"] },
  { id: "rock-kapak", label: "Rock Kapak 80an", styles: ["1980s Malay rock", "power ballad", "distorted electric guitar solo", "big drums", "high belting vocals"] },
  { id: "nasyid-raya", label: "Nasyid / Raya", styles: ["nasyid", "festive Malay song", "warm vocal harmonies", "kompang hand drums", "joyful"] },
  { id: "pop-melayu", label: "Pop Melayu", styles: ["Malay pop", "modern pop", "catchy chorus", "polished production"] },
  { id: "irama-tradisional", label: "Irama Tradisional", styles: ["traditional Malay music", "gamelan", "rebab", "gendang", "serene"] },
  { id: "keroncong", label: "Keroncong Retro", styles: ["keroncong", "retro", "ukulele cak and cuk", "cello pizzicato", "gentle swing"] },
  { id: "hip-hop", label: "Hip-Hop", styles: ["hip hop", "boom bap drums", "rap verses", "melodic hook"] },
  { id: "emo-rnb", label: "R&B", styles: ["contemporary R&B", "smooth", "soulful vocals", "808 bass"] },
  { id: "rock-metal", label: "Rock / Metal", styles: ["hard rock", "heavy guitars", "powerful drums", "anthemic"] },
  { id: "edm-festival", label: "EDM", styles: ["EDM", "festival dance", "big synth drop", "four on the floor"] },
  { id: "phonk-drift", label: "Phonk", styles: ["phonk", "cowbell melody", "distorted 808", "dark"] },
  { id: "acoustic-forest", label: "Akustik / Folk", styles: ["acoustic folk", "fingerpicked acoustic guitar", "intimate", "warm"] },
  { id: "jazz", label: "Jazz", styles: ["jazz", "smooth jazz", "upright bass", "brushed drums", "piano"] },
  { id: "latin", label: "Latin", styles: ["latin pop", "reggaeton rhythm", "spanish guitar"] },
  { id: "idol-group", label: "K-pop", styles: ["K-pop", "bright synths", "dance pop", "group vocals"] },
  { id: "anime", label: "Anime / J-pop", styles: ["J-pop", "anime opening", "energetic", "bright guitars"] },
  { id: "lofi-travel", label: "Lo-fi", styles: ["lo-fi", "chill", "dusty drums", "mellow keys"] },
];

export const SONG_MOODS: { id: string; label: string; styles: string[] }[] = [
  { id: "sad", label: "Sedih", styles: ["sad", "melancholic", "minor key"] },
  { id: "romantic", label: "Romantik", styles: ["romantic", "tender", "warm"] },
  { id: "happy", label: "Ceria", styles: ["happy", "uplifting", "major key"] },
  { id: "hype", label: "Bersemangat", styles: ["energetic", "powerful", "driving"] },
  { id: "chill", label: "Santai", styles: ["relaxed", "laid-back", "calm"] },
  { id: "dark", label: "Gelap / Dramatik", styles: ["dark", "dramatic", "cinematic tension"] },
  { id: "spiritual", label: "Syahdu", styles: ["spiritual", "peaceful", "reverent"] },
];

export const SONG_VOCALS = { male: "male lead vocals", female: "female lead vocals", duet: "male and female duet vocals" } as const;
export type SongVocal = keyof typeof SONG_VOCALS;

export const SONG_INSTRUMENTS = ["piano", "acoustic guitar", "electric guitar", "strings", "synth", "drums", "bass", "kendang", "gamelan", "flute", "saxophone", "accordion"];

export interface SongSpec {
  genre: string; mood: string; vocal: SongVocal; instruments: string[]; bpm?: number;
  lyrics?: string; theme?: string; lang?: string; seconds: number;
}

const clean = (x: string) => x.replace(/[^\p{L}\p{N} &'\-]/gu, "").trim().slice(0, 40);

export function songStyles(s: SongSpec): string[] {
  const g = SONG_GENRES.find((x) => x.id === s.genre), m = SONG_MOODS.find((x) => x.id === s.mood);
  return [
    ...(g?.styles || []), ...(m?.styles || []), SONG_VOCALS[s.vocal] || SONG_VOCALS.female,
    ...s.instruments.filter((i) => SONG_INSTRUMENTS.includes(i)),
    ...(s.bpm ? [`${Math.round(s.bpm)} bpm`] : []),
  ].map(clean).filter((x, i, a) => x && a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 40);
}

/** Lirik → bahagian. Baris kosong memisahkan bahagian; tag [Verse]/[Chorus]/[Korus]/[Bait] dihormati. */
export function lyricSections(lyrics: string): { name: string; lines: string[] }[] {
  const out: { name: string; lines: string[] }[] = [];
  let cur: { name: string; lines: string[] } | null = null;
  const tagName = (t: string) => {
    const k = t.toLowerCase();
    if (/korus|chorus|hook|reff?/.test(k)) return "Chorus";
    if (/bridge|jambatan/.test(k)) return "Bridge";
    if (/intro/.test(k)) return "Intro";
    if (/outro|penutup/.test(k)) return "Outro";
    if (/pre/.test(k)) return "Pre-Chorus";
    return "Verse";
  };
  for (const raw of lyrics.replace(/\r/g, "").split("\n")) {
    const l = raw.trim();
    const tag = /^\[(.+)\]$/.exec(l) || /^\((.+)\)$/.exec(l);
    if (tag) { cur = { name: tagName(tag[1]), lines: [] }; out.push(cur); continue; }
    if (!l) { if (cur && cur.lines.length) cur = null; continue; }
    if (!cur) { cur = { name: "", lines: [] }; out.push(cur); }
    cur.lines.push(l.slice(0, 120));
  }
  const secs = out.filter((x) => x.lines.length).slice(0, 24);
  // Tanpa tag: bahagian yang berulang = chorus, selainnya verse
  const seen = new Map<string, number>();
  secs.forEach((x) => { const k = x.lines.join("|").toLowerCase(); seen.set(k, (seen.get(k) || 0) + 1); });
  let v = 0;
  for (const x of secs) if (!x.name) x.name = (seen.get(x.lines.join("|").toLowerCase()) || 0) > 1 ? "Chorus" : `Verse ${++v}`;
  return secs;
}

/** Pelan komposisi (chunks) untuk lagu berlirik, jumlah tepat `seconds`. */
export function compositionPlan(s: SongSpec) {
  const styles = songStyles(s);
  const secs = lyricSections(s.lyrics || "");
  const total = Math.max(15, Math.min(240, s.seconds)) * 1000;
  const intro = Math.min(8000, Math.round(total * 0.08)), outro = Math.min(6000, Math.round(total * 0.05));
  const body = total - intro - outro;
  // Masa ikut bilangan baris (chorus sedikit lebih panjang)
  const weight = secs.map((x) => x.lines.length * (x.name === "Chorus" ? 1.15 : 1));
  const W = weight.reduce((a, b) => a + b, 0) || 1;
  const chunks = [
    { text: "[Intro]", duration_ms: intro, positive_styles: [...styles, "instrumental intro"], negative_styles: ["vocals"], context_adherence: "high" },
    ...secs.map((x, i) => ({
      text: `[${x.name}]\n${x.lines.join("\n")}`,
      duration_ms: Math.max(3000, Math.min(120000, Math.round((body * weight[i]) / W))),
      positive_styles: x.name === "Chorus" ? [...styles, "big catchy chorus", "fuller arrangement"] : x.name === "Bridge" ? [...styles, "contrasting bridge"] : styles,
      negative_styles: [], context_adherence: "high",
    })),
    { text: "[Outro]", duration_ms: outro, positive_styles: [...styles, "gentle ending"], negative_styles: [], context_adherence: "high" },
  ].filter((c) => c.duration_ms >= 3000).slice(0, 30);
  return { chunks };
}

/** Tanpa lirik: lagu dengan lirik ditulis model ikut tema. */
export function songPrompt(s: SongSpec): string {
  const lang = clean(s.lang || "Malay") || "Malay";
  return `${songStyles(s).join(", ")}. A complete song with verses and a memorable chorus, sung in ${lang}. ` +
    `The lyrics are about: ${(s.theme || "love and hope").replace(/\s+/g, " ").slice(0, 600)}.`;
}
