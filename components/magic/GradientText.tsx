import { cn } from "@/lib/cn";

// Teks gradien beranimasi
export default function GradientText({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      style={{ "--bg-size": "300%" } as React.CSSProperties}
      className={cn(
        "inline animate-gradient bg-gradient-to-r from-brand via-brand-2 via-50% to-brand-3 bg-[length:var(--bg-size)_100%] bg-clip-text text-transparent",
        className
      )}
    >
      {children}
    </span>
  );
}
