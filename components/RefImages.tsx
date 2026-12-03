"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";

export const MAX_REFS = 9;

// Kecilkan gambar di browser (maks 1024px) supaya 9 gambar masih ringan untuk dihantar
export function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const r = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.85)); URL.revokeObjectURL(img.src);
    };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}

export async function addFiles(list: FileList | null, cur: string[], max = MAX_REFS) {
  const files = Array.from(list || []).filter((f) => f.type.startsWith("image/")).slice(0, Math.max(0, max - cur.length));
  const out = await Promise.all(files.map(fileToDataUri));
  return [...cur, ...out].slice(0, max);
}

// Grid gambar rujukan (sehingga 9): tambah banyak sekali gus, buang satu-satu
export default function RefImages({ value, onChange, max = MAX_REFS, hint, compact }: {
  value: string[]; onChange: (v: string[]) => void; max?: number; hint?: string; compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const size = compact ? "h-14 w-14" : "h-20 w-20";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {value.map((src, i) => (
          <div key={i} className={cn("relative", size)}>
            <img src={src} alt="" className="h-full w-full rounded-xl object-cover ring-1 ring-white/10" />
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] font-bold">{i + 1}</span>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-zinc-800 text-xs text-white hover:bg-red-500">✕</button>
          </div>
        ))}
        {value.length < max && (
          <label className={cn("grid cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 bg-white/[.03] text-center text-xs text-zinc-400 transition hover:border-brand/60 hover:text-white", size)}>
            {busy ? "…" : <span><span className="block text-xl leading-none">+</span>Image</span>}
            <input type="file" accept="image/*" multiple className="hidden" disabled={busy}
              onChange={async (e) => { setBusy(true); onChange(await addFiles(e.target.files, value, max)); setBusy(false); e.target.value = ""; }} />
          </label>
        )}
      </div>
      <p className="mt-2 text-xs text-zinc-500">{value.length}/{max} reference images{hint ? ` · ${hint}` : ""}</p>
    </div>
  );
}
