// Gaya video UGC Ad (sama seperti Storyboard UGC swdbot.io). Setiap gaya: format/arahan + rupa visual.
// "real" = rakaman telefon realistik (gaya "Phone Realistic"); selainnya rupa sendiri (anime, kartun, 3D…)
export interface UgcStyle { label: string; how: string; look?: string }

export const UGC_STYLES: UgcStyle[] = [
  { label: "Review UGC Viral (Hook → Action → CTA)", how: "Viral UGC review: opens with a strong hook in the first second (surprised reaction or bold claim to camera), then shows the product in action with quick close-ups of the key features, and ends with a clear call to action while holding the product close to the lens" },
  { label: "ASMR (Fokus Audio & Tekstur)", how: "ASMR product video: slow, calm macro close-ups of hands touching, opening, tapping and using the product, focusing on textures and crisp satisfying sounds (tapping, peeling, unzipping, pouring); no talking, soft whisper at most" },
  { label: "Unboxing Step-by-step", how: "step-by-step unboxing: the package is opened on camera, each item revealed one by one with excited reactions, close-ups of the packaging, the product being lifted out and shown from every angle" },
  { label: "Tutorial / Cara Guna (Edukasi)", how: "educational how-to: the creator clearly explains and demonstrates how to use the product step by step, showing each step in close-up with simple gestures pointing to the important parts" },
  { label: "POV Tangan (First-person)", how: "first-person POV: shot from the user's own eyes, only hands visible, picking up, holding, using and showing the product as if the viewer is using it themselves" },
  { label: "Handheld Goyang ASMR (Shaky Cam)", how: "handheld shaky-cam ASMR: raw, very natural handheld phone footage with gentle shakes, close textures and satisfying product sounds, feels like a casual real-life clip" },
  { label: "Cinematic Aesthetic (Soft Tone / B-roll)", how: "cinematic aesthetic B-roll: soft pastel tones, slow smooth camera moves, shallow depth of field, beautiful detail shots of the product and lifestyle moments in soft natural light", look: "cinematic soft-tone look, gentle film grain, smooth gimbal motion" },
  { label: "GRWM / Get Ready With Me", how: "GRWM (get ready with me): the creator gets ready in front of a mirror or camera, chatting casually while using the product as part of the routine, ending with the finished look" },
  { label: "Transisi Before & After", how: "before & after transition: first the 'before' problem is shown, then a quick snap/hand-swipe transition reveals the improved 'after' result with the product, clear side-by-side difference" },
  { label: "Hyper-Zoom Transition (Laju)", how: "fast hyper-zoom transitions: rapid zoom-in and zoom-out cuts between the creator and extreme close-ups of the product, energetic speed ramps and whip transitions, high-energy pacing" },
  { label: "Anime (Gaya Studio Jepun)", how: "anime-style commercial: an anime character excitedly presents and uses the product, expressive reactions, dynamic camera angles", look: "Japanese studio anime style, hand-drawn look, vibrant colours, soft painted backgrounds" },
  { label: "Kartun Comel (Flat/Vector 2D)", how: "cute flat 2D cartoon ad: a cheerful cartoon character introduces the product with bouncy animation and simple icons highlighting its benefits", look: "flat vector 2D cartoon style, clean shapes, bright pastel colours, smooth bouncy animation" },
  { label: "Cute Mascot Commercial", how: "cute mascot commercial: a lovable mascot character presents the product, dances and plays with it, playful and memorable", look: "cute 3D mascot animation, soft rounded shapes, bright cheerful colours" },
  { label: "Doodles (Lukisan Tangan)", how: "hand-drawn doodle explainer: doodles and sketches draw themselves around the real product, arrows and little drawings highlight its features", look: "hand-drawn doodle overlays, pencil and marker sketch style, white paper texture" },
  { label: "3D Cute Cinematic Fantasy", how: "cute 3D cinematic fantasy: the product appears in a magical miniature world, little characters interact with it, sparkles and dreamy lighting", look: "3D Pixar-like cinematic animation, soft magical lighting, rich colours" },
  { label: "POV Review Depan PC (Meja Setup)", how: "desk-setup review: the creator sits at a desk in front of a PC with RGB lights, reviewing the product on the desk with close-ups and hands demonstrating it" },
  { label: "Tabletop Kitchen Review", how: "tabletop kitchen review: the product is shown and used on a clean kitchen counter, top-down and close-up shots of hands preparing, pouring, tasting or using it" },
  { label: "A Day in My Life (Mini Vlog)", how: "'a day in my life' mini vlog: quick clips of the creator's day (morning, commute, work, evening) with the product naturally used in several moments" },
  { label: "Silent Review (Tanpa Cakap)", how: "silent review: no talking, the creator reacts only with facial expressions and gestures (nods, thumbs-up, surprised looks) while demonstrating the product" },
  { label: "Listicle / Top 3 Reviu", how: "top-3 listicle review: the creator counts down three reasons or features (3, 2, 1) with finger gestures, each shown with a quick product close-up" },
  { label: "Street Interview (Mic Awam)", how: "street interview: a host with a handheld microphone stops a passer-by on a busy street, who tries the product on the spot and gives a genuine reaction" },
  { label: "Podcast (Bual Bicara)", how: "podcast talk-show: two hosts at a podcast desk with studio microphones discuss and show the product, natural conversation, warm studio lighting" },
];
export const ugcStyle = (label?: string) => UGC_STYLES.find((x) => x.label === label) || UGC_STYLES[0];
