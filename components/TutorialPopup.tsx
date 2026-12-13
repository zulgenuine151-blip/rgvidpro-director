"use client";

import { useEffect, useRef, useState } from "react";
import { PlayCircle, Volume2, X } from "lucide-react";

const VIDEO_SRC = "/tutorial/panduan-long-film.mp4";
const POSTER_SRC = "/tutorial/panduan-poster.jpg";

/**
 * Tutorial video popup. Opens every time the page loads (owner's request),
 * and can be reopened from the "Watch tutorial" button it renders.
 */
export default function TutorialPopup({ title = "Panduan: Sambung API Key & MCP SWDBOT" }: { title?: string }) {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 400);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);

  const close = () => {
    videoRef.current?.pause();
    setOpen(false);
  };

  const unmute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => {});
    setMuted(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setMuted(true); setOpen(true); }}
        className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-white/90 transition hover:bg-white/10"
      >
        <PlayCircle className="h-4 w-4" /> Watch tutorial
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={close}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d12] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-sm font-semibold text-white">{title}</span>
              <button type="button" onClick={close} aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative bg-black">
              <video
                ref={videoRef}
                src={VIDEO_SRC}
                poster={POSTER_SRC}
                className="aspect-video w-full"
                controls
                autoPlay
                muted={muted}
                playsInline
                preload="metadata"
              />
              {muted && (
                <button type="button" onClick={unmute}
                  className="absolute left-1/2 top-4 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-500">
                  <Volume2 className="h-4 w-4" /> Tap to hear the narration
                </button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3">
              <button type="button" onClick={close}
                className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/15">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
