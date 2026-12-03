import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#07070c",
        panel: "#101019",
        line: "#22222f",
        muted: "#9a9aae",
        brand: { DEFAULT: "#ff4d6d", 2: "#ffb547", 3: "#8b5cf6" },
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"], display: ["var(--font-display)", "system-ui", "sans-serif"] },
      keyframes: {
        grid: { "0%": { transform: "translateY(-50%)" }, "100%": { transform: "translateY(0)" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(calc(-100% - var(--gap)))" } },
        shimmer: { "0%,90%,100%": { "background-position": "calc(-100% - var(--shimmer-width)) 0" }, "30%,60%": { "background-position": "calc(100% + var(--shimmer-width)) 0" } },
        gradient: { to: { "background-position": "var(--bg-size) 0" } },
        beam: { "100%": { "offset-distance": "100%" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
      },
      animation: {
        grid: "grid 18s linear infinite",
        marquee: "marquee var(--duration) linear infinite",
        shimmer: "shimmer 3s infinite",
        gradient: "gradient 8s linear infinite",
        beam: "beam calc(var(--duration)*1s) infinite linear",
        float: "float 4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
