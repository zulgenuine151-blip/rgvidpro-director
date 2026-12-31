import { AD_TEMPLATES } from "./adTemplates";
import { TEASER_TEMPLATES } from "./teaserStyles";
import { UGC_STYLES, ugcStyle } from "./ugcStyles";
import { BUSINESS_OPTIONS, businessPrompt } from "./ugcBusinesses";
import { GENRES, genreBy, genreImg } from "./genres";
// Template asli SWD Vid Pro. User hanya isi borang ringkas;
// prompt penuh dibina automatik oleh buildPrompt().

export type FieldType = "text" | "textarea" | "select" | "image";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  options?: string[];
  required?: boolean;
  // Pilihan bergambar (cth genre Music Video): label → { img, tags }
  cards?: Record<string, { img: string; tags?: string }>;
}

export interface Template {
  slug: string;
  name: string;
  emoji: string;
  tagline: string;
  badge?: string;
  defaults: { model: string; aspect: string; duration: number; resolution: string };
  durations?: number[]; // pilihan tempoh (lalai TEMPLATE_DURATIONS, 5 s – 1 minit)
  fields: Field[];
  buildPrompt: (v: Record<string, string>) => string;
  // Template iklan tambahan: kumpulan paparan & gambar contoh (tiada video contoh)
  group?: string;
  cover?: string;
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

// Prompt lengkap yang ditampal dari ChatGPT ke kotak cerita utama: guna terus, jangan dibalut semula dengan rangka template
export function isFullPrompt(text: string): boolean {
  const t = (text || "").trim();
  return t.length >= 300 && (/\bSHOT\s*1\b/i.test(t) || /\(0\s*[–-]\s*\d+\s*s\)/i.test(t) || /\b(9:16|16:9)\b/.test(t) && /\b(dolly|push-in|close-up|tracking|camera)\b/i.test(t));
}
export function mainField(t: { fields: { key: string; type: string }[] }): string | null {
  return t.fields.find((f) => f.type === "textarea")?.key || null;
}

const ORIGINALS: Template[] = [
  {
    slug: "product-ad",
    name: "Product Ad",
    emoji: "🛍️",
    tagline: "A premium-looking product ad video in seconds",
    badge: "Popular",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Product / business name", type: "text", placeholder: "e.g. Wrinkle-free instant hijab", required: true },
      { key: "business", label: "Business type", type: "select", options: BUSINESS_OPTIONS },
      { key: "ugcStyle", label: "Video style", type: "select", options: UGC_STYLES.map((x) => x.label) },
      { key: "person", label: "Character", type: "select", options: ["Malay woman in her 20s wearing a hijab", "Malay man in his 30s", "Young mother", "University student", "Friendly man in his 50s"] },
      { key: "place", label: "Location", type: "select", options: ["Inside a car", "Bedroom", "Home kitchen", "Cafe", "By the window", "Shop or office"] },
      { key: "details", label: "Product details (features, benefits, price/promo)", type: "textarea", placeholder: "e.g. Lightweight sneakers, soft cushioned sole, breathable mesh, comfortable all day, RM89 promo" },
      imageField("Product & character images (recommended)"),
    ],
    buildPrompt: (v) => {
      const st = ugcStyle(v.ugcStyle);
      return `UGC-style product video for "${v.product}". Video style — ${st.how}. ` +
        `${businessPrompt(v.business)}Main character: ${v.person || "young Malaysian woman"}; location: ${v.place ? v.place.toLowerCase() : "at home"}. ${opt(v.details, "Product details: ")}` +
        `${v.details?.trim() ? "Naturally show these features with the real product (close-ups of the key features, using or trying it on). " : ""}` +
        `Keep the product's real shape, colour and label exactly. ${st.look || `${STYLES["Phone Realistic"]}, authentic social-media feel`}. ${QUALITY}`;
    },
  },
  {
    slug: "real-estate",
    name: "Real Estate",
    emoji: "🏡",
    tagline: "Home & property walkthroughs that win buyers",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 5, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 5, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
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
    tagline: "Stylish music visuals for your song — up to 3 minutes",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
    durations: [5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180],
    fields: [
      { key: "vibe", label: "Music video genre", type: "select", options: GENRES.map((g) => g.label),
        cards: Object.fromEntries(GENRES.map((g) => [g.label, { img: genreImg(g), tags: g.tags }])) },
      { key: "visual", label: "Visual you imagine", type: "textarea", placeholder: "e.g. a female singer on a KL rooftop at dusk", required: true },
      styleField,
      imageField("Artist & character images (optional)"),
    ],
    buildPrompt: (v) =>
      `Music video shot — ${genreBy(v.vibe)?.visual || `${v.vibe || "pop"} style`}. Scene: ${v.visual}. Rhythmic camera movement synced to the beat, ` +
      `expressive performance, atmospheric lights and haze, stylish framing. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "brand-film",
    name: "Brand Film",
    emoji: "✨",
    tagline: "A heartfelt brand story",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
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
    slug: "film-teaser",
    name: "Film Teaser",
    emoji: "🎞️",
    tagline: "A mysterious 15–30 sec teaser that leaves people wanting more",
    badge: "New",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 15, resolution: "720p" },
    fields: [
      { key: "title", label: "Film title", type: "text", placeholder: "e.g. Bayangan Kampung Lama", required: true },
      { key: "hook", label: "The mystery / hook", type: "textarea", placeholder: "e.g. a girl returns to her late grandmother's village and finds a door that should not exist", required: true },
      { key: "genre", label: "Genre", type: "select", options: ["Horror", "Thriller", "Drama", "Action", "Romance", "Fantasy", "Sci-fi"] },
      { key: "release", label: "Release line (optional)", type: "text", placeholder: "e.g. Coming soon to cinemas, Raya 2027" },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Cinematic ${v.genre || "thriller"} film TEASER for "${v.title}". Mystery: ${v.hook}. ` +
      `Reveal very little: quick fragmented glimpses, a slow ominous push-in, silhouettes and partial faces, one striking hero image, ` +
      `rising tension then a sudden cut to darkness on the final beat. Motivated low-key lighting, atmospheric haze, deliberate pacing. ` +
      `${opt(v.release, "Final moment: hold an empty dark frame for the title card — ")}${STYLES.Cinematic}. ${QUALITY}`,
  },
  {
    slug: "event-promo",
    name: "Event Promo",
    emoji: "📣",
    tagline: "Hype video for a launch, sale, concert or program",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "event", label: "Event name", type: "text", placeholder: "e.g. Mega Sale 12.12 / Karnival Usahawan", required: true },
      { key: "details", label: "What, when, where", type: "textarea", placeholder: "e.g. up to 70% off, 12 Dec, all outlets nationwide" },
      { key: "mood", label: "Mood", type: "select", options: ["Energetic & hype", "Elegant & classy", "Fun & family", "Festive"] },
      styleField,
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Promotional hype video for the event "${v.event}". ${opt(v.details, "Details: ")}Mood: ${v.mood || "energetic"}. ` +
      `Fast rhythmic cuts, excited crowd reactions, confetti and light bursts, dynamic camera whips, clean centred space near the end for the event title. ` +
      `${s(v, "Bright & Colourful")}. ${QUALITY}`,
  },
  {
    slug: "fashion-lookbook",
    name: "Fashion Lookbook",
    emoji: "👗",
    tagline: "Show off clothing, hijab or accessories like a fashion brand",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "item", label: "Outfit / item", type: "text", placeholder: "e.g. satin baju kurung in emerald green", required: true },
      { key: "wearer", label: "Model", type: "select", options: ["Malay woman in hijab", "Malay man", "Young woman", "Mother and daughter", "Couple"] },
      { key: "place", label: "Location", type: "select", options: ["Clean studio", "City street", "Garden", "Luxury hotel lobby", "Beach at sunset"] },
      styleField,
      imageField("Outfit & model images (recommended)"),
    ],
    buildPrompt: (v) =>
      `Fashion lookbook video: ${v.wearer || "a model"} wearing ${v.item}, location: ${v.place || "clean studio"}. ` +
      `Confident walk toward camera, graceful turn to show the back, fabric flowing, close-ups of texture, stitching and details, final full-body pose. ` +
      `Smooth gimbal tracking, editorial framing. ${s(v, "Luxury / Premium")}. ${QUALITY}`,
  },
  {
    slug: "beauty-ad",
    name: "Beauty & Skincare",
    emoji: "💄",
    tagline: "Skincare, makeup or perfume ad with glowing results",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "Product", type: "text", placeholder: "e.g. Glow Serum Niacinamide 10%", required: true },
      { key: "result", label: "Result to show", type: "text", placeholder: "e.g. bright, smooth, dewy skin" },
      { key: "person", label: "Model", type: "select", options: ["Malay woman in hijab", "Young woman", "Young man", "Woman in her 40s"] },
      styleField,
      imageField("Product & model images (recommended)"),
    ],
    buildPrompt: (v) =>
      `Beauty commercial for "${v.product}". ${v.person || "A young woman"} applies the product in front of a mirror: dropper or texture macro shot, ` +
      `gentle fingertips on skin, then the glowing result${v.result ? ` (${v.result})` : ""} with soft light catching the cheekbones. ` +
      `Final hero shot of the product with water droplets. ${s(v, "Clean & Modern")}. ${QUALITY}`,
  },
  {
    slug: "festive-greeting",
    name: "Festive Greeting",
    emoji: "🌙",
    tagline: "Raya, CNY, Deepavali, Christmas or Merdeka greetings",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "festival", label: "Festival", type: "select", options: ["Hari Raya Aidilfitri", "Hari Raya Haji", "Chinese New Year", "Deepavali", "Christmas", "Merdeka / Malaysia Day", "Ramadan"] },
      { key: "from", label: "From (company / family)", type: "text", placeholder: "e.g. Keluarga Encik Ali / Syarikat ABC" },
      { key: "scene", label: "Scene", type: "textarea", placeholder: "e.g. a family asks for forgiveness in a kampung house, ketupat and pelita" },
      styleField,
      imageField("Family & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Warm festive greeting video for ${v.festival || "Hari Raya Aidilfitri"} in Malaysia. ${v.scene || "A family gathers happily at home with traditional decorations."} ` +
      `Golden warm light, traditional decorations and food, genuine smiles and embraces, gentle slow camera, a heartfelt final wide shot with space for a greeting. ` +
      `${opt(v.from, "Greeting from ")}${s(v)}. ${QUALITY}`,
  },
  {
    slug: "car-ad",
    name: "Car & Automotive",
    emoji: "🚗",
    tagline: "Car, motorcycle or workshop commercial",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "vehicle", label: "Vehicle / service", type: "text", placeholder: "e.g. white Proton X50 / car detailing service", required: true },
      { key: "road", label: "Setting", type: "select", options: ["Coastal highway", "City at night", "Mountain road", "Studio with spotlights", "Workshop / garage"] },
      { key: "message", label: "Key message", type: "text", placeholder: "e.g. power and comfort for the family" },
      styleField,
      imageField("Vehicle & reference images (recommended)"),
    ],
    buildPrompt: (v) =>
      `Automotive commercial: ${v.vehicle}. Setting: ${v.road || "coastal highway"}. ${opt(v.message, "Message: ")}` +
      `Low tracking shots alongside the moving vehicle, sweeping drone shot, close-ups of headlights, wheels and details, reflections gliding over the paint, ` +
      `final hero shot. ${s(v, "Cinematic")}. ${QUALITY}`,
  },
  {
    slug: "travel-promo",
    name: "Travel & Tourism",
    emoji: "✈️",
    tagline: "Make people want to visit a place, hotel or homestay",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "place", label: "Destination / property", type: "text", placeholder: "e.g. Langkawi / Homestay Bukit Fraser", required: true },
      { key: "highlights", label: "Highlights", type: "textarea", placeholder: "e.g. sunrise over the sea, cable car, local seafood, infinity pool" },
      { key: "traveller", label: "Travellers", type: "select", options: ["Young couple", "Family with kids", "Group of friends", "Solo traveller"] },
      styleField,
      imageField("Place & traveller images (optional)"),
    ],
    buildPrompt: (v) =>
      `Travel promo for ${v.place}. ${opt(v.highlights, "Highlights: ")}${v.traveller || "A young couple"} enjoys the trip: ` +
      `breathtaking drone reveal, golden-hour moments, laughter, local food close-ups, a calm closing wide shot. ${s(v)}. ${QUALITY}`,
  },
  {
    slug: "fitness",
    name: "Fitness & Sport",
    emoji: "💪",
    tagline: "Gym, sports class, coach or supplement promo",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "offer", label: "Gym / class / product", type: "text", placeholder: "e.g. HIIT class at FitZone / whey protein", required: true },
      { key: "activity", label: "Activity", type: "select", options: ["Weight training", "HIIT / cardio", "Running", "Badminton", "Futsal", "Yoga", "Martial arts"] },
      { key: "person", label: "Athlete", type: "select", options: ["Young man", "Woman in sports hijab", "Group class", "Coach with client"] },
      styleField,
      imageField("Athlete & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `High-energy fitness promo for ${v.offer}. ${v.person || "An athlete"} doing ${v.activity || "training"}: sweat, determination, ` +
      `slow-motion power moments, punchy cuts on the beat, low angles, dramatic side light, a proud final pose. ${s(v, "Cinematic")}. ${QUALITY}`,
  },
  {
    slug: "kids-story",
    name: "Kids Story",
    emoji: "🧸",
    tagline: "Cute animated story or lesson for children",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "story", label: "Story / lesson", type: "textarea", placeholder: "e.g. a little cat learns to share his toys with friends", required: true },
      { key: "style", label: "Visual style", type: "select", options: ["3D Pixar-like", "Bright & Colourful", "Anime"] },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) =>
      `Gentle children's animated story: ${v.story}. Cute expressive characters, simple clear actions, soft bright colours, friendly safe world, ` +
      `a happy ending moment. ${s(v, "3D Pixar-like")}. ${QUALITY}`,
  },
  {
    slug: "app-launch",
    name: "App & Tech Launch",
    emoji: "📱",
    tagline: "Launch video for an app, website, gadget or online service",
    defaults: { model: "happywan-lpe", aspect: "16:9", duration: 10, resolution: "720p" },
    fields: [
      { key: "product", label: "App / product", type: "text", placeholder: "e.g. KedaiKu app — order groceries in 30 min", required: true },
      { key: "problem", label: "Problem it solves", type: "text", placeholder: "e.g. no time to go to the market" },
      { key: "user", label: "Main user", type: "select", options: ["Busy working mother", "University student", "Small business owner", "Young professional"] },
      styleField,
      imageField("App screen, product & character images (optional)"),
    ],
    buildPrompt: (v) =>
      `Tech launch video for ${v.product}. ${opt(v.problem, "Problem: ")}${v.user || "A young professional"} is frustrated, then discovers the solution: ` +
      `close-ups of fingers tapping a smartphone, sleek UI glow on the face, quick satisfying moments of the problem solved, confident smile, ` +
      `final product hero shot. ${s(v, "Clean & Modern")}. ${QUALITY}`,
  },
  {
    slug: "photo-animate",
    name: "Animate a Photo",
    emoji: "🖼️",
    tagline: "Upload a photo and AI turns it into a moving video",
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 5, resolution: "720p" },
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
    defaults: { model: "happywan-lpe", aspect: "9:16", duration: 10, resolution: "720p" },
    fields: [
      { key: "prompt", label: "Video prompt", type: "textarea", placeholder: "Paste the full prompt here", required: true },
      imageField("Character & reference images (optional)"),
    ],
    buildPrompt: (v) => v.prompt.trim(),
  },
];

// 23 template asal + template iklan tambahan (lib/adTemplates.ts)
export const TEMPLATES: Template[] = [...ORIGINALS, ...AD_TEMPLATES, ...TEASER_TEMPLATES];
export const ORIGINAL_TEMPLATES = ORIGINALS;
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
  { id: "happywan-lpe", label: "HappyWan PROMO SV5 (default)" },
  { id: "seedance-2-0-fast", label: "Fast & Cheap (Seedance 2.0 Fast)" },
  { id: "seedance-2-0-standard", label: "Balanced (Seedance 2.0 Standard)" },
  { id: "kling-4-0", label: "High Quality (Kling 4.0)" },
  { id: "minimax-h3", label: "MiniMax H3" },
];
