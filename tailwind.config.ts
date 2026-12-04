import type { Config } from "tailwindcss";

// Tema "Cinematic AI Studio": hitam, kelabu gelap, aksen ungu
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#050507",
        panel: "#0d0d14",
        "panel-2": "#13131c",
        line: "#22222e",
        muted: "#9696aa",
        brand: { DEFAULT: "#8b5cf6", 2: "#c084fc", 3: "#6366f1" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(139,92,246,.25), 0 10px 40px -10px rgba(139,92,246,.45)",
        card: "0 1px 0 0 rgba(255,255,255,.04) inset, 0 20px 40px -24px rgba(0,0,0,.8)",
      },
      keyframes: {
        grid: { "0%": { transform: "translateY(-50%)" }, "100%": { transform: "translateY(0)" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(calc(-100% - var(--gap)))" } },
        shimmer: { "0%,90%,100%": { "background-position": "calc(-100% - var(--shimmer-width)) 0" }, "30%,60%": { "background-position": "calc(100% + var(--shimmer-width)) 0" } },
        gradient: { to: { "background-position": "var(--bg-size) 0" } },
        beam: { "100%": { "offset-distance": "100%" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
        spotlight: { "0%": { opacity: "0", transform: "translate(-72%, -62%) scale(0.5)" }, "100%": { opacity: "1", transform: "translate(-50%,-40%) scale(1)" } },
        scan: { "0%": { transform: "translateX(-100%)" }, "100%": { transform: "translateX(100%)" } },
        "fade-up": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
      },
      animation: {
        grid: "grid 18s linear infinite",
        marquee: "marquee var(--duration) linear infinite",
        shimmer: "shimmer 3s infinite",
        gradient: "gradient 8s linear infinite",
        beam: "beam calc(var(--duration)*1s) infinite linear",
        float: "float 4s ease-in-out infinite",
        spotlight: "spotlight 2s ease .75s 1 forwards",
        scan: "scan 1.8s ease-in-out infinite",
        "fade-up": "fade-up .5s ease both",
      },
    },
  },
  plugins: [],
};
export default config;
