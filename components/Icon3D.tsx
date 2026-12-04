"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { icon3d } from "@/lib/icons3d";

// Ikon 3D realistik untuk template (jatuh balik ke emoji jika gambar gagal dimuat)
export default function Icon3D({ slug, emoji, className }: { slug: string; emoji?: string; className?: string }) {
  const [bad, setBad] = useState(false);
  const src = icon3d(slug);
  if (!src || bad) return <span className={cn("inline-grid place-items-center leading-none", className)}>{emoji}</span>;
  return <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} className={cn("inline-block select-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,.45)]", className)} />;
}
