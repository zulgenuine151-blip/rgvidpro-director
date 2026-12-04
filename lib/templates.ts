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
  Cinematic: "cinematic look, anamorphic lens, shallow depth of field, rich color grading, film grain",
  "Clean & Modern": "clean modern commercial look, bright soft lighting, minimal set, crisp detail",
  "Luxury / Premium": "luxury premium aesthetic, dark moody background, golden rim light, slow elegant motion",
  "Bright & Colourful": "vibrant playful colors, energetic lighting, upbeat mood",
  Anime: "high-quality 2D anime style, expressive characters, painterly backgrounds",
  "Phone Realistic": "authentic handheld smartphone footage, natural daylight, realistic skin texture, no studio look",
  "3D Pixar-like": "stylized 3D animation, soft global illumination, appealing rounded shapes",
};

const styleField: Field = {
  key: "style",
  label: "Visual style",
  type: "select",
  options: Object.keys(STYLES),
};

const imageField = (label = "Character & reference images (optional)"): Field => ({ key: "image", label, type: "image" });

const s = (v: Record<string, string>, fallback = "Cinematic") => STYLES[v.style] || STYLES[fallback];
const opt = (txt: string | undefined, pre = "") => (txt && txt.trim() ? `${pre}${txt.trim()}. ` : "");

const QUALITY = "Smooth natural motion, coherent anatomy, stable consistent subject, high detail, no text artifacts, no watermark.";

export const TEMPLATES: Template[] = [
  {
    slug: "product-ad",
    name: "Product Ad",
    emoji: "🛍️",
    tagline: "A premium-looking product ad video in seconds",
    badge: "Popular",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Product name", type: "text", placeholder: "e.g. Vitamin C Serum 30ml", required: true },
      { key: "benefit", label: "Key benefit", type: "text", placeholder: "e.g. brighter skin in 7 days" },
      { key: "setting", label: "Setting", type: "select", options: ["Minimalist studio", "Marble tabletop", "Natural outdoors", "Modern kitchen", "Cozy bedroom", "City at night"] },
      styleField,
      imageField("Product & character images (product recommended)"),
    ],
    buildPrompt: (v) =>
      `Premium product commercial for "${v.product}". ${opt(v.benefit, "Key message: ")}` +
      `Setting: ${v.setting || "minimal studio"}. Opening hero shot of the product slowly rotating, macro close-ups of texture and details, ` +
      `light sweeping across the packaging, final beauty shot centered with space for logo. Dynamic but elegant camera moves: slow dolly-in, orbit, rack focus. ` +
      `${s(v, "Clean & Modern")}. ${QUALITY}`,
  },
  {
    slug: "ugc-ad",
    name: "UGC Ad",
    emoji: "🤳",
    tagline: "Real-customer testimonial style, perfect for TikTok",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Product", type: "text", placeholder: "e.g. Wrinkle-free instant hijab", required: true },
      { key: "person", label: "Character", type: "select", options: ["Malay woman in her 20s wearing a hijab", "Malay man in his 30s", "Young mother", "University student", "Friendly man in his 50s"] },
      { key: "place", label: "Location", type: "select", options: ["Inside a car", "Bedroom", "Home kitchen", "Cafe", "By the window"] },
      { key: "details", label: "Product details (features, benefits, price/promo)", type: "textarea", placeholder: "e.g. Lightweight sneakers, soft cushioned sole, breathable mesh, comfortable all day, RM89 promo" },
      imageField("Product & character images (recommended)"),
    ],
    buildPrompt: (v) =>
      `Authentic UGC-style vertical video. A ${v.person || "young Malaysian woman"} films herself/himself ${v.place ? `in ${v.place.toLowerCase()}` : "at home"}, ` +
      `holding the phone at arm's length, excitedly showing "${v.product}" to camera. ${opt(v.details, "Product details: ")}` +
      `${v.details?.trim() ? "Naturally demonstrate these features with the real product (close-ups of the key features, using or trying it on), the way a real customer would. " : ""}` +
      `Natural gestures, genuine smile, small handheld shakes, quick reaction, then holds product close to lens. ` +
      `${STYLES["Phone Realistic"]}. ${QUALITY}`,
  },
  {
    slug: "real-estate",
    name: "Real Estate",
    emoji: "🏡",
    tagline: "Home & property walkthroughs that win buyers",
    defaults: { model: "seedance-2-0-standard", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "type", label: "Property type", type: "select", options: ["Modern terrace house", "Luxury bungalow", "Condominium", "Modern kampung house", "Shop office"] },
      { key: "area", label: "Featured space", type: "select", options: ["Exterior facade", "Living room", "Kitchen", "Master bedroom", "Swimming pool", "Aerial view"] },
      { key: "time", label: "Time of day", type: "select", options: ["Golden hour", "Bright daylight", "Evening with lights on"] },
      imageField("Property & presenter images (recommended)"),
    ],
    buildPrompt: (v) =>
      `Real estate showcase video of a ${v.type || "modern home"}, focusing on the ${v.area || "living room"}. ` +
      `Smooth gimbal walkthrough, slow forward glide, gentle pan revealing space and natural light, ${v.time || "golden hour"} lighting. ` +
      `Tidy, spacious, aspirational, warm inviting atmosphere, architectural photography quality. ${QUALITY}`,
  },
  {
    slug: "food",
    name: "Food & Beverage",
    emoji: "🍜",
    tagline: "Mouth-watering food shots for your shop & menu",
    badge: "New",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "dish", label: "Dish name", type: "text", placeholder: "e.g. Nasi lemak with spiced fried chicken", required: true },
      { key: "action", label: "Action", type: "select", options: ["Sauce poured slowly", "Steam rising from the plate", "Melted cheese pull", "Ice dropping into a drink", "Full spoon lifted to camera"] },
      styleField,
      imageField("Food & character images (optional)"),
    ],
    buildPrompt: (v) =>
      `Mouth-watering food commercial close-up of ${v.dish}. ${v.action || "Steam rising"} in slow motion, glistening textures, ` +
      `fresh garnish, rustic table setting, macro lens, backlit steam. ${s(v, "Cinematic")}. ${QUALITY}`,
  },
  {
    slug: "social-content",
    name: "Social Content",
    emoji: "📱",
    tagline: "Scroll-stopping clips for Reels, TikTok & Shorts",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "idea", label: "Short idea", type: "textarea", placeholder: "e.g. a cat wearing glasses reading a newspaper at a mamak stall", required: true },
      { key: "mood", label: "Mood", type: "select", options: ["Funny", "Inspirational", "Chill / aesthetic", "Dramatic", "Viral / surprising"] },
      styleField,
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Scroll-stopping short social video: ${v.idea}. Mood: ${v.mood || "fun"}. Strong visual hook in the first second, ` +
      `bold composition, dynamic camera, clear single subject. ${s(v, "Bright & Colourful")}. ${QUALITY}`,
  },
  {
    slug: "short-film",
    name: "Short Film",
    emoji: "🎬",
    tagline: "A cinematic scene from a single story sentence",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "story", label: "Story scene", type: "textarea", placeholder: "e.g. a little boy waits for his father at an old train station in the rain", required: true },
      { key: "genre", label: "Genre", type: "select", options: ["Drama", "Action", "Horror", "Fantasy", "Sci-fi", "Romance", "Comedy"] },
      styleField,
      imageField("Character images (optional)"),
    ],
    buildPrompt: (v) =>
      `${v.genre || "Drama"} short film scene: ${v.story}. Establishing wide shot, then medium shot on the character, ` +
      `ending on an emotional close-up. Motivated lighting, atmospheric depth, purposeful camera movement. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "micro-drama",
    name: "Micro Drama",
    emoji: "🎭",
    tagline: "Vertical drama clips packed with emotion",
    defaults: { model: "kling-4-0", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "scene", label: "Situation", type: "textarea", placeholder: "e.g. a wife finds a hotel receipt in her husband's pocket", required: true },
      { key: "emotion", label: "Main emotion", type: "select", options: ["Shock", "Sadness", "Anger", "Tearful joy", "Suspense"] },
      { key: "place", label: "Location", type: "select", options: ["Family living room", "Office", "Hospital", "Restaurant", "Roadside at night"] },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Vertical micro-drama scene, Malaysian characters. ${v.scene}. Location: ${v.place || "living room"}. ` +
      `Emotion: ${v.emotion || "shock"} — subtle facial acting, tense pause, dramatic push-in to close-up, moody soap-opera lighting. ` +
      `${STYLES.Cinematic}. ${QUALITY}`,
  },
  {
    slug: "music-video",
    name: "Music Video",
    emoji: "🎵",
    tagline: "Stylish music visuals for your song",
    defaults: { model: "seedance-2-0-fast", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "vibe", label: "Song genre", type: "select", options: ["Pop", "Rock", "Ballad", "Hip-hop", "Nasheed", "Lo-fi", "EDM"] },
      { key: "visual", label: "Visual you imagine", type: "textarea", placeholder: "e.g. a female singer on a KL rooftop at dusk", required: true },
      styleField,
      imageField("Artist & character images (optional)"),
    ],
    buildPrompt: (v) =>
      `Music video shot for a ${v.vibe || "pop"} song: ${v.visual}. Rhythmic camera movement synced to an implied beat, ` +
      `expressive performance, atmospheric lights and haze, stylish framing. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "brand-film",
    name: "Brand Film",
    emoji: "✨",
    tagline: "A heartfelt brand story",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "brand", label: "Brand / business", type: "text", placeholder: "e.g. Pak Long's Coffee Shop", required: true },
      { key: "value", label: "Brand value", type: "text", placeholder: "e.g. family heritage since 1978" },
      { key: "audience", label: "Target customers", type: "text", placeholder: "e.g. young urban families" },
      styleField,
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Emotional brand film for ${v.brand}. ${opt(v.value, "Core value: ")}${opt(v.audience, "Audience: ")}` +
      `Warm human moments, genuine interactions, hands at work, detail shots of craft, sense of community and pride. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "explainer",
    name: "Explainer",
    emoji: "💡",
    tagline: "Explain a concept or service with easy-to-follow visuals",
    defaults: { model: "seedance-2-0-fast", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "topic", label: "What to explain", type: "textarea", placeholder: "e.g. how solar panels generate electricity for a home", required: true },
      { key: "style", label: "Visual style", type: "select", options: ["3D Pixar-like", "Clean & Modern", "Anime", "Bright & Colourful"] },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Clear educational explainer animation: ${v.topic}. Simple step-by-step visual metaphor, clean background, ` +
      `objects animate to show the process, easy to understand. ${s(v, "3D Pixar-like")}. ${QUALITY}`,
  },
  {
    slug: "trailer",
    name: "Epic Trailer",
    emoji: "🔥",
    tagline: "A blockbuster-style trailer for your idea",
    defaults: { model: "kling-4-0", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "premise", label: "Premise", type: "textarea", placeholder: "e.g. a Malacca warrior battles a foreign armada on stormy seas", required: true },
      { key: "genre", label: "Genre", type: "select", options: ["Historical epic", "Action", "Horror", "Sci-fi", "Fantasy"] },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Epic ${v.genre || "action"} movie trailer shot: ${v.premise}. Massive scale, dramatic slow motion, sweeping crane shot, ` +
      `volumetric light, smoke and particles, high stakes atmosphere. ${STYLES.Cinematic}. ${QUALITY}`,
  },
  {
    slug: "photo-animate",
    name: "Animate a Photo",
    emoji: "🖼️",
    tagline: "Upload a photo and AI turns it into a moving video",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 5, resolution: "720p" },
    fields: [
      { key: "image", label: "Your image", type: "image", required: true },
      { key: "motion", label: "Motion", type: "select", options: ["Slow camera zoom", "Person smiles & blinks", "Hair & fabric blowing in the wind", "Water & clouds moving", "Camera orbits around"] },
      { key: "extra", label: "Extra (optional)", type: "text", placeholder: "e.g. falling flower petals" },
    ],
    buildPrompt: (v) =>
      `Animate this image naturally, preserving the subject's identity and composition. Motion: ${v.motion || "slow camera push-in"}. ` +
      `${opt(v.extra)}Subtle, realistic, lifelike movement. ${QUALITY}`,
  },
  {
    slug: "prompt-sendiri",
    name: "Your Own Prompt",
    emoji: "✍️",
    tagline: "Paste a prompt from your ChatGPT/Claude and generate right away",
    defaults: { model: "seedance-2-0-fast", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "prompt", label: "Video prompt", type: "textarea", placeholder: "Paste the full prompt here", required: true },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) => v.prompt.trim(),
  },
];

export const getTemplate = (slug: string) => TEMPLATES.find((t) => t.slug === slug);

// Map option values (old Malay values kept for saved projects) to precise English phrasing for the AI model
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
  // English option values → fuller phrasing for the model
  "Marble tabletop": "on a marble tabletop", "Natural outdoors": "lush natural outdoors", "Young mother": "young Malaysian mother",
  "University student": "Malaysian university student", "Friendly man in his 50s": "friendly Malaysian man in his 50s", "Cafe": "a cafe",
  "By the window": "by a sunlit window", "Modern kampung house": "modern Malaysian kampung-style house", "Shop office": "shop office building",
  "Aerial view": "aerial drone view", "Evening with lights on": "evening with warm interior lights", "Sauce poured slowly": "sauce being poured slowly",
  "Ice dropping into a drink": "ice cubes dropping into a drink", "Full spoon lifted to camera": "a full spoonful lifted toward camera",
  "Chill / aesthetic": "calm aesthetic", "Viral / surprising": "surprising, viral", Nasheed: "nasheed",
  "Slow camera zoom": "slow camera push-in", "Person smiles & blinks": "the person smiles and blinks naturally",
  "Hair & fabric blowing in the wind": "hair and fabric gently blowing in the wind", "Camera orbits around": "camera slowly orbits around the subject",
};

export function localizeInputs(t: Template, v: Record<string, string>) {
  const out = { ...v };
  for (const f of t.fields) if (f.type === "select" && f.key !== "style" && EN[out[f.key]]) out[f.key] = EN[out[f.key]];
  return out;
}

// Model yang dibenarkan dipilih user (label mesra + id Swdbot)
export const MODEL_CHOICES = [
  { id: "seedance-2-0-fast", label: "Fast & Cheap (Seedance 2.0 Fast)" },
  { id: "seedance-2-0-standard", label: "Balanced (Seedance 2.0 Standard)" },
  { id: "kling-4-0", label: "High Quality (Kling 4.0)" },
  { id: "minimax-h3", label: "MiniMax H3" },
];
