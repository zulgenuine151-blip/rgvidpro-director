"use client";
import { useRef } from "react";
import { cn } from "@/lib/cn";
import BorderBeam from "./BorderBeam";

// Kad dengan cahaya yang mengikut tetikus (gaya Magic UI "Magic Card")
export default function MagicCard({ children, className, beam }: { children: React.ReactNode; className?: string; beam?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    ref.current!.style.setProperty("--x", `${e.clientX - r.left}px`);
    ref.current!.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  return (
    <div
      ref={ref}
      onMouseMove={move}
      className={cn(
        "group relative overflow-hidden rounded-3xl border border-line bg-panel/80 p-5 backdrop-blur transition-colors hover:border-brand/60",
        className
      )}
    >
      <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:radial-gradient(320px_circle_at_var(--x)_var(--y),rgba(139,92,246,.18),transparent_70%)]" />
      {beam && <BorderBeam duration={7} />}
      <div className="relative">{children}</div>
    </div>
  );
}
