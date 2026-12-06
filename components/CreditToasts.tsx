"use client";
import { useEffect, useState } from "react";

type Notice = { id: number; credits: number; note: string; balance?: number; at: number };

// Notis setiap kali kredit Swdbot ditolak (gambar, video, audio, muzik, edit…)
export default function CreditToasts() {
  const [list, setList] = useState<Notice[]>([]);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const d = await fetch("/api/notices", { cache: "no-store" }).then((r) => r.json());
        if (!stop && d.notices?.length) {
          setList((l) => [...l, ...d.notices].slice(-5));
          for (const n of d.notices as Notice[]) setTimeout(() => setList((l) => l.filter((x) => x.id !== n.id)), 9000);
        }
      } catch {}
    };
    tick();
    const t = setInterval(tick, 8000);
    const vis = () => tick();
    document.addEventListener("visibilitychange", vis);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, []);
  if (!list.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
      {list.map((n) => (
        <div key={n.id} role="status" className="pointer-events-auto rounded-2xl border border-amber-300/30 bg-zinc-900/95 p-3 text-sm shadow-xl backdrop-blur">
          <p className="font-semibold text-amber-200">🪙 −{n.credits} Swdbot credits</p>
          <p className="mt-0.5 text-zinc-300">{n.note}</p>
          {n.balance != null && Number.isFinite(n.balance) && <p className="mt-0.5 text-xs text-zinc-500">Balance: {Math.round(n.balance * 100) / 100}</p>}
        </div>
      ))}
    </div>
  );
}
