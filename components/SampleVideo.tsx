"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import Icon3D from "@/components/Icon3D";

// Video contoh yang bergerak. Halaman template ada >100 kad, jadi video hanya dimuat & dimainkan bila kad
// berada di skrin (atau hampir); bila keluar dari skrin, elemen video dibuang supaya pelayar tidak berat.
// Gambar contoh (cover) sentiasa di bawah sebagai poster / sandaran.
export default function SampleVideo({ slug, emoji, className, cover, video }: { slug: string; emoji: string; className?: string; cover?: string; video?: boolean }) {
  // Kad dengan cover tetapi tanpa video=true: gambar sahaja
  const wantVideo = !cover || !!video;
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !wantVideo) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "150px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [wantVideo]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.play().catch(() => {});
  }, [near]);

  const showVideo = wantVideo && near && !failed;
  return (
    <div ref={box} className={cn("absolute inset-0 overflow-hidden bg-gradient-to-br from-brand/30 via-panel to-brand-3/30", className)}>
      {cover && <img src={cover} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
      {!cover && (!wantVideo || failed || !near) && <span className="absolute inset-0 grid place-items-center"><Icon3D slug={slug} emoji={emoji} className="h-20 w-20 text-5xl" /></span>}
      {showVideo && (
        <video
          ref={ref}
          src={`/api/samples/${slug}`}
          muted loop playsInline preload="auto" poster={cover}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110"
        />
      )}
    </div>
  );
}
