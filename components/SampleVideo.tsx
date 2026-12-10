"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import Icon3D from "@/components/Icon3D";

// Had video yang dimainkan serentak di seluruh halaman: tab Templates ada >100 kad video, dan pelayar
// (terutama telefon) beku jika terlalu banyak video dinyahkod serentak. Kad lain menunjukkan gambar contoh.
const MAX_ACTIVE = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? 2 : 6;
const active = new Set<string>();
const waiting: { id: string; grant: () => void }[] = [];
function request(id: string, grant: () => void) {
  if (active.has(id)) return;
  if (active.size < MAX_ACTIVE) { active.add(id); grant(); }
  else if (!waiting.some((w) => w.id === id)) waiting.push({ id, grant });
}
function release(id: string) {
  const i = waiting.findIndex((w) => w.id === id);
  if (i >= 0) waiting.splice(i, 1);
  if (!active.delete(id)) return;
  const next = waiting.shift();
  if (next) { active.add(next.id); next.grant(); }
}
let seq = 0;

// Video contoh yang bergerak: dimuat & dimainkan hanya bila kad sekurang-kurangnya separuh kelihatan dan
// ada "slot" kosong; bila kad keluar dari skrin, elemen video dibuang. Gambar contoh (cover) sentiasa di bawah.
export default function SampleVideo({ slug, emoji, className, cover, video }: { slug: string; emoji: string; className?: string; cover?: string; video?: boolean }) {
  const wantVideo = !cover || !!video;
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !wantVideo || failed) return;
    const id = `${slug}#${++seq}`;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio >= 0.5) request(id, () => setOn(true));
      else { release(id); setOn(false); }
    }, { threshold: [0, 0.5] });
    io.observe(el);
    return () => { io.disconnect(); release(id); };
  }, [wantVideo, failed, slug]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.play().catch(() => {});
  }, [on]);

  const showVideo = wantVideo && on && !failed;
  return (
    <div ref={box} className={cn("absolute inset-0 overflow-hidden bg-gradient-to-br from-brand/30 via-panel to-brand-3/30", className)}>
      {cover && <img src={cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
      {!cover && !showVideo && <span className="absolute inset-0 grid place-items-center"><Icon3D slug={slug} emoji={emoji} className="h-20 w-20 text-5xl" /></span>}
      {showVideo && (
        <video
          ref={ref}
          src={`/api/samples/${slug}`}
          muted loop playsInline preload="auto" poster={cover}
          onError={() => { setFailed(true); setOn(false); }}
          className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110"
        />
      )}
    </div>
  );
}
