import type { ReactNode } from "react";
import { fmtWeight, toUnit, weekRange, type HealthWeek, type Nutrient, type Unit } from "@stack/core";
import type { JourneyOut } from "../api.js";
import { shortDate } from "../format.js";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
/** weeks in the trail beside each big number (CSS shows fewer on narrow screens) */
const TRAIL = 8;
const num = (v: number) => Math.round(v).toLocaleString("en-US");
const one = (v: number) => String(Math.round(v * 10) / 10);
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${one(Math.abs(v))}`;
const weight = (lb: number, unit: Unit) => `${one(toUnit(lb, unit))} ${unit}`;

interface Col {
  key: string;
  label: string;
  /** 0 to 1 of the column's height */
  share: number;
  tone?: "win" | "loss" | "now" | "none";
  tip: [string, string];
}

/** Small columns with a hover card each. `goal` draws the line they aim for. */
function Cols({
  cols,
  goal,
  name,
  kind,
}: {
  cols: Col[];
  goal?: number;
  name: string;
  kind: "week" | "day";
}) {
  return (
    <div
      className={`jh-cols jh-${kind}`}
      role="img"
      aria-label={`${name}: ${cols.map((c) => c.tip.join(" ")).join(", ")}`}
    >
      {cols.map((c) => (
        <span key={c.key} className="jh-col">
          <span className="jh-bar">
            <i className={c.tone ?? ""} style={{ height: `${Math.min(1, c.share) * 100}%` }} />
            {goal != null && <u style={{ bottom: `${goal * 100}%` }} />}
          </span>
          <small className={c.tone === "now" ? "now" : ""}>{c.label}</small>
          <span className="jh-tip">
            {c.tip[0]}
            <b>{c.tip[1]}</b>
          </span>
        </span>
      ))}
    </div>
  );
}

/** One cell per step: ink for what was there, green for what this week added. */
function Meter({ from, to, cells }: { from: number; to: number; cells: number }) {
  return (
    <span className="jh-meter" aria-hidden>
      {Array.from({ length: cells }, (_, i) => (
        <i key={i} className={i < from ? "on" : i < to ? "up" : ""} />
      ))}
    </span>
  );
}

function Row({
  name,
  meter,
  value,
  note,
  up,
}: {
  name: string;
  meter: ReactNode;
  value: string;
  note: string;
  up?: boolean;
}) {
  return (
    <li>
      <span>{name}</span>
      {meter}
      <b>{value}</b>
      <em className={up ? "up" : ""}>{note}</em>
    </li>
  );
}

const FOOD: [Nutrient, string, string][] = [
  ["kcal", "Calories", ""],
  ["protein", "Protein", " g"],
  ["carbs", "Carbs", " g"],
  ["fat", "Fat", " g"],
  ["water", "Water", " L"],
];
const FOOD_CELLS = 15;
const amount = (n: Nutrient, v: number) => (n === "water" ? one(v / 1000) : num(v));

/**
 * Body, nutrition and focus for one week: where each stands, what the week added, and every week so far.
 * All numbers come from the API, which asks the same functions as the Health page.
 */
export function JourneyHealth({ week, health }: { week: string; health: JourneyOut["health"] }) {
  const { weeks, targets, unit } = health;
  const at = weeks.findIndex((w) => w.week === week);
  const w = weeks[at];
  if (!w) return null;
  const { body, food, focus } = w;
  const sofar = weeks.slice(at, at + TRAIL).reverse();
  const no = (x: HealthWeek) => weeks.length - weeks.indexOf(x);
  const trail = (value: (x: HealthWeek) => number, tip: (x: HealthWeek) => string): Col[] => {
    const top = Math.max(1, ...sofar.map(value));
    return sofar.map((x) => ({
      key: x.week,
      label: `W${no(x)}`,
      share: value(x) / top,
      tone: x === w ? "now" : undefined,
      tip: [weekRange(x.week), tip(x)],
    }));
  };
  // one scale for every week, so flipping between weeks shows the meters grow
  const best = Math.max(...weeks.flatMap((x) => x.body.muscles.map((m) => m.level)));
  const cap = best < 10 ? 10 : best < 15 ? 15 : Math.min(100, Math.ceil((best + 1) / 20) * 20);
  const cells = Math.min(cap, 20);
  const cell = (level: number) => Math.floor((level / cap) * cells);
  // a gain too small to fill a cell still turns the last one green
  const held = (m: { level: number; gain: number }) =>
    m.gain > 0 ? Math.min(cell(m.level - m.gain), cell(m.level) - 1) : cell(m.level);
  const firstMeal = weeks.findLast(
    (x) => x.food.logged > 0 || x.food.days.some((d) => d.verdict !== "empty"),
  );
  const eaten = food.days.some((d) => d.verdict !== "empty");
  const topKcal = Math.max(targets.kcal * 1.15, ...food.days.map((d) => d.kcal));
  const topHours = Math.max(6, ...focus.days.map((d) => d.hours));
  const g = body.goal;

  return (
    <section className="jh" aria-label="Health">
      <div className="jr-h jh-h">
        <h2 className="jr-lbl">Health</h2>
        <p>
          <i className="jh-key" aria-hidden /> Gained or on target
        </p>
      </div>
      <div className="jh-grid">
        <article aria-label="Body" className="jh-body">
          <div className="jr-row">
            <h3>Body</h3>
            <span className="jh-count">
              {body.gymDays} of {body.aim} gym days
            </span>
          </div>
          <div className="jh-hero">
            <p>
              <strong>{body.level}</strong>
              <span>
                Level
                <em className={body.gain > 0 ? "up" : ""}>
                  {body.gain ? `${signed(body.gain)} this week` : "Same as last week"}
                </em>
              </span>
            </p>
            <Cols
              kind="week"
              name="Body level by week"
              cols={trail(
                (x) => x.body.level,
                (x) => `Level ${x.body.level}`,
              )}
            />
          </div>
          <ul>
            {body.muscles.map((m) => (
              <Row
                key={m.muscle}
                name={m.name}
                meter={<Meter from={held(m)} to={cell(m.level)} cells={cells} />}
                value={String(m.level)}
                note={m.gain ? signed(m.gain) : ""}
                up={m.gain > 0}
              />
            ))}
          </ul>
          <dl className="jh-foot">
            <div>
              <dt>{g ? `Weight, ${shortDate(g.now.date).slice(5)}` : "Weight"}</dt>
              <dd>{g ? weight(g.now.weight, unit) : "No weigh-in yet"}</dd>
              <dd>
                {!g
                  ? "Add one on Health"
                  : w.body.weightChange != null
                    ? `${signed(toUnit(w.body.weightChange, unit))} ${unit}, ${one(toUnit(g.left, unit))} to go`
                    : g.reached
                      ? "Goal reached"
                      : `${weight(g.left, unit)} to goal`}
              </dd>
            </div>
            <div>
              <dt>New bests</dt>
              <dd>{body.bests.length || "None"}</dd>
              <dd>
                {body.bests[0]
                  ? `${body.bests[0].name} ${body.bests[0].weight ? `${fmtWeight(body.bests[0].weight, unit)} ${unit}` : `×${body.bests[0].reps}`}`
                  : "Beat an old lift"}
              </dd>
            </div>
          </dl>
        </article>

        <article aria-label="Nutrition" className={food.avg ? "" : "jh-none"}>
          <div className="jr-row">
            <h3>Nutrition</h3>
            <span className="jh-count">
              {food.logged
                ? `${food.onTarget} of ${food.logged} ${food.logged === 1 ? "day" : "days"} on target`
                : ""}
            </span>
          </div>
          <div className="jh-hero">
            {food.avg ? (
              <p>
                <strong>{num(food.avg.kcal)}</strong>
                <span>
                  Avg calories
                  <em>Goal {num(targets.kcal)}</em>
                </span>
              </p>
            ) : (
              <p className="jh-blank">
                <span>
                  {eaten ? "First day in progress" : "No meals logged this week"}
                  <em>
                    {eaten
                      ? "Averages start tomorrow"
                      : firstMeal && firstMeal.week > week
                        ? `Tracking started ${shortDate(firstMeal.food.days.find((d) => d.verdict !== "empty")!.date)}`
                        : "Log one on Health and it shows here"}
                  </em>
                </span>
              </p>
            )}
            {food.avg && (
              <Cols
                kind="week"
                name="Avg calories by week"
                cols={trail(
                  (x) => x.food.avg?.kcal ?? 0,
                  (x) => (x.food.avg ? `Avg ${num(x.food.avg.kcal)}` : "No meals"),
                )}
              />
            )}
          </div>
          <ul>
            {FOOD.map(([n, name, u]) => {
              const v = food.avg?.[n] ?? 0;
              const hit = food.grades?.[n] === "on";
              const full = Math.min(FOOD_CELLS, Math.floor((v / targets[n]) * FOOD_CELLS));
              return (
                <Row
                  key={n}
                  name={name}
                  meter={<Meter from={hit ? 0 : full} to={full} cells={FOOD_CELLS} />}
                  value={food.avg ? amount(n, v) : "–"}
                  note={`/ ${amount(n, targets[n])}${u}`}
                />
              );
            })}
          </ul>
          <div className="jh-foot">
            <Cols
              kind="day"
              name="Calories each day"
              goal={targets.kcal / topKcal}
              cols={food.days.map((d, i) => ({
                key: d.date,
                label: DAYS[i]!,
                share: d.kcal / topKcal,
                tone: d.verdict === "on" ? "win" : d.verdict === "off" ? "loss" : undefined,
                tip: [
                  shortDate(d.date),
                  d.verdict === "empty" ? (d.future ? "Not yet" : "No meals") : `${num(d.kcal)} kcal`,
                ],
              }))}
            />
          </div>
        </article>

        <article aria-label="Focus" className="jh-focus">
          <div className="jh-hero">
            <p>
              <strong>{focus.level}</strong>
              <span>
                Focus
                <em className={focus.gain > 0 ? "up" : ""}>
                  {focus.gain ? `${signed(focus.gain)} this week` : "Same as last week"}
                </em>
              </span>
            </p>
            <Cols
              kind="week"
              name="Focus level by week"
              cols={trail(
                (x) => x.focus.level,
                (x) => `Level ${x.focus.level}`,
              )}
            />
          </div>
          <div className="jh-hero">
            <p>
              <span>
                {focus.hits} {focus.hits === 1 ? "day" : "days"} of 4h+ work
                <em>{focus.training ? `${focus.training} min of training` : "No focus training"}</em>
              </span>
            </p>
            <Cols
              kind="day"
              name="Work hours each day"
              goal={4 / topHours}
              cols={focus.days.map((d, i) => ({
                key: d.date,
                label: DAYS[i]!,
                share: d.hours / topHours,
                tone: d.hit ? "win" : undefined,
                tip: [shortDate(d.date), d.future ? "Not yet" : `${one(d.hours)}h of work`],
              }))}
            />
          </div>
        </article>
      </div>
    </section>
  );
}
