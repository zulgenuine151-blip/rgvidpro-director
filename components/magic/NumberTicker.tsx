"use client";
import { useEffect, useRef } from "react";

// Nombor yang berkira naik dengan lancar (gaya Magic UI "Number Ticker")
export default function NumberTicker({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 800);
      const v = from + (value - from) * (1 - Math.pow(1 - k, 3));
      if (ref.current) ref.current.textContent = `${Math.round(v)}${suffix}`;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, suffix]);
  return <span ref={ref} className="tabular-nums">0{suffix}</span>;
}
