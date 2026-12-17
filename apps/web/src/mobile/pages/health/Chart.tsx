import { useEffect, useRef, useState, type ReactNode } from "react";
import { GOAL_BAND, dateOf, toUnit, type BodyGoal, type Unit } from "@stack/core";
import { fmtBw, short, xRange, yScale } from "./logic.js";

export interface Pt {
  date: string;
  /** lb */
  v: number;
  pr?: boolean;
}

/**
 * A phone-width time chart: dots on real dates from the first one to today, round gridlines,
 * an optional goal line. Tap a dot (or near it) to read it below the chart.
 */
export function Chart({
  unit,
  from,
  to,
  points,
  read,
  goal,
  floor0,
  label,
}: {
  unit: Unit;
  from: string;
  to: string;
  points: Pt[];
  read: (i: number) => ReactNode;
  goal?: BodyGoal;
  floor0?: boolean;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(353);
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 150,
    L = 34,
    R = goal ? 40 : 8,
    T = 10,
    B = 24;
  const u = (lb: number) => toUnit(lb, unit);
  const vs = points.map((p) => u(p.v));
  if (goal) {
    vs.push(u(goal.target));
    if (goal.kind === "maintain") vs.push(u(goal.target - GOAL_BAND), u(goal.target + GOAL_BAND));
  }
  const { lo, hi, ticks } = yScale(vs, { tight: !!goal, floor0 });
  const xr = xRange(from, to);
  const x = (d: string) => L + 10 + ((dateOf(d).getTime() - xr.t0) / Math.max(864e5, xr.t1 - xr.t0)) * (W - L - R - 20);
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1e-6, hi - lo)) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(u(p.v)).toFixed(1)}`).join("");
  const sel = pick != null && pick < points.length ? pick : points.length - 1;
  const gy = goal ? y(u(goal.target)) : 0;

  const tap = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!points.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best]!.date) - px)) best = i;
    });
    setPick(best);
  };

  return (
    <div className="mh-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label} onPointerDown={tap}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} className="grid" />
            <text x={0} y={y(v) + 4} className="tick">
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        ))}
        {goal ? (
          <g>
            {goal.kind === "maintain" ? (
              <rect
                x={L}
                width={W - L - R}
                y={y(u(goal.target + GOAL_BAND))}
                height={y(u(goal.target - GOAL_BAND)) - y(u(goal.target + GOAL_BAND))}
                className="band"
              />
            ) : null}
            <line x1={L} x2={W - R} y1={gy} y2={gy} className="goal" />
            <text x={W} y={gy + 4} textAnchor="end" className="goaltxt">
              Goal
            </text>
          </g>
        ) : null}
        {xr.labels.map((k, i) => (
          <text
            key={k}
            x={i === 2 ? W - R : x(k)}
            y={H - 6}
            className="tick"
            textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}
          >
            {short(k)}
          </text>
        ))}
        {points.length > 1 ? <path d={line} className="line" /> : null}
        {points.map((p, i) => (
          <g key={i}>
            {i === sel ? <circle cx={x(p.date)} cy={y(u(p.v))} r={8} className="halo" /> : null}
            <circle cx={x(p.date)} cy={y(u(p.v))} r={p.pr ? 4.5 : 3.5} className={p.pr ? "dot pr" : "dot"} />
          </g>
        ))}
      </svg>
      {points.length ? (
        <p className="mh-read" aria-live="polite">
          {read(sel)}
        </p>
      ) : null}
    </div>
  );
}

export const chartBw = (lb: number, unit: Unit) => `${fmtBw(lb, unit)} ${unit}`;
