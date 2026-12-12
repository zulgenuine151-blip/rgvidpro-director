// Salinan order Pro Edit ke Supabase swdbot.io (jadual public.director_pro_orders) supaya order baru
// boleh dipantau dari luar Director. Pilihan: jika SWDBOT_SUPABASE_URL / SWDBOT_SUPABASE_SERVICE_KEY tiada,
// fungsi ini tidak buat apa-apa. Ralat hanya dilog — tidak sekali-kali menghalang order.
import type { Job } from "./db";

const URL_ = (process.env.SWDBOT_SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = (process.env.SWDBOT_SUPABASE_SERVICE_KEY || "").trim();

export function mirrorProOrder(job: Job) {
  if (!URL_ || !KEY || job.model !== "capcut-edit") return;
  const row = {
    job_id: job.id,
    template: job.inputs?.template || job.template,
    title: job.inputs?.title || null,
    clips: Number(job.inputs?.clips || 0) || null,
    tries: Number(job.inputs?.tries || 0),
    status: job.status,
    progress: job.progress,
    message: job.error,
    result_url: job.result_url,
    credits: job.credits ?? null,
    created_at: job.created_at,
    updated_at: job.updated_at,
  };
  fetch(`${URL_}/rest/v1/director_pro_orders?on_conflict=job_id`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(row),
    signal: AbortSignal.timeout(8000),
  })
    .then((r) => { if (!r.ok) console.warn(`[pro-mirror] #${job.id} HTTP ${r.status}`); })
    .catch((e) => console.warn(`[pro-mirror] #${job.id} ${String(e?.message || e).slice(0, 200)}`));
}
