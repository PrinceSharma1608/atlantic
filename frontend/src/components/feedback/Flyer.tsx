"use client";
import { useEffect, useId, useRef } from "react";

const ease = (t: number) => t * t * (3 - 2 * t);
export function Flyer({ compact = false }: { compact?: boolean }) {
  const gradient = useId();
  const oval = useRef<SVGGElement>(null);
  useEffect(() => {
    const node = oval.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      start: number | undefined;
    const move = (x: number, y: number) =>
      node.setAttribute("transform", "translate(" + x + " " + y + ")");
    function animate(now: number) {
      start ??= now;
      const t = (now - start) % 3200;
      if (t < 150) move(130, 57 - 25 * ease(t / 150));
      else if (t < 1950) {
        const a = 2 * Math.PI * ease((t - 150) / 1800) - Math.PI / 2;
        move(130 + 98 * Math.cos(a), 130 + 98 * Math.sin(a));
      } else if (t < 2200) move(130, 32 + 25 * ease((t - 1950) / 250));
      else move(130, 57);
      frame = requestAnimationFrame(animate);
    }
    function reset() {
      cancelAnimationFrame(frame);
      move(130, 57);
      start = undefined;
      if (!reduced.matches) frame = requestAnimationFrame(animate);
    }
    reset();
    reduced.addEventListener("change", reset);
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", reset);
    };
  }, []);
  return (
    <span
      role="status"
      aria-label="Loading"
      className={
        compact
          ? "inline-grid size-6 shrink-0 place-items-center rounded-full bg-white"
          : "grid min-h-40 w-full place-items-center"
      }
    >
      <svg
        viewBox="0 0 260 260"
        aria-hidden="true"
        className={compact ? "size-6" : "h-auto w-[clamp(80px,8vw,100px)]"}
        fill={"url(#" + gradient + ")"}
      >
        <defs>
          <radialGradient id={gradient}>
            <stop offset="0%" stopColor="#FF8629" />
            <stop offset="65%" stopColor="#F46A13" />
            <stop offset="100%" stopColor="#C74708" />
          </radialGradient>
        </defs>
        <path d="M130 85 C90 85 65 85 65 102 C65 115 82 115 82 129 L82 166 Q82 180 92 180 Q102 180 102 166 L102 132 Q102 121 111 121 Q120 121 120 132 L120 166 Q120 180 130 180 Q140 180 140 166 L140 132 Q140 121 149 121 Q158 121 158 132 L158 166 Q158 180 168 180 Q178 180 178 166 L178 129 C178 115 195 115 195 102 C195 85 170 85 130 85 Z" />
        <g ref={oval} transform="translate(130 57)">
          <ellipse rx="14" ry="21" transform="rotate(-40)" />
        </g>
      </svg>
    </span>
  );
}
