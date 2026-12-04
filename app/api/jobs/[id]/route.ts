import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { jobStatus } from "@/lib/swdbot";
import { saveVideo } from "@/lib/media";
import { finishEdit } from "@/lib/editing";
import { currentOwner, owns } from "@/lib/userkey";
import { filmTick, filmCredits } from "@/lib/film";
import { loadSound, soundActive, soundFirstWaiting, soundTick } from "@/lib/sound";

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
  if (job.template === "edit-cut") return NextResponse.json(job);
  // Filem panjang: enjin babak sendiri
  if (job.template === "long-film") {
    if (pending) { await filmTick(id); job = (await getJob(id))!; }
    else if (job.status === "completed" && job.credits == null) { await filmCredits(id).catch(() => null); job = (await getJob(id))!; }
    return NextResponse.json(job);
  }
  // Lip-sync: audio Seed Audio dijana dahulu, video belum dihantar
  if (pending && !job.provider_job_id && job.template !== "edit-slot" && soundFirstWaiting(await loadSound(id))) {
    await soundTick(id);
    return NextResponse.json(await getJob(id));
  }
  // Video siap, sedang menunggu bunyi Seed Audio 1.5
  if (pending && job.result_url && job.template !== "edit-slot" && soundActive(await loadSound(id))) {
    await soundTick(id);
    return NextResponse.json(await getJob(id));
  }
  const recently = Date.now() - (lastCheck.get(id) || 0) < 12000; // Swdbot syorkan poll 15–30s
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
        // Bunyi automatik: tahan status "processing" sehingga Seed Audio siap digabung
        if (patch.result_url && job.template !== "edit-slot" && soundActive(await loadSound(id))) {
          patch.status = "processing"; patch.progress = 95; patch.error = "Video ready · generating Seed Audio 1.5 sound…";
        }
        if (patch.result_url && job.template === "edit-slot") {
          try { await finishEdit(id, job.inputs); }
          catch (e: any) { patch.error = `New clip is ready but failed to splice: ${e.message}`.slice(0, 500); }
        }
      }
      if (s.error) patch.error = String(s.error).slice(0, 500);
      if (s.settled && s.charged != null) patch.credits = s.charged;
      await updateJob(id, patch);
      job = (await getJob(id))!;
    } catch (e: any) {
      return NextResponse.json({ ...job, warning: e.message });
    } finally {
      busy.delete(id);
    }
  }
  // Video siap tetapi caj Swdbot belum muktamad: semak charged_credits sekali-sekala
  if (job.provider_job_id && job.status === "completed" && job.credits == null && !recently && !busy.has(id)) {
    lastCheck.set(id, Date.now());
    try { const s = await jobStatus(job.provider_job_id); if (s.settled && s.charged != null) { await updateJob(id, { credits: s.charged }); job = (await getJob(id))!; } } catch {}
  }
  return NextResponse.json(job);
}
