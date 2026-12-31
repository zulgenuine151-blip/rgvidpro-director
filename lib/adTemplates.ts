// Template iklan tambahan (diilhamkan daripada katalog format iklan popular; nama & penerangan ditulis sendiri).
// Variasi watak/lokasi bagi konsep yang sama digabung menjadi SATU template dengan pilihan "variant".
// Format poster statik dijadikan video poster bergerak pendek. Jenama/selebriti pihak ketiga tidak digunakan.
import type { Field, Template } from "./templates";
import { AD_COVERS } from "./adCovers";

type V = Record<string, string>;
type Kind = "product" | "app" | "fashion" | "place" | "brand";

export const AD_GROUPS = ["Viral Hooks", "UGC Creators", "Product Commercials", "Apps & Software", "Fashion", "Animation & 3D", "Posters & Promos", "Photo to Clip"] as const;
export type AdGroup = (typeof AD_GROUPS)[number];

interface AdDef {
  slug: string; name: string; group: AdGroup; emoji: string; tagline: string;
  aspect?: string; dur?: number; kind?: Kind;
  text?: { label: string; placeholder: string };
  variants?: { label: string; options: string[] };
  how: (v: V) => string;
}

const QUALITY = "Smooth natural motion, coherent anatomy, stable consistent subject, high detail, no text artifacts, no watermark.";
const opt = (t: string | undefined, pre = "") => (t && t.trim() ? `${pre}${t.trim()}. ` : "");
const P = (v: V) => `"${v.product || "the product"}"`;
const T = (v: V, fb: string) => (v.text?.trim() ? v.text.trim() : fb);
const pick = (v: V, d: AdDef) => v.variant || d.variants?.options[0] || "";

const NAME: Record<Kind, [string, string]> = {
  product: ["Product name", "e.g. Vitamin C Serum 30ml"],
  app: ["App / website name", "e.g. KedaiKu — online shop app"],
  fashion: ["Clothing / accessory", "e.g. Satin bawal hijab, dusty pink"],
  place: ["Property / venue name", "e.g. Seri Kembangan Homestay"],
  brand: ["Brand or product", "e.g. Kopi Kampung 3-in-1"],
};
const IMG: Record<Kind, string> = {
  product: "Product image (recommended) & character images",
  app: "App screenshot / logo (recommended) & character images",
  fashion: "Clothing / accessory photo (recommended) & model images",
  place: "Photo of the property / venue (recommended)",
  brand: "Product or logo image (recommended)",
};
const KEEP: Record<Kind, string> = {
  product: "The product must look exactly like the reference image — same shape, colour, label and logo, real proportions.",
  app: "Show the real app/website screen from the reference image on the device screen, sharp and readable, no invented UI.",
  fashion: "The clothing/accessory must stay exactly like the reference image — same cut, colour, print and details.",
  place: "The building, rooms and grounds must stay true to the reference photo.",
  brand: "The product/logo must look exactly like the reference image.",
};

function build(d: AdDef): Template & { group: AdGroup } {
  const kind = d.kind || "product";
  const fields: Field[] = [
    { key: "product", label: NAME[kind][0], type: "text", placeholder: NAME[kind][1], required: true },
  ];
  if (d.variants) fields.push({ key: "variant", label: d.variants.label, type: "select", options: d.variants.options });
  if (d.text) fields.push({ key: "text", label: d.text.label, type: "text", placeholder: d.text.placeholder });
  fields.push({ key: "details", label: "Details (features, benefits, price/promo — optional)", type: "textarea", placeholder: "e.g. 3 key benefits, promo RM49 this week" });
  fields.push({ key: "image", label: IMG[kind], type: "image" });
  return {
    slug: d.slug, name: d.name, emoji: d.emoji, tagline: d.tagline, group: d.group,
    cover: AD_COVERS[d.slug] ? `/api/tpl-img/${d.slug}` : undefined,
    defaults: { model: "happywan-lpe", aspect: d.aspect || "9:16", duration: d.dur || 10, resolution: "720p" },
    fields,
    buildPrompt: (v) => `${d.how({ ...v, variant: pick(v, d) })} ${opt(v.details, "Details to show naturally: ")}${KEEP[kind]} ${QUALITY}`,
  };
}

const DEFS: AdDef[] = [
  // ───────────── Viral Hooks ─────────────
  { slug: "truckload-boxes", name: "Truckload of Boxes", group: "Viral Hooks", emoji: "🚚", tagline: "A truck full of boxes, one falls off — and your product is inside",
    how: (v) => `Viral trend video, handheld phone footage from a highway overpass: a flatbed truck stacked high with cardboard boxes passes under the bridge, one box tumbles off onto the road shoulder. The creator runs to it, opens it to camera and reveals ${P(v)}, holding it up close to the lens with a big surprised smile.` },
  { slug: "volcano-drop", name: "Volcano Blast", group: "Viral Hooks", emoji: "🌋", tagline: "A giant product dropped into a volcano erupts into thousands", aspect: "16:9",
    how: (v) => `Epic viral trend: a helicopter flies over an active volcano carrying a giant oversized version of ${P(v)} on a cable, releases it into the glowing crater; a beat later the volcano erupts and thousands of real-size ${P(v)} burst out into the sky and rain down around the helicopter cabin, a passenger catches one and shows it to camera.` },
  { slug: "billboard-catch", name: "Billboard Product Catch", group: "Viral Hooks", emoji: "🪧",
    tagline: "The person on a billboard throws your product — someone catches it",
    how: (v) => `Phone-filmed street video: a huge billboard ad shows a smiling model holding ${P(v)}; the model on the billboard comes alive, leans out of the frame and tosses the real ${P(v)} down to the street, the person filming catches it and shows it to camera in amazement.` },
  { slug: "worth-the-risk", name: "Worth the Risk", group: "Viral Hooks", emoji: "🏃", tagline: "A playful 'grab it and run' chase for a product too good to resist",
    how: (v) => `Funny cinematic short: a character spots ${P(v)} on a friend's table, dramatically grabs it, hugs it tight and sprints away down the street in slow motion as the friends chase after them laughing; ends on a close-up of the product held proudly. Playful, comedic, no violence.` },
  { slug: "car-brake-bullet", name: "Car Brake Bullet Time", group: "Viral Hooks", emoji: "🚗", tagline: "Sudden braking sends the product flying into a bullet-time showcase",
    how: (v) => `Inside a moving car, ${P(v)} rests on the dashboard; the driver brakes suddenly and the product flies toward the camera — time freezes into a bullet-time orbit around the floating product with sharp macro detail, then time resumes and a hand catches it.` },
  { slug: "earth-zoom", name: "Earth Zoom Reveal", group: "Viral Hooks", emoji: "🌍", tagline: "Hyper-zoom from space, through the clouds, straight to your product",
    how: (v) => `One continuous hyper-zoom: starts on planet Earth from space, dives through the atmosphere and clouds, over the city, through a window and lands on a real-life scene where a person is using ${P(v)}, ending on a close-up of the product.` },
  { slug: "extreme-pov", name: "Extreme POV Challenge", group: "Viral Hooks", emoji: "🪂", tagline: "First-person adrenaline POV with your product in hand",
    variants: { label: "Challenge", options: ["Skydiving", "Surfing a giant wave barrel", "Rollercoaster", "Skiing down a steep slope", "Bungee jump", "Urban skateboarding"] },
    how: (v) => `First-person POV action video — ${v.variant}: wide-angle helmet-cam view, the rider's own hand holds ${P(v)} into frame during the most intense moment, wind, speed and adrenaline, the product stays perfectly in focus, ends with a triumphant close-up of the product.` },
  { slug: "chasing-product", name: "Chasing the Product", group: "Viral Hooks", emoji: "🐕", tagline: "Everyone desperately chases your product — instant FOMO",
    variants: { label: "Who is chasing", options: ["A group of adults", "One determined adult", "A pack of excited dogs", "One excited dog"] },
    how: (v) => `Comedic high-energy chase: someone runs through a park holding ${P(v)} while ${v.variant.toLowerCase()} chase after it with intense craving energy, slow-motion moments, playful and fun, ends with the product held up to camera.` },
  { slug: "holding-sign", name: "Holding a Sign", group: "Viral Hooks", emoji: "🪧", tagline: "A character holds up a handwritten sign with your message",
    variants: { label: "Who holds the sign", options: ["Man on a busy city street", "Happy kid in a park", "Cute dog on a sidewalk", "Cute otter by a river", "Astronaut on the Moon"] },
    text: { label: "Sign text", placeholder: "e.g. 50% OFF TODAY ONLY" },
    how: (v) => `Static-camera viral clip: ${v.variant.toLowerCase()} holds a large handwritten cardboard sign that clearly reads "${T(v, v.product)}", with ${P(v)} shown beside the sign; natural small movements, the sign text stays sharp and correctly spelled.` },
  { slug: "breaking-news", name: "Breaking News", group: "Viral Hooks", emoji: "📺", tagline: "A news anchor reports your product as breaking news", aspect: "16:9",
    how: (v) => `TV news broadcast style: a professional news anchor at a studio desk with a red "BREAKING NEWS" lower-third reports excitedly about ${P(v)}, cut to on-the-street footage of people using it, back to the anchor holding the product.` },
  { slug: "sun-halo-logo", name: "Sun Halo Logo", group: "Viral Hooks", emoji: "☀️", tagline: "Your logo glows as a halo in the sun", kind: "brand",
    how: (v) => `Cinematic sky shot: the camera looks up at the sun through soft clouds; light rays form a glowing halo that resolves into the logo of ${P(v)}, lens flare, golden hour, awe-inspiring.` },
  { slug: "paper-cut-reveal", name: "Paper Cut Reveal", group: "Viral Hooks", emoji: "✂️", tagline: "A paper-cut intro opens to your sale message on a phone",
    text: { label: "Sale message", placeholder: "e.g. 11.11 Sale — up to 70% off" },
    how: (v) => `Layered paper-cut animation opens like a pop-up book, revealing a phone held in hand whose screen shows a bold promo for ${P(v)}: "${T(v, "Shop now")}". Crisp paper textures, playful motion.` },
  { slug: "giant-product-taxi", name: "Giant Product on a Taxi", group: "Viral Hooks", emoji: "🚕", tagline: "A giant version of your product rides on top of a taxi through the city",
    how: (v) => `Street-level phone video: a city taxi drives by with a giant oversized ${P(v)} strapped on its roof, pedestrians stop and film it, the camera follows the taxi as it passes, surreal and viral.` },
  { slug: "skyscraper-light", name: "Skyscraper Light-Up", group: "Viral Hooks", emoji: "🏙️", tagline: "Your product lights up the side of a skyscraper at night", kind: "brand",
    how: (v) => `Night city video filmed by a crowd: the lights of a tall skyscraper switch on floor by floor to form a giant glowing image of ${P(v)}, people cheer and film with their phones.` },
  { slug: "long-neck-peep", name: "Long Neck Peeping Hook", group: "Viral Hooks", emoji: "🦒", tagline: "A hilarious stretched-neck peek at someone's screen",
    how: (v) => `Comedic hook: someone on a sofa is looking at ${P(v)} on their phone; the person next to them stretches their neck comically long to peek at the screen, then grabs the product for themselves. Funny, cartoonish exaggeration in a real setting.` },
  { slug: "threatening-hook", name: "Threatening Hook", group: "Viral Hooks", emoji: "😤", tagline: "A playful mock-threat to make people try your product",
    how: (v) => `Funny UGC hook: a character stares into the camera with a mock-serious face, playfully 'warns' the viewer to try ${P(v)} or else, then breaks into a smile and shows off the product's best features. Lighthearted, no real threat.` },
  { slug: "ad-break-hook", name: "Ad Break Hook", group: "Viral Hooks", emoji: "⏸️", tagline: "An action scene is suddenly interrupted by your product",
    how: (v) => `High-energy action movie scene (car chase with sparks) suddenly freezes with a glitch "AD BREAK" transition, cutting to a calm, bright scene presenting ${P(v)} with a confident creator, then snaps back to the action.` },
  { slug: "taped-mouth-cards", name: "Taped Mouth Card Message", group: "Viral Hooks", emoji: "🤐", tagline: "Silent: tape over the mouth, the message is told with cards",
    text: { label: "Offer / message on the cards", placeholder: "e.g. Free shipping this weekend" },
    how: (v) => `Silent UGC video: a person puts tape over their mouth, then reveals handwritten cards one by one, dropping each card naturally; the middle cards show ${P(v)} taped on; the last card reads "${T(v, "Try it now")}".` },
  { slug: "watch-party", name: "Watch Party Placement", group: "Viral Hooks", emoji: "🍿", tagline: "A tense watch party ends with your product in the spotlight", aspect: "16:9",
    how: (v) => `Friends at home watching a nail-biting match on TV, tension builds, a big moment, everyone jumps and celebrates; the camera slowly pushes in to ${P(v)} on the coffee table as the hero of the moment.` },
  { slug: "drone-light-show", name: "Drone Light Show", group: "Viral Hooks", emoji: "✨", tagline: "Hundreds of drones draw your product in the night sky", kind: "brand", aspect: "16:9",
    how: (v) => `Night stadium crowd looks up as hundreds of glowing drones form a giant 3D holographic shape of ${P(v)} in the sky, it rotates and sparkles, phones raised, cheering.` },
  { slug: "speedy-camera", name: "Speedy Camera Hook", group: "Viral Hooks", emoji: "💨", tagline: "Hyper-speed camera rush into a creator talking about your product",
    how: (v) => `Hyper-speed FPV camera rush through streets and a doorway, stopping abruptly on a creator who holds ${P(v)} and starts talking enthusiastically to camera about it.` },
  { slug: "discount-reaction", name: "Discount Reaction Promo", group: "Viral Hooks", emoji: "😱", tagline: "An over-the-top reaction to your deal, then the product",
    text: { label: "Deal / discount", placeholder: "e.g. Buy 1 Free 1" },
    how: (v) => `Fast creator-style promo: the creator looks at their phone and reacts in shock to the deal "${T(v, "big discount")}", then quickly shows ${P(v)} and why it is worth it, energetic jump cuts.` },
  { slug: "variety-show", name: "Variety Show Clip", group: "Viral Hooks", emoji: "🎌", tagline: "Your product stars in a colourful Japanese-style variety show", aspect: "16:9",
    how: (v) => `Japanese TV variety show style: colourful studio, excited hosts and guests react loudly as ${P(v)} is revealed in a fun challenge, pop-up reaction faces, bright lighting, comedic energy.` },
  { slug: "guilty-service", name: "Guilty for Great Service", group: "Viral Hooks", emoji: "😅", tagline: "Humorous twist: 'caught' because the service is too good",
    how: (v) => `Comedic 9-second twist: a mock police-style scene where the owner of ${P(v)} is 'caught' — the charge is giving service that is too good; customers testify happily; self-deprecating funny tone.` },
  { slug: "wall-sticker-hook", name: "Paper on the Wall Hook", group: "Viral Hooks", emoji: "📝", tagline: "A paper note stuck on a wall carries your hook line",
    text: { label: "Text on the paper", placeholder: "e.g. Stop scrolling — read this" },
    how: (v) => `Close-up handheld shot: a hand slaps a sheet of paper onto a wall with tape, it reads "${T(v, "You need this")}"; the camera pulls back to reveal ${P(v)} placed below it.` },
  { slug: "caught-on-camera", name: "Caught on the Big Screen", group: "Viral Hooks", emoji: "🏟️", tagline: "A fan is caught on the stadium screen showing off your product", aspect: "16:9",
    how: (v) => `Live sports broadcast look: the stadium big screen camera finds a fan in the crowd who excitedly holds up ${P(v)} and points to it, the crowd cheers, broadcast graphics frame.` },
  { slug: "helicopter-flyers", name: "Helicopter Flyer Drop", group: "Viral Hooks", emoji: "🚁", tagline: "Flyers of your promo rain down from a helicopter over the city",
    text: { label: "Text on the flyers", placeholder: "e.g. Grand opening Saturday" },
    how: (v) => `A helicopter flies over a busy city and releases thousands of flyers that flutter down; a passer-by catches one and shows it to camera — it shows ${P(v)} and "${T(v, v.product)}".` },
  { slug: "caught-whispering", name: "Caught Whispering", group: "Viral Hooks", emoji: "🤫", tagline: "Two friends caught whispering the secret: your product",
    how: (v) => `UGC hook: two friends whisper secretively, the camera zooms in as if catching them; they reveal they were talking about ${P(v)} and show it off, playful and relatable.` },
  { slug: "tote-bag-pov", name: "Tote Bag Secret Promo", group: "Viral Hooks", emoji: "👜", tagline: "POV: a stylish person reveals a promo poster hidden in a tote bag",
    text: { label: "Promo message", placeholder: "e.g. Raya Sale — 30% off" },
    how: (v) => `iPhone-style POV on a windy street: a stylish person secretly opens their tote bag and unfolds a small poster showing ${P(v)} and "${T(v, "Special offer")}", natural wind and realistic motion.` },
  { slug: "sky-thoughts", name: "Thoughts in the Sky", group: "Viral Hooks", emoji: "☁️", tagline: "Skywriting spells out your message above the city",
    text: { label: "Message in the sky", placeholder: "e.g. Have you tried it yet?" },
    how: (v) => `Blue sky over a city: a small plane skywrites "${T(v, v.product)}" in white smoke letters, people look up, the camera tilts down to someone holding ${P(v)}.` },
  { slug: "animal-podcast", name: "Animal Podcast", group: "Viral Hooks", emoji: "🐱", tagline: "Two cute animals host a podcast about your product",
    how: (v) => `Cozy podcast studio with microphones: two adorable realistic animal hosts (a cat and a dog) chat about ${P(v)} as if they were people, the product sits on the desk between them, funny and charming.` },
  { slug: "stadium-intro", name: "Stadium Product Intro", group: "Viral Hooks", emoji: "🎤", tagline: "Your product gets a superstar stadium introduction", aspect: "16:9",
    how: (v) => `Packed stadium at night, spotlights sweep, an announcer's hype intro, smoke and pyro as ${P(v)} rises on a platform at center stage like a superstar, crowd roars.` },
  { slug: "deal-surprise", name: "Deal Surprise", group: "Viral Hooks", emoji: "🎁", tagline: "A creator can't believe the deal — then shows why",
    text: { label: "The deal", placeholder: "e.g. RM19 only today" },
    how: (v) => `UGC selfie: a creator scrolls their phone, freezes in disbelief at "${T(v, "this deal")}", then grabs ${P(v)} and shows it to camera explaining why it's a steal.` },
  { slug: "recognition-twist", name: "Recognition Twist", group: "Viral Hooks", emoji: "😲", tagline: "A stranger recognises your product — unexpected twist",
    how: (v) => `Street UGC: a stranger stops the creator, points at ${P(v)} and gets excited because they use it too; a fun twist reveals the whole crowd around them has it.` },

  // ───────────── UGC Creators ─────────────
  { slug: "product-showcase-scene", name: "Product Showcase Scene", group: "UGC Creators", emoji: "🎥", tagline: "A real-looking creator presents your product in a chosen scene",
    variants: { label: "Scene", options: ["Man walking in a park", "Middle-aged woman in her car", "Young woman in a bathrobe by the bathroom mirror", "Young woman on a cruise ship balcony", "Sporty young woman in the gym", "Mechanic in a garage", "Happy young man at a picnic", "Young woman holding the product in her car"] },
    how: (v) => `Single-scene UGC video: ${v.variant.toLowerCase()} talks naturally to the front camera and demonstrates ${P(v)} held in hand, fixed background, natural light, authentic and friendly.` },
  { slug: "product-review-scene", name: "Product Review Scene", group: "UGC Creators", emoji: "⭐", tagline: "An AI creator reviews your product in a real-life setting",
    variants: { label: "Setting", options: ["In a car", "Park picnic", "Gaming room with RGB lights", "Creator office", "Outdoor coffee shop", "Professional tech studio", "Cozy home workspace"] },
    how: (v) => `UGC product review filmed ${v.variant.toLowerCase().startsWith("in ") ? v.variant.toLowerCase() : `in a ${v.variant.toLowerCase()}`}: a relatable creator gives an honest review of ${P(v)} to the front camera, shows it close-up and uses it, genuine reactions.` },
  { slug: "handheld-lifestyle", name: "Handheld Lifestyle Ad", group: "UGC Creators", emoji: "🌿", tagline: "A 15-second handheld lifestyle ad that fits any product", dur: 15,
    how: (v) => `15-second handheld lifestyle ad: quick natural moments of a person using ${P(v)} in everyday life — morning light, on the go, relaxing — warm and aspirational, ends with a product close-up.` },
  { slug: "warehouse-tour", name: "Warehouse Product Tour", group: "UGC Creators", emoji: "🏭", tagline: "A supplier walks through the warehouse presenting your product",
    how: (v) => `UGC selfie video in a realistic warehouse with shelves of boxes: a manufacturer/wholesaler in a safety vest walks and talks, picks up ${P(v)} from the stock and explains why it's great.` },
  { slug: "service-intro", name: "Service Introduction", group: "UGC Creators", emoji: "🧑‍💼", tagline: "A friendly UGC-style introduction for any service", kind: "brand",
    how: (v) => `UGC-style service introduction: a friendly person explains ${P(v)} to the front camera in a relevant real setting, showing the service in action with quick cutaways.` },
  { slug: "unexpected-value", name: "Unexpected Value", group: "UGC Creators", emoji: "💡", tagline: "A creator discovers your product does more than expected",
    how: (v) => `UGC video: a creator casually uses ${P(v)}, then discovers a surprising extra benefit and reacts with genuine delight, showing the moment to camera.` },
  { slug: "in-car-chat", name: "In-Car Casual Chat", group: "UGC Creators", emoji: "🚙", tagline: "Two friends chat about your product in the car",
    how: (v) => `Dashboard-camera view inside a car: two friends chat casually, one shows ${P(v)} and the other is impressed, natural banter and laughter.` },
  { slug: "forum-insights", name: "Forum-Style Insights", group: "UGC Creators", emoji: "💬", tagline: "A creator reads real-style forum questions and answers with your product",
    how: (v) => `UGC video: a creator reads a forum-style question about a common problem shown as a floating post, then answers by demonstrating ${P(v)} as the solution.` },
  { slug: "reply-comment", name: "Reply to a Comment", group: "UGC Creators", emoji: "↩️", tagline: "Answer a viewer comment with a product demo",
    variants: { label: "Type", options: ["Physical product + b-roll", "App or website"] },
    text: { label: "The viewer's comment", placeholder: "e.g. Does it really last all day?" },
    how: (v) => `Social-media reply video: a comment bubble "${T(v, "Is it worth it?")}" pops up at the top, a creator answers to camera and shows ${P(v)} ${v.variant.startsWith("App") ? "on their phone screen" : "with quick b-roll close-ups"}.` },

  // ───────────── Product Commercials ─────────────
  { slug: "dark-cinematic", name: "Dark Cinematic Product Ad", group: "Product Commercials", emoji: "🌑", tagline: "Dramatic dark showcase with premium lighting",
    how: (v) => `Dark cinematic commercial: ${P(v)} on a black reflective surface, dramatic rim light and slow moving light beams, smoke, slow orbit and push-in, luxurious high-end atmosphere.` },
  { slug: "shadow-to-hero", name: "Shadow-to-Hero Reveal", group: "Product Commercials", emoji: "🌓", tagline: "Your product emerges from shadow into a hero shot",
    how: (v) => `Premium reveal: ${P(v)} starts hidden in total darkness, light slowly sculpts its edges, it emerges into a bright dramatic hero shot with lens flare and slow rotation.` },
  { slug: "hype-vibe", name: "Hype Vibe Commercial", group: "Product Commercials", emoji: "🎉", tagline: "Fast, colourful, high-energy product ad",
    how: (v) => `Fast, colourful high-energy commercial: ${P(v)} bounces and spins against vibrant changing backgrounds, playful motion graphics, snappy cuts on the beat, scroll-stopping.` },
  { slug: "minimal-studio", name: "Minimal Studio Commercial", group: "Product Commercials", emoji: "⚪", tagline: "Clean, premium minimalism — let the product speak",
    variants: { label: "Look", options: ["Soft grey minimal studio", "Bright white studio with feature callouts"] },
    how: (v) => `Premium minimalist commercial in a ${v.variant.toLowerCase()}: ${P(v)} floats and rotates slowly in a seamless studio, soft shadows, precise camera moves, elegant and calm${v.variant.includes("callouts") ? ", clean floating feature badges appear around it" : ""}.` },
  { slug: "space-assembly", name: "Space Assembly", group: "Product Commercials", emoji: "🧩", tagline: "A room assembles itself piece by piece around your product", kind: "place",
    how: (v) => `Satisfying assembly animation: an empty space for ${P(v)} builds itself piece by piece — walls, floor, furniture and decor fly in and lock into place — until the finished scene matches the reference.` },
  { slug: "grunge", name: "Grunge Commercial", group: "Product Commercials", emoji: "🤘", tagline: "Bold kinetic grunge energy with screen-print texture", dur: 15,
    how: (v) => `High-energy kinetic grunge ad: bold graphic text, fast cross-cuts, paper grain and screen-print textures, ${P(v)} stays the hero, ends on a strong product hero shot. No voiceover.` },
  { slug: "gold-particle", name: "Gold Particle Commercial", group: "Product Commercials", emoji: "✨", tagline: "Luxury reveal with luminous golden particle vortexes", dur: 15,
    how: (v) => `Luxury cinematic reveal: dark background, swirling luminous gold particle vortex forms around ${P(v)}, sophisticated CGI transitions, high-contrast premium look.` },
  { slug: "product-glide", name: "Epic Product Glide", group: "Product Commercials", emoji: "🛫", tagline: "Your product glides through several stunning scenes",
    how: (v) => `${P(v)} glides smoothly through the air across several beautiful scenes — mountains, ocean, city skyline — in one seamless flowing camera move, epic and cinematic.` },
  { slug: "scene-swap", name: "Scene Swap Loop", group: "Product Commercials", emoji: "🔄", tagline: "The background keeps swapping — a seamless loop",
    how: (v) => `Product held steady in a hand while the background swaps seamlessly through several fitting scenes with each hand movement; the last scene loops back to the first.` },
  { slug: "smart-tech", name: "Smart Tech Showcase", group: "Product Commercials", emoji: "🤖", tagline: "Lifestyle scenes plus sleek CGI for gadgets & smart home",
    how: (v) => `Premium tech commercial: realistic smart-home lifestyle scenes using ${P(v)}, blended with sleek CGI x-ray and feature animations showing how it works.` },
  { slug: "floating-product", name: "Real-Life to Floating Shot", group: "Product Commercials", emoji: "🎈", tagline: "From an everyday scene into a floating studio hero shot",
    how: (v) => `${P(v)} starts in a realistic everyday scene, then the world melts away and it rises into a floating mid-air commercial photography shot with cinematic lighting and splashes of dynamic effects.` },
  { slug: "product-morph", name: "Seamless Product Morph", group: "Product Commercials", emoji: "⚽", tagline: "A spinning football morphs into your product in a stadium",
    text: { label: "Tagline (optional)", placeholder: "e.g. Built for champions" },
    how: (v) => `Football stadium: a ball spins toward the camera in slow motion and seamlessly morphs into ${P(v)}${v.text?.trim() ? `, ending with the tagline "${v.text.trim()}"` : ""}.` },
  { slug: "floor-pass-through", name: "Floor Pass-Through", group: "Product Commercials", emoji: "⬇️", tagline: "The camera passes through floors into homes using your product", dur: 15,
    variants: { label: "Look", options: ["Realistic homes", "Handmade wool-felt stop-motion"] },
    how: (v) => `${v.variant.startsWith("Hand") ? "Wool-felt stop-motion animation: " : ""}the camera drops straight down through floors of a building into three different homes, each showing a person naturally using ${P(v)} with short friendly dialogue, warm everyday style.` },
  { slug: "anamorphic-billboard", name: "Anamorphic 3D Billboard", group: "Product Commercials", emoji: "🏢", tagline: "Your product pops out of a giant 3D corner billboard",
    text: { label: "Sale message", placeholder: "e.g. 12.12 Mega Sale" },
    how: (v) => `Pedestrian view of a giant curved corner LED billboard: ${P(v)} appears to burst out of the screen in forced-perspective 3D, with "${T(v, v.product)}" in bold letters, people stop and look.` },
  { slug: "cozy-shelter", name: "Cozy Shelter", group: "Product Commercials", emoji: "🏚️", tagline: "Outside is chaos — inside, your product keeps things cozy", aspect: "16:9",
    variants: { label: "Outside", options: ["Snowy blizzard", "Post-apocalyptic wasteland"] },
    how: (v) => `Cinematic contrast: outside a window, a ${v.variant.toLowerCase()}; inside a warm cozy shelter, a person relaxes with ${P(v)}, soft firelight, calm and safe.` },
  { slug: "element-control", name: "Element Control Reveal", group: "Product Commercials", emoji: "🌊", tagline: "Water, fire or fruit swirl under control around your product",
    how: (v) => `8-second bold reveal: elements related to ${P(v)} (e.g. its ingredients, water, fire or wind) swirl and are controlled into a vortex that forms around the product, ending in a striking hero shot.` },
  { slug: "spray-art", name: "Spray Art Reveal", group: "Product Commercials", emoji: "🎨", tagline: "A street artist spray-paints your product onto a wall",
    how: (v) => `Timelapse street art: an artist spray-paints a large mural of ${P(v)} on a wall, the painting comes alive and the real product pops out into a hand.` },

  // ───────────── Apps & Software ─────────────
  { slug: "app-screen-showcase", name: "App Screen Showcase", group: "Apps & Software", emoji: "💻", tagline: "A real-looking person presents your app on a laptop, tablet or monitor", kind: "app",
    variants: { label: "Scene", options: ["Young woman with laptop in an armchair", "Young woman with laptop in the living room", "Young woman with laptop at a desk with a mug", "Young woman presenting on a laptop at home", "Young man with laptop in a private jet", "Young man with laptop in a car", "Young woman with tablet in a cafe", "Young woman with tablet at an office desk", "Young woman with tablet in her room", "Little boy with tablet on a sofa", "Young man at a desktop monitor", "Living-room app demo", "Study-room app demo"] },
    how: (v) => `UGC app showcase — ${v.variant.toLowerCase()}: the person smiles, turns the screen toward the camera and shows ${P(v)} in use, scrolling naturally.` },
  { slug: "ugc-app-review", name: "UGC App Review", group: "Apps & Software", emoji: "📱", tagline: "An enthusiastic creator reviews your app", kind: "app",
    how: (v) => `UGC app review: a creator in a fitting everyday scene talks to the front camera with an amazed tone, showing ${P(v)} on their phone and its best feature.` },
  { slug: "fitness-app", name: "Fitness App Promo", group: "Apps & Software", emoji: "🏋️", tagline: "High-energy workout vlog featuring your fitness app", kind: "app", dur: 15,
    how: (v) => `15-second high-energy workout vlog: gym and outdoor training clips, the athlete checks ${P(v)} on their phone between sets, sweat, motivation, fast cuts.` },
  { slug: "social-app-commercial", name: "Cinematic App Commercial", group: "Apps & Software", emoji: "🎬", tagline: "Cinematic multi-angle social scenes around your app", kind: "app", dur: 15,
    how: (v) => `Cinematic app commercial: friends in social settings (cafe, rooftop, party) use ${P(v)} together, multiple camera angles, warm lighting, the app screen shown clearly.` },
  { slug: "app-mockup-scene", name: "App Mockup Scene", group: "Apps & Software", emoji: "📲", tagline: "Stylish animated mockups of your app screens", kind: "app",
    variants: { label: "Style", options: ["First-person hand tapping the screen", "Colourful pebble scene", "High-end dark layered mockup", "App-store screenshot showcase"] },
    how: (v) => `Animated app mockup, ${v.variant.toLowerCase()}: the phone shows ${P(v)}, feature labels and icons gently animate around the device, clean premium motion design.` },

  // ───────────── Fashion ─────────────
  { slug: "fashion-try-on", name: "Fashion Try-On", group: "Fashion", emoji: "👗", tagline: "A realistic model tries on your fashion item", kind: "fashion",
    variants: { label: "Model & scene", options: ["Young woman, locker-room mirror selfie", "Young woman, in-car selfie", "Young woman, gym mirror selfie", "Young woman, sunny outdoor cafe", "Young woman, park lawn", "Young man, gym mirror selfie", "Little girl outdoors (kids wear & shoes)", "Seated mirror selfie (footwear)"] },
    how: (v) => `UGC fashion try-on — ${v.variant.toLowerCase()}: the model wears ${P(v)}, turns and poses naturally to show fit and details, close-ups of fabric and accessories.` },
  { slug: "studio-catalogue", name: "Studio Catalogue Clip", group: "Fashion", emoji: "🧍", tagline: "Clean studio catalogue motion — the outfit stays exactly the same", kind: "fashion", dur: 5,
    variants: { label: "Movement", options: ["Full 360° turn", "Walk toward the camera", "Magazine editorial poses"] },
    how: (v) => `Clean studio background catalogue clip: the model wearing ${P(v)} does a ${v.variant.toLowerCase()}, soft even light, sharp details.` },
  { slug: "ghost-mannequin", name: "Ghost Mannequin", group: "Fashion", emoji: "👻", tagline: "The garment floats in 3D as if worn by an invisible body", kind: "fashion", dur: 5,
    how: (v) => `Ghost mannequin product video: ${P(v)} floats in 3D shape as if worn by an invisible body, slowly rotating on a clean background.` },
  { slug: "outfit-swap", name: "Outfit Swap", group: "Fashion", emoji: "🔁", tagline: "The same outfit swaps across different models and looks", kind: "fashion",
    how: (v) => `Fast outfit swap reel: with each snap transition, ${P(v)} appears on a different model and setting, the outfit staying identical.` },
  { slug: "product-spin-360", name: "360° Product Spin", group: "Fashion", emoji: "🔄", tagline: "A clean 360° turntable spin on a solid background", dur: 5,
    how: (v) => `5-second 360° turntable spin of ${P(v)} on a solid colour background, fixed camera and lighting, constant smooth rotation, minimal.` },
  { slug: "search-solution", name: "Search → Solution", group: "Fashion", emoji: "🔍", tagline: "A search for a problem, answered by your product",
    text: { label: "The search query", placeholder: "e.g. hijab that doesn't need ironing" },
    how: (v) => `Clean animated ad: a search bar types "${T(v, "best " + (v.product || "product"))}", the result transforms into ${P(v)} on a soft background matching the product colour.` },

  // ───────────── Animation & 3D ─────────────
  { slug: "animated-product-story", name: "Animated Product Story", group: "Animation & 3D", emoji: "🎞️", tagline: "Your product saves the day in a crafted animation style", dur: 15,
    variants: { label: "Animation style", options: ["Claymation", "Felt & clay stop-motion", "2.5D pixel art", "American comic", "Coloured-pencil picture book", "Crayon picture book", "Thick oil-paint", "Paper cut-out animation", "Sketch stop-motion"] },
    how: (v) => `${v.variant} animation: lovable original characters face a relatable everyday struggle, then ${P(v)} appears as the hero that solves it; warm, playful storytelling, the product drawn faithfully.` },
  { slug: "tiny-workers", name: "Tiny Workers", group: "Animation & 3D", emoji: "👷", tagline: "Miniature workers build and polish your giant product",
    how: (v) => `Miniature world: tiny construction workers with scaffolding, cranes and tools polish and assemble a giant ${P(v)}, tilt-shift macro look, precise and charming.` },
  { slug: "miniature-world", name: "Miniature World", group: "Animation & 3D", emoji: "🏘️", tagline: "Your product as the centrepiece of a tiny diorama world",
    variants: { label: "World", options: ["Tiny town diorama", "Keyboard keycap world"] },
    how: (v) => `${v.variant} with tiny figures going about their day around ${P(v)}, macro tilt-shift camera gliding through the miniature scene.` },
  { slug: "embroidery", name: "Embroidery Animation", group: "Animation & 3D", emoji: "🧵", tagline: "Threads weave your product into detailed embroidery", dur: 5,
    how: (v) => `5-second sewing animation: coloured threads weave themselves across cotton fabric, gradually forming a detailed realistic embroidery of ${P(v)}.` },
  { slug: "product-team-match", name: "Product Team Match", group: "Animation & 3D", emoji: "🥅", tagline: "Your product comes alive as a sports team — and wins", dur: 15,
    variants: { label: "Sport", options: ["Football", "Basketball"] },
    how: (v) => `Creative ${v.variant.toLowerCase()} match: a team of personified ${P(v)} characters plays against real people and scores the winning point in a dramatic final moment.` },
  { slug: "singing-cartoon", name: "Singing Cartoon", group: "Animation & 3D", emoji: "🎶", tagline: "Your product as a cartoon character singing a jingle",
    how: (v) => `Cute 3D cartoon: ${P(v)} comes alive with big eyes and a smile and sings a catchy jingle about itself, bouncing to the rhythm, colourful background.` },
  { slug: "tic-tac-toe", name: "Tic-Tac-Toe", group: "Animation & 3D", emoji: "⭕", tagline: "A quick animated game where your product wins", dur: 5,
    how: (v) => `6-second animated tic-tac-toe game on a playful board where ${P(v)} pieces win three in a row, celebratory pop.` },
  { slug: "claw-crane", name: "Claw Crane Win", group: "Animation & 3D", emoji: "🕹️", tagline: "The claw machine grabs your product — prize won!",
    how: (v) => `Arcade claw machine close-up: the claw lowers, grabs ${P(v)} on the first try and drops it into the prize chute, lights flash, a hand pulls it out.` },
  { slug: "message-pop-up", name: "Message Pop-Up", group: "Animation & 3D", emoji: "💌", tagline: "Playful pop-up chat bubbles around your product",
    text: { label: "Message", placeholder: "e.g. Where did you buy that?!" },
    how: (v) => `Playful animation: chat bubbles pop up one after another around ${P(v)} — "${T(v, "I need this!")}" — bouncy, colourful, social-media feel.` },
  { slug: "dreamy-meadow", name: "Dreamy Meadow", group: "Animation & 3D", emoji: "🌼", tagline: "A monumental product floats over a dreamy meadow",
    how: (v) => `Surreal premium visual: a monumental ${P(v)} floats weightlessly above a dreamy flower meadow under clustered fluffy clouds, gentle breeze, soft pastel light.` },

  // ───────────── Posters & Promos (animated) ─────────────
  { slug: "sale-poster", name: "Sale Poster (Animated)", group: "Posters & Promos", emoji: "🏷️", tagline: "Eye-catching animated sale posters", dur: 5,
    variants: { label: "Poster style", options: ["Price drop", "Stock countdown", "Torn-paper mega sale", "Bold stripes holiday sale", "Sticker burst", "Receipt label discount", "Colour-block torn ad", "Dark luxury discount", "3D inflatable balloon letters", "Products falling with discount"] },
    text: { label: "Offer text", placeholder: "e.g. UP TO 70% OFF" },
    how: (v) => `Animated sale poster (${v.variant.toLowerCase()} style): ${P(v)} is the hero, bold headline "${T(v, "SALE")}" animates in, subtle looping motion, clean commercial layout, all text correctly spelled.` },
  { slug: "review-poster", name: "Review & Social Proof", group: "Posters & Promos", emoji: "💬", tagline: "Reviews, notes and chat messages that sell for you", dur: 5,
    variants: { label: "Style", options: ["Floating review bubbles in a blue sky", "Premium review card", "Unfiltered UGC opinion", "Handwritten note", "Social-media post", "Friends' chat recommendation"] },
    text: { label: "Review / message text", placeholder: "e.g. Best purchase this year!" },
    how: (v) => `Animated social-proof ad (${v.variant.toLowerCase()}): ${P(v)} held in hand or centred, with "${T(v, "Love it!")}" and star ratings appearing smoothly, generic UI without real app branding.` },
  { slug: "creative-poster", name: "Creative Product Poster", group: "Posters & Promos", emoji: "🖼️", tagline: "Striking art-directed product posters, gently animated", dur: 5,
    variants: { label: "Look", options: ["Giant bold type behind the product", "Paper-cut pedestal", "Magnifying glass detail", "Mid-air commercial hero", "1980s print ad", "Crayon doodles", "Product + cartoon doodles", "Plastic-wrapped", "Frozen colossal", "Giant eye macro", "Product museum exhibit", "Collectible figure box", "Edgy street spot", "Paper pop-out", "Billboard ad", "Airplane cabin screen ad", "Model holding the product"] },
    text: { label: "Headline (optional)", placeholder: "e.g. Taste the difference" },
    how: (v) => `Art-directed product poster brought to life — ${v.variant.toLowerCase()}: ${P(v)} as the hero${v.text?.trim() ? `, headline "${v.text.trim()}"` : ""}, subtle parallax and light motion, premium design.` },
  { slug: "problem-solution", name: "Problem → Solution Poster", group: "Posters & Promos", emoji: "🧠", tagline: "Turn a pain point into your product's answer", dur: 8,
    variants: { label: "Format", options: ["Struggle & solution", "Concerns & solutions", "Myth vs fact", "Search spotlight", "'Don't buy this' reverse psychology", "The only answer", "Whiteboard benefits"] },
    text: { label: "The problem / question", placeholder: "e.g. Tired of oily skin by noon?" },
    how: (v) => `Animated ${v.variant.toLowerCase()} ad: first the problem "${T(v, "the problem")}" appears, then ${P(v)} slides in as the clear answer with 2–3 benefit points animating in.` },
  { slug: "sports-moment", name: "Sports Moment", group: "Posters & Promos", emoji: "🏆", tagline: "Ride the excitement of the big match", dur: 8,
    variants: { label: "Moment", options: ["The winning goal", "Goal celebration", "Champion stadium vibe", "Pre-match secret", "Watch-party product placement"] },
    how: (v) => `Big-match sports energy — ${v.variant.toLowerCase()}: dramatic stadium lights, cheering, ${P(v)} placed as the hero of the moment, cinematic slow motion.` },
  { slug: "pop-up-ad", name: "Pop-Up Ad", group: "Posters & Promos", emoji: "🪟", tagline: "Retro desktop pop-up windows reveal your product", dur: 5,
    how: (v) => `Playful retro computer pop-up windows open one after another, each revealing ${P(v)} and its benefits, ending with a big 'Buy now' window.` },

  // ───────────── Photo to Clip ─────────────
  { slug: "moving-static", name: "Moving Static", group: "Photo to Clip", emoji: "🖼️", tagline: "Turn a finished static ad into a subtle looping motion ad", kind: "brand", dur: 5,
    how: (v) => `Bring the uploaded static ad for ${P(v)} to life with subtle looping motion (light shimmer, gentle parallax, floating particles); every word, number and logo stays locked exactly in place.` },
  { slug: "pdp-hero", name: "Product Page Hero", group: "Photo to Clip", emoji: "🛒", tagline: "Slow push-in, a hand turns the product to show the label", aspect: "16:9", dur: 5,
    how: (v) => `Horizontal product-detail-page clip: slow push-in on ${P(v)} on a clean surface, a hand turns it to reveal the back label, then sets it down neatly.` },
  { slug: "drone-flyover", name: "Drone Flyover", group: "Photo to Clip", emoji: "🛸", tagline: "One property photo becomes an aerial flyover", kind: "place", aspect: "16:9",
    how: (v) => `10-second aerial drone flyover of ${P(v)}: smooth rising orbit over the building and grounds in golden light.` },
  { slug: "product-broll", name: "Product B-Roll Shot", group: "Photo to Clip", emoji: "🎞️", tagline: "One clean 5-second product shot for your edit", dur: 5,
    variants: { label: "Camera move", options: ["Slow push-in", "Macro focus pull", "Gentle tilt", "Still life with moving light"] },
    how: (v) => `Clean 5-second b-roll of ${P(v)}: ${v.variant.toLowerCase()}, soft natural light, shallow depth of field.` },
];

export const AD_TEMPLATES = DEFS.map(build);
