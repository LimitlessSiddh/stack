import { useEffect, useId, useRef, useState } from "react";
import { MUSCLE_NAMES, type Character, type Muscle, type MuscleState } from "@stack/core";
import { bodyShape, mixCharacter } from "./body-shape.js";

/**
 * Your character as a hologram: a body drawn in light on a black screen. A scan beam sweeps up it,
 * each muscle glows brighter as its level climbs, and a readout points at each one.
 * Green = a PR in the last week. Red = trained before, untouched for three weeks.
 */

// where each readout touches the body, which side its label sits on, and the label's height
const CALLOUTS: [Muscle, number, number, "l" | "r", number][] = [
  ["shoulders", 58, 92, "l", 70],
  ["chest", 118, 96, "r", 74],
  ["back", 70, 134, "l", 150],
  ["arms", 152, 150, "r", 158],
  ["legs", 112, 262, "r", 262],
];

// faint scan lines across the body, bowed a little so the figure reads as round
const CONTOUR = (() => {
  const d: string[] = [];
  for (let y = 8; y < 430; y += 3.4)
    d.push(`M-10,${y.toFixed(1)}Q100,${(y + 3.2).toFixed(1)} 210,${y.toFixed(1)}`);
  return d.join("");
})();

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
  // ease from the shown shape to the new one (Day 1 / Now, a new weigh-in)
  const [shown, setShown] = useState(character);
  const from = useRef(character);
  const shownRef = useRef(character);
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    from.current = shownRef.current;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = reduce ? 1 : Math.min(1, (t - t0) / 900);
      const e = 1 - Math.pow(1 - k, 4);
      const c = mixCharacter(from.current, character, e);
      shownRef.current = c;
      setShown(c);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [character, reduce]);

  const id = "h" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const s = bodyShape(shown);
  const state = new Map(muscles.map((m) => [m.muscle, m]));
  const flag = (m: Muscle) => (state.get(m)?.fresh ? "fresh" : state.get(m)?.cold ? "cold" : "");
  const live = muscles.length > 0;
  const parts = s.parts.map((d, i) => <path key={i} d={d} />);

  return (
    <svg
      className={`figure holo${focus ? " focused" : ""}`}
      viewBox="-64 0 328 440"
      role="img"
      aria-label="Your character"
      onMouseLeave={() => onFocus(null)}
    >
      <defs>
        <clipPath id={`${id}c`}>{parts}</clipPath>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.85" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`}>
          <rect x="-20" y={reduce ? -100 : 440} width="240" height="60" fill={`url(#${id}b)`}>
            {!reduce && <animate attributeName="y" values="440;-60" dur="3.6s" repeatCount="indefinite" />}
          </rect>
        </mask>
        <filter id={`${id}g`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <radialGradient id={`${id}p`}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.25" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* projector pad and light column */}
      <ellipse cx="100" cy="424" rx="70" ry="9" fill={`url(#${id}p)`} />
      <ellipse className="ring" cx="100" cy="424" rx="58" ry="7" />
      <ellipse className="ring dash" cx="100" cy="424" rx="72" ry="9.5">
        {!reduce && (
          <animate attributeName="stroke-dashoffset" values="0;-64" dur="4s" repeatCount="indefinite" />
        )}
      </ellipse>
      <path className="column" d="M42,424 L68,8 L132,8 L158,424Z" />

      {/* the body: a faint fill, muscle glow, scan lines, and the beam */}
      <g clipPath={`url(#${id}c)`}>
        <rect className="fill" x="-10" y="0" width="220" height="432" />
        {(Object.keys(s.zones) as Muscle[]).map((m) => (
          <g
            key={m}
            className={["zone", live ? flag(m) : "", focus === m ? "on" : focus ? "off" : ""].join(" ")}
            style={{ "--a": (0.12 + shown.muscle[m] * 0.6).toFixed(2) } as React.CSSProperties}
            onMouseEnter={() => onFocus(m)}
          >
            {s.zones[m].map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        ))}
        <path className="contour" d={CONTOUR} />
        <path className="contour hot" d={CONTOUR} mask={`url(#${id}m)`} />
        <rect className="sweep" x="-10" y="0" width="220" height="432" mask={`url(#${id}m)`} />
      </g>
      <g className="rim blur" filter={`url(#${id}g)`}>
        {parts}
      </g>
      <g className="rim">{parts}</g>

      {/* readouts */}
      {live &&
        CALLOUTS.map(([m, x, y, side, ly]) => {
          const left = side === "l";
          const lx = left ? -60 : 260;
          const ex = left ? -8 : 208;
          const anchor = left ? "start" : "end";
          return (
            <g key={m} className={`call ${flag(m)}${focus === m ? " on" : ""}`}>
              <circle cx={x} cy={y} r="1.8" />
              <path d={`M${x},${y}L${ex},${ly}L${lx + (left ? 50 : -50)},${ly}`} />
              <text x={lx} y={ly - 5} textAnchor={anchor}>
                {MUSCLE_NAMES[m].toUpperCase()}
              </text>
              <text className="n" x={lx} y={ly + 14} textAnchor={anchor}>
                {Math.round(shown.muscle[m] * 100)}
              </text>
            </g>
          );
        })}
    </svg>
  );
}
