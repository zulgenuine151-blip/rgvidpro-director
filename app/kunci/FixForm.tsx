"use client";
import { useEffect, useState } from "react";

// Kunci SWD Fix — pilihan, untuk butang "Fix shot" (tukar watak / prop dalam satu shot yang sudah siap)
export default function FixForm() {
  const [st, setSt] = useState<{ connected: boolean; hint?: string } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => fetch("/api/key/fix", { cache: "no-store" }).then((r) => r.json()).then(setSt);
  useEffect(() => { load(); }, []);

  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/key/fix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(d.error || "Failed"); return; }
    setKey(""); load();
  }
  if (!st) return null;
  return (
    <div className="glass space-y-4 rounded-3xl p-6">
      <div>
        <h2 className="font-display text-lg font-bold">🛠️ SWD Fix API Key — optional</h2>
        <p className="mt-1 text-sm text-muted">Turns on the <b className="text-zinc-200">Fix shot</b> button in your films: rebuild one finished shot with the right character, outfit or prop from a photo, without regenerating the whole scene. Billed from your SWD Fix balance (about 23 credits ≈ $0.23 per second of shot at 480p). The same key also unlocks <b className="text-zinc-200">Seedance 2.5 Draft</b> for Drama templates and Long Film: fast 480p scenes up to 30 sec with the model&apos;s own voices (≈8.18 SWD Fix credits per second) — available to pick in the model list (HappyWan is the default).</p>
      </div>
      {st.connected ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="font-semibold text-emerald-300">✓ SWD Fix key connected ({st.hint})</p>
          <button onClick={async () => { await fetch("/api/key/fix", { method: "DELETE" }); load(); }} className="mt-2 text-sm text-red-300 hover:underline">Disconnect this key</button>
        </div>
      ) : null}
      <div>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="SWD Fix API key" className="input" />
        <button disabled={busy || key.trim().length < 12} onClick={save} className="mt-3 w-full rounded-xl bg-white/10 px-4 py-3 font-bold text-white disabled:opacity-40">
          {busy ? "Checking with SWD Fix…" : st.connected ? "Change SWD Fix key" : "Verify & connect SWD Fix"}
        </button>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </div>
    </div>
  );
}
