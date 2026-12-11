// Link YouTube → id video (untuk pemain rasmi dibenam sahaja; tiada muat turun)
export function youtubeId(url: string): string | null {
  const u = url.trim();
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/.exec(u);
  return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(u) ? u : null;
}
