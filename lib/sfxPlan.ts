// Perancang kesan bunyi (SFX) setiap babak untuk SWD Music (ElevenLabs Sound Effects).
// Babak dipecah kepada detik aksi mengikut urutan teks; setiap detik yang sepadan dengan perpustakaan di bawah
// mendapat satu bunyi khusus (cth kayu patah, tumbukan, jatuh) pada masa anggaran dalam babak, ditambah
// "stinger" sinematik pada detik yang memberi impak emosi (slow-motion, kejutan, kemenangan, sedih).
// Bunyi suasana (ambience) dijana berasingan sebagai lapisan latar yang lebih perlahan.

export type SfxEvent = { t: number; dur: number; prompt: string; gain: number; kind: "hit" | "stinger" };
export type SfxPlan = { ambience: string; events: SfxEvent[] };

type Rule = { re: RegExp; prompt: string; dur: number; gain?: number; kind?: "hit" | "stinger" };

// Urutan penting: peraturan yang lebih khusus didahulukan (cth "kayu patah" sebelum "kayu").
const RULES: Rule[] = [
  { re: /mematahkan|dipatahkan|patah(?:kan)?|terpatah|snap(?:s|ped)?\b|break(?:s|ing)? (?:the )?(?:stick|wood)/i, prompt: "Loud sharp wooden stick snapping in half, crisp dry crack", dur: 1.4, gain: 1.25 },
  { re: /sapu kaki|menyapu kaki|leg sweep|sweep(?:s|ing)? (?:his |the )?leg/i, prompt: "Fast leg sweep whoosh followed by a body slamming hard onto the ground", dur: 1.6, gain: 1.2 },
  { re: /tumbuk|tumbukan|meninju|tinju|menumbuk|pukul|memukul|dipukul|punch|strike(?:s|d)?\b|hits? (?:him|her|the)/i, prompt: "Hard punch impact to the body, heavy meaty thud with a cloth whoosh", dur: 1.1, gain: 1.2 },
  { re: /sepak|sepakan|menyepak|tendang|tendangan|menendang|kick/i, prompt: "Fast martial arts kick whoosh followed by a heavy body impact", dur: 1.3, gain: 1.2 },
  { re: /tampar|menampar|slap/i, prompt: "Sharp loud face slap", dur: 0.8, gain: 1.15 },
  { re: /tepis|menepis|tangkis|menangkis|block(?:s|ed)?\b|parr(?:y|ies)/i, prompt: "Quick forearm block impact, arms clashing with a cloth swish", dur: 0.9, gain: 1.05 },
  { re: /hayun|hayunan|menghayun|swing(?:s|ing)?\b/i, prompt: "Heavy wooden stick swinging fast through the air, strong whoosh", dur: 1.0, gain: 1.05 },
  { re: /mengelak|elak|dodge|duck(?:s|ed)? under/i, prompt: "Fast air whoosh of a strike just missing", dur: 0.8, gain: 1.0 },
  { re: /merampas|rampas|kuncian|mengunci|menangkap|tangkap|grab(?:s|bed)?\b|wrist lock|disarm/i, prompt: "Firm grab and twist, cloth and leather creak, wrist lock struggle", dur: 1.0, gain: 1.05 },
  { re: /kayu (?:itu )?(?:jatuh|tercampak|dicampak|terlepas)|clatter/i, prompt: "Wooden stick clattering and bouncing on hard ground", dur: 1.4, gain: 1.05 },
  { re: /terjatuh|jatuh|terhempas|rebah|tersungkur|terpelanting|falls?\b|fell\b|collapse/i, prompt: "Heavy body falling hard onto gravel ground, thud with scattering stones", dur: 1.6, gain: 1.2 },
  { re: /meluru|menerpa|menyerbu|rush(?:es|ed)?\b|charge(?:s|d)?\b|lunge/i, prompt: "Quick aggressive rush whoosh with cloth flapping", dur: 1.0, gain: 1.0 },
  { re: /pedang|parang|keris|pisau|blade|sword|knife/i, prompt: "Metal blade swish and sharp steel clang", dur: 1.2, gain: 1.15 },
  { re: /tembak|tembakan|pistol|senapang|gunshot|shoots?\b|gun\b/i, prompt: "Loud gunshot with a short outdoor echo", dur: 1.5, gain: 1.2 },
  { re: /letup|letupan|meletup|explosion|explodes?/i, prompt: "Massive explosion boom with debris raining down", dur: 3.0, gain: 1.25 },
  { re: /kaca (?:pecah|berderai)|pecah|berderai|shatter/i, prompt: "Glass shattering loudly into pieces", dur: 1.5, gain: 1.15 },
  { re: /hempas pintu|menghempas|slam(?:s|med)?\b/i, prompt: "Door slamming hard", dur: 1.2, gain: 1.1 },
  { re: /pintu (?:dibuka|terbuka|dikuak)|membuka pintu|door opens?|opens? the door/i, prompt: "Wooden door creaking open slowly", dur: 2.0, gain: 0.95 },
  { re: /pintu pagar|pagar|gate/i, prompt: "Metal gate rattling and clanging", dur: 2.0, gain: 1.05 },
  { re: /lari|berlari|melarikan diri|cabut|runs?\b|ran\b|flee/i, prompt: "Fast running footsteps on gravel fading away into the distance", dur: 3.0, gain: 1.0 },
  { re: /melangkah|langkah|berjalan|footsteps|walks?\b/i, prompt: "Footsteps on gravel", dur: 2.5, gain: 0.85 },
  { re: /beg (?:jatuh|terjatuh|dicampak)|mengutip beg|drops? (?:the )?bag/i, prompt: "Heavy bag dropping onto the ground", dur: 1.0, gain: 0.95 },
  { re: /lampu (?:beranda )?(?:menyala|dinyalakan|terpasang)|lights? (?:turns?|switch(?:es)?) on/i, prompt: "Light switch click with a soft electric bulb hum", dur: 1.0, gain: 0.9 },
  { re: /enjin|kereta (?:berhenti|sampai|tiba)|motosikal|car (?:arrives|stops)|engine/i, prompt: "Car engine idling then switching off", dur: 3.0, gain: 0.95 },
  { re: /telefon (?:berdering|berbunyi)|phone rings?/i, prompt: "Mobile phone ringing", dur: 3.0, gain: 0.95 },
  { re: /guruh|petir|thunder|lightning/i, prompt: "Loud thunder crack rolling into a deep rumble", dur: 3.0, gain: 1.15 },
  // Impak emosi kepada penonton (stinger sinematik)
  { re: /slow[- ]?motion|gerak perlahan|detik klimaks|klimaks|climax/i, prompt: "Cinematic slow-motion impact: deep sub-bass boom with a reverse whoosh riser", dur: 2.5, gain: 1.15, kind: "stinger" },
  { re: /terkejut|tergamam|terpaku|kejutan|tiba-tiba|shock(?:ed)?|reveal|suddenly/i, prompt: "Dramatic cinematic stinger hit, deep orchestral boom", dur: 2.0, gain: 1.1, kind: "stinger" },
  { re: /menang|kemenangan|akhirnya|berjaya|lega|tercungap|victory|triumph|relief/i, prompt: "Short heroic cinematic impact swell with a deep warm boom", dur: 2.2, gain: 1.0, kind: "stinger" },
  { re: /menangis|air mata|teresak|memeluk erat|peluk erat|pilu|cries|tears|sobs/i, prompt: "Soft emotional low cinematic swell with a gentle deep drone", dur: 3.0, gain: 0.8, kind: "stinger" },
];

// Cari padanan yang bermula pada sempadan kata (elak "bangun" → "gun", "melakukan" → "elak")
function searchWord(re: RegExp, s: string): number {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  for (let m = g.exec(s); m; m = g.exec(s)) {
    if (m.index === 0 || !/[A-Za-z]/.test(s[m.index - 1])) return m.index;
    if (m[0].length === 0) g.lastIndex++;
  }
  return -1;
}

// Pecahkan teks babak (tanpa dialog) kepada detik aksi mengikut urutan
function beats(text: string): string[] {
  const clean = text.replace(/[A-Z][A-Z .'-]{1,30}:\s*"[^"]*"/g, " ").replace(/"[^"]*"|“[^”]*”/g, " ").replace(/\s+/g, " ").trim();
  return clean
    .split(/(?<=[.!?;])\s+|,\s*(?=(?:lalu|kemudian|dan|sambil|then|and|before|after|sebelum|selepas)\b)/i)
    .map((x) => x.trim())
    .filter((x) => x.length > 3);
}

export function planSfx(o: { text: string; sfxNote?: string; shotsNote?: string; dur: number }): SfxPlan {
  const dur = Math.max(4, o.dur);
  const bs = beats(o.text);
  const events: SfxEvent[] = [];
  const n = Math.max(1, bs.length);
  bs.forEach((b, k) => {
    const start = (k / n) * dur, span = dur / n;
    // Bunyi aksi dalam detik ini mengikut urutan kemunculan (maks 3 setiap detik)
    const hits = RULES.map((r) => ({ r, at: searchWord(r.re, b) })).filter((x) => x.at >= 0)
      .sort((a, b2) => a.at - b2.at).slice(0, 3);
    const seen = new Set<string>();
    hits.forEach((h, q) => {
      if (seen.has(h.r.prompt)) return;
      seen.add(h.r.prompt);
      const t = Math.min(dur - 0.5, start + span * ((q + 0.6) / (hits.length + 0.6)));
      events.push({ t: Math.round(t * 100) / 100, dur: h.r.dur, prompt: h.r.prompt, gain: h.r.gain ?? 1, kind: h.r.kind || "hit" });
    });
  });
  // Nota pengarah menyebut slow-motion → stinger slow-motion pada detik rampasan/hentaman utama (atau tengah babak)
  const slowRule = RULES.find((r) => /slow-motion impact/.test(r.prompt))!;
  if (/slow[- ]?motion|gerak perlahan/i.test(o.shotsNote || "") && !events.some((e) => e.prompt === slowRule.prompt)) {
    const key = events.find((e) => /grab and twist|snapping|leg sweep/.test(e.prompt)) || events.find((e) => /impact/.test(e.prompt));
    events.push({ t: Math.max(0, Math.round(((key ? key.t - 0.4 : dur * 0.55)) * 100) / 100), dur: slowRule.dur, prompt: slowRule.prompt, gain: slowRule.gain ?? 1.15, kind: "stinger" });
  }
  // Jarak minimum 0.5 s antara bunyi, maksimum 10 bunyi setiap babak (stinger dikekalkan dahulu)
  events.sort((a, b) => a.t - b.t);
  const kept: SfxEvent[] = [];
  for (const e of events) {
    const prev = kept[kept.length - 1];
    if (prev && e.t - prev.t < 0.5 && !(e.kind !== prev.kind)) { if (e.kind === "stinger" && prev.kind !== "stinger") kept[kept.length - 1] = e; continue; }
    kept.push(e);
  }
  const finalEvents = kept.length > 10 ? [...kept.filter((e) => e.kind === "stinger"), ...kept.filter((e) => e.kind === "hit")].slice(0, 10).sort((a, b) => a.t - b.t) : kept;
  // Ambience: ambil bahagian suasana daripada nota SFX pengarah (bukan impak), atau dari teks babak
  const note = (o.sfxNote || "").replace(/\s+/g, " ").trim();
  const ambWords = note.split(/,|;|\band\b/i).map((x) => x.trim()).filter((x) => /crickets?|insects?|cengkerik|wind|angin|rain|hujan|night|malam|dog|anjing|traffic|crowd|birds?|burung|room tone|ambience|ambient|river|sungai|sea|laut|forest|hutan|city|bandar|fan|kipas|distant/i.test(x));
  const place = beats(o.text)[0] || o.text.slice(0, 160);
  const ambience = `Background ambience and room tone only, no impacts, no music, no voices: ${ambWords.length ? ambWords.join(", ") : "natural environment sounds"}. Setting: ${place}`.slice(0, 440);
  return { ambience, events: finalEvents };
}
