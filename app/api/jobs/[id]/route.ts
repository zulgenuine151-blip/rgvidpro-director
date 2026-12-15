import { saveFilmKey } from "@/lib/filmKeys";
import { NextResponse } from "next/server";
import { getJob, updateJob, listJobs } from "@/lib/db";
import { jobStatus } from "@/lib/swdbot";
import { saveVideo } from "@/lib/media";
import { finishEdit } from "@/lib/editing";
import { restoreRecastAudio } from "@/lib/recast";
import { cinKey, fixStatus, downloadFix, cinToSwd, submitFix, RETRYABLE } from "@/lib/cinapi";
import { chargeCredits } from "@/lib/swdbot";
import { userKey } from "@/lib/userkey";
import { notify } from "@/lib/notices";
import { captionVideo } from "@/lib/captions";
import { MEDIA_DIR } from "@/lib/media";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { currentOwner, owns, isAdmin } from "@/lib/userkey";
import { filmTick, filmCredits, loadFilm } from "@/lib/film";
import { startSlotBackup, tickSlotBackup, tickSlotUai } from "@/lib/slotBackup";
import { loadSound, soundActive, soundFirstWaiting, soundTick } from "@/lib/sound";
import { teaserRunning } from "@/lib/teaserEdit";
import { chargeVideoFee } from "@/lib/videoFee";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

// Elak semakan/muat turun berganda untuk job yang sama dalam proses ini
const g = globalThis as any;
const busy: Set<number> = g.__rgBusy || (g.__rgBusy = new Set());
const lastCheck: Map<number, number> = g.__rgLast || (g.__rgLast = new Map());

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  let job = await getJob(id);
  if (!job || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pending = job.status === "queued" || job.status === "processing";
  // Potong & bersih: diproses terus di server (ffmpeg)
  if (job.template === "edit-cut") return reply(publicJob(job));
  // Teaser daripada video pengguna: dirender terus di pelayan; jika pelayan dimulakan semula, tandakan gagal
  if (job.model === "teaser-edit") {
    if (pending && !teaserRunning.has(id) && Date.now() - new Date(job.updated_at).getTime() > 90000) {
      await updateJob(id, { status: "failed", error: "Making the teaser was interrupted — please start it again. Nothing was charged." });
      job = (await getJob(id))!;
    }
    return reply(publicJob(job));
  }
  // Pro Edit: diedit oleh studio (program PC) — tunjuk kedudukan dalam giliran
  if (job.model === "capcut-edit") {
    if (job.status === "queued" && job.inputs?.prep && Date.now() - new Date(job.updated_at).getTime() > 15 * 60000) {
      await updateJob(id, { status: "failed", error: "Preparing your video was interrupted — please send it again. Nothing was charged." });
      return reply(publicJob(await getJob(id)));
    }
    if (job.status === "queued" && job.inputs?.prep) return reply(publicJob({ ...job, error: "Cutting your video into the template's shots…" }));
    if (job.status === "queued") {
      const q = (await listJobs(5000)).filter((j) => j.model === "capcut-edit" && j.status === "queued").map((j) => j.id).sort((a, b) => a - b);
      const pos = q.indexOf(id) + 1;
      return reply(publicJob({ ...job, error: `Waiting for our studio${pos > 1 ? ` — ${pos - 1} order(s) ahead of you` : " — you're next"}. You'll be charged only when it's ready.` }));
    }
    return reply(publicJob(job));
  }
  // Filem panjang: enjin babak sendiri
  if (job.template === "long-film") {
    // Filem yang sedang berjalan: simpan kunci (disulitkan) supaya pelayan teruskan walaupun halaman ditutup
    // Dicuba semula oleh pentadbir atas kredit pentadbir: hanya pelayan (kunci filem) / pentadbir yang menjana
    const adminDrive = job.inputs?.adminDrive === "1" && !isAdmin();
    if (pending && !adminDrive) { await saveFilmKey(id, userKey() || "").catch(() => {}); await filmTick(id); job = (await getJob(id))!; }
    // Penyediaan lagu (Music Video) terganggu, cth pelayan dimulakan semula: tiada fail filem selepas 20 minit
    if (pending && !(await loadFilm(id)) && Date.now() - new Date(job.created_at).getTime() > 20 * 60000) {
      await updateJob(id, { status: "failed", error: "Preparing the song was interrupted — please start the video again. Nothing was charged for the video shots." });
      job = (await getJob(id))!;
    }
    else if (job.status === "completed" && job.credits == null) { await filmCredits(id).catch(() => null); job = (await getJob(id))!; }
    return reply(publicJob(job));
  }
  // Lip-sync: audio SWD Voice dijana dahulu, video belum dihantar
  if (pending && !job.provider_job_id && job.template !== "edit-slot" && soundFirstWaiting(await loadSound(id))) {
    await soundTick(id);
    return reply(publicJob(await getJob(id)));
  }
  // Video siap, sedang menunggu bunyi SWD Voice
  if (pending && job.result_url && job.template !== "edit-slot" && soundActive(await loadSound(id))) {
    await soundTick(id);
    return reply(publicJob(await getJob(id)));
  }
  const recently = Date.now() - (lastCheck.get(id) || 0) < 12000; // Swdbot syorkan poll 15–30s
  // ✨ Smart Edit — enjin utama (Universe SD2.5)
  if (job.provider_job_id?.startsWith("uai:")) {
    if (pending && !recently && !busy.has(id)) {
      busy.add(id); lastCheck.set(id, Date.now());
      try { await tickSlotUai(id); job = (await getJob(id))!; }
      catch (e: any) { return reply(publicJob({ ...job, warning: e.message })); }
      finally { busy.delete(id); }
    }
    return reply(publicJob(job));
  }
  // ✨ Smart Edit — enjin sandaran
  if (job.provider_job_id?.startsWith("ne:")) {
    if (pending && !recently && !busy.has(id)) {
      busy.add(id); lastCheck.set(id, Date.now());
      try { await tickSlotBackup(id); job = (await getJob(id))!; }
      catch (e: any) { return reply(publicJob({ ...job, warning: e.message })); }
      finally { busy.delete(id); }
    }
    return reply(publicJob(job));
  }
  // ✨ Smart Edit (SWD Fix / cinAPI): muat turun bahagian yang disunting, kemudian cantum ke video asal
  if (job.provider_job_id?.startsWith("cin:")) {
    if (pending && !recently && !busy.has(id)) {
      busy.add(id); lastCheck.set(id, Date.now());
      try {
        const key = cinKey();
        if (!key) return reply(publicJob({ ...job, warning: "SWD Smart Edit is not available right now — please contact the admin" }));
        const st = await fixStatus(key, job.provider_job_id.slice(4));
        if (st.state === "done") {
          await mkdir(MEDIA_DIR, { recursive: true });
          await writeFile(path.join(MEDIA_DIR, `${id}.mp4`), await downloadFix(key, st.url!));
          let charged: number | null = null;
          try { const uk = userKey(); if (uk) charged = (await chargeCredits(uk, cinToSwd(st.charged || Number(job.inputs?.est) || 0), `SWD Smart Edit · edit #${id}`, `rgvid-smart-${id}`)).charged; } catch {}
          let note = `SWD Smart Edit done${charged ? ` · ${charged} Swdbot credits` : ""}. Seconds ${job.inputs?.start}–${job.inputs?.end} were edited; the rest of the video and the original sound are unchanged.`;
          try { await finishEdit(id, job.inputs); } catch (e: any) { note = `Edited part is ready but failed to splice: ${e.message}`.slice(0, 500); }
          if (job.inputs?.captions !== "off") { const c = await captionVideo(id, { userKey: userKey(), note: `edit #${id}` }); if (c.ok) note += " Captions added."; }
          await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: note, ...(charged != null ? { credits: charged } : {}) });
        } else if (st.state === "failed" || (st.state === "running" && Date.now() - new Date(job.created_at || Date.now()).getTime() > 15 * 60000 && !job.inputs?.mainError)) {
          const tries = Number(job.inputs?.tries || 1);
          let again = false;
          // Enjin utama gagal / terlalu lama → terus guna enjin sandaran
          try { again = await startSlotBackup(id, st.error || "the edit took too long"); } catch {}
          if (!again && st.state === "running") { job = (await getJob(id))!; return reply(publicJob(job)); }
          if (!again && job.inputs?.video && RETRYABLE.test(st.error || "") && tries < 4) {
            try {
              const r = await submitFix(key, { video: job.inputs.video, images: JSON.parse(job.inputs.images || "[]"), prompt: job.prompt, mode: "smart_edit", res: job.inputs.res === "720p" ? "720p" : "480p" });
              await updateJob(id, { provider_job_id: `cin:${r.id}`, inputs: { ...job.inputs, tries: String(tries + 1) }, progress: 5, error: `Retrying SWD Smart Edit (try ${tries + 1})…` });
              again = true;
            } catch {}
          }
          if (!again) await updateJob(id, { status: "failed", error: `SWD Smart Edit failed: ${st.error}` });
        } else {
          const min = Math.round((Date.now() - new Date(job.created_at || Date.now()).getTime()) / 60000);
          await updateJob(id, { progress: Math.min(90, 10 + min * 8) });
        }
        job = (await getJob(id))!;
      } catch (e: any) { return reply(publicJob({ ...job, warning: e.message })); }
      finally { busy.delete(id); }
    }
    return reply(publicJob(job));
  }
  if (job.provider_job_id && pending && !recently && !busy.has(id)) {
    busy.add(id);
    lastCheck.set(id, Date.now());
    try {
      const s = await jobStatus(job.provider_job_id);
      const patch: any = { status: s.state === "queued" ? "processing" : s.state };
      if (s.progress != null) patch.progress = s.progress;
      if (s.state === "completed") {
        try { patch.result_url = await saveVideo(id, job.provider_job_id, s.mediaPath); patch.error = null; }
        catch (e: any) { patch.status = "processing"; patch.error = e.message; } // cuba lagi pada poll seterusnya
        // Slot Editing: cantum klip baru ke dalam video asal
        // Bunyi automatik: tahan status "processing" sehingga SWD Voice siap digabung
        if (patch.result_url && job.template !== "edit-slot" && soundActive(await loadSound(id))) {
          patch.status = "processing"; patch.progress = 95; patch.error = "Video ready · generating SWD Voice sound…";
        }
        // Motion Transfer · Recast: buang audio janaan, pulihkan seluruh audio asal video sumber
        if (patch.result_url && job.template === "motion-transfer" && job.inputs?.restoreAudio) {
          try { await restoreRecastAudio(id); }
          catch (e: any) { patch.error = `Video is ready, but the original audio could not be restored: ${e.message}`.slice(0, 500); }
        }
        if (patch.result_url && job.template === "edit-slot") {
          try { await finishEdit(id, job.inputs); }
          catch (e: any) { patch.error = `New clip is ready but failed to splice: ${e.message}`.slice(0, 500); }
        }
      }
      // Kapsyen automatik untuk video yang sudah siap (video dengan SWD Voice dikapsyen selepas bunyi digabung)
      if (patch.status === "completed" && patch.result_url && job.inputs?.captions !== "off") {
        const c = await captionVideo(id, { userKey: userKey(), note: `${job.template === "edit-slot" ? "edit" : "video"} #${id}` });
        if (c.ok) patch.error = [patch.error, "Captions added."].filter(Boolean).join(" ");
      }
      if (s.error) patch.error = String(s.error).slice(0, 500);
      if (s.settled && s.charged != null) { patch.credits = s.charged; notify(job.owner, s.charged, `${job.template === "edit-slot" ? "Edit" : "Video"} #${id}`, `job:${id}`); }
      await updateJob(id, patch);
      job = (await getJob(id))!;
    } catch (e: any) {
      return reply(publicJob({ ...job, warning: e.message }));
    } finally {
      busy.delete(id);
    }
  }
  // Video siap tetapi caj Swdbot belum muktamad: semak charged_credits sekali-sekala
  if (job.provider_job_id && job.status === "completed" && job.credits == null && !recently && !busy.has(id)) {
    lastCheck.set(id, Date.now());
    try { const s = await jobStatus(job.provider_job_id); if (s.settled && s.charged != null) { await updateJob(id, { credits: s.charged }); notify(job.owner, s.charged, `${job.template === "edit-slot" ? "Edit" : "Video"} #${id}`, `job:${id}`); job = (await getJob(id))!; } } catch {}
  }
  return reply(publicJob(job));
}

// Video siap: caj perkhidmatan Director (10 kredit, sekali sahaja) sebelum dihantar ke pelayar
async function reply(j: any) {
  if (j?.id && j.status === "completed") await chargeVideoFee(j.id, userKey());
  return NextResponse.json(j);
}

// Jangan dedahkan pembekal: buang id kerja pembekal & nama model dalaman
function publicJob(j: any) {
  if (!j) return j;
  const { provider_job_id, ...rest } = j;
  const model = typeof rest.model === "string" && /^(cinai|swd):/.test(rest.model) ? (/edit/.test(rest.model) ? "SWD Smart Edit" : "SWD Cinema") : rest.model;
  return { ...rest, model };
}
