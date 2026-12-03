"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function KeyForm() {
  const router = useRouter();
  const [st, setSt] = useState<{ connected: boolean; credits?: number; hint?: string; error?: string } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => fetch("/api/key", { cache: "no-store" }).then((r) => r.json()).then(setSt);
  useEffect(() => { load(); }, []);

  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(d.error || "Gagal"); return; }
    setKey(""); await load(); router.refresh();
  }
  async function remove() {
    await fetch("/api/key", { method: "DELETE" }); await load(); router.refresh();
  }

  if (!st) return <p className="text-center text-muted">Memuatkan…</p>;
  return (
    <div className="glass space-y-5 rounded-3xl p-6">
      {st.connected ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="font-semibold text-emerald-300">✓ Kunci API disambung ({st.hint})</p>
          {st.credits != null && <p className="mt-1 text-sm text-zinc-300">Baki kredit Swdbot anda: <b className="text-white">{st.credits.toFixed(2)}</b></p>}
          {st.error && <p className="mt-1 text-sm text-amber-300">{st.error}</p>}
          <button onClick={remove} className="mt-3 text-sm text-red-300 hover:underline">Putuskan kunci ini</button>
        </div>
      ) : (
        <p className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">Belum ada kunci API. Anda perlu sambung kunci untuk menjana video.</p>
      )}
      <div>
        <p className="field-label">{st.connected ? "Tukar kepada kunci lain" : "Kunci API Swdbot anda"}</p>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="swd_…" className="input" />
        <button disabled={busy || key.trim().length < 12} onClick={save} className="mt-3 w-full rounded-xl bg-gradient-to-r from-brand to-pink-400 px-4 py-3 font-bold text-white disabled:opacity-40">
          {busy ? "Menyemak dengan Swdbot…" : "Sahkan & sambung"}
        </button>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </div>
    </div>
  );
}
