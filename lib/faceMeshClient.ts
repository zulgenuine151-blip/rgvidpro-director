"use client";
// Face mesh dalam pelayar (MediaPipe Face Landmarker, Apache-2.0): jejak muka setiap bingkai video sumber, lukis
// mesh nipis di atas video asal, dan rakam semula sebagai video panduan untuk Seedance (ekspresi & gerak bibir).
// Berjalan pada peranti pengguna — tiada kos API, tiada beban pada pelayan.
const VER = "1.3.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export interface MeshResult { blob: Blob; frames: number; withFace: number; missedStreak: number; mime: string }

function pickMime() {
  const opts = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) || "";
}

// Modul ESM rasmi dimuat terus dari CDN pada masa jalan (versi yang dibundel oleh Next tidak merakam bingkai
// dalam ujian sebenar, manakala modul CDN yang sama berfungsi). Jenis TypeScript tetap dari pakej npm.
type Vision = typeof import("@mediapipe/tasks-vision");
const loadVision = (): Promise<Vision> => import(/* webpackIgnore: true */ `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`);

export async function meshVideo(src: string, faces: number, onProgress: (p: number) => void): Promise<MeshResult> {
  const { FilesetResolver, FaceLandmarker, DrawingUtils } = await loadVision();
  const fileset = await FilesetResolver.forVisionTasks(WASM);
  const make = (delegate: "GPU" | "CPU") => FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numFaces: Math.max(1, Math.min(2, faces)),
  });
  const lm = await make("GPU").catch(() => make("CPU"));

  const video = document.createElement("video");
  video.src = src; video.muted = true; video.playsInline = true; video.crossOrigin = "anonymous"; video.preload = "auto";
  await new Promise<void>((res, rej) => { video.onloadedmetadata = () => res(); video.onerror = () => rej(new Error("Video could not be loaded")); });
  // Hadkan sisi panjang kepada 960 px (sama seperti aliran kerja asal) supaya rakaman lancar
  const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
  const W = Math.round((video.videoWidth * scale) / 2) * 2, H = Math.round((video.videoHeight * scale) / 2) * 2;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const draw = new DrawingUtils(ctx);
  const mime = pickMime();
  if (!mime) throw new Error("This browser cannot record video — please use Chrome or Edge on a computer");
  const rec = new MediaRecorder(canvas.captureStream(24), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));

  let frames = 0, withFace = 0, streak = 0, missedStreak = 0, lastTs = -1;
  const paint = () => {
    ctx.drawImage(video, 0, 0, W, H);
    const ts = Math.max(lastTs + 1, Math.round(video.currentTime * 1000));
    lastTs = ts;
    const r = lm.detectForVideo(canvas, ts);
    frames++;
    if (r.faceLandmarks?.length) {
      withFace++; streak = 0;
      for (const f of r.faceLandmarks) {
        draw.drawConnectors(f, FaceLandmarker.FACE_LANDMARKS_TESSELATION, { color: "rgba(255,255,255,0.55)", lineWidth: 0.6 });
        draw.drawConnectors(f, FaceLandmarker.FACE_LANDMARKS_LIPS, { color: "rgba(0,255,200,0.9)", lineWidth: 1.4 });
        draw.drawConnectors(f, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, { color: "rgba(0,200,255,0.9)", lineWidth: 1 });
        draw.drawConnectors(f, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, { color: "rgba(0,200,255,0.9)", lineWidth: 1 });
      }
    } else { streak++; missedStreak = Math.max(missedStreak, streak); }
    onProgress(Math.min(0.99, video.currentTime / (video.duration || 1)));
  };
  const rvfc = (video as any).requestVideoFrameCallback?.bind(video);
  const loop = () => { if (video.ended) return; paint(); if (rvfc) rvfc(loop); else requestAnimationFrame(loop); };

  rec.start(500);
  await video.play();
  if (rvfc) rvfc(loop); else requestAnimationFrame(loop);
  await new Promise<void>((res) => (video.onended = () => res()));
  paint();
  rec.stop();
  await done;
  lm.close();
  onProgress(1);
  const blob = new Blob(chunks, { type: mime.split(";")[0] });
  if (frames < 10 || blob.size < 20000) throw new Error(`No video frames were recorded (${frames} frames, ${Math.round(blob.size / 1024)} KB) — keep this tab visible while the mesh is prepared, then try again`);
  return { blob, frames, withFace, missedStreak, mime };
}
