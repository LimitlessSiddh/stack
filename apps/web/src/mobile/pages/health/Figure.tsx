import { useId } from "react";
import type { Character, Muscle, MuscleState } from "@stack/core";
import { bodyShape } from "../../../components/body-shape.js";

/**
 * Your character, small: the same body the Mac draws (bodyShape from your real stats), in ink lines
 * so it reads in light and dark. Muscles glow by level; green = a PR this week, red = gone cold.
 * A slow scan beam runs up it, like the hologram on the Mac.
 */
export function Figure({ character, muscles, label }: { character: Character; muscles: MuscleState[]; label: string }) {
  const id = "f" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const s = bodyShape(character);
  const state = new Map(muscles.map((m) => [m.muscle, m]));
  const tone = (m: Muscle) => (state.get(m)?.fresh ? " fresh" : state.get(m)?.cold ? " cold" : "");
  const parts = s.parts.map((d, i) => <path key={i} d={d} />);
  return (
    <svg className="mh-fig" viewBox="0 -4 200 440" role="img" aria-label={label}>
      <defs>
        <clipPath id={`${id}c`}>{parts}</clipPath>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.85" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`}>
          <rect className="mh-beam" x="-10" y="440" width="220" height="70" fill={`url(#${id}b)`} />
        </mask>
      </defs>
      <ellipse className="mh-pad" cx="100" cy="428" rx="62" ry="7" />
      <ellipse className="mh-pad dash" cx="100" cy="428" rx="76" ry="9.5" />
      <path className="mh-column" d="M48,424 L72,4 L128,4 L152,424Z" />
      <g className="mh-body">{parts}</g>
      <g clipPath={`url(#${id}c)`}>
        {(Object.keys(s.zones) as Muscle[]).map((m) => (
          <g
            key={m}
            className={`mh-zone${tone(m)}`}
            style={{ "--a": (0.1 + character.muscle[m] * 0.6).toFixed(2) } as React.CSSProperties}
          >
            {s.zones[m].map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        ))}
        <rect className="mh-sweep" x="-10" y="0" width="220" height="432" mask={`url(#${id}m)`} />
      </g>
    </svg>
  );
}
