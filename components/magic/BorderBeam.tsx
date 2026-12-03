// Cahaya yang bergerak mengelilingi sempadan kad (gaya Magic UI "Border Beam")
export default function BorderBeam({ duration = 8, size = 120 }: { duration?: number; size?: number }) {
  return (
    <div
      style={{ "--duration": duration, "--size": size } as React.CSSProperties}
      className="pointer-events-none absolute inset-0 rounded-[inherit] [border:1.5px_solid_transparent] ![mask-clip:padding-box,border-box] ![mask-composite:intersect] [mask:linear-gradient(transparent,transparent),linear-gradient(white,white)]"
    >
      <div className="absolute aspect-square w-[calc(var(--size)*1px)] animate-beam bg-gradient-to-l from-brand via-brand-2 to-transparent [offset-anchor:90%_50%] [offset-path:rect(0_auto_auto_0_round_24px)]" />
    </div>
  );
}
