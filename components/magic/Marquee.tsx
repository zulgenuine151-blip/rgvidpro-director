import { cn } from "@/lib/cn";

// Jalur bergerak tanpa henti (gaya Magic UI "Marquee")
export default function Marquee({ children, className, duration = "40s" }: { children: React.ReactNode; className?: string; duration?: string }) {
  return (
    <div
      style={{ "--duration": duration, "--gap": "1rem" } as React.CSSProperties}
      className={cn("group flex gap-[var(--gap)] overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]", className)}
    >
      {[0, 1].map((i) => (
        <div key={i} aria-hidden={i === 1} className="flex shrink-0 animate-marquee gap-[var(--gap)] group-hover:[animation-play-state:paused]">
          {children}
        </div>
      ))}
    </div>
  );
}
