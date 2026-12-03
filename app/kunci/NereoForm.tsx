"use client";
import { useEffect, useState } from "react";

// Kunci Nereo (Seed Audio 1.5) — pilihan, untuk dialog/SFX/muzik Filem Panjang
export default function NereoForm() {
  const [st, setSt] = useState<{ connected: boolean; hint?: string } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => fetch("/api/key/nereo", { cache: "no-store" }).then((r) => r.json()).then(setSt);
  useEffect(() => { load(); }, []);

  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/key/nereo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(d.error || "Gagal"); return; }
    setKey(""); load();
  }
  if (!st) return null;
  return (
    <div className="glass space-y-4 rounded-3xl p-6">
      <div>
        <h2 className="font-display text-lg font-bold">🔊 Kunci API Nereo (Seed Audio 1.5) — pilihan</h2>
        <p className="mt-1 text-sm text-muted">Untuk Filem Panjang: dialog, naratif, SFX dan muzik dijana oleh Seed Audio 1.5 dengan suara watak yang sama di setiap babak. Dibilkan dari baki Nereo anda (~USD 0.19 seminit bunyi).</p>
      </div>
      {st.connected ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="font-semibold text-emerald-300">✓ Kunci Nereo disambung ({st.hint})</p>
          <button onClick={async () => { await fetch("/api/key/nereo", { method: "DELETE" }); load(); }} className="mt-2 text-sm text-red-300 hover:underline">Putuskan kunci ini</button>
        </div>
      ) : null}
      <div>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Kunci API Nereo" className="input" />
        <button disabled={busy || key.trim().length < 12} onClick={save} className="mt-3 w-full rounded-xl bg-white/10 px-4 py-3 font-bold text-white disabled:opacity-40">
          {busy ? "Menyemak dengan Nereo…" : st.connected ? "Tukar kunci Nereo" : "Sahkan & sambung Nereo"}
        </button>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </div>
    </div>
  );
}
