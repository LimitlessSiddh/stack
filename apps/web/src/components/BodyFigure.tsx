import { useEffect, useRef, useState } from "react";
import type { Character, Muscle, MuscleState } from "@stack/core";
import { bodyShape, mixCharacter } from "./body-shape.js";

/**
 * Your character: a plain figure whose shape follows bodyweight and strength, and whose muscles
 * darken (light mode) or brighten (dark mode) as their level climbs.
 * Green = a PR in the last week. Red = trained before, untouched for three weeks.
 */
export function BodyFigure({
  character,
  muscles,
  focus,
  onFocus,
}: {
  character: Character;
  muscles: MuscleState[];
  focus: Muscle | null;
  onFocus: (m: Muscle | null) => void;
}) {
  // ease from the shown shape to the new one (Start / Now, a new weigh-in)
  const [shown, setShown] = useState(character);
  const from = useRef(character);
  const shownRef = useRef(character);
  useEffect(() => {
    from.current = shownRef.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = reduce ? 1 : Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 4);
      const c = mixCharacter(from.current, character, e);
      shownRef.current = c;
      setShown(c);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [character]);

  const s = bodyShape(shown);
  const state = new Map(muscles.map((m) => [m.muscle, m]));
  return (
    <svg
      className={`figure${focus ? " focused" : ""}`}
      viewBox={s.viewBox}
      role="img"
      aria-label="Your character"
      onMouseLeave={() => onFocus(null)}
    >
      <defs>
        <linearGradient id="fig-light" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id="fig-floor">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.16" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <clipPath id="fig-clip">
          {s.parts.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </clipPath>
      </defs>
      <ellipse className="floor" cx="100" cy="424" rx="62" ry="7" />
      <g className="skin">
        {s.parts.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
      {(Object.keys(s.zones) as Muscle[]).map((m) => {
        const st = state.get(m);
        const v = shown.muscle[m];
        const cls = [
          "zone",
          st?.fresh ? "fresh" : st?.cold ? "cold" : "",
          focus === m ? "on" : focus ? "off" : "",
        ].join(" ");
        return (
          <g
            key={m}
            className={cls}
            style={{ "--lv": `${Math.round(12 + v * 80)}%` } as React.CSSProperties}
            onMouseEnter={() => onFocus(m)}
          >
            {s.zones[m].map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        );
      })}
      <rect className="sheen" x="0" y="0" width="200" height="432" clipPath="url(#fig-clip)" />
    </svg>
  );
}
