// Sawaddi Motion Transfer: video asal pengguna → gerakan, kamera & masa dikekalkan; watak / objek / gaya ditukar.
// Mod "motion": bina semula babak dengan watak & lokasi baharu. "swap": tukar orang/objek tertentu sahaja.
// "style": setiap bingkai dilukis semula dalam gaya visual (gambar gaya asal kita sendiri dihantar sebagai rujukan).
import { MOTION_SAMPLES } from "./motionSamples";

export type MotionMode = "motion" | "swap" | "style" | "recast";

export interface MotionTemplate {
  slug: string;
  name: string;
  emoji: string;
  tagline: string;
  mode: MotionMode;
  look?: string; // penerangan gaya visual (mod style)
  people?: 1 | 2; // mod recast: bilangan watak yang ditukar
  body?: boolean; // mod recast: tukar seluruh badan & pakaian
  mesh?: boolean; // mod recast: jejak muka (face mesh) dalam pelayar sebagai panduan ekspresi & bibir
  clip?: boolean; // "Recreate This": template ada klip gerakan sendiri (dijana khas, pelakon AI) — pengguna hanya beri watak
  tag?: string; // kategori template Recreate This (Dance, Motion, Object Swap, Expression)
  preset?: string; // arahan tambahan tetap untuk template ini
  cover: string; // gambar contoh (dijana sendiri, juga rujukan gaya)
}

export const MOTION_GROUP = "Sawaddi Motion Transfer";
export const RECREATE_GROUP = "Genjutsu Templates · Recreate This";
export const RECREATE_TAGS = ["Dance", "Motion", "Expression", "Object Swap"];

// "Recreate This": konsep umum, klip gerakan DIJANA SENDIRI dengan pelakon AI (bukan klip orang sebenar / filem).
// Pengguna hanya muat naik gambar watak (atau produk untuk Object Swap); klip template menjadi video gerakan.
const RECREATE: [string, string, string, string, "motion" | "swap", string?][] = [
  ["live-dj", "Live DJ Set", "🎧", "Dance", "motion"],
  ["comical-street", "Comical Street", "🤪", "Motion", "motion"],
  ["gingerbread", "Gingerbread Christmas", "🍪", "Object Swap", "swap", "Replace the plain gift bottle with the product in the reference image; the gingerbread character and its moves stay the same."],
  ["glacier-shadow", "Glacier Shadow", "🏔️", "Motion", "motion"],
  ["funny-kicks", "Funny Kicks", "🦵", "Dance", "motion"],
  ["christmas-delivery", "Christmas Delivery", "🎁", "Motion", "motion"],
  ["christmas-haul", "Christmas Haul", "🛍️", "Expression", "motion"],
  ["magic-mirror", "Magic Mirror", "🪞", "Expression", "motion"],
  ["tram-makeover", "Tram Makeover", "🚋", "Motion", "motion"],
  ["line-dancing", "Line Dancing", "🤠", "Dance", "motion"],
  ["shake-groove", "Shake Groove", "🕺", "Dance", "motion"],
  ["game-conflict", "Game Conflict", "🎮", "Expression", "motion"],
  ["broke-flexing", "Broke But Flexing", "😎", "Motion", "motion"],
  ["mirror-duet", "Mirror Duet", "👯", "Dance", "motion"],
  ["ice-cream-crisis", "Ice Cream Crisis", "🍦", "Expression", "motion"],
  ["retro-step", "Retro Step", "🪩", "Dance", "motion"],
  ["party-shuffle", "Party Shuffle", "🎉", "Dance", "motion"],
  ["street-ball", "Street Ball", "🏀", "Motion", "motion"],
  ["height-prank", "Height Difference Prank", "📏", "Expression", "motion"],
  ["fan-fashion", "Fan Fashion", "🌬️", "Motion", "motion"],
  ["birthday-surprise", "Birthday Surprise", "🎂", "Expression", "motion"],
  ["goalkeeper", "Fancy Goalkeeping", "🧤", "Motion", "motion"],
  ["toy-to-real", "Toy to Real", "🧸", "Object Swap", "swap", "Replace the toy figure on the desk with the character or product in the reference image, keeping how it comes to life and jumps down."],
  ["christmas-gift", "Christmas Gift", "🎄", "Expression", "motion"],
  ["one-take", "One Continuous Take", "🎥", "Motion", "motion"],
  ["stone-alchemy", "Stone Alchemy", "💎", "Object Swap", "swap", "The stone transforms into the product in the reference image (instead of the gem); the hand and the magical transformation stay the same."],
  ["instant-karma", "Instant Karma", "🥫", "Expression", "motion"],
  // Ganti "Genjutsu Template 1–4" (tiada nama) & konsep filem — versi asal, tanpa watak / jenama filem
  ["product-selfie", "Product Selfie Showcase", "🧴", "Motion", "motion", "If a product photo is given, the plain bottle in the clip becomes that product."],
  ["pet-pals-groove", "Pet Pals Groove", "🐱", "Dance", "motion"],
  ["backseat-lounge", "Backseat Lounge", "🚗", "Motion", "motion"],
  ["creature-ball", "Creature Ball", "🦄", "Dance", "motion"],
  ["superhero-assemble", "Superhero Assemble", "🦸", "Motion", "motion", "Give each hero an original suit inspired by the reference characters — never copy existing comic or film superheroes."],
  ["twilight-forest", "Twilight Forest Romance", "🌲", "Expression", "motion"],
];

const STYLES: [string, string, string, string][] = [
  ["vinyl-toy", "Vinyl Toy", "🧸", "glossy collectible vinyl toy figures with smooth plastic skin, rounded proportions and soft studio reflections"],
  ["felt-puppet", "Felt Puppet", "🧶", "handmade felt puppets with stitched seams, fuzzy fabric texture and button eyes on a miniature handcrafted set"],
  ["street-doll", "Street Doll", "💃", "fashion dolls with streetwear outfits, glossy plastic hair and a toy-photography look"],
  ["soft-3d", "Soft 3D", "☁️", "soft pastel 3D animation with rounded shapes, gentle global illumination and a cosy feel"],
  ["graphic-cel", "Graphic Cel", "🎴", "bold graphic cel animation with thick ink outlines, flat colour blocks and strong shadows"],
  ["gouache", "Gouache", "🎨", "hand-painted gouache illustration with matte opaque paint and visible brush texture"],
  ["sculpted", "Sculpted Clay", "🏺", "stop-motion clay sculpture with fingerprint texture and handmade miniature sets"],
  ["low-poly", "Low-Poly", "🔷", "low-poly 3D with faceted geometric shapes and flat-shaded colours"],
  ["cg-anime", "CG Anime", "✨", "high-end 3D CG anime with cel-shaded characters, expressive eyes and glossy highlights"],
  ["painted-3d", "Painted 3D", "🖌️", "painterly 3D animation where every surface looks brush-painted, like a moving storybook"],
  ["flat-cel", "Flat Cel", "📺", "clean flat 2D cel animation with simple shapes, minimal shading and crisp lines"],
  ["oil-paint", "Oil Paint", "🖼️", "rich oil painting with thick impasto brush strokes and classical lighting"],
  ["neon-graphic", "Neon Graphic", "🌈", "neon graphic style with glowing outlines, dark background and vivid electric colours"],
  ["rough-gouache", "Rough Gouache", "🖍️", "rough expressive gouache sketch with loose dry brush marks and paper texture"],
  ["comic-3d", "Comic 3D", "💥", "3D comic-book look with halftone dots, ink outlines and punchy colours"],
  ["retro-game", "Retro Game", "🕹️", "retro 1990s video-game graphics with chunky polygons and low-resolution textures"],
  ["pixel-anime", "Pixel Anime", "👾", "pixel-art anime with crisp pixels, limited palette and dithered shading"],
];

export const MOTION_TEMPLATES: MotionTemplate[] = [
  { slug: "mt-motion", name: "Motion Transfer", emoji: "🕺", mode: "motion", cover: "/api/tpl-img/mt-motion",
    tagline: "Keep every move & camera angle of your video — recast it with your own characters and location" },
  { slug: "mt-swap", name: "Person & Object Swap", emoji: "🔁", mode: "swap", cover: "/api/tpl-img/mt-swap",
    tagline: "Swap one person, outfit or product in your video and leave everything else untouched" },
  // Recast (diilhamkan aliran kerja sumber terbuka Genjustsu, MIT): video asal + face mesh + vokal terasing
  // dihantar ke Seedance 2.5; bunyi asal dipulihkan sepenuhnya pada video akhir.
  { slug: "mt-recast-1", name: "Recast 1 Character", emoji: "🎭", mode: "recast", people: 1, mesh: true, cover: "/api/tpl-img/mt-recast-1",
    tagline: "Replace one speaker with your character — the original dialogue, timing and lip movement are kept" },
  { slug: "mt-recast-2", name: "Recast 2 Characters", emoji: "👥", mode: "recast", people: 2, mesh: true, cover: "/api/tpl-img/mt-recast-2",
    tagline: "Replace two people in a conversation with two new characters — original voices and timing kept" },
  { slug: "mt-recast-body", name: "Full Body Recast", emoji: "🧍", mode: "recast", people: 1, body: true, cover: "/api/tpl-img/mt-recast-body",
    tagline: "Replace the whole person — face, hair, body and outfit — while every move and the original sound stay" },
  // Hanya template yang klip gerakannya sudah dijana dipaparkan
  ...RECREATE.filter(([slug]) => MOTION_SAMPLES[`mt-${slug}`]).map(([slug, name, emoji, tag, mode, preset]): MotionTemplate => ({
    slug: `mt-${slug}`, name, emoji, mode, tag, clip: true, preset, cover: `/api/tpl-img/mt-${slug}`,
    tagline: mode === "swap" ? "Recreate this clip with your own product or character" : "Recreate this clip with your own character — just add a photo",
  })),
  ...STYLES.map(([slug, name, emoji, look]): MotionTemplate => ({
    slug: `mt-${slug}`, name, emoji, mode: "style", look, cover: `/api/tpl-img/mt-${slug}`,
    tagline: `Your video, every frame redrawn as ${look.split(" with ")[0]}`,
  })),
];

export const getMotionTemplate = (slug: string) => MOTION_TEMPLATES.find((t) => t.slug === slug);

// Enjin (alias model api.swdbot.io). Harga dikira ikut jadual model sebenar.
export const MOTION_ENGINES: { id: string; label: string; modes: MotionMode[]; maxSec: number; note: string }[] = [
  { id: "motion-transfer-light", label: "Genjutsu Lite", modes: ["motion", "style"], maxSec: 15, note: "Fast motion transfer, keeps the original audio · up to 15 s" },
  { id: "motion-transfer", label: "Genjutsu Standard", modes: ["motion", "style"], maxSec: 30, note: "Best quality motion transfer · up to 30 s" },
  { id: "kling-3-0-motion-control", label: "Kling 3.0 Motion Control", modes: ["motion"], maxSec: 30, note: "Cheapest · one character image follows the video's movement" },
  { id: "video-face-swap", label: "Genjutsu Swap", modes: ["swap"], maxSec: 30, note: "Swap people / objects with 1–4 photos · up to 30 s" },
  { id: "seedance-2-5-human", label: "Seedance 2.5 Human Face", modes: ["recast"], maxSec: 30, note: "Built for real human faces — best lip-sync & identity · up to 30 s" },
  { id: "seedance-2-5", label: "Seedance 2.5", modes: ["recast"], maxSec: 30, note: "Strong all-round quality · up to 30 s" },
  { id: "seedance-2-5-flash", label: "Seedance 2.5 Flash", modes: ["recast"], maxSec: 30, note: "Cheaper & faster draft · up to 30 s" },
];

export function motionPrompt(t: MotionTemplate, extra: string, images: number) {
  const user = `${t.preset ? ` ${t.preset}` : ""}${extra.trim() ? ` ${extra.trim()}` : ""}`;
  const single = " One single full-screen shot throughout — never a split screen, grid or collage. No added text or watermarks.";
  if (t.mode === "recast") {
    const who = t.people === 2
      ? "Replace the two people in @Video1: the person in @Image1 replaces the first person (the one on the left, or who speaks first) and the person in @Image2 replaces the second person. Never mix their faces."
      : t.body
        ? "Replace the entire person in @Video1 with the person in @Image1 — face, hair, skin, body shape and the complete outfit, shoes and accessories."
        : "Replace the complete identity of the person in @Video1 with the person in @Image1 — face, hair and skin — keeping their clothing unless told otherwise.";
    const mesh = t.mesh ? " @Video1 shows a thin face-mesh overlay on the face(s): it is only guidance for expressions and lip motion — remove every mesh line from the output." : "";
    return `Video edit. @Video1 is the source performance: keep its exact camera movement, framing, timing, body movement, gestures, head turns and lip movement, and keep the background and every other person unchanged. ${who}${mesh} The audio embedded in @Video1 is the isolated dialogue (pitched up slightly): use it only for performance and precise lip synchronisation, and keep all speech timing exactly.${user}${single}`;
  }
  if (t.mode === "style") {
    const chars = images > 1 ? ` The people in the reference images 2–${images} replace the people in the video, keeping their faces and outfits.` : "";
    return `Restyle the source video: every frame is redrawn as ${t.look}, matching reference image 1 for the look. Keep the exact motion, timing, camera movement, framing and composition of the source video.${chars}${user}${single}`;
  }
  if (t.mode === "swap")
    return `Replace only the person or object described below with the one in the reference images, matching their face, hair, outfit or product design exactly. Everything else in the source video — background, other people, motion, camera and timing — stays exactly as filmed.${user || " Replace the main person."}${single}`;
  return `Recreate the source video shot-for-shot with the characters (and location, if given) in the reference images: keep every body movement, gesture, timing, camera move and framing exactly as in the source video, while faces, outfits and setting follow the reference images.${user}${single}`;
}
