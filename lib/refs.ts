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

// Peranan gambar rujukan yang dihantar ke model (nama pilihan: satu nama bagi setiap gambar watak / tempat)
export interface Roles { chars: number; places: number; names?: string[]; placeNames?: string[] }

// Peta pelakon: gambar N = NAMA. Elak model tertukar muka / pakaian antara watak.
function castMap(chars: number, places: number, names?: string[], placeNames?: string[]) {
  const n = (names || []).slice(0, chars).map((x) => x.trim()).filter(Boolean);
  const pn = (placeNames || []).slice(0, places).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  if (n.length === chars && chars) out.push(`CAST MAP: ${n.map((x, k) => `reference image ${k + 1} = ${x.toUpperCase()}`).join("; ")}.` +
    ` Whenever a character is named in this shot, show exactly the person from THEIR OWN reference image — never give one character another character's face, hair, hijab, outfit or accessories, never merge two characters, and never show a character who is not named in this shot.`);
  if (pn.length === places && places) out.push(`LOCATION MAP: ${pn.map((x, k) => `reference image ${chars + k + 1} = ${x}`).join("; ")}. When the scene names one of these places, film it exactly as its own photo.`);
  return out.join(" ");
}

// Arahan kekonsistenan watak & tempat untuk SETIAP shot
export function refRules(chars: number, places: number, mixed = false, names?: string[], placeNames?: string[]) {
  const out: string[] = [];
  const map = castMap(chars, places, names, placeNames);
  if (map) out.push(map);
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

// Cerita berperingkat (contoh: anak patung → manusia sebenar): gambar watak mungkin rupa berbeza bagi watak yang sama,
// jadi setiap shot guna HANYA rupa & lokasi yang sepadan dengan bahagian cerita shot itu
export function refRulesPhased(chars: number, places: number, names?: string[], placeNames?: string[]) {
  const out: string[] = [];
  const map = castMap(chars, places, names, placeNames);
  if (map) out.push(map);
  if (chars) out.push(
    `CHARACTER REFERENCES (reference ${span(1, chars)}): these images may show the main character in DIFFERENT LOOKS for different parts of the story (for example a toy/doll version and a real live-action version). In this shot show ONLY the look that matches THIS part of the story, copying that image's face, hijab or hairstyle, outfit and accessories exactly.` +
    ` Never show two looks of the same character in one frame (except during a transition, one after the other), and keep her identity (face, glasses, age) recognisable across looks.`);
  if (places) out.push(
    `LOCATION REFERENCES (reference ${span(chars + 1, places)}): use only the location photo(s) that fit THIS part of the story (toy/miniature sets for the toy part, real places for the live-action part), matching the chosen photo's layout, decor and colours.`);
  return out.join(" ");
}

// ── Senarai watak & lokasi daripada jawapan ChatGPT / Claude ──
export interface CastItem { name: string; desc: string }
const HEAD = /^\s*[*#>\-\s]*\**\s*(characters?|watak|cast|pelakon|locations?|lokasi|tempat|places?|settings?)\s*\**\s*[:\-–—]\s*(.*)$/i;
const isPlaceHead = (h: string) => /^(locations?|lokasi|tempat|places?|settings?)$/i.test(h);
function item(raw: string): CastItem | null {
  const s = raw.replace(/^\s*(?:[-*•>]+|\d+[.)])\s*/, "").replace(/\*\*/g, "").trim();
  if (!s || /^<.*>$/.test(s) || /^\(.*\)$/.test(s)) return null;
  const m = /^([^:—–\-(,]{1,40}?)\s*(?:\(([^)]{0,40})\))?\s*(?:[:—–]|\s-\s|,)\s*(.+)$/.exec(s);
  const name = (m ? m[1] : s.split(/[,.(]/)[0]).trim();
  if (!name || name.split(/\s+/).length > 5 || name.length > 40) return null;
  const desc = (m ? [m[2], m[3]].filter(Boolean).join(", ") : s.slice(name.length).replace(/^[\s,.:—–-]+/, "")).trim();
  return { name, desc: desc.slice(0, 400) };
}
/** Buang pagar kotak kod ``` (dan label kotak) jika pengguna tersalin seluruh jawapan ChatGPT/Claude. */
export function stripFences(text: string): string {
  return text.split("\n").filter((l) => !/^\s*```[\w-]*\s*$/.test(l)).join("\n").replace(/^\s*(?:PROMPT|CAST|DIALOGUE|SCENE PLAN(?: \(part \d+\))?)\s*:?\s*$/gim, "").trim();
}

export function parseCast(text: string): { chars: CastItem[]; places: CastItem[] } {
  text = stripFences(text);
  const chars: CastItem[] = [], places: CastItem[] = [];
  let cur: CastItem[] | null = null;
  // Tajuk yang tercantum pada hujung baris lain (contoh teks lama + tampal): "…roomCHARACTERS:" → baris baharu
  text = text.replace(/([^\n])((?:CHARACTERS|LOCATIONS|WATAK|LOKASI)\s*:)/g, "$1\n$2");
  for (const line of text.split(/\r?\n/)) {
    const h = HEAD.exec(line);
    if (h) {
      cur = isPlaceHead(h[1]) ? places : chars;
      // Sebaris: "CHARACTERS: Aina, 26, ... ; Hafiz, 30, ..."
      for (const part of h[2].split(/\s;\s|;\s*(?=[A-Z])/)) { const it = item(part); if (it) cur.push(it); }
      continue;
    }
    if (/^\s*[*#>]*\s*(scene|babak|adegan)\s*\d+/i.test(line) || /^\s*```/.test(line)) { cur = null; continue; }
    if (!line.trim()) continue;
    if (cur) { const it = item(line); if (it) cur.push(it); }
  }
  const uniq = (a: CastItem[]) => a.filter((x, k) => a.findIndex((y) => y.name.toLowerCase() === x.name.toLowerCase()) === k).slice(0, 8);
  return { chars: uniq(chars), places: uniq(places).slice(0, MAX_PLACE_IMAGES) };
}
