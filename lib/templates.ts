// Template asli RG Vid Pro. User hanya isi borang ringkas;
// prompt penuh dibina automatik oleh buildPrompt().

export type FieldType = "text" | "textarea" | "select" | "image";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: string[];
  required?: boolean;
}

export interface Template {
  slug: string;
  name: string;
  emoji: string;
  tagline: string;
  badge?: string;
  defaults: { model: string; aspect: string; duration: number; resolution: string };
  fields: Field[];
  buildPrompt: (v: Record<string, string>) => string;
}

// Gaya visual yang boleh dipilih untuk semua template
export const STYLES: Record<string, string> = {
  Sinematik: "cinematic look, anamorphic lens, shallow depth of field, rich color grading, film grain",
  "Bersih & Moden": "clean modern commercial look, bright soft lighting, minimal set, crisp detail",
  "Mewah / Premium": "luxury premium aesthetic, dark moody background, golden rim light, slow elegant motion",
  "Ceria & Warna-warni": "vibrant playful colors, energetic lighting, upbeat mood",
  Anime: "high-quality 2D anime style, expressive characters, painterly backgrounds",
  "Realistik Telefon": "authentic handheld smartphone footage, natural daylight, realistic skin texture, no studio look",
  "3D Pixar-like": "stylized 3D animation, soft global illumination, appealing rounded shapes",
};

const styleField: Field = {
  key: "style",
  label: "Gaya visual",
  type: "select",
  options: Object.keys(STYLES),
};

const imageField = (label = "Gambar rujukan (pilihan)"): Field => ({ key: "image", label, type: "image" });

const s = (v: Record<string, string>, fallback = "Sinematik") => STYLES[v.style] || STYLES[fallback];
const opt = (txt: string | undefined, pre = "") => (txt && txt.trim() ? `${pre}${txt.trim()}. ` : "");

const QUALITY = "Smooth natural motion, coherent anatomy, stable consistent subject, high detail, no text artifacts, no watermark.";

export const TEMPLATES: Template[] = [
  {
    slug: "product-ad",
    name: "Iklan Produk",
    emoji: "🛍️",
    tagline: "Video iklan produk yang nampak mahal, dalam beberapa saat",
    badge: "Popular",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Nama produk", type: "text", placeholder: "cth: Serum Vitamin C 30ml", required: true },
      { key: "benefit", label: "Kelebihan utama", type: "text", placeholder: "cth: kulit cerah dalam 7 hari" },
      { key: "setting", label: "Latar", type: "select", options: ["Studio minimalis", "Atas meja marmar", "Alam semula jadi", "Dapur moden", "Bilik tidur selesa", "Bandar waktu malam"] },
      styleField,
      imageField("Gambar produk (disyorkan)"),
    ],
    buildPrompt: (v) =>
      `Premium product commercial for "${v.product}". ${opt(v.benefit, "Key message: ")}` +
      `Setting: ${v.setting || "minimal studio"}. Opening hero shot of the product slowly rotating, macro close-ups of texture and details, ` +
      `light sweeping across the packaging, final beauty shot centered with space for logo. Dynamic but elegant camera moves: slow dolly-in, orbit, rack focus. ` +
      `${s(v, "Bersih & Moden")}. ${QUALITY}`,
  },
  {
    slug: "ugc-ad",
    name: "Iklan UGC",
    emoji: "🤳",
    tagline: "Gaya testimoni pelanggan sebenar, sesuai untuk TikTok",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Produk", type: "text", placeholder: "cth: Tudung sarung anti-kedut", required: true },
      { key: "person", label: "Watak", type: "select", options: ["Wanita Melayu 20-an bertudung", "Lelaki Melayu 30-an", "Ibu muda", "Pelajar universiti", "Pakcik mesra 50-an"] },
      { key: "place", label: "Lokasi", type: "select", options: ["Dalam kereta", "Bilik tidur", "Dapur rumah", "Kafe", "Tepi tingkap"] },
      { key: "hook", label: "Apa yang dia tunjuk/buat", type: "text", placeholder: "cth: tunjuk tudung tak berkedut lepas seharian" },
      imageField("Gambar produk (pilihan)"),
    ],
    buildPrompt: (v) =>
      `Authentic UGC-style vertical video. A ${v.person || "young Malaysian woman"} films herself/himself ${v.place ? `in ${v.place.toLowerCase()}` : "at home"}, ` +
      `holding the phone at arm's length, excitedly showing "${v.product}" to camera. ${opt(v.hook, "Action: ")}` +
      `Natural gestures, genuine smile, small handheld shakes, quick reaction, then holds product close to lens. ` +
      `${STYLES["Realistik Telefon"]}. ${QUALITY}`,
  },
  {
    slug: "real-estate",
    name: "Hartanah",
    emoji: "🏡",
    tagline: "Walkthrough rumah & projek hartanah yang memikat pembeli",
    defaults: { model: "seedance-2-0-standard", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "type", label: "Jenis hartanah", type: "select", options: ["Rumah teres moden", "Banglo mewah", "Kondominium", "Rumah kampung moden", "Kedai pejabat"] },
      { key: "area", label: "Ruang ditonjolkan", type: "select", options: ["Fasad luar", "Ruang tamu", "Dapur", "Bilik tidur utama", "Kolam renang", "Pandangan udara"] },
      { key: "time", label: "Waktu", type: "select", options: ["Golden hour petang", "Siang cerah", "Malam berlampu"] },
      imageField("Gambar hartanah (disyorkan)"),
    ],
    buildPrompt: (v) =>
      `Real estate showcase video of a ${v.type || "modern home"}, focusing on the ${v.area || "living room"}. ` +
      `Smooth gimbal walkthrough, slow forward glide, gentle pan revealing space and natural light, ${v.time || "golden hour"} lighting. ` +
      `Tidy, spacious, aspirational, warm inviting atmosphere, architectural photography quality. ${QUALITY}`,
  },
  {
    slug: "food",
    name: "Makanan & F&B",
    emoji: "🍜",
    tagline: "Shot makanan menyelerakan untuk kedai & menu",
    badge: "Baru",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "dish", label: "Nama hidangan", type: "text", placeholder: "cth: Nasi lemak ayam berempah", required: true },
      { key: "action", label: "Aksi", type: "select", options: ["Kuah dituang perlahan", "Wap naik dari pinggan", "Tarik keju meleleh", "Ais jatuh ke dalam air", "Sudu diangkat penuh"] },
      styleField,
      imageField("Gambar makanan (pilihan)"),
    ],
    buildPrompt: (v) =>
      `Mouth-watering food commercial close-up of ${v.dish}. ${v.action || "Steam rising"} in slow motion, glistening textures, ` +
      `fresh garnish, rustic table setting, macro lens, backlit steam. ${s(v, "Sinematik")}. ${QUALITY}`,
  },
  {
    slug: "social-content",
    name: "Konten Sosial",
    emoji: "📱",
    tagline: "Klip menarik perhatian untuk Reels, TikTok & Shorts",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "idea", label: "Idea ringkas", type: "textarea", placeholder: "cth: kucing pakai cermin mata baca surat khabar di kedai mamak", required: true },
      { key: "mood", label: "Mood", type: "select", options: ["Lucu", "Inspirasi", "Santai / aesthetic", "Dramatik", "Viral / mengejutkan"] },
      styleField,
    ],
    buildPrompt: (v) =>
      `Scroll-stopping short social video: ${v.idea}. Mood: ${v.mood || "fun"}. Strong visual hook in the first second, ` +
      `bold composition, dynamic camera, clear single subject. ${s(v, "Ceria & Warna-warni")}. ${QUALITY}`,
  },
  {
    slug: "short-film",
    name: "Filem Pendek",
    emoji: "🎬",
    tagline: "Babak sinematik daripada satu ayat cerita",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "story", label: "Babak cerita", type: "textarea", placeholder: "cth: seorang budak lelaki menunggu ayahnya pulang di stesen keretapi lama ketika hujan", required: true },
      { key: "genre", label: "Genre", type: "select", options: ["Drama", "Aksi", "Seram", "Fantasi", "Sci-fi", "Romantik", "Komedi"] },
      styleField,
      imageField("Gambar watak (pilihan)"),
    ],
    buildPrompt: (v) =>
      `${v.genre || "Drama"} short film scene: ${v.story}. Establishing wide shot, then medium shot on the character, ` +
      `ending on an emotional close-up. Motivated lighting, atmospheric depth, purposeful camera movement. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "micro-drama",
    name: "Drama Mikro",
    emoji: "🎭",
    tagline: "Klip drama menegak dengan emosi tinggi",
    defaults: { model: "kling-4-0", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "scene", label: "Situasi", type: "textarea", placeholder: "cth: isteri terjumpa resit hotel dalam poket suami", required: true },
      { key: "emotion", label: "Emosi utama", type: "select", options: ["Terkejut", "Sedih", "Marah", "Gembira terharu", "Suspen"] },
      { key: "place", label: "Lokasi", type: "select", options: ["Ruang tamu rumah", "Pejabat", "Hospital", "Restoran", "Tepi jalan malam"] },
    ],
    buildPrompt: (v) =>
      `Vertical micro-drama scene, Malaysian characters. ${v.scene}. Location: ${v.place || "living room"}. ` +
      `Emotion: ${v.emotion || "shock"} — subtle facial acting, tense pause, dramatic push-in to close-up, moody soap-opera lighting. ` +
      `${STYLES.Sinematik}. ${QUALITY}`,
  },
  {
    slug: "music-video",
    name: "Video Muzik",
    emoji: "🎵",
    tagline: "Visual muzik bergaya untuk lagu anda",
    defaults: { model: "seedance-2-0-fast", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "vibe", label: "Genre lagu", type: "select", options: ["Pop", "Rock", "Balada", "Hip-hop", "Nasyid", "Lo-fi", "EDM"] },
      { key: "visual", label: "Visual yang dibayangkan", type: "textarea", placeholder: "cth: penyanyi wanita di atas bumbung bandar KL waktu senja", required: true },
      styleField,
      imageField("Gambar artis (pilihan)"),
    ],
    buildPrompt: (v) =>
      `Music video shot for a ${v.vibe || "pop"} song: ${v.visual}. Rhythmic camera movement synced to an implied beat, ` +
      `expressive performance, atmospheric lights and haze, stylish framing. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "brand-film",
    name: "Filem Jenama",
    emoji: "✨",
    tagline: "Cerita jenama yang menyentuh hati",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "brand", label: "Jenama / perniagaan", type: "text", placeholder: "cth: Kedai Kopi Pak Long", required: true },
      { key: "value", label: "Nilai jenama", type: "text", placeholder: "cth: warisan keluarga sejak 1978" },
      { key: "audience", label: "Pelanggan sasaran", type: "text", placeholder: "cth: keluarga muda di bandar" },
      styleField,
    ],
    buildPrompt: (v) =>
      `Emotional brand film for ${v.brand}. ${opt(v.value, "Core value: ")}${opt(v.audience, "Audience: ")}` +
      `Warm human moments, genuine interactions, hands at work, detail shots of craft, sense of community and pride. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "explainer",
    name: "Penerangan",
    emoji: "💡",
    tagline: "Terangkan konsep atau servis dengan visual mudah faham",
    defaults: { model: "seedance-2-0-fast", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "topic", label: "Apa yang nak diterangkan", type: "textarea", placeholder: "cth: bagaimana panel solar menjana elektrik untuk rumah", required: true },
      { key: "style", label: "Gaya visual", type: "select", options: ["3D Pixar-like", "Bersih & Moden", "Anime", "Ceria & Warna-warni"] },
    ],
    buildPrompt: (v) =>
      `Clear educational explainer animation: ${v.topic}. Simple step-by-step visual metaphor, clean background, ` +
      `objects animate to show the process, easy to understand. ${s(v, "3D Pixar-like")}. ${QUALITY}`,
  },
  {
    slug: "trailer",
    name: "Treler Epik",
    emoji: "🔥",
    tagline: "Treler gaya filem besar untuk idea anda",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "premise", label: "Premis", type: "textarea", placeholder: "cth: pahlawan Melaka menentang armada asing di lautan bergelora", required: true },
      { key: "genre", label: "Genre", type: "select", options: ["Epik sejarah", "Aksi", "Seram", "Sci-fi", "Fantasi"] },
    ],
    buildPrompt: (v) =>
      `Epic ${v.genre || "action"} movie trailer shot: ${v.premise}. Massive scale, dramatic slow motion, sweeping crane shot, ` +
      `volumetric light, smoke and particles, high stakes atmosphere. ${STYLES.Sinematik}. ${QUALITY}`,
  },
  {
    slug: "photo-animate",
    name: "Hidupkan Gambar",
    emoji: "🖼️",
    tagline: "Upload gambar, AI jadikan video bergerak",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "image", label: "Gambar anda", type: "image", required: true },
      { key: "motion", label: "Pergerakan", type: "select", options: ["Kamera zoom perlahan", "Orang tersenyum & berkelip", "Rambut & kain ditiup angin", "Air & awan bergerak", "Kamera berputar sekeliling"] },
      { key: "extra", label: "Tambahan (pilihan)", type: "text", placeholder: "cth: kelopak bunga jatuh" },
    ],
    buildPrompt: (v) =>
      `Animate this image naturally, preserving the subject's identity and composition. Motion: ${v.motion || "slow camera push-in"}. ` +
      `${opt(v.extra)}Subtle, realistic, lifelike movement. ${QUALITY}`,
  },
  {
    slug: "prompt-sendiri",
    name: "Prompt Sendiri",
    emoji: "✍️",
    tagline: "Tampal prompt dari ChatGPT/Claude anda, terus jana",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "prompt", label: "Prompt video", type: "textarea", placeholder: "Tampal prompt penuh di sini", required: true },
      imageField(),
    ],
    buildPrompt: (v) => v.prompt.trim(),
  },
];

export const getTemplate = (slug: string) => TEMPLATES.find((t) => t.slug === slug);

// Terjemah pilihan (BM) ke Inggeris supaya model AI faham dengan tepat
const EN: Record<string, string> = {
  "Studio minimalis": "minimalist studio", "Atas meja marmar": "on a marble tabletop", "Alam semula jadi": "lush natural outdoors",
  "Dapur moden": "modern kitchen", "Bilik tidur selesa": "cozy bedroom", "Bandar waktu malam": "city at night",
  "Wanita Melayu 20-an bertudung": "Malay woman in her 20s wearing a hijab", "Lelaki Melayu 30-an": "Malay man in his 30s",
  "Ibu muda": "young Malaysian mother", "Pelajar universiti": "Malaysian university student", "Pakcik mesra 50-an": "friendly Malaysian man in his 50s",
  "Dalam kereta": "inside a car", "Bilik tidur": "bedroom", "Dapur rumah": "home kitchen", "Kafe": "a cafe", "Tepi tingkap": "by a sunlit window",
  "Rumah teres moden": "modern terrace house", "Banglo mewah": "luxury bungalow", "Kondominium": "condominium",
  "Rumah kampung moden": "modern Malaysian kampung-style house", "Kedai pejabat": "shop office building",
  "Fasad luar": "exterior facade", "Ruang tamu": "living room", "Dapur": "kitchen", "Bilik tidur utama": "master bedroom",
  "Kolam renang": "swimming pool", "Pandangan udara": "aerial drone view",
  "Golden hour petang": "golden hour", "Siang cerah": "bright daylight", "Malam berlampu": "evening with warm interior lights",
  "Kuah dituang perlahan": "sauce being poured slowly", "Wap naik dari pinggan": "steam rising from the plate",
  "Tarik keju meleleh": "melted cheese pull", "Ais jatuh ke dalam air": "ice cubes dropping into a drink", "Sudu diangkat penuh": "a full spoonful lifted toward camera",
  Lucu: "funny", Inspirasi: "inspirational", "Santai / aesthetic": "calm aesthetic", Dramatik: "dramatic", "Viral / mengejutkan": "surprising, viral",
  Drama: "Drama", Aksi: "Action", Seram: "Horror", Fantasi: "Fantasy", "Sci-fi": "Sci-fi", Romantik: "Romance", Komedi: "Comedy",
  Terkejut: "shock", Sedih: "sadness", Marah: "anger", "Gembira terharu": "tearful joy", Suspen: "suspense",
  "Ruang tamu rumah": "family living room", Pejabat: "office", Hospital: "hospital corridor", Restoran: "restaurant", "Tepi jalan malam": "roadside at night",
  Pop: "pop", Rock: "rock", Balada: "ballad", "Hip-hop": "hip-hop", Nasyid: "nasheed", "Lo-fi": "lo-fi", EDM: "EDM",
  "Epik sejarah": "historical epic",
  "Kamera zoom perlahan": "slow camera push-in", "Orang tersenyum & berkelip": "the person smiles and blinks naturally",
  "Rambut & kain ditiup angin": "hair and fabric gently blowing in the wind", "Air & awan bergerak": "water and clouds moving",
  "Kamera berputar sekeliling": "camera slowly orbits around the subject",
};

export function localizeInputs(t: Template, v: Record<string, string>) {
  const out = { ...v };
  for (const f of t.fields) if (f.type === "select" && f.key !== "style" && EN[out[f.key]]) out[f.key] = EN[out[f.key]];
  return out;
}

// Model yang dibenarkan dipilih user (label mesra + id Swdbot)
export const MODEL_CHOICES = [
  { id: "seedance-2-0-fast", label: "Pantas & Jimat (Seedance 2.0 Fast)" },
  { id: "seedance-2-0-standard", label: "Seimbang (Seedance 2.0 Standard)" },
  { id: "kling-4-0", label: "Kualiti Tinggi (Kling 4.0)" },
  { id: "minimax-h3", label: "MiniMax H3" },
];
