// Ikon 3D (Microsoft Fluent Emoji 3D, lesen MIT) untuk setiap template, dihidang melalui CDN jsDelivr
const BASE = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/";
const SKIN = new Set(["Selfie", "Flexed biceps", "Writing hand"]); // emoji dengan ton kulit: guna "Default"

export function fluent3d(name: string) {
  const file = name.toLowerCase().replace(/ /g, "_");
  return SKIN.has(name)
    ? `${BASE}${encodeURIComponent(name)}/Default/3D/${file}_3d_default.png`
    : `${BASE}${encodeURIComponent(name)}/3D/${file}_3d.png`;
}

const BY_SLUG: Record<string, string> = {
  "product-ad": "Shopping bags", "ugc-ad": "Selfie", "real-estate": "House with garden", food: "Steaming bowl",
  "social-content": "Mobile phone", "short-film": "Clapper board", "micro-drama": "Performing arts", "music-video": "Musical note",
  "brand-film": "Sparkles", explainer: "Light bulb", trailer: "Fire", "film-teaser": "Film frames", "event-promo": "Megaphone",
  "fashion-lookbook": "Dress", "beauty-ad": "Lipstick", "festive-greeting": "Crescent moon", "car-ad": "Automobile",
  "travel-promo": "Airplane", fitness: "Flexed biceps", "kids-story": "Teddy bear", "app-launch": "Rocket",
  "photo-animate": "Framed picture", "prompt-sendiri": "Writing hand",
  // bukan template
  "long-film": "Film projector", "edit-slot": "Clapper board", "edit-cut": "Film frames",
};

export const icon3d = (slug: string): string | null => (BY_SLUG[slug] ? fluent3d(BY_SLUG[slug]) : null);
