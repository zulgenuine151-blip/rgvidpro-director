// Sawaddi Motion Transfer: video asal pengguna → gerakan, kamera & masa dikekalkan; watak / objek / gaya ditukar.
// Mod "motion": bina semula babak dengan watak & lokasi baharu. "swap": tukar orang/objek tertentu sahaja.
// "style": setiap bingkai dilukis semula dalam gaya visual (gambar gaya asal kita sendiri dihantar sebagai rujukan).
export type MotionMode = "motion" | "swap" | "style";

export interface MotionTemplate {
  slug: string;
  name: string;
  emoji: string;
  tagline: string;
  mode: MotionMode;
  look?: string; // penerangan gaya visual (mod style)
  cover: string; // gambar contoh (dijana sendiri, juga rujukan gaya)
}

export const MOTION_GROUP = "Sawaddi Motion Transfer";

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
];

export function motionPrompt(t: MotionTemplate, extra: string, images: number) {
  const user = extra.trim() ? ` ${extra.trim()}` : "";
  const single = " One single full-screen shot throughout — never a split screen, grid or collage. No added text or watermarks.";
  if (t.mode === "style") {
    const chars = images > 1 ? ` The people in the reference images 2–${images} replace the people in the video, keeping their faces and outfits.` : "";
    return `Restyle the source video: every frame is redrawn as ${t.look}, matching reference image 1 for the look. Keep the exact motion, timing, camera movement, framing and composition of the source video.${chars}${user}${single}`;
  }
  if (t.mode === "swap")
    return `Replace only the person or object described below with the one in the reference images, matching their face, hair, outfit or product design exactly. Everything else in the source video — background, other people, motion, camera and timing — stays exactly as filmed.${user || " Replace the main person."}${single}`;
  return `Recreate the source video shot-for-shot with the characters (and location, if given) in the reference images: keep every body movement, gesture, timing, camera move and framing exactly as in the source video, while faces, outfits and setting follow the reference images.${user}${single}`;
}
