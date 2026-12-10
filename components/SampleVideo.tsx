"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import Icon3D from "@/components/Icon3D";

// Video contoh yang bergerak (main bila kelihatan); jika belum ada, tunjuk latar gradien + emoji
export default function SampleVideo({ slug, emoji, className, cover, video }: { slug: string; emoji: string; className?: string; cover?: string; video?: boolean }) {
  // Template iklan tambahan: gambar contoh (tiada video contoh). video=true: cuba video dahulu, gambar jika gagal
  const [failed, setFailed] = useState(!!cover && !video);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.2 });
    io.observe(v);
    return () => io.disconnect();
  }, [failed]);
  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-gradient-to-br from-brand/30 via-panel to-brand-3/30", className)}>
      {!failed && (
        <video
          ref={ref}
          src={`/api/samples/${slug}`}
          muted autoPlay loop playsInline preload={video ? "metadata" : "auto"} poster={video ? cover : undefined}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
        />
      )}
      {failed && cover && <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />}
      {failed && !cover && <span className="absolute inset-0 grid place-items-center"><Icon3D slug={slug} emoji={emoji} className="h-20 w-20 text-5xl" /></span>}
    </div>
  );
}
