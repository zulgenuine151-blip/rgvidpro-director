// Pro Edit: template studio yang diedit di PC studio (program tools/capcut-worker). Pengguna tidak melihat nama alat.
// favFromEnd = kedudukan template dalam senarai Favorites, dikira dari yang PALING LAMA (0 = yang mula-mula ditanda).
// Template baharu yang ditanda kemudian muncul di hadapan senarai, jadi nombor ini tidak berubah.
export type Orientation = "landscape" | "portrait";
export const PRO_GENRES = [
  { id: "aksi", name: "Action", emoji: "💥" },
  { id: "seram", name: "Horror", emoji: "👻" },
  { id: "drama", name: "Drama", emoji: "🎭" },
  { id: "romantik", name: "Romance", emoji: "💞" },
  { id: "misteri", name: "Mystery", emoji: "🕯️" },
  { id: "epik", name: "Epic", emoji: "🔥" },
] as const;
export type GenreId = (typeof PRO_GENRES)[number]["id"];

export interface ProTemplate {
  id: string; name: string; emoji: string; blurb: string;
  genres: GenreId[]; orientation: Orientation; // bentuk kanvas template (disahkan dalam editor CapCut)
  clips: number; duration: string; favFromEnd: number;
  slots?: string[]; // petunjuk setiap slot (pilihan)
}

export const PRO_PRICE = 5; // kredit Swdbot, dicaj hanya selepas video siap

// Template baharu: tandakan ★ dalam CapCut (yang terbaru ditanda = favFromEnd terbesar), sahkan bentuk kanvas, tambah di sini.
export const PRO_TEMPLATES: ProTemplate[] = [
  { id: "pro-teaser-trailer", name: "Dark Teaser Trailer", emoji: "🎬", blurb: "Smoky dark trailer with heavy title hits and sparks",
    genres: ["aksi", "epik", "misteri"], orientation: "landscape", clips: 7, duration: "0:49", favFromEnd: 0, slots: ["Your logo or poster (photo works best)"] },
  { id: "pro-eye-trailer", name: "Close-up Trailer", emoji: "👁️", blurb: "Intense film trailer built on close-ups and fast cuts",
    genres: ["drama", "misteri", "seram"], orientation: "landscape", clips: 8, duration: "0:30", favFromEnd: 1 },
  { id: "pro-mood", name: "Mood Cinematic", emoji: "🌅", blurb: "One clip, cinematic colour mood and slow-motion feel",
    genres: ["romantik", "drama"], orientation: "landscape", clips: 1, duration: "0:17", favFromEnd: 2 },
];
export const proTemplate = (id: string) => PRO_TEMPLATES.find((t) => t.id === id) || null;

// Kunci program PC studio (env CAPCUT_WORKER_KEY di Coolify — ditetapkan oleh pentadbir sahaja)
export function workerOk(req: Request): boolean {
  const want = (process.env.CAPCUT_WORKER_KEY || "").trim();
  if (want.length < 16) return false;
  const got = (req.headers.get("x-worker-key") || "").trim();
  if (got.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}
