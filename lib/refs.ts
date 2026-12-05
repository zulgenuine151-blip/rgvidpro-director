// Peranan gambar rujukan: gambar watak dahulu, kemudian gambar tempat. Dikongsi borang (client) dan pelayan.
export const MAX_PLACE_IMAGES = 6;

// Template yang WAJIB ada gambar tempat (cerita/drama dengan beberapa shot di lokasi yang sama)
export const PLACE_REQUIRED = new Set(["micro-drama", "short-film", "film-teaser", "trailer", "kids-story", "brand-film", "ugc-ad"]);
// Template drama/filem: suara dijana oleh model video sendiri (tiada SWD Voice) — lebih konsisten untuk cerita
export const NO_SWD_VOICE = new Set(["micro-drama", "short-film", "film-teaser", "trailer"]);
// Template yang subjeknya sendiri ialah tempat/objek — slot tempat tidak ditunjukkan
export const NO_PLACE_SLOT = new Set(["photo-animate", "real-estate", "travel-promo", "car-ad", "app-launch"]);

// Susun gambar untuk model: gambar tempat sentiasa dikekalkan (maks 2), gambar watak mengisi baki had model
export function arrangeRefs(chars: string[], places: string[], max: number) {
  if (max <= 0) return { urls: [] as string[], chars: 0, places: 0 };
  // Watak diutamakan (kunci kekonsistenan); tempat mengisi baki had model (sekurang-kurangnya 1 jika ada), maks 6
  if (max === 1) return chars.length ? { urls: chars.slice(0, 1), chars: 1, places: 0 } : { urls: places.slice(0, 1), chars: 0, places: Math.min(1, places.length) };
  const c = chars.slice(0, max - Math.min(places.length, 1));
  const p = places.slice(0, Math.min(MAX_PLACE_IMAGES, max - c.length));
  return { urls: [...c, ...p], chars: c.length, places: p.length };
}

const span = (a: number, n: number) => (n > 1 ? `images ${a}–${a + n - 1}` : `image ${a}`);

// Arahan kekonsistenan watak & tempat untuk SETIAP shot
export function refRules(chars: number, places: number, mixed = false) {
  const out: string[] = [];
  if (chars) out.push(
    `CHARACTER LOCK (reference ${span(1, chars)}${mixed ? ", people and products" : ""}): ${mixed ? "any person in these images is a main character — show" : "show"} the exact same person(s) from these images in every shot — identical face and facial features, skin tone, age, body shape, hijab or hairstyle and hair colour, and the exact same outfit (same garments, colours, patterns and fit), shoes and accessories (watch, jewellery, glasses, bag, belt, etc.).` +
    ` Never change, add or remove any clothing item or accessory between shots, never swap in a different face, and keep each character looking the same from the first shot to the last.`);
  if (places > 1) out.push(
    `LOCATION LOCK (reference ${span(chars + 1, places)}): these photos show the film's setting — different angles or rooms of the same place. Every shot takes place in one of these places (the one that fits the action), matching that photo exactly — same layout, walls, floor, windows, doors, furniture, decorations and colours, with every prop in the same position as in the photo.` +
    ` Do not invent a different place and do not add, remove or rearrange props; keep the lighting and time of day consistent with the photos. Camera angles may change, but the set must always match a photo.`);
  else if (places) out.push(
    `LOCATION LOCK (reference ${span(chars + 1, places)}): every shot takes place in exactly this location — same layout, walls, floor, windows, doors, furniture, decorations and colours, with every prop in the same position as in the image.` +
    ` Do not move the story to a different place and do not add, remove or rearrange props; keep the lighting and time of day consistent with the image. Camera angles may change, but the set must always match the image.`);
  if (chars && mixed) out.push(`Any product or object in these images must appear exactly as shown (shape, colour, material, logo placement).`);
  return out.join(" ");
}
