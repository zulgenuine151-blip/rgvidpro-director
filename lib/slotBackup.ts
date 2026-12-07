// Slot Editing ✨ Smart Edit — enjin sandaran apabila enjin utama gagal / sibuk
import path from "path";
import { mkdir } from "fs/promises";
import { existsSync } from "fs";
import { MEDIA_DIR } from "./media";
import { updateJob, getJob } from "./db";
import { sourcePath, cutSegment, finishEdit } from "./editing";
import { publicOrigin } from "./publicAudio";
import { nereoEditReady, startNereoEdit, tickNereoEdit, assembleNereoEdit, cleanNereoEdit, nereoEditCost, type NereoEdit } from "./nereoEdit";
import { chargeCredits } from "./swdbot";
import { userKey, usdToCredits, idrToCredits } from "./userkey";
import { uaiKey, submitUaiEdit, uaiStatus, downloadUai } from "./universe";
import { cinKey, submitFix } from "./cinapi";
import { fitToClip } from "./nereoEdit";
import { writeFile, rm } from "fs/promises";
import { notify } from "./notices";
import { captionVideo } from "./captions";

export const slotWork = (id: number) => path.join(MEDIA_DIR, "tmp", `edit-ne-${id}`);

// Mulakan edit sandaran untuk job Slot Editing (potong semula bahagian daripada video sumber)
export async function startSlotBackup(id: number, why?: string): Promise<boolean> {
  if (!nereoEditReady()) return false;
  const job = await getJob(id);
  if (!job) return false;
  const inp = job.inputs || {};
  const src = sourcePath(inp.source || "");
  if (!src || !existsSync(src)) return false;
  const work = slotWork(id);
  await mkdir(work, { recursive: true });
  const seg = path.join(work, "seg.mp4");
  await cutSegment(src, Number(inp.start), Number(inp.end), seg);
  const images: string[] = (() => { try { return JSON.parse(inp.images || "[]"); } catch { return []; } })();
  const ne = await startNereoEdit(seg, work, publicOrigin(), { prompt: job.prompt || inp.instruction || "", images, aspect: job.aspect });
  await updateJob(id, {
    provider_job_id: `ne:${id}`, status: "processing", progress: 8,
    inputs: { ...inp, ne: JSON.stringify(ne), ...(why ? { mainError: why.slice(0, 200) } : {}) },
    error: `SWD Smart Edit is editing seconds ${inp.start}–${inp.end} with the backup engine… usually 5–15 min.`,
  });
  return true;
}

// Semak edit sandaran; apabila siap, cantum ke video asal, caj kredit & beri notifikasi
export async function tickSlotBackup(id: number): Promise<void> {
  const job = await getJob(id);
  if (!job || !job.inputs?.ne) return;
  const ne: NereoEdit = JSON.parse(job.inputs.ne);
  const r = await tickNereoEdit(ne);
  const work = slotWork(id), seg = path.join(work, "seg.mp4");
  if (r.state === "running") {
    const done = ne.parts.filter((p) => p.done).length;
    const min = Math.round((Date.now() - ne.since) / 60000);
    await updateJob(id, { inputs: { ...job.inputs, ne: JSON.stringify(ne) }, progress: Math.min(90, 10 + min * 5), error: `SWD Smart Edit (backup engine): part ${done}/${ne.parts.length} done, ${min} min so far…` });
    return;
  }
  if (r.state === "failed") {
    await cleanNereoEdit(work);
    await updateJob(id, { status: "failed", inputs: { ...job.inputs, ne: JSON.stringify(ne) }, error: `SWD Smart Edit failed: ${r.error || "edit failed"} (nothing was charged)` });
    return;
  }
  const out = path.join(MEDIA_DIR, `${id}.mp4`);
  await assembleNereoEdit(ne, seg, work, out);
  let charged: number | null = null;
  try { const uk = userKey(); if (uk) charged = (await chargeCredits(uk, usdToCredits(nereoEditCost(ne)), `SWD Smart Edit · edit #${id}`, `rgvid-smartb-${id}-${ne.since}`)).charged; } catch {}
  if (charged) notify(job.owner, charged, `SWD Smart Edit · edit #${id}`, `smartb:${id}:${ne.since}`);
  let note = `SWD Smart Edit done${charged ? ` · ${charged} Swdbot credits` : ""}. Seconds ${job.inputs.start}–${job.inputs.end} were edited; the rest of the video and the original sound are unchanged.`;
  try { await finishEdit(id, job.inputs); } catch (e: any) { note = `Edited part is ready but failed to splice: ${e.message}`.slice(0, 500); }
  if (job.inputs.captions !== "off") { const c = await captionVideo(id, { userKey: userKey(), note: `edit #${id}` }); if (c.ok) note += " Captions added."; }
  await cleanNereoEdit(work);
  await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: note, inputs: { ...job.inputs, ne: JSON.stringify(ne) }, ...(charged != null ? { credits: charged } : {}) });
}

// ── Enjin utama untuk Slot Editing: Universe SD2.5 video-to-video ──
export async function startSlotUai(id: number, o: { video: string; prompt: string; images: string[]; sec: number; res: "480p" | "720p"; aspect?: string }): Promise<boolean> {
  const k = uaiKey();
  if (!k) return false;
  const job = await getJob(id);
  if (!job) return false;
  const r = await submitUaiEdit(k, { video: `${o.video}.mp4`, prompt: o.prompt, images: o.images, sec: o.sec, res: o.res, aspect: o.aspect, idem: `slot-${id}-${Date.now()}` });
  await updateJob(id, {
    provider_job_id: `uai:${r.id}`, status: "processing", progress: 5,
    inputs: { ...(job.inputs || {}), uaiRp: String(r.costRp), uaiSince: String(Date.now()) },
    error: `SWD Smart Edit is editing seconds ${job.inputs?.start}–${job.inputs?.end}… usually 4–8 min.`,
  });
  return true;
}

// Enjin utama gagal → cinai → enjin sandaran
async function slotFallback(id: number, why: string): Promise<boolean> {
  const job = await getJob(id);
  if (!job) return false;
  const inp = job.inputs || {};
  const k = cinKey();
  if (k && inp.video) {
    try {
      const r = await submitFix(k, { video: inp.video, images: JSON.parse(inp.images || "[]"), prompt: job.prompt, mode: "smart_edit", res: inp.res === "720p" ? "720p" : "480p" });
      await updateJob(id, { provider_job_id: `cin:${r.id}`, inputs: { ...inp, tries: "1", mainError: why.slice(0, 200) }, progress: 5, error: "Retrying SWD Smart Edit with another engine…" });
      return true;
    } catch {}
  }
  try { return await startSlotBackup(id, why); } catch { return false; }
}

export async function tickSlotUai(id: number): Promise<void> {
  const job = await getJob(id);
  if (!job || !job.provider_job_id?.startsWith("uai:")) return;
  const k = uaiKey();
  const inp = job.inputs || {};
  const since = Number(inp.uaiSince) || new Date(job.created_at || Date.now()).getTime();
  let st: Awaited<ReturnType<typeof uaiStatus>>;
  try { st = k ? await uaiStatus(k, job.provider_job_id.slice(4)) : { state: "failed", error: "engine not available" }; }
  catch (e: any) { st = Date.now() - since > 20 * 60000 ? { state: "failed", error: e.message } : { state: "running" }; }
  if (st.state === "running" && Date.now() - since > 20 * 60000) st = { state: "failed", error: "the edit took too long" };
  if (st.state === "running") {
    const min = Math.round((Date.now() - since) / 60000);
    await updateJob(id, { progress: Math.min(90, 10 + min * 10) });
    return;
  }
  if (st.state === "failed") {
    if (await slotFallback(id, st.error || "edit failed")) return;
    await updateJob(id, { status: "failed", error: `SWD Smart Edit failed: ${st.error} (nothing was charged)` });
    return;
  }
  // Siap: potong semula bahagian asal (untuk saiz/panjang/audio), padankan hasil, cantum ke video asal
  const work = slotWork(id);
  await mkdir(work, { recursive: true });
  const src = sourcePath(inp.source || "");
  if (!src || !existsSync(src)) { await updateJob(id, { status: "failed", error: "The original video is no longer on the server" }); return; }
  const seg = path.join(work, "seg.mp4"), raw = path.join(work, "uai.mp4");
  await cutSegment(src, Number(inp.start), Number(inp.end), seg);
  await writeFile(raw, await downloadUai(k!, st.url!));
  await fitToClip(raw, seg, path.join(MEDIA_DIR, `${id}.mp4`));
  let charged: number | null = null;
  const rp = st.costRp || Number(inp.uaiRp) || 0;
  try { const uk = userKey(); if (uk && rp > 0) charged = (await chargeCredits(uk, idrToCredits(rp), `SWD Smart Edit · edit #${id}`, `rgvid-smartu-${id}-${job.provider_job_id.slice(4, 40)}`)).charged; } catch {}
  let note = `SWD Smart Edit done${charged ? ` · ${charged} Swdbot credits` : ""}. Seconds ${inp.start}–${inp.end} were edited; the rest of the video and the original sound are unchanged.`;
  try { await finishEdit(id, inp); } catch (e: any) { note = `Edited part is ready but failed to splice: ${e.message}`.slice(0, 500); }
  if (inp.captions !== "off") { const c = await captionVideo(id, { userKey: userKey(), note: `edit #${id}` }); if (c.ok) note += " Captions added."; }
  await rm(work, { recursive: true, force: true });
  await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: note, ...(charged != null ? { credits: charged } : {}) });
}
