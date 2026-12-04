import { cn } from "@/lib/cn";

// Latar grid perspektif bergerak (gaya Magic UI "Retro Grid"), CSS sahaja
export default function RetroGrid({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden [perspective:200px]", className)}>
      <div className="absolute inset-0 [transform:rotateX(65deg)]">
        <div className="animate-grid [background-image:linear-gradient(to_right,rgba(139,92,246,.35)_1px,transparent_0),linear-gradient(to_bottom,rgba(139,92,246,.35)_1px,transparent_0)] [background-repeat:repeat] [background-size:60px_60px] [height:300vh] [inset:0%_0px] [margin-left:-50%] [transform-origin:100%_0_0] [width:600vw]" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/80 to-transparent" />
    </div>
  );
}
