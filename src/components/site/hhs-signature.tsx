"use client";
import { useEffect, useRef } from "react";
import { HhsMark } from "./hhs-mark";

// Ported from ferheng.krd so every Happy Hacking Space project signs the same way. Four generations of
// Conway's glider advance the pattern one cell diagonally while the mascot fades out.
const FRAMES = [
  [[-1, -2], [0, -1], [-2, 0], [-1, 0], [0, 0]],
  [[-2, -1], [0, -1], [-1, 0], [0, 0], [-1, 1]],
  [[0, -1], [-2, 0], [0, 0], [-1, 1], [0, 1]],
  [[-1, -1], [0, 0], [1, 0], [-1, 1], [0, 1]],
  [[0, -1], [1, 0], [-1, 1], [0, 1], [1, 1]],
];

const CELLS = (() => {
  const cells = new Map<string, { x: number; y: number; alive: Set<number> }>();
  FRAMES.forEach((points, index) => {
    for (const [x, y] of points) {
      const key = `${x},${y}`;
      if (!cells.has(key)) cells.set(key, { x, y, alive: new Set() });
      cells.get(key)!.alive.add(index);
    }
  });
  return [...cells.values()];
})();

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => t * t * (3 - 2 * t);

export function HhsSignature() {
  const link = useRef<HTMLAnchorElement>(null);
  const badge = useRef<SVGSVGElement>(null);
  const dots = useRef<SVGGElement>(null);

  useEffect(() => {
    const a = link.current, b = badge.current, g = dots.current;
    if (!a || !b || !g) return;
    const nodes = [...g.children] as SVGCircleElement[];

    function draw(t: number) {
      const fade = smooth(clamp(t / 0.26)), step = 4 * clamp((t - 0.25) / 0.71);
      const frame = Math.min(3, Math.floor(step)), mix = smooth(clamp((step - frame - 0.52) / 0.48));
      const pitch = 8 + 4 * smooth(clamp((t - 0.52) / 0.48));
      b!.setAttribute("opacity", String(1 - fade));
      b!.setAttribute("transform", `translate(${1.25 * fade} ${0.5 * fade}) scale(${1 - 0.25 * fade})`);
      CELLS.forEach(({ x, y, alive }, i) => {
        const weight = (alive.has(frame) ? 1 - mix : 0) + (alive.has(frame + 1) ? mix : 0);
        nodes[i].setAttribute("cx", String(21 + x * pitch));
        nodes[i].setAttribute("cy", String(18 + y * pitch));
        nodes[i].setAttribute("r", String(((4.25 * pitch) / 12) * fade * weight));
      });
    }

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let progress = 0, request = 0, hovered = false, focused = false, peek = false, peekTimer = 0;
    function play() {
      cancelAnimationFrame(request);
      const to = hovered || focused || peek ? 1 : 0, from = progress;
      const start = performance.now(), duration = Math.abs(to - from) * (to ? 980 : 653);
      function tick(now: number) {
        const p = reduce.matches || !duration ? 1 : clamp((now - start) / duration);
        progress = from + (to - from) * p;
        draw(progress);
        if (p < 1) request = requestAnimationFrame(tick);
      }
      tick(start);
    }

    const enter = (e: PointerEvent) => { if (e.pointerType !== "touch") { hovered = true; play(); } };
    const leave = () => { if (hovered) { hovered = false; play(); } };
    const focus = () => { focused = a.matches(":focus-visible"); play(); };
    const blur = () => { focused = false; play(); };
    a.addEventListener("pointerenter", enter);
    a.addEventListener("pointerleave", leave);
    a.addEventListener("focus", focus);
    a.addEventListener("blur", blur);

    // Touch screens have no hover, so show them the motion once without getting in the way of a tap.
    let observer: IntersectionObserver | undefined;
    if (matchMedia("(hover: none)").matches && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < 0.85) return;
        observer!.disconnect();
        if (reduce.matches) return;
        peek = true; play();
        peekTimer = window.setTimeout(() => { peek = false; play(); }, 1700);
      }, { threshold: 0.85 });
      observer.observe(b);
    }

    return () => {
      cancelAnimationFrame(request);
      clearTimeout(peekTimer);
      observer?.disconnect();
      a.removeEventListener("pointerenter", enter);
      a.removeEventListener("pointerleave", leave);
      a.removeEventListener("focus", focus);
      a.removeEventListener("blur", blur);
    };
  }, []);

  return (
    <span className="inline-flex items-center gap-3.5 whitespace-nowrap" dir="ltr">
      <a
        ref={link}
        href="https://happyhacking.space/"
        lang="en"
        title="Happy Hacking Space"
        className="inline-flex min-h-11 w-12 items-center justify-center rounded-lg"
      >
        <span className="sr-only">Happy Hacking Space</span>
        <svg className="pointer-events-none overflow-visible fill-black" width="42" height="36" viewBox="0 0 42 36" aria-hidden="true">
          <HhsMark ref={badge} />
          <g ref={dots} fill="#ffd82b">
            {CELLS.map(({ x, y }) => <circle key={`${x},${y}`} cx="21" cy="18" r="0" />)}
          </g>
        </svg>
      </a>
      <span aria-hidden="true" className="mx-1.5 h-[25px] w-[1.6px] -skew-x-[21deg] bg-current opacity-70" />
      <a
        href="https://github.com/HappyHackingSpace/opencourse"
        lang="en"
        className="inline-flex min-h-11 items-center rounded-lg font-heading text-lg font-bold tracking-tight text-white/90 hover:text-white"
      >
        opencourse
      </a>
    </span>
  );
}
