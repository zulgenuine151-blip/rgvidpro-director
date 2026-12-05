"use client";
import { AlertTriangle, MapPin, UserRound, Sparkles } from "lucide-react";
import RefImages, { MAX_REFS } from "@/components/RefImages";
import { MAX_PLACE_IMAGES } from "@/lib/refs";
import { cn } from "@/lib/cn";

// Contoh gambar watak: badan penuh (betul) vs muka sahaja (kurang konsisten)
function Figure({ crop }: { crop?: boolean }) {
  return (
    <svg viewBox="0 0 60 110" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={crop ? "bgc" : "bgf"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2340" /><stop offset="1" stopColor="#1a1628" />
        </linearGradient>
      </defs>
      <rect width="60" height="110" rx="6" fill={`url(#${crop ? "bgc" : "bgf"})`} />
      <g transform={crop ? "translate(-30 -8) scale(2)" : undefined}>
        {/* tudung + muka */}
        <path d="M30 9c-6 0-9.5 4.5-9.5 10.5 0 3.5 1.2 6.5 3 8.5L21 34h18l-2.5-6c1.8-2 3-5 3-8.5C39.5 13.5 36 9 30 9z" fill="#c4b5fd" />
        <ellipse cx="30" cy="20" rx="5.2" ry="6.2" fill="#f2c9a5" />
        <circle cx="28" cy="19.5" r=".7" fill="#3b2a20" /><circle cx="32" cy="19.5" r=".7" fill="#3b2a20" />
        <path d="M28.3 23.2q1.7 1.2 3.4 0" stroke="#b3655a" strokeWidth=".7" fill="none" strokeLinecap="round" />
        {/* baju kurung */}
        <path d="M21 33h18l4 37H17z" fill="#7c3aed" />
        <path d="M21 34l-5 24h3.5l4-17zM39 34l5 24h-3.5l-4-17z" fill="#6d28d9" />
        <circle cx="17.6" cy="60" r="2" fill="#f2c9a5" /><circle cx="42.4" cy="60" r="2" fill="#f2c9a5" />
        {/* jam tangan + beg (aksesori) */}
        <rect x="15.8" y="55.5" width="3.6" height="2" rx=".6" fill="#fbbf24" />
        <rect x="42" y="56" width="7" height="9" rx="1.5" fill="#a16207" /><path d="M43.5 56q2-5 4 0" stroke="#a16207" fill="none" />
        {/* kain + kasut */}
        <path d="M18 69h24l2 26H16z" fill="#4c1d95" />
        <rect x="20" y="95" width="8" height="4" rx="2" fill="#f5f5f4" /><rect x="32" y="95" width="8" height="4" rx="2" fill="#f5f5f4" />
      </g>
    </svg>
  );
}

export function FullBodyGuide() {
  return (
    <div className="flex items-start gap-3">
      <div className="grid shrink-0 grid-cols-2 gap-2">
        {[false, true].map((crop) => (
          <div key={String(crop)} className="text-center">
            <div className={cn("relative h-24 w-14 overflow-hidden rounded-lg ring-2", crop ? "ring-red-400/70" : "ring-emerald-400/80")}>
              <Figure crop={crop} />
              <span className={cn("absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold text-white", crop ? "bg-red-500" : "bg-emerald-500")}>{crop ? "✕" : "✓"}</span>
            </div>
            <p className={cn("mt-1 text-[10px] font-semibold", crop ? "text-red-300" : "text-emerald-300")}>{crop ? "Face only" : "Full body"}</p>
          </div>
        ))}
      </div>
      <div className="space-y-1.5 text-[11px] leading-relaxed text-zinc-400">
        <p><b className="text-zinc-200">Sample:</b> one photo per character showing the <b className="text-zinc-200">whole body from head to toe</b> — face clearly visible, wearing the exact outfit, shoes and accessories (watch, bag, jewellery) for the video, plain background, good light.</p>
        <p className="flex gap-1.5 text-amber-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />If the photo is not full body like the sample (face or half body only), the character&apos;s face, outfit and accessories may NOT stay the same from shot to shot.</p>
      </div>
    </div>
  );
}

// Tiada gambar rujukan? Minta ChatGPT / Claude binakan di ruangan chat (arahan siap diisi)
const charPrompt = (desc?: string) =>
  `Create a photorealistic FULL-BODY reference photo (head to toe) of this character for an AI video: ${desc?.trim() || "[describe the character: age, gender, face, hair or hijab, outfit, shoes, accessories]"}. ` +
  `Standing straight and facing the camera, the whole body and shoes visible, hands empty (not holding anything), plain light-grey background, soft even lighting, no text. Portrait 9:16. ` +
  `If there are several characters, make one separate image per character.`;
const placePrompt = (desc?: string) =>
  `Create a photorealistic wide reference photo of this location for an AI video, with NO people in it: ${desc?.trim() || "[describe the place: type of room or place, furniture, props, colours, time of day]"}. ` +
  `Eye-level wide shot showing the whole space with its furniture and props clearly, natural lighting, no text. ` +
  `Then make a few more photos of the same place from other angles (and any other rooms the story uses), keeping everything identical.`;

function AskAI({ prompt, what }: { prompt: string; what: string }) {
  const q = encodeURIComponent(prompt);
  return (
    <div className="rounded-xl border border-sky-400/25 bg-sky-400/[.06] p-3 text-[11px] leading-relaxed text-sky-100">
      <p className="flex gap-1.5"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span><b>No {what} photo?</b> Ask ChatGPT to create a realistic one for you in the chat (Claude can help with illustrations), download it, then upload it here. The request is filled in for you:</span></p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={`https://chatgpt.com/?q=${q}`} target="_blank" rel="noreferrer" className="rounded-lg bg-brand px-2.5 py-1 font-semibold text-white hover:brightness-110">Create with ChatGPT ↗ <span className="ml-1 rounded bg-white/20 px-1 text-[9px] uppercase tracking-wide">Recommended</span></a>
        <a href={`https://claude.ai/new?q=${q}`} target="_blank" rel="noreferrer" title="Claude is better at illustrations than realistic photos" className="rounded-lg border border-white/15 px-2.5 py-1 text-zinc-300 hover:bg-white/10">Claude ↗ <span className="text-[10px] text-zinc-500">(illustration)</span></a>
        <button type="button" onClick={() => navigator.clipboard?.writeText(prompt)} className="rounded-lg border border-white/15 px-2.5 py-1 text-zinc-300 hover:bg-white/10">Copy request</button>
      </div>
    </div>
  );
}

// Slot gambar watak + slot gambar tempat (tempat boleh diwajibkan)
export default function CastPlaceRefs({ chars, setChars, places, setPlaces, placeRequired, showPlace = true, maxImages, charLabel = "Characters", charHint, compact, missingPlace, charDesc, placeDesc }: {
  chars: string[]; setChars: (v: string[]) => void; places: string[]; setPlaces: (v: string[]) => void;
  placeRequired?: boolean; showPlace?: boolean; maxImages?: number; charLabel?: string; charHint?: string; compact?: boolean; missingPlace?: boolean;
  charDesc?: string; placeDesc?: string;
}) {
  const placeMax = showPlace ? MAX_PLACE_IMAGES : 0;
  // Watak diutamakan: sekurang-kurangnya satu slot disimpan untuk gambar tempat
  const charMax = Math.max(1, Math.min(MAX_REFS, (maxImages || MAX_REFS) - (showPlace ? 1 : 0)));
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-white/[.08] bg-white/[.02] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold"><UserRound className="h-4 w-4 text-brand-2" />{charLabel}</p>
        <RefImages value={chars} onChange={setChars} max={charMax} compact={compact} hint={charHint || "one full-body photo per character"} />
        <FullBodyGuide />
        {!chars.length && <AskAI what="character" prompt={charPrompt(charDesc)} />}
      </div>
      {showPlace && (
        <div className={cn("space-y-3 rounded-2xl border p-4", missingPlace ? "border-red-400/50 bg-red-500/[.06]" : "border-white/[.08] bg-white/[.02]")}>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <MapPin className="h-4 w-4 text-brand-2" />Location
            <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", placeRequired ? "bg-brand/20 text-brand-2" : "bg-white/10 text-zinc-400")}>{placeRequired ? "Required" : "Optional"}</span>
          </p>
          <RefImages value={places} onChange={setPlaces} max={placeMax} compact={compact} hint={`up to ${placeMax} photos · other angles or other rooms of the same place`} />
          <p className="text-[11px] leading-relaxed text-zinc-400">
            Upload a photo of the place (e.g. the living room, shop or office) with the props you want in it. <b className="text-zinc-200">Every scene is filmed in this place</b> — same layout, furniture and props in the same position — so the location doesn&apos;t change from scene to scene. Add up to 6 photos: other angles, or other rooms the story uses (e.g. living room, kitchen, bedroom).
          </p>
          {!places.length && <AskAI what="location" prompt={placePrompt(placeDesc)} />}
          {missingPlace && <p className="text-xs font-semibold text-red-300">Please upload a location photo before generating.</p>}
        </div>
      )}
    </div>
  );
}
