"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import RefImages from "@/components/RefImages";
import { DIR_FIELDS, autoDirect, emptyDir, type Direction } from "@/lib/direction";
import { FILM_STYLES, MAX_MINUTES, QUESTIONS, SCENE_CHOICES, SCENE_TEXT_MAX, STORY_MAX_CHARS, STORY_MAX_WORDS, clampWords, isFullStory, isLongStory, wordCount, claudeBrief, contextFromAnswers, langOf, missingRequired, parseScript, planFromAnswers, sceneCount, splitStory, wantsDialog } from "@/lib/filmPlan";

type Plan = { balance: number | null; cheapest?: string | null; models: { id: string; name: string; group?: string; credits: number | null; maxSec: number; cost?: Record<string, number | null>; resolutions: string[]; maxImages: number; audio: boolean }[]; error?: string };
const cr = (n: number) => (Math.round(n * 100) / 100).toString();

export default function FilmForm({ initialStory = "", initialMinutes = 3 }: { initialStory?: string; initialMinutes?: number }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({ idea: initialStory, transition: "Kamera bersambung" }));
  const [step, setStep] = useState(0); // soalan semasa dalam temu bual
  const [allQ, setAllQ] = useState(false); // cerita panjang: tunjuk semua soalan jika pengguna mahu
  const [freeMode, setFreeMode] = useState(false);
  const setA = (k: string, v: string) => { setAnswers((p) => ({ ...p, [k]: v })); setAgree(false); };
  const missing = missingRequired(answers);
  const [minutes, setMinutes] = useState(Math.min(MAX_MINUTES, Math.max(1, initialMinutes)));
  const [style, setStyle] = useState("Sinematik");
  const [aspect, setAspect] = useState("16:9");
  const [character, setCharacter] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [scenes, setScenesRaw] = useState<string[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [dirs, setDirs] = useState<Direction[]>([]); // arahan pengarah setiap babak
  // Sumber bunyi: model video, atau Seed Audio 1.5 (Nereo) dengan suara watak yang konsisten
  const [sound, setSound] = useState<"video" | "nereo">("video");
  const [nereoOn, setNereoOn] = useState<boolean | null>(null);
  const [voices, setVoices] = useState<{ name: string; url?: string; seconds?: number; busy?: boolean; error?: string }[]>([{ name: "" }]);
  const [voiceNotes, setVoiceNotes] = useState("");
  useEffect(() => { fetch("/api/key/nereo", { cache: "no-store" }).then((r) => r.json()).then((d) => { setNereoOn(!!d.connected); if (d.connected) setSound("nereo"); }).catch(() => setNereoOn(false)); }, []);
  const setVoice = (k: number, v: Partial<{ name: string; url?: string; seconds?: number; busy?: boolean; error?: string }>) => setVoices((p) => p.map((x, j) => (j === k ? { ...x, ...v } : x)));
  async function uploadVoice(k: number, file?: File) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setVoice(k, { error: "Fail melebihi 8 MB" }); return; }
    setVoice(k, { busy: true, error: undefined });
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); });
    const res = await fetch("/api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
    const d = await res.json().catch(() => ({}));
    setVoice(k, res.ok ? { busy: false, url: d.url, seconds: d.seconds } : { busy: false, error: d.error || "Gagal muat naik" });
  }
  const [openDir, setOpenDir] = useState<number | null>(null);
  // Babak, dialog & arahan pengarah sentiasa sejajar
  const setScenes = (s: string[], l?: string[], d?: Direction[]) => {
    setScenesRaw(s); setLines(l ?? s.map((_, i) => lines[i] || "")); setDirs(d ?? s.map((_, i) => dirs[i] || emptyDir()));
  };
  const dialogOn = wantsDialog(answers) || lines.some((l) => l.trim());
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [model, setModel] = useState("");
  const [resolution, setResolution] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Panjang setiap babak: 30 saat jika ada model yang sokong (cth Seedance 2.5), jika tidak 15 saat
  const [sec, setSec] = useState(30);
  const n = sceneCount(minutes, sec);
  type PM = Plan["models"][number];
  const costOf = (m: PM | undefined, res?: string): number | null => {
    if (!m) return null;
    const v = m.cost?.[`${res || m.resolutions[0]}:${sec}`];
    return typeof v === "number" ? v : m.credits != null ? (m.credits * sec) / 5 : null;
  };
  const pool = useMemo(() => (plan?.models || []).filter((m) => m.maxSec >= sec), [plan, sec]);
  const cheapest = useMemo(() => pool.slice().sort((a, b) => (costOf(a) ?? 9e9) - (costOf(b) ?? 9e9))[0], [pool]);
  useEffect(() => {
    fetch("/api/film/plan").then((r) => r.json()).then((d: Plan) => {
      setPlan(d);
      if (d.models?.length && !d.models.some((m) => m.maxSec >= 30)) setSec(15);
    }).catch(() => setPlan({ balance: null, models: [], error: "Gagal memuat model" }));
  }, []);
  // Bila panjang babak bertukar, pastikan model yang dipilih menyokongnya
  useEffect(() => {
    if (!pool.length || pool.some((m) => m.id === model)) return;
    const pick = (dialogOn && pool.filter((m) => m.audio).sort((a, b) => (costOf(a) ?? 9e9) - (costOf(b) ?? 9e9))[0]) || cheapest;
    if (pick) { setModel(pick.id); setResolution(pick.resolutions[0] || ""); }
  }, [pool]);

  const chosen = pool.find((m) => m.id === model);
  // Bila dialog digunakan, pilih model bersuara yang paling murah
  useEffect(() => {
    if (!dialogOn || sound === "nereo" || !pool.length || chosen?.audio) return;
    const a = pool.filter((m) => m.audio).sort((x, y) => (costOf(x) ?? 9e9) - (costOf(y) ?? 9e9))[0];
    if (a) { setModel(a.id); setResolution(a.resolutions[0] || ""); }
  }, [dialogOn, pool, sound]);
  const perScene = costOf(chosen, resolution);
  const total = perScene != null ? perScene * scenes.length : null;
  const short = total != null && plan?.balance != null && plan.balance < total;
  const filled = scenes.length >= 2 && scenes.every((s) => s.trim().length >= 10);
  const brief = useMemo(() => claudeBrief({ title, story: story || answers.idea || "", character, minutes, style, answers, sec }), [title, story, character, minutes, style, answers, sec]);
  // Isi arahan pengarah automatik (shot, cahaya, lakonan, SFX, muzik, VFX) ikut genre, masa & kedudukan babak
  const autoAll = (s: string[]) => s.map((text, i) => autoDirect({ text, i, n: s.length, sec, answers }));
  const setDir = (i: number, k: keyof Direction, v: string) => { const d = [...dirs]; d[i] = { ...(d[i] || emptyDir()), [k]: v }; setDirs(d); setAgree(false); };
  function buildFromAnswers() {
    if (missing.length) { setErr(`Sila jawab dahulu: ${missing.map((q) => q.label.split(" (")[0]).join(", ")}`); return; }
    setErr(""); const s = planFromAnswers(answers, n); setScenes(s, s.map(() => ""), autoAll(s)); setAgree(false);
    if (!character.trim()) setCharacter([answers.protag, answers.support].filter((x) => x && x.trim()).join(". "));
  }

  function makeScenes() { const s = splitStory(story, n); setScenes(s, s.map(() => ""), autoAll(s)); setAgree(false); }
  function importPaste() {
    const { scenes: got, lines: gotLines, dirs: gotDirs } = parseScript(paste);
    const w = /^\s*[*#-]*\s*watak\s*[*]*\s*[:\-–]\s*[*]*\s*(.+)$/im.exec(paste);
    if (w && !character.trim()) setCharacter(w[1].trim());
    if (got.length < 2) { setErr("Tiada babak dikesan. Pastikan setiap baris bermula dengan 'BABAK 1:', 'BABAK 2:' dan seterusnya."); return; }
    if (gotLines.some(Boolean) && !wantsDialog(answers)) setA("dialog", "Dialog + naratif");
    setErr(""); setScenes(got, gotLines, autoAll(got).map((a, i) => ({ ...a, ...Object.fromEntries(Object.entries(gotDirs[i] || {}).filter(([, v]) => v)) }))); setMinutes(Math.min(MAX_MINUTES, Math.max(1, Math.round((got.length * sec) / 60)))); setShowPaste(false); setAgree(false);
  }

  async function submit() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/film", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, story: story || answers.idea, character, context: contextFromAnswers(answers), lines: dialogOn ? lines : [], lang: langOf(answers), style, aspect, model, resolution, sceneSec: sec, scenes, dirs, sound, voiceNotes,
        voices: sound === "nereo" ? voices.filter((v) => v.url && v.name.trim()).map((v) => ({ name: v.name.trim(), url: v.url })) : [], images, confirm: true }),
      });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Gagal memulakan");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const chip = (on: boolean) => cn("chip", on && "chip-on");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* 1. Soal jawab cerita */}
      <section className="glass space-y-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold">1 · Soal jawab cerita</h3>
          <button type="button" onClick={() => setFreeMode(!freeMode)} className="text-xs text-zinc-400 hover:text-white">{freeMode ? "← Kembali ke soal jawab" : "Atau tulis cerita bebas →"}</button>
        </div>
        <input className="input" placeholder="Tajuk filem (pilihan)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        {freeMode ? (
          <div>
            <textarea className="input min-h-[260px]" maxLength={STORY_MAX_CHARS} value={story} onChange={(e) => setStory(clampWords(e.target.value))}
              placeholder="Ceritakan dari awal hingga akhir… (sehingga 5000 patah perkataan)" />
            <WordCount text={story} />
          </div>
        ) : (
          <>
            {isLongStory(answers) && !allQ ? (
              <div className="space-y-4 rounded-2xl border border-sky-400/30 bg-sky-400/[.04] p-4">
                <div>
                  <p className="font-semibold text-sky-200">📖 Cerita panjang dikesan ({wordCount(answers.idea || "").toLocaleString("ms-MY")} patah perkataan) — tiada soalan wajib</p>
                  <p className="mt-1 text-xs text-zinc-400">Babak akan dipecahkan terus dari cerita anda, ikut susunan asal. Pilihan di bawah tidak wajib, tetapi membantu arahan pengarah, cahaya dan bunyi.</p>
                </div>
                <textarea rows={6} className="input min-h-[160px] text-sm" maxLength={STORY_MAX_CHARS} value={answers.idea || ""} onChange={(e) => setA("idea", clampWords(e.target.value))} />
                <WordCount text={answers.idea || ""} />
                {QUESTIONS.filter((q) => ["genre", "time", "music", "dialog"].includes(q.key)).map((q) => (
                  <div key={q.key}>
                    <p className="field-label">{q.label} <span className="font-normal text-zinc-500">(pilihan)</span></p>
                    <div className="flex flex-wrap gap-2">
                      {q.options!.map((o) => <button key={o} type="button" className={chip(answers[q.key] === o)} onClick={() => setA(q.key, answers[q.key] === o ? "" : o)}>{o}</button>)}
                    </div>
                  </div>
                ))}
                <p className="text-xs text-zinc-500">Untuk rupa watak yang sama di setiap babak, isi bahagian "2 · Watak" di bawah atau muat naik gambar rujukan. <button type="button" onClick={() => setAllQ(true)} className="text-brand">Jawab semua soalan (pilihan) →</button></p>
              </div>
            ) : (<>
            <p className="text-sm text-zinc-400">Jawab soalan di bawah supaya jalan cerita tersusun dan setiap babak bersambung dengan lancar. Soalan bertanda * wajib.{isLongStory(answers) && <> <button type="button" onClick={() => setAllQ(false)} className="text-brand">← Kembali ke mod cerita panjang</button></>}</p>
            <div className="flex flex-wrap gap-1.5">
              {QUESTIONS.map((q, i) => {
                const done = !!(answers[q.key] || "").trim();
                return <button key={q.key} type="button" onClick={() => setStep(i)} title={q.label}
                  className={cn("h-7 min-w-7 rounded-full px-2 text-xs font-bold transition", i === step ? "bg-brand text-white" : done ? "bg-emerald-400/20 text-emerald-300" : q.required ? "bg-amber-400/15 text-amber-200" : "bg-white/5 text-zinc-500")}>{done ? "✓" : i + 1}</button>;
              })}
            </div>
            {(() => {
              const q = QUESTIONS[step];
              return (
                <div key={q.key} className="rounded-2xl border border-white/10 bg-white/[.02] p-4">
                  <p className="text-xs text-zinc-500">Soalan {step + 1} daripada {QUESTIONS.length}</p>
                  <p className="mt-1 font-semibold">{q.label}{q.required && <span className="text-brand"> *</span>}</p>
                  {q.type === "chips" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {q.options!.map((o) => <button key={o} type="button" className={chip(answers[q.key] === o)} onClick={() => setA(q.key, o)}>{o}</button>)}
                    </div>
                  ) : (
                    <textarea autoFocus rows={q.key === "idea" ? 8 : 3} className={cn("input mt-3", q.key === "idea" && "min-h-[200px]")} maxLength={q.key === "idea" ? STORY_MAX_CHARS : 600} value={answers[q.key] || ""} placeholder={q.hint}
                      onChange={(e) => setA(q.key, q.key === "idea" ? clampWords(e.target.value) : e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && q.key !== "idea") { e.preventDefault(); setStep(Math.min(QUESTIONS.length - 1, step + 1)); } }} />
                  )}
                  {q.key === "idea" && <><WordCount text={answers.idea || ""} />{isFullStory(answers) && <p className="mt-1 text-xs text-sky-300">Cerita penuh dikesan — soalan jalan cerita (permulaan, konflik, kemuncak, pengakhiran) kini pilihan. Babak akan dipecahkan terus dari cerita anda. Untuk cerita sangat panjang, "Rancang dengan Claude" akan meringkaskannya dengan lebih kemas.</p>}</>}
                  <div className="mt-3 flex justify-between">
                    <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="text-sm text-zinc-400 disabled:opacity-30">← Sebelum</button>
                    {step < QUESTIONS.length - 1
                      ? <button type="button" onClick={() => setStep(step + 1)} className="rounded-xl bg-white/10 px-4 py-1.5 text-sm font-semibold">{(answers[q.key] || "").trim() || q.required ? "Seterusnya →" : "Langkau →"}</button>
                      : <span className="text-sm text-emerald-300">Soalan terakhir ✓</span>}
                  </div>
                </div>
              );
            })()}
            </>)}
            {missing.length > 0 && <p className="text-xs text-amber-200">Belum dijawab (wajib): {missing.map((q) => q.label.split(" (")[0]).join(" · ")}</p>}
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="field-label">Panjang filem</p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((m) => <button key={m} type="button" className={chip(minutes === m)} onClick={() => { setMinutes(m); setScenes([]); }}>{m} minit</button>)}
            </div>
            <p className="mt-1 text-xs text-zinc-500">{n} babak × {sec} saat</p>
            <p className="field-label mt-3">Panjang setiap babak</p>
            <div className="flex flex-wrap gap-2">
              {SCENE_CHOICES.map((v) => {
                const ok = !plan?.models?.length || plan.models.some((m) => m.maxSec >= v);
                return <button key={v} type="button" disabled={!ok} className={cn(chip(sec === v), !ok && "opacity-40")} onClick={() => { setSec(v); setScenes([]); setAgree(false); }}>{v} saat{v === 30 ? " (disyorkan)" : ""}</button>;
              })}
            </div>
            <p className="mt-1 text-xs text-zinc-500">{sec === 30 ? "Babak 30 saat: kurang sambungan, cerita lebih lancar. Hanya model yang sokong 30 saat (cth Seedance 2.5) dipaparkan." : "Babak 15 saat: lebih banyak model boleh dipilih."}</p>
          </div>
          <div>
            <p className="field-label">Format</p>
            <div className="flex flex-wrap gap-2">
              {[["16:9", "Melintang"], ["9:16", "Menegak"], ["1:1", "Segi empat"]].map(([v, l]) => <button key={v} type="button" className={chip(aspect === v)} onClick={() => setAspect(v)}>{l}</button>)}
            </div>
          </div>
        </div>
        <div>
          <p className="field-label">Gaya visual</p>
          <div className="flex flex-wrap gap-2">
            {Object.keys(FILM_STYLES).map((s) => <button key={s} type="button" className={chip(style === s)} onClick={() => setStyle(s)}>{s}</button>)}
          </div>
        </div>
      </section>

      {/* 2. Watak */}
      <section className="glass space-y-4 rounded-3xl p-5">
        <h3 className="font-display text-lg font-bold">2 · Watak (kunci supaya rupa sama di setiap babak)</h3>
        <textarea className="input min-h-[90px]" maxLength={1500} value={character} onChange={(e) => setCharacter(e.target.value)}
          placeholder="Cth: Amir — lelaki Melayu 28 tahun, kurus, rambut pendek hitam, misai nipis, baju-T kelabu lusuh, jaket denim. Aina — wanita 26 tahun, bertudung krim, baju kurung biru muda." />
        <div>
          <p className="field-label">Gambar rujukan watak / tempat (disyorkan)</p>
          <RefImages value={images} onChange={setImages} compact hint="gambar yang sama digunakan untuk semua babak" />
        </div>
      </section>

      {/* 3. Babak */}
      <section className="glass space-y-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold">3 · Babak ({scenes.length || n})</h3>
          <div className="flex flex-wrap gap-2">
            {freeMode
              ? <button type="button" disabled={!story.trim()} onClick={makeScenes} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold disabled:opacity-40">✨ Pecahkan kepada {n} babak</button>
              : <button type="button" onClick={buildFromAnswers} className={cn("rounded-xl px-3 py-2 text-sm font-semibold", missing.length ? "bg-white/10 opacity-60" : "bg-brand text-white")}>✨ Bina {n} babak dari jawapan</button>}
            <button type="button" onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(brief)}`, "_blank")} className="btn-ghost text-sm">Rancang dengan Claude</button>
            <button type="button" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(brief)}`, "_blank")} className="btn-ghost text-sm">ChatGPT</button>
            <button type="button" onClick={() => setShowPaste(!showPaste)} className="btn-ghost text-sm">📋 Tampal rancangan</button>
          </div>
        </div>
        {showPaste && (
          <div className="space-y-2">
            <textarea className="input min-h-[140px]" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"BABAK 1: ...\nBABAK 2: ...\nWATAK: ..."} />
            <button type="button" onClick={importPaste} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Guna rancangan ini</button>
          </div>
        )}
        {!scenes.length ? (
          <p className="text-sm text-zinc-500">Jawab soalan di atas kemudian tekan "Bina babak" — babak disusun ikut struktur pembukaan → konflik → kejutan → kemuncak → pengakhiran, dengan peralihan antara babak. Untuk temu bual yang lebih mendalam, tekan "Rancang dengan Claude": AI anda akan tanya soalan satu demi satu, kemudian tampal hasilnya di sini. Setiap babak boleh disunting.</p>
        ) : (
          <ol className="space-y-2">
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[.03] px-3 py-2 text-xs text-zinc-400">
              <span>🎬 Setiap babak ada arahan pengarah: shot & sudut kamera, pencahayaan, lakonan, SFX, muzik dan VFX — diisi automatik ikut genre & emosi babak. Tekan "Arahan pengarah" untuk ubah.</span>
              <button type="button" onClick={() => { setDirs(autoAll(scenes)); setAgree(false); }} className="rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-zinc-200">↻ Isi semula automatik</button>
            </li>
            {scenes.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 w-14 shrink-0 text-xs font-bold text-zinc-400">Babak {i + 1}<br /><span className="font-normal text-zinc-600">{Math.floor((i * sec) / 60)}:{String((i * sec) % 60).padStart(2, "0")}</span></span>
                <div className="flex-1 space-y-1.5">
                  <textarea rows={2} className="input" value={s} maxLength={SCENE_TEXT_MAX}
                    onChange={(e) => { const c = [...scenes]; c[i] = e.target.value; setScenes(c); setAgree(false); }} />
                  {dialogOn && (
                    <textarea rows={1} className="input border-sky-400/20 bg-sky-400/[.04] text-sm" value={lines[i] || ""} maxLength={400}
                      placeholder={'💬 Dialog / naratif (pilihan) — cth: AMIR: "Aina, kahwin dengan saya?" ; NARATOR: "Malam itu segalanya berubah."'}
                      onChange={(e) => { const l = [...lines]; l[i] = e.target.value; setLines(l); setAgree(false); }} />
                  )}
                  <button type="button" onClick={() => setOpenDir(openDir === i ? null : i)} className="text-xs font-semibold text-amber-200/90 hover:text-amber-100">
                    🎬 Arahan pengarah {openDir === i ? "▴" : "▾"}{openDir !== i && dirs[i]?.shots ? <span className="ml-1 font-normal text-zinc-500">· {dirs[i].shots.replace(/^Shot 1 \([^)]*\):\s*/, "").slice(0, 60)}…</span> : null}
                  </button>
                  {openDir === i && (
                    <div className="grid gap-2 rounded-xl border border-amber-300/15 bg-amber-300/[.03] p-2 sm:grid-cols-2">
                      {DIR_FIELDS.map((f) => (
                        <label key={f.key} className={cn("block text-xs text-zinc-400", f.key === "shots" && "sm:col-span-2")}>
                          {f.label}
                          <textarea rows={f.key === "shots" ? 3 : 2} maxLength={400} className="input mt-1 text-xs" value={dirs[i]?.[f.key] || ""} placeholder={f.hint}
                            onChange={(e) => setDir(i, f.key, e.target.value)} />
                        </label>
                      ))}
                      {!(chosen?.audio ?? true) && <p className="text-[11px] text-amber-200/80 sm:col-span-2">Model dipilih tidak menjana bunyi — SFX & muzik tidak akan kedengaran. Pilih model 🔊 untuk bunyi.</p>}
                    </div>
                  )}
                </div>
                <button type="button" title="Buang babak" onClick={() => { setScenes(scenes.filter((_, j) => j !== i), lines.filter((_, j) => j !== i), dirs.filter((_, j) => j !== i)); setOpenDir(null); }} className="h-8 w-8 shrink-0 rounded-lg text-zinc-500 hover:bg-white/5 hover:text-red-300">✕</button>
              </li>
            ))}
            {scenes.length < 20 && <button type="button" onClick={() => setScenes([...scenes, ""], [...lines, ""], [...dirs, autoDirect({ text: "", i: scenes.length, n: scenes.length + 1, sec, answers })])} className="ml-16 text-sm text-brand">+ Tambah babak</button>}
          </ol>
        )}
      </section>

      {/* 4. Semak & jana */}
      <section className="glass space-y-4 rounded-3xl p-5">
        <h3 className="font-display text-lg font-bold">4 · Semak kos & jana</h3>
        {plan?.error ? (
          <a href="/kunci" className="block rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">{plan.error}</a>
        ) : !plan ? <p className="text-sm text-muted">Memuatkan model…</p> : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="field-label">Model (sama untuk semua babak)</p>
                <select className="input [color-scheme:dark]" value={model} onChange={(e) => { setModel(e.target.value); setResolution(pool.find((m) => m.id === e.target.value)?.resolutions[0] || ""); setAgree(false); }}>
                  {Array.from(new Set(pool.map((m) => m.group || "Model"))).map((g) => (
                    <optgroup key={g} label={g}>
                      {pool.filter((m) => (m.group || "Model") === g).map((m) => { const c = costOf(m); return <option key={m.id} value={m.id}>{m.name}{m.audio ? " 🔊" : ""}{c != null ? ` · ≈${cr(c)}/babak` : ""}{m.id === cheapest?.id ? " (paling murah)" : ""}</option>; })}
                    </optgroup>
                  ))}
                </select>
              </div>
              {chosen && chosen.resolutions.length > 0 && (
                <div>
                  <p className="field-label">Resolusi</p>
                  <select className="input [color-scheme:dark]" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                    {chosen.resolutions.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-gradient-to-r from-brand/15 to-brand-3/15 p-4 text-sm">
              <p className="text-base font-bold">Anggaran: {total != null ? `${cr(total)} kredit` : "—"} <span className="font-normal text-zinc-400">({scenes.length || n} babak × {sec} saat × {perScene != null ? cr(perScene) : "?"})</span></p>
              <p className="mt-1 text-zinc-400">Kredit dipegang oleh Swdbot bagi setiap babak. Babak yang gagal dicuba semula sehingga 3 kali; kredit babak gagal dipulangkan oleh Swdbot.
                {plan.balance != null && <> Baki anda: <b className="text-white">{cr(plan.balance)}</b>.</>}</p>
              <p className="mt-1 text-zinc-400">Proses ini mengambil masa (lebih kurang 1–2 minit setiap babak, 3 babak serentak). Biarkan halaman projek terbuka sehingga filem siap dicantum.</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[.02] p-4">
              <p className="field-label">🔊 Sumber bunyi (dialog, naratif, SFX, muzik)</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chip(sound === "video")} onClick={() => { setSound("video"); setAgree(false); }}>Model video</button>
                <button type="button" className={chip(sound === "nereo")} onClick={() => { setSound("nereo"); setAgree(false); }}>Seed Audio 1.5 (Nereo) — suara konsisten</button>
              </div>
              {sound === "nereo" && (nereoOn === false ? (
                <a href="/kunci" className="block rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">Sambung kunci API Nereo anda dahulu di menu 🔑 Kunci API →</a>
              ) : (
                <>
                  <p className="text-xs text-zinc-400">Setiap babak: video dijana dahulu, kemudian Seed Audio 1.5 jana dialog (ikut masa), SFX dan muzik dari arahan pengarah, lalu digabung ke dalam klip. Anggaran bunyi: <b className="text-zinc-200">≈USD {((scenes.length || n) * sec * 0.003125).toFixed(2)}</b> dari baki Nereo. Gerak bibir tidak disegerakkan.</p>
                  <p className="text-xs font-semibold text-zinc-300">Contoh suara watak (pilihan, maks 6 · MP3/WAV 2–30 saat) — nama mesti sama seperti dalam dialog (cth AMIR, NARATOR)</p>
                  {voices.map((v, k) => (
                    <div key={k} className="flex flex-wrap items-center gap-2">
                      <input className="input w-36" placeholder="Nama watak" value={v.name} maxLength={30} onChange={(e) => setVoice(k, { name: e.target.value })} />
                      <input type="file" accept="audio/*" className="text-xs text-zinc-400" onChange={(e) => uploadVoice(k, e.target.files?.[0])} />
                      <span className="text-xs">{v.busy ? "Memuat naik…" : v.url ? <span className="text-emerald-300">✓ @audio{k + 1} · {v.seconds}s</span> : v.error ? <span className="text-red-300">{v.error}</span> : null}</span>
                      {voices.length > 1 && <button type="button" onClick={() => setVoices(voices.filter((_, j) => j !== k))} className="text-xs text-zinc-500 hover:text-red-300">✕</button>}
                    </div>
                  ))}
                  {voices.length < 6 && <button type="button" onClick={() => setVoices([...voices, { name: "" }])} className="text-xs text-brand">+ Tambah suara watak</button>}
                  <textarea rows={2} maxLength={400} className="input text-xs" value={voiceNotes} onChange={(e) => setVoiceNotes(e.target.value)}
                    placeholder="Gambaran suara jika tiada contoh — cth: AMIR: lelaki 28 tahun, suara garau & tenang; AINA: perempuan 26 tahun, lembut; NARATOR: lelaki dewasa, hangat" />
                  <p className="text-[11px] text-zinc-500">Guna hanya suara yang anda ada kebenaran untuk gunakan.</p>
                </>
              ))}
            </div>
            {dialogOn && sound === "video" && (
              <p className={cn("rounded-xl border p-3 text-sm", chosen?.audio ? "border-sky-400/30 bg-sky-400/5 text-sky-200" : "border-amber-400/40 bg-amber-400/10 text-amber-200")}>
                {chosen?.audio
                  ? `🔊 Model ini menjana suara. Dialog akan diucapkan dalam ${answers.voiceLang || "Bahasa Melayu"}. Sebutan dan penyegerakan bibir mungkin tidak sempurna — pastikan setiap babak maksimum 2–3 ayat pendek.`
                  : "Model ini tidak menjana suara — dialog akan diabaikan. Pilih model bertanda 🔊 untuk dialog/naratif."}
              </p>
            )}
            {short && <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">Baki kredit tidak mencukupi. Kurangkan panjang filem, pilih model lebih murah, atau tambah kredit.</p>}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              Saya sudah semak semua babak dan setuju kredit ditolak untuk filem ini.
            </label>
            <button type="button" disabled={!agree || !filled || busy || short || !chosen || (sound === "nereo" && (nereoOn === false || voices.some((v) => v.busy)))} onClick={submit}
              className="w-full rounded-xl bg-gradient-to-r from-brand to-pink-400 px-5 py-3 font-bold text-white disabled:opacity-40">
              {busy ? "Memulakan…" : `🎬 Jana filem ${Math.round((scenes.length * sec) / 6) / 10} minit${total != null ? ` (≈${cr(total)} kredit)` : ""}`}
            </button>
            {!filled && <p className="text-center text-xs text-zinc-500">Isi sekurang-kurangnya 2 babak (setiap satu 10 aksara atau lebih).</p>}
          </>
        )}
      </section>
      {err && <p className="text-center text-sm text-red-300">{err}</p>}
    </div>
  );
}

function WordCount({ text }: { text: string }) {
  const w = wordCount(text);
  return <p className={cn("mt-1 text-right text-xs", w >= STORY_MAX_WORDS ? "text-amber-300" : "text-zinc-500")}>{w.toLocaleString("ms-MY")} / {STORY_MAX_WORDS.toLocaleString("ms-MY")} patah perkataan</p>;
}
