// Dijalankan sekali bila pelayan Next.js bermula: mulakan pemasa latar filem
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startTicker } = await import("./lib/ticker");
    startTicker();
  }
}
