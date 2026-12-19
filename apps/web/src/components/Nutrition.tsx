import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Flame, Plus, RotateCcw, Settings2, Trash2, X } from "lucide-react";
import {
  MEAL_LIMITS,
  addDays,
  dateOf,
  goalRange,
  mealProblem,
  targetsProblem,
  weekStart,
  type Meal,
  type Nutrient,
  type NutritionDay,
  type NutritionTargets,
  type NutritionWeek,
} from "@stack/core";
import {
  ApiError,
  deleteMealApi,
  saveMealApi,
  saveTargetsApi,
  setWaterApi,
  useNutrition,
  useNutritionSaved,
  type NutritionOut,
  type SavedMeal,
} from "../api.js";
import { MONTHS } from "../format.js";
import {
  GLASSES,
  clock,
  dayName,
  dayShort,
  digits,
  flag,
  fullGlasses,
  gaugeMax,
  kcalLeft,
  liters,
  num,
  parseClock,
  tapGlass,
  tone,
} from "./nutrition/logic.js";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Ten (or `count`) skewed segments; the last lit one fills partway. */
export function Segs({ v, count = 10, cls }: { v: number; count?: number; cls: string }) {
  return (
    <div className={`segbar ${cls}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <i key={i}>
          <b style={{ width: `${Math.max(0, Math.min(1, v * count - i)) * 100}%` }} />
        </i>
      ))}
    </div>
  );
}

/** Right now as minutes into today; after midnight (before the 4 AM lock) runs past 24:00. */
export const nowMinutes = (date: string, today: string) => {
  if (date !== today) return 12 * 60;
  const n = new Date();
  const m = n.getHours() * 60 + n.getMinutes();
  return m < 240 ? m + 1440 : m;
};

type SheetState = { meal?: Meal; n: number } | null;

/** The day you're looking at and every change you can make to it. Shared by the Mac and the phone. */
export function useNutritionPage(onSaved: (msg: string) => void) {
  // null = today, so the page follows the 4 AM rollover
  const [day, setDay] = useState<string | null>(null);
  const { data, error } = useNutrition(day);
  const saved = useNutritionSaved();
  const [fresh, setFresh] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const sel = data?.day.date ?? "";
  const go = (date: string) => setDay(data && date >= data.today ? null : date);
  const done = (out: NutritionOut, msg?: string) => {
    saved(out, day);
    if (msg) onSaved(msg);
  };
  const water = async (ml: number) => {
    if (busy) return;
    setBusy(true);
    try {
      done(await setWaterApi(sel, ml));
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : "Couldn't save water.");
    } finally {
      setBusy(false);
    }
  };
  const repeat = async (s: SavedMeal) => {
    try {
      const out = await saveMealApi({ ...s, date: sel });
      setFresh(out.id);
      done(out, `${s.name} logged`);
    } catch (e) {
      onSaved(e instanceof ApiError ? e.message : "Couldn't log that meal.");
    }
  };
  /** after the sheet saves: mark the new row, keep the answer */
  const saved1 = (out: NutritionOut, msg: string, id?: number) => {
    if (id != null) setFresh(id);
    done(out, msg);
  };
  return { data, error, sel, go, done, water, repeat, saved: saved1, fresh, busy };
}

/**
 * Health > Nutrition: what you ate today against your targets, and how the week went.
 * Grades come from @stack/core. Nutrition never changes a day's W or L.
 */
export function NutritionPage({
  onSaved,
  head,
}: {
  onSaved: (msg: string) => void;
  /** the Body | Nutrition switch, with the day stepper at its right */
  head: (side: ReactNode) => ReactNode;
}) {
  const n = useNutritionPage(onSaved);
  const [sheet, setSheet] = useState<SheetState>(null);
  const { data, sel } = n;

  if (n.error)
    return (
      <>
        {head(null)}
        <p className="err" style={{ paddingTop: 40 }}>
          Couldn't load Nutrition. Try a refresh.
        </p>
      </>
    );
  if (!data)
    return (
      <>
        {head(null)}
        <div aria-busy />
      </>
    );

  const { today, targets, day: d, week } = data;
  const stepper = <DayStepper sel={sel} today={today} onGo={n.go} />;

  return (
    <>
      {head(stepper)}
      <div id="hpanel" role="tabpanel" aria-labelledby="htab-nutrition">
        <NutritionRow week={week} targets={targets} today={today} />
        <main className="hmain nmain">
          <Fuel d={d} targets={targets} today={today} busy={n.busy} onWater={(ml) => void n.water(ml)} />
          <MealsRail
            d={d}
            saved={data.saved}
            fresh={n.fresh}
            onLog={() => setSheet((s) => ({ n: (s?.n ?? 0) + 1 }))}
            onEdit={(meal) => setSheet((s) => ({ meal, n: (s?.n ?? 0) + 1 }))}
            onRepeat={(s) => void n.repeat(s)}
          />
        </main>
        <section className="hlow nlow">
          <Week week={week} targets={targets} today={today} sel={sel} onPick={n.go} />
          <Targets targets={targets} sel={sel} onDone={n.done} />
        </section>
      </div>
      {sheet ? (
        <MealSheet
          key={sheet.n}
          date={sel}
          today={today}
          meal={sheet.meal}
          saved={data.saved}
          onClose={() => setSheet(null)}
          onDone={n.saved}
        />
      ) : null}
    </>
  );
}

/** ‹ Today › : step back through past days, never past today. */
export function DayStepper({ sel, today, onGo }: { sel: string; today: string; onGo: (date: string) => void }) {
  return (
    <div className="hs-day">
      <button className="icon-btn" aria-label="Previous day" onClick={() => onGo(addDays(sel, -1))}>
        <ChevronLeft className="i" strokeWidth={1.75} />
      </button>
      <span aria-live="polite">{dayShort(sel, today)}</span>
      <button className="icon-btn" aria-label="Next day" disabled={sel >= today} onClick={() => onGo(addDays(sel, 1))}>
        <ChevronRight className="i" strokeWidth={1.75} />
      </button>
    </div>
  );
}

/* ---------- the record row: how the week is going ---------- */

function NutritionRow({ week, targets, today }: { week: NutritionWeek; targets: NutritionTargets; today: string }) {
  const thisWeek = week.start === weekStart(today);
  const a = week.avg;
  const dash = <span className="dash">–</span>;
  const s = dateOf(week.start);
  return (
    <section className="record hrec nrec" aria-label="Nutrition this week">
      <div className="stat">
        <span className="lbl">On-target streak</span>
        <div className="fig">
          {week.streak}
          <span className="u">{week.streak === 1 ? "day" : "days"}</span>
        </div>
        <span className="note">
          <Flame className="i s flame" strokeWidth={1.75} aria-hidden />
          Best {week.best}
        </span>
      </div>
      <div className="stat">
        <span className="lbl">{thisWeek ? "This week" : `Week of ${MONTHS[s.getMonth()]!.slice(0, 3)} ${s.getDate()}`}</span>
        <div className="fig">
          {week.onTarget}
          <span className="of">
            of {week.logged} {week.logged === 1 ? "day" : "days"}
          </span>
        </div>
        <span className="note">{thisWeek ? "On target, today not counted" : "On target"}</span>
      </div>
      <div className="stat">
        <span className="lbl">Avg calories</span>
        <div className="fig">
          {a ? num(a.kcal) : dash}
          <span className="u">kcal</span>
        </div>
        <span className="note">Goal {num(targets.kcal)}</span>
      </div>
      <div className="stat">
        <span className="lbl">Avg protein</span>
        <div className="fig">
          {a ? num(a.protein) : dash}
          <span className="u">g</span>
        </div>
        <span className={`note ${a ? (a.protein >= targets.protein ? "win" : "loss") : ""}`}>Goal {targets.protein} g</span>
      </div>
      <div className="stat">
        <span className="lbl">Avg water</span>
        <div className="fig">
          {a ? (a.water / 1000).toFixed(1) : dash}
          <span className="u">L</span>
        </div>
        <span className="note">Goal {liters(targets.water)} L</span>
      </div>
    </section>
  );
}

/* ---------- fuel: the day against your targets ---------- */

export function Verdict({ d }: { d: NutritionDay }) {
  if (d.verdict === "on")
    return (
      <span className="nverdict on">
        <i className="dot" />
        On target
      </span>
    );
  if (d.verdict === "off")
    return (
      <span className="nverdict off">
        <i className="dot" />
        Missed
      </span>
    );
  if (d.verdict === "open")
    return (
      <span className="nverdict">
        <i className="dot" />
        In progress
      </span>
    );
  return <span className="nverdict">Nothing logged</span>;
}

export function Fuel({
  d,
  targets: T,
  today,
  busy,
  onWater,
}: {
  d: NutritionDay;
  targets: NutritionTargets;
  today: string;
  busy: boolean;
  onWater: (ml: number) => void;
}) {
  const t = d.totals;
  const g = d.grades;
  const max = gaugeMax(T);
  const [lo, hi] = goalRange("kcal", T.kcal);
  const left = kcalLeft(t.kcal, T.kcal, g.kcal, d.closed);
  const row = (n: Nutrient, name: string) => {
    const f = flag(n, t[n], T[n], g[n], d.closed);
    return (
      <div className="srow static" key={n}>
        <span className="sname">{name}</span>
        <span className={`sflag ${f.tone}`}>{f.text}</span>
        <Segs v={t[n] / T[n]} cls={tone(g[n])} />
        <b className="sval">
          {num(t[n])}
          <i> / {T[n]} g</i>
        </b>
      </div>
    );
  };
  const wf = flag("water", t.water, T.water, g.water, d.closed);
  const full = fullGlasses(t.water);
  return (
    <section className="fuel" aria-label="Fuel">
      <div className="ph">
        <div>
          <h2>{dayName(d.date, today)}</h2>
          <div className="d2">
            On target when calories land within 10% of goal and protein hits {T.protein} g
          </div>
        </div>
        <Verdict d={d} />
      </div>
      <div className="kcal">
        <div className="big">
          {num(t.kcal)}
          <span className="of">of {num(T.kcal)} kcal</span>
        </div>
        <div className={`left ${g.kcal === "open" ? "" : g.kcal}`}>
          <b>{left.big}</b>
          {left.text}
        </div>
        <div className="gauge">
          <Segs v={t.kcal / max} count={25} cls={tone(g.kcal)} />
          <div className="band" style={{ left: `${(lo / max) * 100}%`, width: `${((hi - lo) / max) * 100}%` }} />
          <div className="scale">
            <span>0</span>
            <span className="bl" style={{ left: `${(T.kcal / max) * 100}%` }}>
              Goal {num(lo)} to {num(hi)}
            </span>
            <span>{num(max)}</span>
          </div>
        </div>
      </div>
      <div className="stats nstats">
        {row("protein", "Protein")}
        {row("carbs", "Carbs")}
        {row("fat", "Fat")}
        <div className="srow static water">
          <span className="sname">Water</span>
          <span className={`sflag ${wf.tone}`}>{wf.text}</span>
          <div className={`glasses ${g.water}`} role="group" aria-label="Water, tap a glass" aria-busy={busy}>
            {Array.from({ length: GLASSES }, (_, i) => (
              <button
                key={i}
                className={i < full ? "full" : ""}
                aria-label={`${liters((i + 1) * MEAL_LIMITS.glass)} L`}
                aria-pressed={i < full}
                onClick={() => onWater(tapGlass(t.water, i))}
              />
            ))}
          </div>
          <b className="sval">
            {liters(t.water)}
            <i> / {liters(T.water)} L</i>
          </b>
        </div>
        <div className="whint">One glass is 250 ml. Tap to fill, tap the last one to undo.</div>
      </div>
    </section>
  );
}

/* ---------- meals: the right rail ---------- */

export function MealsRail({
  d,
  saved,
  fresh,
  onLog,
  onEdit,
  onRepeat,
}: {
  d: NutritionDay;
  saved: SavedMeal[];
  fresh: number | null;
  onLog: () => void;
  onEdit: (m: Meal) => void;
  onRepeat: (s: SavedMeal) => void;
}) {
  const est = d.meals.some((m) => m.estimate);
  return (
    <aside className="panel hrail meals" aria-label="Meals">
      <div className="ph">
        <div>
          <h2>Meals</h2>
          <div className="d2">
            {d.meals.length
              ? `${d.meals.length} ${d.meals.length === 1 ? "meal" : "meals"} · ${num(d.totals.kcal)} kcal`
              : "Nothing logged"}
          </div>
        </div>
        <button className="btn primary" onClick={onLog}>
          <Plus className="i s" strokeWidth={2} aria-hidden />
          Log meal
        </button>
      </div>
      {saved.length ? (
        <div className="repeat">
          <span className="rl">Repeat</span>
          {saved.slice(0, 2).map((s) => (
            <button className="chip" key={s.name} onClick={() => onRepeat(s)}>
              <RotateCcw className="i s" strokeWidth={1.75} aria-hidden />
              {s.name}
            </button>
          ))}
        </div>
      ) : null}
      {d.meals.length ? (
        <div className="mlist">
          {d.meals.map((m) => (
            <button
              key={m.id}
              className={`mrow${m.id === fresh ? " new" : ""}`}
              onClick={() => onEdit(m)}
              aria-label={`${m.name}, ${num(m.kcal)} kcal${m.estimate ? ", estimated" : ""}. Edit`}
            >
              <span className="t">{clock(m.at)}</span>
              <span className="mid">
                <span className="n">{m.name}</span>
                <span className="m">
                  {m.protein} P · {m.carbs} C · {m.fat} F
                </span>
              </span>
              <span className="k">
                {m.estimate ? <span className="est">≈</span> : null}
                {num(m.kcal)}
                <i>kcal</i>
              </span>
              <span className="hcard" aria-hidden>
                <span>
                  Protein<b>{m.protein} g</b>
                </span>
                <span>
                  Carbs<b>{m.carbs} g</b>
                </span>
                <span>
                  Fat<b>{m.fat} g</b>
                </span>
                <small>{m.estimate ? "Estimated, not from a label." : "From the label."} Click to edit.</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mempty">
          No meals on this day. Log one{saved.length ? ", or repeat a saved meal" : ""}.
        </div>
      )}
      {est ? <div className="mtotal">≈ means estimated</div> : null}
    </aside>
  );
}

/* ---------- this week: calories per day, protein and water marks ---------- */

export function Week({
  week,
  targets: T,
  today,
  sel,
  onPick,
}: {
  week: NutritionWeek;
  targets: NutritionTargets;
  today: string;
  sel: string;
  onPick: (date: string) => void;
}) {
  const max = gaugeMax(T);
  const [lo, hi] = goalRange("kcal", T.kcal);
  const thisWeek = week.start === weekStart(today);
  const at = (r: number, i: number) => ({ gridRow: r, gridColumn: i + 2 });
  return (
    <div className="week">
      <div className="ph">
        <div>
          <h2>{thisWeek ? "This week" : "That week"}</h2>
          <div className="d2">Calories each day. The shaded band is your goal range. Pick a day to open it.</div>
        </div>
      </div>
      <div className="wkgrid">
        <span className="rl" style={{ gridRow: 1, gridColumn: 1 }}>
          Calories
        </span>
        {week.days.map((x, i) => {
          const h = Math.min(1, x.totals.kcal / max) * 100;
          const has = x.verdict !== "empty";
          return (
            <button
              key={x.date}
              style={at(1, i)}
              className={`wbar ${has ? x.verdict : ""}${x.date === sel ? " sel" : ""}`}
              disabled={x.future}
              aria-pressed={x.date === sel}
              aria-label={`${dayName(x.date, today)}${has ? `, ${num(x.totals.kcal)} kcal` : ", nothing logged"}`}
              onClick={() => onPick(x.date)}
            >
              <span className="fill" style={{ height: `${h}%` }} />
              {has ? (
                <span className="v" style={{ bottom: `${h}%` }}>
                  {num(x.totals.kcal)}
                </span>
              ) : null}
            </button>
          );
        })}
        <div className="wband" aria-hidden>
          <div className="b" style={{ bottom: `${(lo / max) * 100}%`, height: `${((hi - lo) / max) * 100}%` }} />
        </div>
        {week.days.map((x, i) => (
          <div key={x.date} style={at(2, i)} className={`wlab${x.date === today ? " today" : ""}`}>
            <b>{DOW[i]}</b>
            {dateOf(x.date).getDate()}
          </div>
        ))}
        <span className="rl m" style={{ gridRow: 3, gridColumn: 1 }}>
          Protein
        </span>
        {week.days.map((x, i) => (
          <div key={x.date} style={at(3, i)} className="wmark">
            <i className={x.verdict !== "empty" ? x.grades.protein : ""} />
          </div>
        ))}
        <span className="rl m" style={{ gridRow: 4, gridColumn: 1 }}>
          Water
        </span>
        {week.days.map((x, i) => (
          <div key={x.date} style={at(4, i)} className="wmark">
            <i className={x.verdict !== "empty" || x.totals.water ? x.grades.water : ""} />
          </div>
        ))}
      </div>
      <div className="wleg">
        <span>
          <i style={{ background: "var(--win)" }} />
          On target
        </span>
        <span>
          <i style={{ background: "var(--loss)" }} />
          Missed
        </span>
        <span>
          <i style={{ background: "var(--ink)" }} />
          Today, in progress
        </span>
      </div>
    </div>
  );
}

/* ---------- targets: read, or edit in place ---------- */

const TROWS: { n: Nutrient; name: string; unit: string; how: (t: NutritionTargets) => string }[] = [
  {
    n: "kcal",
    name: "Calories",
    unit: "kcal",
    how: (t) => {
      const [lo, hi] = goalRange("kcal", t.kcal);
      return `Within 10%: ${num(lo)} to ${num(hi)}`;
    },
  },
  { n: "protein", name: "Protein", unit: "g", how: () => "At least" },
  { n: "carbs", name: "Carbs", unit: "g", how: () => "Within 15%" },
  { n: "fat", name: "Fat", unit: "g", how: () => "Within 15%" },
  { n: "water", name: "Water", unit: "L", how: () => "At least" },
];

const toDraft = (t: NutritionTargets) =>
  Object.fromEntries(TROWS.map((r) => [r.n, r.n === "water" ? liters(t.water) : String(t[r.n])])) as Record<
    Nutrient,
    string
  >;

export function Targets({
  targets,
  sel,
  onDone,
}: {
  targets: NutritionTargets;
  sel: string;
  onDone: (out: NutritionOut, msg: string) => void;
}) {
  const [edit, setEdit] = useState<Record<Nutrient, string> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!edit) return;
    const t = Object.fromEntries(
      TROWS.map((r) => [r.n, r.n === "water" ? Math.round(Number(edit.water) * 1000) : Number(edit[r.n])]),
    ) as NutritionTargets;
    const problem = targetsProblem(t);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      onDone(await saveTargetsApi(t, sel), "Targets saved");
      setEdit(null);
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside className={`panel targets${edit ? " editing" : ""}`} aria-label="Targets">
      <div className="ph">
        <div>
          <h2>Targets</h2>
          <div className="d2">{edit ? "Change any of them, then save." : "Calories and protein decide the day."}</div>
        </div>
        {edit ? null : (
          <button className="icon-btn" aria-label="Edit targets" onClick={() => setEdit(toDraft(targets))}>
            <Settings2 className="i" strokeWidth={1.75} />
          </button>
        )}
      </div>
      {TROWS.map((r) => (
        <div className="ntrow" key={r.n}>
          <span>
            {r.name}
            <small>{r.how(targets)}</small>
          </span>
          {edit ? (
            <label className="tin">
              <input
                inputMode={r.n === "water" ? "decimal" : "numeric"}
                value={edit[r.n]}
                aria-label={`${r.name} in ${r.unit}`}
                onChange={(e) => {
                  const v =
                    r.n === "water"
                      ? e.target.value.replace(/[^\d.]/g, "").slice(0, 4)
                      : digits(e.target.value, 4);
                  setEdit({ ...edit, [r.n]: v });
                  setErr(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && void save()}
              />
              <i>{r.unit}</i>
            </label>
          ) : (
            <b>
              {r.n === "kcal" ? num(targets.kcal) : r.n === "water" ? liters(targets.water) : targets[r.n]}
              <i>{r.unit}</i>
            </b>
          )}
        </div>
      ))}
      {edit ? (
        <div className="tbar">
          {err ? <span className="err">{err}</span> : <span />}
          <button className="btn ghost" onClick={() => (setEdit(null), setErr(null))}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void save()}>
            Save
          </button>
        </div>
      ) : (
        <p className="tnote">Nutrition never changes a day's W or L.</p>
      )}
    </aside>
  );
}

/* ---------- the log / edit sheet ---------- */

export interface Draft {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  time: string;
  estimate: boolean;
}

export const mealDraft = (date: string, today: string, meal?: Meal): Draft =>
  meal
    ? {
        name: meal.name,
        kcal: String(meal.kcal),
        protein: String(meal.protein),
        carbs: String(meal.carbs),
        fat: String(meal.fat),
        time: clock(meal.at),
        estimate: meal.estimate,
      }
    : { name: "", kcal: "", protein: "", carbs: "", fat: "", time: clock(nowMinutes(date, today)), estimate: false };

/** Turn the typed sheet into a meal, or say what's wrong. */
export function readDraft(f: Draft, date: string): { meal: Omit<Meal, "id"> } | { error: string } {
  const at = parseClock(f.time);
  if (at == null) return { error: "Type a time like 1:30 PM." };
  const meal = {
    date,
    at,
    name: f.name.trim(),
    kcal: Number(f.kcal || 0),
    protein: Number(f.protein || 0),
    carbs: Number(f.carbs || 0),
    fat: Number(f.fat || 0),
    estimate: f.estimate,
  };
  const bad = mealProblem(meal);
  return bad ? { error: bad } : { meal };
}

export function MealSheet({
  date,
  today,
  meal,
  saved,
  onClose,
  onDone,
}: {
  date: string;
  today: string;
  meal?: Meal;
  saved: SavedMeal[];
  onClose: () => void;
  onDone: (out: NutritionOut, msg: string, id?: number) => void;
}) {
  const [f, setF] = useState<Draft>(() => mealDraft(date, today, meal));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    const on = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    addEventListener("keydown", on);
    if (!meal) nameRef.current?.focus();
    return () => {
      cancelAnimationFrame(r);
      removeEventListener("keydown", on);
    };
  }, [meal]);

  const set = (k: keyof Draft, v: string | boolean) => {
    setF((x) => ({ ...x, [k]: v }));
    setErr(null);
  };
  const fill = (s: SavedMeal) =>
    setF((x) => ({
      ...x,
      name: s.name,
      kcal: String(s.kcal),
      protein: String(s.protein),
      carbs: String(s.carbs),
      fat: String(s.fat),
      estimate: s.estimate,
    }));
  const save = async () => {
    const r = readDraft(f, date);
    if ("error" in r) return setErr(r.error);
    setBusy(true);
    try {
      const out = await saveMealApi(r.meal, meal?.id);
      onDone(out, meal ? "Meal saved" : `${r.meal.name} logged`, out.id);
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't save. Try again.");
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!meal) return;
    setBusy(true);
    try {
      onDone(await deleteMealApi(meal.id), "Meal deleted");
      onClose();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't delete. Try again.");
      setBusy(false);
    }
  };
  const enter = (e: React.KeyboardEvent) => e.key === "Enter" && void save();
  const box = (k: "kcal" | "protein" | "carbs" | "fat", label: string, unit: string) => (
    <label key={k}>
      <span>{label}</span>
      <input
        inputMode="numeric"
        placeholder="0"
        value={f[k]}
        onChange={(e) => set(k, digits(e.target.value, k === "kcal" ? 4 : 3))}
        onKeyDown={enter}
      />
      <i>{unit}</i>
    </label>
  );

  return (
    <div className={`sheet${shown ? " show" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-card nsheet" role="dialog" aria-modal="true" aria-label={meal ? "Edit meal" : "Log a meal"}>
        <div className="sh-top">
          <span>
            {meal ? "Edit meal" : "Log a meal"} · <b>{dayName(date, today)}</b>
          </span>
          <button className="x" aria-label="Close" onClick={onClose}>
            <X className="i" strokeWidth={1.75} />
          </button>
        </div>
        <input
          ref={nameRef}
          className="ns-name"
          placeholder="What did you eat?"
          autoComplete="off"
          maxLength={MEAL_LIMITS.maxName}
          value={f.name}
          aria-label="Meal name"
          onChange={(e) => set("name", e.target.value)}
          onKeyDown={enter}
        />
        {saved.length && !meal ? (
          <div className="ns-saved">
            <span className="rl">Saved</span>
            <div className="ns-chips">
              {saved.map((s) => (
                <button className="chip" key={s.name} onClick={() => fill(s)}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="ns-grid">
          {box("kcal", "Calories", "kcal")}
          {box("protein", "Protein", "g")}
          {box("carbs", "Carbs", "g")}
          {box("fat", "Fat", "g")}
        </div>
        <div className="ns-bot">
          <label className="ns-time">
            <span>Time</span>
            <input value={f.time} onChange={(e) => set("time", e.target.value.slice(0, 8))} onKeyDown={enter} />
          </label>
          <label className="ns-est">
            <input type="checkbox" checked={f.estimate} onChange={(e) => set("estimate", e.target.checked)} />
            <span>Estimate</span>
          </label>
          <span className="grow" />
          {meal ? (
            <button className="btn ghost" disabled={busy} onClick={() => void remove()}>
              <Trash2 className="i s" strokeWidth={1.75} aria-hidden />
              Delete
            </button>
          ) : null}
          <button className="btn primary" disabled={busy} onClick={() => void save()}>
            {meal ? null : <Plus className="i s" strokeWidth={2} aria-hidden />}
            {meal ? "Save" : "Add meal"}
          </button>
        </div>
        {err ? <p className="err ns-err">{err}</p> : null}
      </div>
    </div>
  );
}
