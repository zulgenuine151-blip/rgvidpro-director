"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/cn";

// Aceternity UI "Card Hover Effect" (percuma): sorotan lembut yang mengikut kad yang dihover
export default function HoverGrid({ items, className }: { items: React.ReactNode[]; className?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div className={cn("grid", className)}>
      {items.map((node, i) => (
        <div key={i} className="group relative p-1.5" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
          <AnimatePresence>
            {hover === i && (
              <motion.span
                className="absolute inset-0 block rounded-[22px] bg-gradient-to-br from-brand/25 via-brand-3/15 to-transparent"
                layoutId="rgv-hover-bg"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.15 } }}
                exit={{ opacity: 0, transition: { duration: 0.15, delay: 0.1 } }}
              />
            )}
          </AnimatePresence>
          <div className="relative h-full">{node}</div>
        </div>
      ))}
    </div>
  );
}
