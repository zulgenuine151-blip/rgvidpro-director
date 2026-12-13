"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function KeyForm() {
  const router = useRouter();
  const [st, setSt] = useState<{ connected: boolean; credits?: number; hint?: string; error?: string } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => fetch("/api/key", { cache: "no-store" }).then((r) => r.json()).then(setSt).catch(() => setSt({ connected: false, error: "Can't check the key right now. Refresh to try again." }));
  useEffect(() => { load(); }, []);

  async function save() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
      const d = await r.json().catch(() => ({ error: `Server busy (${r.status}). Try again.` }));
      if (!r.ok) { setErr(d.error || "Failed"); return; }
      setKey(""); await load().catch(() => {}); router.refresh();
    } catch {
      setErr("Connection problem — check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    await fetch("/api/key", { method: "DELETE" }); await load(); router.refresh();
  }

  if (!st) return <p className="text-center text-muted">Loading…</p>;
  return (
    <div className="glass space-y-5 rounded-3xl p-6">
      {st.connected ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="font-semibold text-emerald-300">✓ API key connected ({st.hint})</p>
          {st.credits != null && <p className="mt-1 text-sm text-zinc-300">Your Swdbot credit balance: <b className="text-white">{st.credits.toFixed(2)}</b></p>}
          {st.error && <p className="mt-1 text-sm text-amber-300">{st.error}</p>}
          <button onClick={remove} className="mt-3 text-sm text-red-300 hover:underline">Disconnect this key</button>
        </div>
      ) : (
        <p className="rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-amber-200">No API key yet. You need to connect a key to generate videos.</p>
      )}
      <div>
        <p className="field-label">{st.connected ? "Switch to another key" : "Your Swdbot API key"}</p>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="swd_…" className="input" />
        <button disabled={busy || key.trim().length < 12} onClick={save} className="mt-3 w-full rounded-xl bg-gradient-to-r from-brand to-brand-2 px-4 py-3 font-bold text-white disabled:opacity-40">
          {busy ? "Checking with Swdbot…" : "Verify & connect"}
        </button>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </div>
    </div>
  );
}
