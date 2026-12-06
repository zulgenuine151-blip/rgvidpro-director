"use client";
import { useEffect, useMemo, useState } from "react";
import { fmtRM, voiceRM, usdToRM } from "@/lib/voicePrice";
import { musicCredits, sfxCredits, voiceCredits } from "@/lib/swdPrice";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import NamedRefs, { slotsReady, type Slot } from "@/components/NamedRefs";
import { BookOpen, Users, Clapperboard, Wallet, Film, Sparkles, X, Plus, ChevronDown } from "lucide-react";
import { DIR_FIELDS, autoDirect, emptyDir, type Direction } from "@/lib/direction";
import { speakerTurns } from "@/lib/shots";
import { FILM_STYLES, MAX_MINUTES, QUESTIONS, SCENE_CHOICES, SCENE_TEXT_MAX, STORY_MAX_CHARS, STORY_MAX_WORDS, PASTE_MAX_WORDS, PASTE_MAX_CHARS, clampWords, isFullStory, isLongStory, wordCount, claudeBrief, contextFromAnswers, langOf, missingRequired, parseScript, isBriefText, storyFromBrief, planFromAnswers, sceneCount, splitStory, wantsDialog, extractDialog } from "@/lib/filmPlan";

type Plan = { balance: number | null; cheapest?: string | null; preferred?: string | null; models: { id: string; name: string; group?: string; credits: number | null; wallet?: string; maxSec: number; cost?: Record<string, number | null>; resolutions: string[]; maxImages: number; audio: boolean; lipsync?: boolean }[]; error?: string };
const cr = (n: number) => (Math.round(n * 100) / 100).toString();

export default function FilmForm({ initialStory = "", initialMinutes = 3 }: { initialStory?: string; initialMinutes?: number }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({ idea: initialStory, transition: "Continuous camera" }));
  const [step, setStep] = useState(0); // soalan semasa dalam temu bual
  const [allQ, setAllQ] = useState(false); // cerita panjang: tunjuk semua soalan jika pengguna mahu
  const [freeMode, setFreeMode] = useState(false);
  const setA = (k: string, v: string) => { setAnswers((p) => ({ ...p, [k]: v })); setAgree(false); };
  const missing = missingRequired(answers);
  const [minutes, setMinutes] = useState(Math.min(MAX_MINUTES, Math.max(1, initialMinutes)));
  const [style, setStyle] = useState("Cinematic");
  const [aspect, setAspect] = useState("16:9");
  const [character, setCharacter] = useState("");
  const [cast, setCast] = useState<Slot[]>([]);
  const [locs, setLocs] = useState<Slot[]>([]);
  const [planText, setPlanText] = useState(""); // jawapan ChatGPT / Claude yang ditampal (untuk senarai watak & lokasi)
  const [placeMiss, setPlaceMiss] = useState(false);
  const [scenes, setScenesRaw] = useState<string[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [dirs, setDirs] = useState<Direction[]>([]); // arahan pengarah setiap babak
  // Sumber bunyi: model video, atau SWD Voice dengan suara watak yang konsisten
  const [sound, setSound] = useState<"video" | "nereo">("video");
  const [nereoOn, setNereoOn] = useState<boolean | null>(null);
  const [elOn, setElOn] = useState<boolean | null>(null);
  useEffect(() => { fetch("/api/key/music", { cache: "no-store" }).then((r) => r.json()).then((d) => { setElOn(!!d.connected); if (d.connected) setMusic(true); }).catch(() => setElOn(false)); }, []);
  const musicOn = !!elOn; // Long Film: muzik SWD Music sahaja
  const [music, setMusic] = useState(false);
  const [voices, setVoices] = useState<{ name: string; url?: string; seconds?: number; busy?: boolean; error?: string }[]>([{ name: "" }]);
  const [voiceNotes, setVoiceNotes] = useState("");
  useEffect(() => { fetch("/api/key/nereo", { cache: "no-store" }).then((r) => r.json()).then((d) => { setNereoOn(!!d.connected); }).catch(() => setNereoOn(false)); }, []);
  const setVoice = (k: number, v: Partial<{ name: string; url?: string; seconds?: number; busy?: boolean; error?: string }>) => setVoices((p) => p.map((x, j) => (j === k ? { ...x, ...v } : x)));
  async function uploadVoice(k: number, file?: File) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setVoice(k, { error: "File is larger than 8 MB" }); return; }
    setVoice(k, { busy: true, error: undefined });
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(file); });
    const res = await fetch("/api/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
    const d = await res.json().catch(() => ({}));
    setVoice(k, res.ok ? { busy: false, url: d.url, seconds: d.seconds } : { busy: false, error: d.error || "Upload failed" });
  }
  const [openDir, setOpenDir] = useState<number | null>(null);
  // Babak, dialog & arahan pengarah sentiasa sejajar
  const setScenes = (s: string[], l?: string[], d?: Direction[]) => {
    setScenesRaw(s); setLines(l ?? s.map((_, i) => lines[i] || "")); setDirs(d ?? s.map((_, i) => dirs[i] || emptyDir()));
  };
  const dialogOn = wantsDialog(answers) || lines.some((l) => l.trim());
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [briefPasted, setBriefPasted] = useState(false);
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
    return typeof v === "number" ? v : null;
  };
  const pool = useMemo(() => (plan?.models || []).filter((m) => m.maxSec >= sec), [plan, sec]);
  const cheapest = useMemo(() => pool.slice().sort((a, b) => (costOf(a) ?? 9e9) - (costOf(b) ?? 9e9))[0], [pool]);
  useEffect(() => {
    fetch("/api/film/plan").then((r) => r.json()).then((d: Plan) => {
      setPlan(d);
      if (d.models?.length && !d.models.some((m) => m.maxSec >= 30)) setSec(15);
    }).catch(() => setPlan({ balance: null, models: [], error: "Failed to load models" }));
  }, []);
  // Bila panjang babak bertukar, pastikan model yang dipilih menyokongnya
  useEffect(() => {
    if (!pool.length || pool.some((m) => m.id === model)) return;
    const pick = pool.find((m) => m.id === plan?.preferred) || (dialogOn && pool.filter((m) => m.audio).sort((a, b) => (costOf(a) ?? 9e9) - (costOf(b) ?? 9e9))[0]) || cheapest;
    if (pick) { setModel(pick.id); setResolution(pick.resolutions[0] || ""); }
  }, [pool]);

  const chosen = pool.find((m) => m.id === model);
  // SWD Voice: pilih model termurah yang boleh lip-sync kepada audio (rujukan audio @Audio1)
  useEffect(() => {
    if (sound !== "nereo" || !pool.length || chosen?.lipsync) return;
    const a = pool.filter((m) => m.lipsync).sort((x, y) => (costOf(x) ?? 9e9) - (costOf(y) ?? 9e9))[0];
    if (a) { setModel(a.id); setResolution(a.resolutions[0] || ""); setAgree(false); }
  }, [sound, pool]);
  // Bila dialog digunakan, pilih model bersuara yang paling murah
  useEffect(() => {
    if (!dialogOn || sound === "nereo" || !pool.length || chosen?.audio) return;
    const a = pool.filter((m) => m.audio).sort((x, y) => (costOf(x) ?? 9e9) - (costOf(y) ?? 9e9))[0];
    if (a) { setModel(a.id); setResolution(a.resolutions[0] || ""); }
  }, [dialogOn, pool, sound]);
  const perScene = costOf(chosen, resolution);
  // Dialog dalam cerita vs dialog dalam ruang 💬 setiap babak — amaran jika ada yang tidak akan disuarakan
  const storyQuotes = ((story || answers.idea || "").match(/["“][^"”\n]{2,600}["”]/g) || []).length;
  const dialogCount = lines.flatMap((l) => (l || "").split(/\s*;\s*/)).filter((x) => x.trim()).length;
  const missingDialog = scenes.length && storyQuotes > dialogCount ? storyQuotes - dialogCount : 0;
  // AI Director dinamik (SWD Voice + model lip-sync + dialog): panjang babak & shot dirancang daripada audio sebenar
  const dynamic = sound === "nereo" && !!chosen?.lipsync && dialogOn && lines.some((l) => (l || "").trim());
  const speakers = (i: number) => speakerTurns(lines[i] || "").length;
    const total = perScene != null ? perScene * scenes.length : null;
  // Baki Swdbot tidak berkaitan dengan model yang dibayar daripada dompet lain (cth SWD Fix)
  const wallet = chosen?.wallet;
  const cinema = !!chosen && /^(swd|cinai):/.test(chosen.id);
  const short = !wallet && total != null && plan?.balance != null && plan.balance < total;
  const crLabel = wallet ? `${wallet} credits` : "credits";
  const filled = scenes.length >= 2 && scenes.every((s) => s.trim().length >= 10);
  const brief = useMemo(() => claudeBrief({ title, story: story || answers.idea || "", character, minutes, style, answers, sec, voice: sound === "nereo" }), [title, story, character, minutes, style, answers, sec, sound]);
  // Isi arahan pengarah automatik (shot, cahaya, lakonan, SFX, muzik, VFX) ikut genre, masa & kedudukan babak
  const autoAll = (s: string[]) => s.map((text, i) => autoDirect({ text, i, n: s.length, sec, answers }));
  const setDir = (i: number, k: keyof Direction, v: string) => { const d = [...dirs]; d[i] = { ...(d[i] || emptyDir()), [k]: v }; setDirs(d); setAgree(false); };
  function buildFromAnswers() {
    if (missing.length) { setErr(`Please answer first: ${missing.map((q) => q.label.split(" (")[0]).join(", ")}`); return; }
    setErr(""); const s = planFromAnswers(answers, n); setScenes(s, s.map((t) => extractDialog(t, sec)), autoAll(s)); setAgree(false);
    if (!character.trim()) setCharacter([answers.protag, answers.support].filter((x) => x && x.trim()).join(". "));
  }

  // Dialog dalam cerita (Hafiz berkata: "…") diambil terus ke ruang 💬 Dialog setiap babak supaya disuarakan
  function makeScenes() {
    const s = splitStory(story, n); const l = s.map((t) => extractDialog(t, sec));
    if (l.some(Boolean) && !wantsDialog(answers)) setA("dialog", "Dialogue + narration");
    setScenes(s, l, autoAll(s)); setAgree(false);
  }
  // Pecah cerita biasa kepada babak (dikongsi oleh tampal cerita & "brief tertampal")
  function scenesFromStory(body: string) {
    const s2 = splitStory(body, n); const l2 = s2.map((t) => extractDialog(t, sec));
    if (l2.some(Boolean) && !wantsDialog(answers)) setA("dialog", "Dialogue + narration");
    setErr(""); setBriefPasted(false); setScenes(s2, l2, autoAll(s2)); setShowPaste(false); setAgree(false);
  }
  function importPaste() {
    if (isBriefText(paste)) {
      // User tertampal brief (arahan untuk Claude), bukan jawapan Claude
      const b = storyFromBrief(paste);
      if (b.characters && !character.trim()) setCharacter(b.characters.slice(0, 1500));
      setBriefPasted(true);
      setErr("This is the BRIEF for Claude/ChatGPT, not the scene plan. Paste it into Claude or ChatGPT, answer its questions, then paste the SCENE 1 … SCENE " + n + " it writes back here.");
      return;
    }
    const { scenes: got, lines: gotLines, dirs: gotDirs } = parseScript(paste);
    const w = /^\s*[*#-]*\s*(?:watak|characters?)\s*[*]*\s*[:\-–]\s*[*]*\s*(.+)$/im.exec(paste);
    if (w && !character.trim()) setCharacter(w[1].trim());
    if (got.length < 2) {
      // Tiada "SCENE 1:" — anggap ia cerita penuh (cth jalan cerita dari Claude/ChatGPT) dan pecahkan kepada babak
      const body = paste.replace(/^\s*[*#-]*\s*(?:watak|characters?)\s*[*]*\s*[:\-–].*$/gim, "").trim();
      if (wordCount(body) < 30) { setErr("No scenes detected. Paste a plan with 'SCENE 1:', 'SCENE 2:'… or paste the full story (at least 30 words)."); return; }
      scenesFromStory(body);
      return;
    }
    if (gotLines.some(Boolean) && !wantsDialog(answers)) setA("dialog", "Dialogue + narration");
    setPlanText(paste);
    setErr(""); setScenes(got, gotLines, autoAll(got).map((a, i) => ({ ...a, ...Object.fromEntries(Object.entries(gotDirs[i] || {}).filter(([, v]) => v)) }))); setMinutes(Math.min(MAX_MINUTES, Math.max(1, Math.round((got.length * sec) / 60)))); setShowPaste(false); setAgree(false);
  }

  async function submit() {
    // Gambar tempat wajib: semua babak dirakam di lokasi yang sama
    // Setiap watak & lokasi dalam cerita WAJIB ada gambar sendiri (muat naik atau dijana)
    if (!slotsReady(cast) || !slotsReady(locs)) { setPlaceMiss(true); setErr(!cast.length || !locs.length ? "List at least one character and one location in step 2, each with a photo." : "Every character and location in step 2 needs a photo (upload or Create photo)."); document.getElementById("film-refs")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const images = cast.map((x) => x.img!), places = locs.map((x) => x.img!);
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/film", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, story: story || answers.idea, context: contextFromAnswers(answers), lines: dialogOn ? lines : [], lang: langOf(answers), style, aspect, model, resolution, sceneSec: sec, scenes, dirs, sound, voiceNotes,
        voices: sound === "nereo" ? voices.filter((v) => v.url && v.name.trim()).map((v) => ({ name: v.name.trim(), url: v.url })) : [], images, places, charNames: cast.map((x) => x.name.trim()), placeNames: locs.map((x) => x.name.trim()),
        character: character.trim() || cast.map((x) => `${x.name.trim()}${x.desc ? ` — ${x.desc}` : ""}`).join(". "), music: music && musicOn, confirm: true }),
      });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Failed to start");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const chip = (on: boolean) => cn("chip", on && "chip-on");

  const filledCount = scenes.filter((x) => x.trim().length >= 10).length;
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
    <div className="min-w-0 space-y-5">
      {/* 1. Soal jawab cerita */}
      <section className="panel space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StepHead n={1} icon={<BookOpen className="h-4 w-4" />} title="Story" sub="Interview or free-form story" />
          <button type="button" onClick={() => setFreeMode(!freeMode)} className="text-xs text-zinc-400 hover:text-white">{freeMode ? "← Back to questions" : "Or write a free-form story →"}</button>
        </div>
        <input className="input" placeholder="Film title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        {freeMode ? (
          <div>
            <textarea className="input min-h-[260px]" maxLength={STORY_MAX_CHARS} value={story} onChange={(e) => setStory(clampWords(e.target.value))}
              placeholder="Tell the story from beginning to end… (up to 5000 words)" />
            <WordCount text={story} />
          </div>
        ) : (
          <>
            {isLongStory(answers) && !allQ ? (
              <div className="space-y-4 rounded-2xl border border-brand/25 bg-brand/[.05] p-4">
                <div>
                  <p className="font-semibold text-brand-2">📖 Long story detected ({wordCount(answers.idea || "").toLocaleString("en-US")} words) — no required questions</p>
                  <p className="mt-1 text-xs text-zinc-400">Scenes will be split straight from your story, in its original order. The options below are optional but help the director notes, lighting and sound.</p>
                </div>
                <textarea rows={6} className="input min-h-[160px] text-sm" maxLength={STORY_MAX_CHARS} value={answers.idea || ""} onChange={(e) => setA("idea", clampWords(e.target.value))} />
                <WordCount text={answers.idea || ""} />
                {QUESTIONS.filter((q) => ["genre", "time", "music", "dialog"].includes(q.key)).map((q) => (
                  <div key={q.key}>
                    <p className="field-label">{q.label} <span className="font-normal text-zinc-500">(optional)</span></p>
                    <div className="flex flex-wrap gap-2">
                      {q.options!.map((o) => <button key={o} type="button" className={chip(answers[q.key] === o)} onClick={() => setA(q.key, answers[q.key] === o ? "" : o)}>{o}</button>)}
                    </div>
                  </div>
                ))}
                <p className="text-xs text-zinc-500">For the same character look in every scene, fill in "2 · Characters" below or upload reference images. <button type="button" onClick={() => setAllQ(true)} className="text-brand">Answer all questions (optional) →</button></p>
              </div>
            ) : (<>
            <p className="text-sm text-zinc-400">Answer the questions below so the plot is well structured and every scene flows smoothly into the next. Questions marked * are required.{isLongStory(answers) && <> <button type="button" onClick={() => setAllQ(false)} className="text-brand">← Back to long-story mode</button></>}</p>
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
                <div key={q.key} className="rounded-2xl border border-white/[.08] bg-panel-2/60 p-4">
                  <p className="text-xs text-zinc-500">Question {step + 1} of {QUESTIONS.length}</p>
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
                  {q.key === "idea" && <><WordCount text={answers.idea || ""} />{isFullStory(answers) && <p className="mt-1 text-xs text-sky-300">Full story detected — the plot questions (opening, conflict, climax, ending) are now optional. Scenes will be split straight from your story. For very long stories, "Plan with Claude" will summarise it more neatly.</p>}</>}
                  <div className="mt-3 flex justify-between">
                    <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="text-sm text-zinc-400 disabled:opacity-30">← Previous</button>
                    {step < QUESTIONS.length - 1
                      ? <button type="button" onClick={() => setStep(step + 1)} className="rounded-xl bg-white/10 px-4 py-1.5 text-sm font-semibold">{(answers[q.key] || "").trim() || q.required ? "Next →" : "Skip →"}</button>
                      : <span className="text-sm text-emerald-300">Last question ✓</span>}
                  </div>
                </div>
              );
            })()}
            </>)}
            {missing.length > 0 && <p className="text-xs text-amber-200">Not answered yet (required): {missing.map((q) => q.label.split(" (")[0]).join(" · ")}</p>}
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="field-label">Film length</p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((m) => <button key={m} type="button" className={chip(minutes === m)} onClick={() => { setMinutes(m); setScenes([]); }}>{m} min</button>)}
            </div>
            <p className="mt-1 text-xs text-zinc-500">{n} scenes × {sec} seconds</p>
            <p className="field-label mt-3">Length of each scene</p>
            <div className="flex flex-wrap gap-2">
              {SCENE_CHOICES.filter((v) => v === 30 || !plan?.models?.some((m) => m.maxSec >= 30)).map((v) => {
                const ok = !plan?.models?.length || plan.models.some((m) => m.maxSec >= v);
                return <button key={v} type="button" disabled={!ok} className={cn(chip(sec === v), !ok && "opacity-40")} onClick={() => { setSec(v); setScenes([]); setAgree(false); }}>{v} sec{v === 30 ? " (recommended)" : ""}</button>;
              })}
            </div>
            <p className="mt-1 text-xs text-zinc-500">{sec === 30 ? "30-second scenes: fewer cuts, a smoother story. Only engines that support 30 seconds (e.g. SWD Cinema) are shown." : "15-second scenes: more models to choose from."}</p>
          </div>
          <div>
            <p className="field-label">Format</p>
            <div className="flex flex-wrap gap-2">
              {[["16:9", "Landscape"], ["9:16", "Vertical"], ["1:1", "Square"]].map(([v, l]) => <button key={v} type="button" className={chip(aspect === v)} onClick={() => setAspect(v)}>{l}</button>)}
            </div>
          </div>
        </div>
        <div>
          <p className="field-label">Visual style</p>
          <div className="flex flex-wrap gap-2">
            {Object.keys(FILM_STYLES).map((s) => <button key={s} type="button" className={chip(style === s)} onClick={() => setStyle(s)}>{s}</button>)}
          </div>
        </div>
      </section>

      {/* 2. Watak */}
      <section className="panel space-y-4 p-5 sm:p-6">
        <StepHead n={2} icon={<Users className="h-4 w-4" />} title="Characters" sub="Locked so they look the same in every scene" />
        <textarea className="input min-h-[90px]" maxLength={1500} value={character} onChange={(e) => setCharacter(e.target.value)}
          placeholder="E.g. Amir — Malay man, 28, thin, short black hair, thin moustache, faded grey T-shirt, denim jacket. Aina — woman, 26, cream headscarf, light blue baju kurung." />
        <div id="film-refs">
          <p className="field-label">Character &amp; location photos</p>
          <NamedRefs chars={cast} setChars={(v) => { setCast(v); setPlaceMiss(false); }} places={locs} setPlaces={(v) => { setLocs(v); setPlaceMiss(false); }} style={style}
            charMax={Math.max(1, (chosen?.maxImages || 9) - Math.min(1, locs.length || 1))} missing={placeMiss}
            source={planText} suggest={[character && `CHARACTERS: ${character.replace(/\.\s+(?=[A-Z])/g, " ; ")}`, answers.setting && `LOCATIONS: ${answers.setting.replace(/,\s*/g, " ; ")}`].filter(Boolean).join("\n")} />
        </div>
      </section>

      {/* 3. Babak */}
      <section className="panel space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StepHead n={3} icon={<Clapperboard className="h-4 w-4" />} title={`Storyboard · ${scenes.length || n} scenes`} sub="Scene text, dialogue and director's notes" />
          <div className="flex flex-wrap gap-2">
            {freeMode
              ? <button type="button" disabled={!story.trim()} onClick={makeScenes} className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-white shadow-glow disabled:opacity-40"><Sparkles className="h-4 w-4" /> Split into {n} scenes</button>
              : <button type="button" onClick={buildFromAnswers} className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold", missing.length ? "bg-white/10 opacity-60" : "bg-brand text-white shadow-glow")}><Sparkles className="h-4 w-4" /> Build {n} scenes</button>}
            <button type="button" onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(brief)}`, "_blank")} className="btn-ghost text-sm">Plan with Claude</button>
            <button type="button" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(brief)}`, "_blank")} className="btn-ghost text-sm">ChatGPT</button>
            <button type="button" onClick={() => setShowPaste(!showPaste)} className="btn-ghost text-sm">📋 Paste plan</button>
          </div>
        </div>
        {showPaste && (
          <div className="space-y-2">
            <textarea className="input min-h-[220px]" value={paste} maxLength={PASTE_MAX_CHARS} onChange={(e) => setPaste(clampWords(e.target.value, PASTE_MAX_WORDS))}
              placeholder={"SCENE 1: ...\nSCENE 2: ...\nCHARACTERS: ...\n\n— or paste the whole story from Claude / ChatGPT (up to 20,000 words) and it will be split into scenes"} />
            <p className="text-xs text-zinc-500">{wordCount(paste).toLocaleString()} / {PASTE_MAX_WORDS.toLocaleString()} words · each scene keeps up to ±900 words</p>
            <button type="button" onClick={importPaste} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Use this plan</button>
            {briefPasted && storyFromBrief(paste).story && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
                <p>⚠️ You pasted the <b>brief</b> (the instructions for Claude/ChatGPT), not Claude's answer. Best result: open Claude or ChatGPT, paste this brief there, answer its questions, then paste the <b>SCENE 1 … SCENE {n}</b> lines it writes back here.</p>
                <button type="button" onClick={() => scenesFromStory(storyFromBrief(paste).story)} className="btn-ghost mt-2 text-xs">Or split the story inside this brief into {n} scenes now (no AI)</button>
              </div>
            )}
          </div>
        )}
        {!scenes.length ? (
          <p className="text-sm text-zinc-500">Answer the questions above, then press "Build scenes" — scenes follow an opening → conflict → twist → climax → ending structure, with transitions between scenes. For a deeper interview, press "Plan with Claude": your AI will ask questions one at a time, then paste the result here. Every scene can be edited.</p>
        ) : (
          <ol className="space-y-3">
            <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[.03] px-3 py-2 text-xs text-zinc-400">
              <span>🎬 Every scene has director notes: shots & camera angles, lighting, acting, SFX, music and VFX — filled in automatically from the genre & the scene's emotion. Press "Director notes" to change them.</span>
              <button type="button" onClick={() => { setDirs(autoAll(scenes)); setAgree(false); }} className="rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-zinc-200">↻ Auto-fill again</button>
            </li>
            {scenes.map((s, i) => (
              <li key={i} className="rounded-2xl border border-white/[.07] bg-panel-2/60 p-3 transition focus-within:border-brand/40 sm:p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="rounded-md bg-gradient-to-r from-brand/30 to-brand-3/30 px-2 py-0.5 font-mono text-[11px] font-bold text-white">SC {String(i + 1).padStart(2, "0")}</span>
                    <span className="font-mono text-[11px] text-zinc-500">{Math.floor((i * sec) / 60)}:{String((i * sec) % 60).padStart(2, "0")} – {Math.floor(((i + 1) * sec) / 60)}:{String(((i + 1) * sec) % 60).padStart(2, "0")}</span>
                  </span>
                  <button type="button" title="Remove scene" onClick={() => { setScenes(scenes.filter((_, j) => j !== i), lines.filter((_, j) => j !== i), dirs.filter((_, j) => j !== i)); setOpenDir(null); }} className="grid h-7 w-7 place-items-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-red-300"><X className="h-4 w-4" /></button>
                </div>
                <div className="space-y-1.5">
                  <textarea rows={2} className="input" value={s} maxLength={SCENE_TEXT_MAX}
                    onChange={(e) => { const c = [...scenes]; c[i] = e.target.value; setScenes(c); setAgree(false); }} />
                  {dialogOn && (
                    <textarea rows={1} className="input border-brand/20 bg-brand/[.05] text-sm" value={lines[i] || ""} maxLength={800}
                      placeholder={'💬 Dialogue / narration (optional) — e.g. AMIR: "Aina, will you marry me?" ; NARRATOR: "That night, everything changed."'}
                      onChange={(e) => { const l = [...lines]; l[i] = e.target.value; setLines(l); setAgree(false); }} />
                  )}
                  {dynamic && speakers(i) > 1 && (
                    <p className="text-[11px] text-emerald-300">👥 {speakers(i)} speaking turns — each speaker gets their own shot, timed to the real length of their recorded line.</p>
                  )}
                  <button type="button" onClick={() => setOpenDir(openDir === i ? null : i)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-2 hover:text-white">
                    🎬 Director notes {openDir === i ? "▴" : "▾"}{openDir !== i && dirs[i]?.shots ? <span className="ml-1 font-normal text-zinc-500">· {dirs[i].shots.replace(/^Shot 1 \([^)]*\):\s*/, "").slice(0, 60)}…</span> : null}
                  </button>
                  {openDir === i && (
                    <div className="grid gap-2 rounded-xl border border-brand/15 bg-brand/[.04] p-2 sm:grid-cols-2">
                      {DIR_FIELDS.map((f) => (
                        <label key={f.key} className={cn("block text-xs text-zinc-400", f.key === "shots" && "sm:col-span-2")}>
                          {f.label}
                          <textarea rows={f.key === "shots" ? 3 : 2} maxLength={400} className="input mt-1 text-xs" value={dirs[i]?.[f.key] || ""} placeholder={f.hint}
                            onChange={(e) => setDir(i, f.key, e.target.value)} />
                        </label>
                      ))}
                      {!(chosen?.audio ?? true) && <p className="text-[11px] text-amber-200/80 sm:col-span-2">The selected model doesn't generate sound — SFX & music won't be heard. Pick a 🔊 model for sound.</p>}
                    </div>
                  )}
                </div>
              </li>
            ))}
            {scenes.length < 20 && <button type="button" onClick={() => setScenes([...scenes, ""], [...lines, ""], [...dirs, autoDirect({ text: "", i: scenes.length, n: scenes.length + 1, sec, answers })])} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 py-3 text-sm font-semibold text-brand-2 transition hover:border-brand/40 hover:bg-brand/5"><Plus className="h-4 w-4" /> Add scene</button>}
          </ol>
        )}
      </section>

      {/* 4. Semak & jana */}
      <section id="film-generate" className="panel space-y-4 p-5 sm:p-6">
        <StepHead n={4} icon={<Wallet className="h-4 w-4" />} title="Review cost & generate" sub="Model, resolution, sound and final check" />
        {plan?.error ? (
          <a href="/kunci" className="block rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">{plan.error}</a>
        ) : !plan ? <p className="text-sm text-muted">Loading models…</p> : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="field-label">Model (same for every scene)</p>
                <select className="input [color-scheme:dark]" value={model} onChange={(e) => { setModel(e.target.value); setResolution(pool.find((m) => m.id === e.target.value)?.resolutions[0] || ""); setAgree(false); }}>
                  {Array.from(new Set(pool.map((m) => m.group || "Model"))).map((g) => (
                    <optgroup key={g} label={g}>
                      {pool.filter((m) => (m.group || "Model") === g).map((m) => { const r = m.resolutions.includes(resolution) ? resolution : m.resolutions[0]; const c = costOf(m, r); return <option key={m.id} value={m.id}>{m.name}{sound === "nereo" ? (m.lipsync ? " 👄" : "") : m.audio ? " 🔊" : ""}{c != null ? ` · ≈${cr(c)}/scene${r ? ` @${r}` : ""}` : ""}{m.id === cheapest?.id ? " (cheapest)" : ""}</option>; })}
                    </optgroup>
                  ))}
                </select>
              </div>
              {chosen && chosen.resolutions.length > 0 && (
                <div>
                  <p className="field-label">Resolution</p>
                  <select className="input [color-scheme:dark]" value={resolution} onChange={(e) => setResolution(e.target.value)}>
                    {chosen.resolutions.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-brand/25 bg-gradient-to-r from-brand/[.12] to-brand-3/[.10] p-4 text-sm">
              <p className="text-base font-bold">Estimate: {total != null ? `${cr(total)} ${crLabel}` : "—"}{resolution ? <span className="ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-zinc-200">@ {resolution}</span> : null} <span className="font-normal text-zinc-400">({scenes.length || n} scenes × {sec} sec × {perScene != null ? cr(perScene) : "?"})</span></p>
              {dynamic && (
                <p className="mt-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[.07] px-3 py-2 text-[12px] leading-relaxed text-emerald-100">
                  🎬 <b>AI Director timing:</b> SWD Voice records every line first. Each dialogue shot then gets the real length of its line (in 5-second units), long lines continue across connected clips cut at natural pauses, and the rest of each scene is filled with opening and reaction shots. Scenes get more or less time depending on the story, not an even split. The total stays close to {Math.round((scenes.length || n) * sec / 60 * 10) / 10} min unless the dialogue needs longer — lines are never cut or sped up.
                </p>
              )}
              {cinema ? (
              <p className="mt-1 text-zinc-400">SWD Cinema makes fast <b className="text-zinc-200">480p</b> scenes (4–30 sec each) with the characters&apos; own voices and sound. Price: <b className="text-zinc-200">≈{chosen?.credits != null ? cr(chosen.credits) : "26"} Swdbot credits per 30-sec scene</b>, charged when each scene is finished. A failed scene is retried automatically at no cost.
                {plan.balance != null && <> Your balance: <b className="text-white">{cr(plan.balance)}</b>.</>}</p>
              ) : (
              <p className="mt-1 text-zinc-400">Based on the Swdbot price list for {chosen?.name || "this model"}{resolution ? ` at ${resolution}` : ""} — change the resolution and this price updates. While a scene is generating, Swdbot temporarily holds {chosen?.credits != null ? <b className="text-zinc-200">≈{cr(chosen.credits)}</b> : "a larger amount"} per scene (its highest setting) and automatically returns the difference when the scene finishes, so you only pay the price above. Failed scenes are retried up to 3 times and refunded.
                {plan.balance != null && <> Your balance: <b className="text-white">{cr(plan.balance)}</b>.</>}</p>
              )}
              <p className="mt-1 text-zinc-400">This takes a while (about 1–2 minutes per scene, 3 scenes at a time). Keep the project page open until the film is stitched together.</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[.02] p-4">
              <p className="field-label">🔊 Sound source (dialogue, narration, SFX, music)</p>
              {/* Drama & Long Film: suara dijana terus oleh model video (lebih konsisten untuk cerita); SWD Voice hanya untuk template lain */}
              <p className="text-xs text-zinc-400">Long films use the <b className="text-zinc-200">video model&apos;s own voices</b>, sound effects and ambience — generated together with the picture for the most consistent result. Pick a model marked 🔊.</p>
              {musicOn ? (
                <label className="flex items-start gap-2 rounded-xl border border-brand/25 bg-brand/[.06] p-3 text-sm">
                  <input type="checkbox" className="mt-1" checked={music} onChange={(e) => { setMusic(e.target.checked); setAgree(false); }} />
                  <span><b>🎵 Background music by SWD Music</b> <span className="text-zinc-400">— an instrumental-only music track composed for each scene&apos;s mood, crossfaded between scenes and automatically lowered when characters speak. {elOn ? "The dialogue stays from the video model; new sound effects & ambience for every scene are also made by SWD Music (from each scene's 🔊 SFX notes)." : "The dialogue and sound effects stay from the video model."} ≈{Math.round((musicCredits((scenes.length || n) * sec) + sfxCredits((scenes.length || n) * sec)) * 100) / 100} Swdbot credits for music + sound effects.</span></span>
                </label>
              ) : elOn === false ? (
                <p className="text-xs text-zinc-500">🎵 Background music is not available right now.</p>
              ) : null}
              {sound === "nereo" && (nereoOn === false ? (
                <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">SWD Voice is not available right now — please contact the admin.</p>
              ) : (
                <>
                  <p className="text-xs text-zinc-400">Each scene: SWD Voice generates the dialogue, SFX and music <b>first</b>, then the video is generated <b>from that audio</b> (@Audio1) so lips, actions and cuts match it, and the same audio becomes the clip's soundtrack. Sound estimate: <b className="text-zinc-200">≈{voiceCredits((scenes.length || n) * sec)} Swdbot credits</b>.</p>
                  {chosen && !chosen.lipsync
                    ? <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-200">⚠️ {chosen.name} can't take audio as a reference, so lips will NOT match the dialogue. Pick a model marked 👄 (e.g. Seedance 2.x / 2.5, Wan 3.0) for real lip-sync.</p>
                    : chosen && <p className="text-xs text-emerald-300">👄 Lip-sync on: {chosen.name} animates the characters' mouths to the SWD Voice audio.</p>}
                  <p className="text-xs font-semibold text-zinc-300">Character voice samples (optional, max 6 · MP3/WAV 2–30 sec) — names must match the dialogue (e.g. AMIR, NARRATOR)</p>
                  {voices.map((v, k) => (
                    <div key={k} className="flex flex-wrap items-center gap-2">
                      <input className="input w-36" placeholder="Character name" value={v.name} maxLength={30} onChange={(e) => setVoice(k, { name: e.target.value })} />
                      <input type="file" accept="audio/*" className="text-xs text-zinc-400" onChange={(e) => uploadVoice(k, e.target.files?.[0])} />
                      <span className="text-xs">{v.busy ? "Uploading…" : v.url ? <span className="text-emerald-300">✓ @audio{k + 1} · {v.seconds}s</span> : v.error ? <span className="text-red-300">{v.error}</span> : null}</span>
                      {voices.length > 1 && <button type="button" onClick={() => setVoices(voices.filter((_, j) => j !== k))} className="text-xs text-zinc-500 hover:text-red-300">✕</button>}
                    </div>
                  ))}
                  {voices.length < 6 && <button type="button" onClick={() => setVoices([...voices, { name: "" }])} className="text-xs text-brand">+ Add character voice</button>}
                  <textarea rows={2} maxLength={400} className="input text-xs" value={voiceNotes} onChange={(e) => setVoiceNotes(e.target.value)}
                    placeholder="Voice descriptions if you have no samples — e.g. AMIR: man, 28, deep & calm voice; AINA: woman, 26, soft; NARRATOR: adult man, warm" />
                  <p className="text-[11px] text-zinc-500">Only use voices you have permission to use.</p>
                </>
              ))}
            </div>
            {dialogOn && sound === "video" && (
              <p className={cn("rounded-xl border p-3 text-sm", chosen?.audio ? "border-sky-400/30 bg-sky-400/5 text-sky-200" : "border-amber-400/40 bg-amber-400/10 text-amber-200")}>
                {chosen?.audio
                  ? `🔊 This model generates voices. Dialogue will be spoken in ${answers.voiceLang || "the language it is written in"}. Pronunciation and lip sync may not be perfect — keep each scene to 2–3 short lines at most.`
                  : "This model doesn't generate voices — dialogue will be ignored. Pick a model marked 🔊 for dialogue/narration."}
              </p>
            )}
            {short && <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">Not enough credits. Shorten the film, pick a cheaper model, or top up.</p>}
            {lines.some((l) => /(^|;\s*)CHARACTER:/.test(l || "")) && (
              <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
                ⚠️ Some dialogue lines start with <b>CHARACTER:</b> because the speaker couldn't be worked out from the story. Replace it with the speaker's name (e.g. AMIR: "…") in each scene's 💬 Dialogue box, so the right voice is used.
              </p>
            )}
            {missingDialog > 0 && (
              <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-200">
                ⚠️ Your story has {storyQuotes} line(s) of dialogue, but only {dialogCount} are in the scenes' 💬 Dialogue boxes. Lines not in a Dialogue box will NOT be spoken. Check each scene and who is speaking (e.g. HAKIM: "…") before generating.
              </p>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              I have reviewed every scene and agree to credits being deducted for this film.
            </label>
            <button type="button" disabled={!agree || !filled || busy || short || !chosen || (sound === "nereo" && (nereoOn === false || voices.some((v) => v.busy)))} onClick={submit}
              className="w-full rounded-xl bg-gradient-to-r from-brand-3 via-brand to-brand-2 px-5 py-3.5 font-bold text-white shadow-glow transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none">
              {busy ? "Starting…" : `🎬 Generate ${Math.round((scenes.length * sec) / 6) / 10}-minute film${total != null ? ` (≈${cr(total)} ${crLabel}${resolution ? ` @ ${resolution}` : ""})` : ""}`}
            </button>
            {!filled && <p className="text-center text-xs text-zinc-500">Fill in at least 2 scenes (10 characters or more each).</p>}
          </>
        )}
      </section>
      {err && <p className="text-center text-sm text-red-300">{err}</p>}
    </div>

    {/* Ringkasan produksi (paparan sahaja) */}
    <aside className="space-y-4 xl:sticky xl:top-6">
      <div className="panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[.06] px-4 py-3">
          <Film className="h-4 w-4 text-brand-2" />
          <p className="font-display text-sm font-semibold">Production</p>
          <span className="ml-auto font-mono text-[10px] uppercase tracking-[.2em] text-zinc-500">{aspect}</span>
        </div>
        <dl className="grid grid-cols-2 gap-px bg-white/[.04] text-sm">
          {([["Length", `${minutes} min`], ["Scenes", `${scenes.length || n} × ${sec}s`], ["Style", style], ["Sound", sound === "nereo" ? "SWD Voice" : "Video model"], ["Model", chosen?.name || "—"], ["Resolution", resolution || "—"]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-[.16em] text-zinc-500">{k}</dt>
              <dd className="mt-0.5 truncate font-medium text-zinc-100">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-zinc-500">Timeline</p>
          <div className="mt-2 flex gap-0.5">
            {Array.from({ length: scenes.length || n }, (_, i) => (
              <span key={i} title={`Scene ${i + 1}`} className={cn("h-6 flex-1 rounded-sm", (scenes[i] || "").trim().length >= 10 ? ((lines[i] || "").trim() ? "bg-gradient-to-b from-brand-2 to-brand" : "bg-brand/60") : "bg-white/[.06]")} />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">{filledCount}/{scenes.length || n} scenes written · bright = with dialogue</p>
        </div>
        <div className="border-t border-white/[.06] px-4 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-zinc-500">Estimate</p>
          <p className="mt-0.5 font-display text-2xl font-bold">{total != null && scenes.length ? cr(total) : perScene != null ? cr(perScene * (scenes.length || n)) : "—"} <span className="text-sm font-medium text-zinc-400">{crLabel}{resolution ? ` @ ${resolution}` : ""}</span></p>
          {plan?.balance != null && <p className="text-[11px] text-zinc-500">Balance: {cr(plan.balance)}</p>}
          <button type="button" onClick={() => document.getElementById("film-generate")?.scrollIntoView({ behavior: "smooth" })}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand/30 bg-brand/10 px-3 py-2 text-sm font-semibold text-brand-2 transition hover:bg-brand/20">
            Review & generate <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
    </div>
  );
}

function StepHead({ n, icon, title, sub }: { n: number; icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand/30 bg-brand/10 text-brand-2">
        {icon}
        <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-brand font-mono text-[9px] font-bold text-white">{n}</span>
      </span>
      <div>
        <h3 className="font-display text-lg font-semibold leading-tight">{title}</h3>
        {sub && <p className="text-xs text-zinc-500">{sub}</p>}
      </div>
    </div>
  );
}

function WordCount({ text }: { text: string }) {
  const w = wordCount(text);
  return <p className={cn("mt-1 text-right text-xs", w >= STORY_MAX_WORDS ? "text-amber-300" : "text-zinc-500")}>{w.toLocaleString("en-US")} / {STORY_MAX_WORDS.toLocaleString("en-US")} words</p>;
}
