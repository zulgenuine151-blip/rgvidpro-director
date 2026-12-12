"use client";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import ProEditForm, { type ProTpl, type ProGenre } from "@/components/ProEditForm";

// Dua cara membuat teaser: ⚡ Instant (enjin automatik) atau 🎬 Pro Edit (diedit oleh studio, dalam giliran)
export default function TeaserModes({ mode, pro, genres, price, children }: { mode: "auto" | "pro"; pro: ProTpl[]; genres: ProGenre[]; price: number; children: ReactNode }) {
  const [m, setM] = useState(mode);
  function pick(x: "auto" | "pro") {
    setM(x);
    const u = new URL(window.location.href);
    if (x === "pro") u.searchParams.set("mode", "pro"); else u.searchParams.delete("mode");
    window.history.replaceState(null, "", u.toString());
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["auto", "⚡ Instant teaser", "Ready in a few minutes — our engine cuts your video to one of 12 styles."],
          ["pro", "🎬 Pro Edit (studio)", "Choose a pro trailer template — our studio edits your clips into it. Usually 10–30 min."],
        ] as const).map(([k, title, sub]) => (
          <button key={k} type="button" onClick={() => pick(k)}
            className={cn("panel p-4 text-left transition", m === k ? "border-brand/60 ring-1 ring-brand" : "hover:border-white/20")}>
            <p className="font-semibold text-white">{title} <span className="ml-1 text-xs font-normal text-zinc-400">· {price} credits</span></p>
            <p className="mt-1 text-xs text-zinc-400">{sub}</p>
          </button>
        ))}
      </div>
      {m === "pro" ? <ProEditForm templates={pro} genres={genres} price={price} /> : children}
    </div>
  );
}
