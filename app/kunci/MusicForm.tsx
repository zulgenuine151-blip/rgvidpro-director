"use client";
import { useEffect, useState } from "react";

// Kunci SWD Music — pilihan, untuk muzik latar instrumental (menggantikan muzik SWD Voice)
export default function MusicForm() {
  const [st, setSt] = useState<{ connected: boolean; hint?: string } | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => fetch("/api/key/music", { cache: "no-store" }).then((r) => r.json()).then(setSt);
  useEffect(() => { load(); }, []);

  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/key/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) { setErr(d.error || "Failed"); return; }
    setKey(""); load();
  }
  if (!st) return null;
  return (
    <div className="glass space-y-4 rounded-3xl p-6">
      <div>
        <h2 className="font-display text-lg font-bold">🎵 SWD Music &amp; Dub API Key — optional</h2>
        <p className="mt-1 text-sm text-muted">Background music for your films and drama videos: an <b className="text-zinc-200">instrumental-only</b> track composed for each scene&apos;s mood (no voices or singing), lowered automatically when characters speak. Used instead of SWD Voice music when connected. The same key turns on <b className="text-zinc-200">Fix voice</b>: re-speak words the video model pronounced wrongly, in the same character&apos;s voice. Billed from your SWD Music balance.</p>
      </div>
      {st.connected ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-4">
          <p className="font-semibold text-emerald-300">✓ SWD Music key connected ({st.hint})</p>
          <button onClick={async () => { await fetch("/api/key/music", { method: "DELETE" }); load(); }} className="mt-2 text-sm text-red-300 hover:underline">Disconnect this key</button>
        </div>
      ) : null}
      <div>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="SWD Music API key" className="input" />
        <button disabled={busy || key.trim().length < 12} onClick={save} className="mt-3 w-full rounded-xl bg-white/10 px-4 py-3 font-bold text-white disabled:opacity-40">
          {busy ? "Checking with SWD Music…" : st.connected ? "Change SWD Music key" : "Verify & connect SWD Music"}
        </button>
        {err && <p className="mt-2 text-sm text-red-300">{err}</p>}
      </div>
    </div>
  );
}
