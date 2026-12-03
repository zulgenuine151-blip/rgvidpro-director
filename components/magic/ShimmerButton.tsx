import { cn } from "@/lib/cn";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { className?: string };

// Butang berkilat (gaya Magic UI "Shimmer Button")
export default function ShimmerButton({ className, children, ...props }: Props) {
  return (
    <button
      style={{ "--shimmer-width": "120px" } as React.CSSProperties}
      className={cn(
        "group relative inline-flex w-full items-center justify-center overflow-hidden rounded-2xl px-6 py-4 text-lg font-bold text-white",
        "bg-gradient-to-r from-brand to-brand-2 shadow-[0_10px_40px_-10px_rgba(255,77,109,.8)] transition-transform active:scale-[.98] disabled:cursor-wait disabled:opacity-60",
        className
      )}
      {...props}
    >
      <span className="absolute inset-0 animate-shimmer bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,.45)_50%,transparent_75%)] bg-[length:var(--shimmer-width)_100%] bg-no-repeat" />
      <span className="relative z-10 flex items-center gap-2">{children}</span>
    </button>
  );
}
