import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  CHALLENGE_KINDS,
  challengeProblem,
  streakInsurance,
  weekendShield,
  RULES,
  JOURNEY_RULES,
  cleanJourney,
  journeyProblem,
  journeyWeeks,
  healthWeeks,
  openItems,
  shippedCount,
  weekProblem,
  addDays,
  computeStats,
  dayResult,
  dayViews,
  isDateKey,
  isLocked,
  locksAt,
  logicalToday,
  monthOf,
  restCreditsUsed,
  BOARD,
  IDEA_RULES,
  IDEA_STAGES,
  IDEA_TAGS,
  cleanIdeaText,
  ideaProblem,
  matchIdea,
  sortIdeas,
  validateDay,
  FITNESS_RULES,
  MUSCLES,
  autoName,
  bodyweightProblem,
  customId,
  fitnessStats,
  BIG_THREE,
  liftProgress,
  bodyGoal,
  bodyweightOn,
  goalKindFor,
  goalProblem,
  focusEntry,
  focusStats,
  PILLARS,
  pillarsOn,
  activityMap,
  focusActivityProblem,
  focusCustomId,
  focusSessionProblem,
  scoreSessions,
  FOCUS_ACTIVITIES,
  workoutProblem,
  workoutReports,
  PLAN_KINDS,
  PLAN_RULES,
  dayThreads,
  planItems,
  planProblem,
  withBlock,
  withEdit,
  addTimed,
  splitTimed,
  timerEnd,
  timerLabelProblem,
  currentPick,
  nudgePool,
  weekStart,
  withFirstStep,
  keyOf,
  mealProblem,
  nutritionDay,
  nutritionWeek,
  savedMeals,
  targetsProblem,
  MEAL_LIMITS,
  type DayLog,
  hits,
} from "@stack/core";
import {
  REPO_ROOT,
  challengeFor,
  saveChallenge,
  deleteJourney,
  getJourney,
  listJourney,
  listRecaps,
  saveJourney,
  setJourneyItemDone,
  addIdea,
  countIdeasOn,
  deleteIdea,
  getIdea,
  listIdeas,
  loadDay,
  loadDays,
  saveDay,
  setRest,
  setWorkoutOff,
  startDate,
  threadsOn,
  updateIdea,
  deleteWeighIn,
  addFocusSession,
  archiveFocusActivity,
  deleteFocusSession,
  listFocusActivities,
  listFocusSessions,
  saveFocusActivity,
  deleteWorkout,
  getProfile,
  listWeighIns,
  listWorkouts,
  markWorkoutRecorded,
  saveProfile,
  saveWeighIn,
  saveWorkout,
  blockDate,
  deleteBlock,
  deletePlan,
  getPlan,
  savePlan,
  setBlockDone,
  writeBlocks,
  getTimer,
  setTimer,
  getNudge,
  setNudge,
  addMeal,
  deleteMeal,
  getMeal,
  getTargets,
  listMeals,
  listWater,
  saveTargets,
  setWater,
  updateMeal,
  type Db,
} from "@stack/db";

export interface AppOptions {
  db: Db;
  /** the clock, swappable in tests */
  now?: () => Date;
  /** serve the built web app from apps/web/dist when it exists */
  serveWeb?: boolean;
  logger?: boolean;
}

const EntrySchema = z.object({
  pillar: z.enum(PILLARS),
  label: z.string().max(RULES.maxLabelLength),
  amount: z.number(),
});
const DaySchema = z.object({
  entries: z.array(EntrySchema).max(RULES.maxEntriesPerPillar * PILLARS.length),
  diary: z.string().max(RULES.maxDiaryLength),
});
const RestSchema = z.object({ reason: z.string().trim().min(1).max(RULES.maxRestReasonLength) });
const ChallengeSchema = z.object({
  kind: z.enum(CHALLENGE_KINDS),
  target: z.number(),
  exercise: z.string().trim().min(1).max(80).nullable().default(null),
});
const RangeSchema = z.object({ from: z.string(), to: z.string() });
// a little room over the limit so the limit's own message is the one people see
const IdeaText = z.string().max(IDEA_RULES.maxLength * 4);
const Details = z
  .string()
  .max(IDEA_RULES.maxDetails, `Descriptions can be up to ${IDEA_RULES.maxDetails} characters.`);
const BoardPos = z.number().finite().min(-BOARD.limit).max(BOARD.limit).nullable();
const NewIdeaSchema = z.object({
  text: IdeaText,
  tag: z.enum(IDEA_TAGS).default("random"),
  details: Details.optional(),
  boardX: BoardPos.optional(),
  boardY: BoardPos.optional(),
});
const IdeaPatchSchema = z
  .object({
    text: IdeaText,
    tag: z.enum(IDEA_TAGS),
    pinned: z.boolean(),
    used: z.boolean(),
    details: Details,
    stage: z.enum(IDEA_STAGES),
    boardX: BoardPos,
    boardY: BoardPos,
  })
  .partial();
/** Our own plain-words messages win over zod's defaults. */
const firstIssue = (e: z.ZodError, fallback: string) =>
  e.issues.find((i) => /characters/.test(i.message))?.message ?? fallback;
const IdeaQuerySchema = z.object({
  q: z.string().max(200).optional(),
  tag: z.enum([...IDEA_TAGS, "all"]).optional(),
});

const SetSchema = z.object({
  weight: z.number().finite(),
  reps: z.number().int(),
});
const WorkoutSchema = z.object({
  date: z.string(),
  name: z
    .string()
    .max(FITNESS_RULES.maxName * 2)
    .default(""),
  minutes: z.number().int().default(0),
  notes: z
    .string()
    .max(FITNESS_RULES.maxNotes * 2)
    .default(""),
  exercises: z
    .array(
      z.object({
        exercise: z.string().min(1).max(60),
        muscle: z.enum(MUSCLES).optional(),
        sets: z.array(SetSchema).max(FITNESS_RULES.maxSetsPerExercise * 2),
      }),
    )
    .max(FITNESS_RULES.maxExercises * 2),
  addToRecord: z.boolean().default(false),
});
const ProfileSchema = z
  .object({
    height: z.number().min(48).max(96).nullable(),
    frame: z.enum(["m", "f"]),
    unit: z.enum(["lb", "kg"]),
    goalWeight: z.number().min(FITNESS_RULES.minBodyweight).max(FITNESS_RULES.maxBodyweight).nullable(),
    goalKind: z.enum(["lose", "gain", "maintain"]).nullable(),
    weeklyTarget: z.number().int().min(1).max(7),
  })
  .partial();

const PlanBlockSchema = z.object({
  start: z.number().int(),
  end: z.number().int(),
  title: z.string().max(PLAN_RULES.maxTitle * 2),
  kind: z.enum(PLAN_KINDS).default("task"),
  priority: z.number().int().nullable().default(null),
});
const PlanSchema = z.object({
  dump: z.string().max(PLAN_RULES.maxDump).optional(),
  // done is optional: Claude leaves it out (ticks are kept by title and start); undo sends it back
  blocks: z.array(PlanBlockSchema.extend({ done: z.boolean().optional() })).max(PLAN_RULES.maxBlocks * 2),
});
/** A block added by hand. */
const NewBlockSchema = PlanBlockSchema.extend({ done: z.boolean().default(false) });
/** Any part of a block, changed by hand. At least one field. */
const BlockPatchSchema = z
  .object({
    start: z.number().int(),
    end: z.number().int(),
    title: z.string().max(PLAN_RULES.maxTitle * 2),
    kind: z.enum(PLAN_KINDS),
    priority: z.number().int().nullable(),
    done: z.boolean(),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0);
const DoneSchema = z.object({ done: z.boolean() });
const JourneyList = (max: number) =>
  z
    .array(z.string().max(JOURNEY_RULES.maxItem * 2))
    .max(max * 2)
    .default([]);
const JourneySchema = z.object({
  title: z.string().max(JOURNEY_RULES.maxTitle * 2),
  summary: z.string().max(JOURNEY_RULES.maxSummary * 2),
  raw: z.string().max(JOURNEY_RULES.maxRaw + 1),
  themes: JourneyList(JOURNEY_RULES.maxThemes),
  shipped: JourneyList(JOURNEY_RULES.maxShipped),
  open: JourneyList(JOURNEY_RULES.maxOpen),
});

const empty = (date: string): DayLog => ({
  date,
  entries: [],
  diary: "",
  rest: null,
  workoutOff: null,
  editedAt: null,
  summary: null,
  summaryAt: null,
  summaryHash: null,
});

export function buildApp(opts: AppOptions): FastifyInstance {
  const { db } = opts;
  const now = opts.now ?? (() => new Date());
  const app = Fastify({ logger: opts.logger ? { level: process.env.LOG_LEVEL ?? "info" } : false });

  const ctx = () => {
    const today = logicalToday(now());
    return { today, start: startDate(db, today) };
  };
  const dayOut = (date: string, log: DayLog | undefined, start: string, today: string) => ({
    date,
    result: dayResult(date, log, start, today),
    locked: isLocked(date, today),
    log: log ?? null,
  });
  const checkDate = (date: string, today: string): string | null => {
    if (!isDateKey(date)) return "That isn't a real date.";
    if (date > today) return "You can't log a day that hasn't happened yet.";
    return null;
  };

  app.get("/api/health", async () => ({ ok: true }));

  /** Everything the page needs on load: today, the record and the rules. */
  app.get("/api/overview", async () => {
    const { today, start } = ctx();
    const logs = loadDays(db);
    const stats = computeStats(logs, start, today);
    const restLeft = RULES.restDaysPerMonth - restCreditsUsed(logs.values(), today);
    const views = start <= today ? dayViews(logs, start, today, start, today) : [];
    return {
      today,
      start,
      locksAt: locksAt(today).toISOString(),
      stats,
      rules: RULES,
      restLeft,
      shield: weekendShield(views, today),
      insurance: streakInsurance(
        stats,
        dayResult(today, logs.get(today), start, today),
        restLeft,
        logs.get(today),
      ),
      challenge: challengeFor(db, monthOf(today), today),
    };
  });

  /** Day results for a range (calendar month, year strip). */
  app.get("/api/days", async (req, reply) => {
    const q = RangeSchema.safeParse(req.query);
    if (!q.success || !isDateKey(q.data.from) || !isDateKey(q.data.to) || q.data.from > q.data.to)
      return reply.code(400).send({ error: "Pass from and to as YYYY-MM-DD." });
    if (addDays(q.data.from, 400) < q.data.to)
      return reply.code(400).send({ error: "Ask for at most 400 days." });
    const { today, start } = ctx();
    const logs = loadDays(db, q.data.from, q.data.to);
    return dayViews(logs, start, today, q.data.from, q.data.to).map((v) => ({
      date: v.date,
      result: v.result,
      locked: isLocked(v.date, today),
      log: v.log,
    }));
  });

  app.get<{ Params: { date: string } }>("/api/days/:date", async (req, reply) => {
    const { today, start } = ctx();
    if (!isDateKey(req.params.date)) return reply.code(400).send({ error: "That isn't a real date." });
    const log = loadDay(db, req.params.date);
    const logs = loadDays(db, `${monthOf(req.params.date)}-01`, `${monthOf(req.params.date)}-31`);
    return {
      ...dayOut(req.params.date, log, start, today),
      restLeft: RULES.restDaysPerMonth - restCreditsUsed(logs.values(), req.params.date),
      ideas: listIdeas(db, req.params.date),
      reports: workoutReports(listWorkouts(db), listWeighIns(db), req.params.date, getProfile(db).unit),
    };
  });

  /** Save a whole day (entries + diary). Fixing a locked day marks it edited. */
  app.put<{ Params: { date: string } }>("/api/days/:date", async (req, reply) => {
    const { today, start } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = DaySchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That day doesn't look right." });
    const input = {
      diary: body.data.diary,
      entries: body.data.entries.map((e) => ({
        ...e,
        label: e.label.trim(),
        amount: e.pillar === "grat" ? 0 : e.amount,
      })),
    };
    if (input.entries.some((e) => !pillarsOn(date).includes(e.pillar)))
      return reply.code(400).send({ error: "Mental counts from January 1, 2027." });
    const errs = validateDay(input);
    if (errs.length) return reply.code(400).send({ error: errs[0], errors: errs });
    saveDay(db, date, input, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date), start, today);
  });

  /** Set this month's (or next month's) goal for the monthly challenge. */
  app.put<{ Params: { month: string } }>("/api/challenge/:month", async (req, reply) => {
    const { today } = ctx();
    const month = req.params.month;
    const next = monthOf(addDays(`${monthOf(today)}-28`, 4));
    if (month !== monthOf(today) && month !== next)
      return reply.code(400).send({ error: "You can set this month's goal or next month's." });
    const body = ChallengeSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That goal doesn't look right." });
    const { kind, target, exercise } = body.data;
    const bad = challengeProblem(kind, target, exercise);
    if (bad) return reply.code(400).send({ error: bad });
    saveChallenge(db, {
      month,
      kind,
      target,
      exercise: kind === "lift" ? exercise : null,
      source: "set",
      note: "",
    });
    return challengeFor(db, month, today);
  });

  /** Make a day a rest day (max per month), or undo it. */
  app.put<{ Params: { date: string } }>("/api/days/:date/rest", async (req, reply) => {
    const { today, start } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = RestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Say why in a few words." });
    const month = loadDays(db, `${monthOf(date)}-01`, `${monthOf(date)}-31`);
    if (!month.get(date)?.rest && restCreditsUsed(month.values(), date) >= RULES.restDaysPerMonth)
      return reply.code(409).send({ error: `You've used both rest credits for this month.` });
    setRest(db, date, body.data.reason, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date), start, today);
  });

  app.delete<{ Params: { date: string } }>("/api/days/:date/rest", async (req, reply) => {
    const { today, start } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    if (loadDay(db, date)) setRest(db, date, null, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date) ?? empty(date), start, today);
  });

  /** Cash a rest credit: the day's workout is off, the other wins still count. Or undo it. */
  app.put<{ Params: { date: string } }>("/api/days/:date/workout-off", async (req, reply) => {
    const { today, start } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = RestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Say why in a few words." });
    const month = loadDays(db, `${monthOf(date)}-01`, `${monthOf(date)}-31`);
    const log = month.get(date);
    if (log?.rest) return reply.code(409).send({ error: "That day is already a full rest day." });
    if (hits(log?.entries ?? []).ex)
      return reply.code(409).send({ error: "The workout is already done. Keep the credit." });
    if (!log?.workoutOff && restCreditsUsed(month.values(), date) >= RULES.restDaysPerMonth)
      return reply.code(409).send({ error: "You've used both rest credits for this month." });
    setWorkoutOff(db, date, body.data.reason, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date), start, today);
  });

  app.delete<{ Params: { date: string } }>("/api/days/:date/workout-off", async (req, reply) => {
    const { today, start } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    if (loadDay(db, date)?.workoutOff) setWorkoutOff(db, date, null, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date) ?? empty(date), start, today);
  });

  /* ---------- work timer: start, stop, and the time lands on Financial ---------- */

  app.get("/api/timer", async () => ({ timer: getTimer(db) }));

  app.post("/api/timer/start", async (req, reply) => {
    const body = z.object({ label: z.string().max(200) }).safeParse(req.body);
    const bad = body.success ? timerLabelProblem(body.data.label) : "Name what you're working on.";
    if (bad || !body.success) return reply.code(400).send({ error: bad });
    if (getTimer(db)) return reply.code(409).send({ error: "A timer is already running. Stop it first." });
    const label = body.data.label.trim().replace(/\s+/g, " ");
    setTimer(db, { label, startedAt: now().toISOString() });
    return { timer: getTimer(db) };
  });

  /**
   * Stop: the time goes onto Financial of the day(s) it ran in, split at the 4 AM lock.
   * Time before a lock was worked while that day was open, so it never marks the day "edited".
   */
  app.post("/api/timer/stop", async (_req, reply) => {
    const t = getTimer(db);
    if (!t) return reply.code(409).send({ error: "No timer is running." });
    const { end, capped } = timerEnd(t, now());
    const logged: { date: string; minutes: number }[] = [];
    for (const c of splitTimed(new Date(t.startedAt), end)) {
      const log = loadDay(db, c.date) ?? empty(c.date);
      const r = addTimed(log.entries, t.label, c.minutes);
      if (r.added) saveDay(db, c.date, { entries: r.entries, diary: log.diary }, { edited: false });
      logged.push({ date: c.date, minutes: r.added });
    }
    setTimer(db, null);
    return { timer: null, label: t.label, logged, capped };
  });

  /** Throw away a running timer without logging anything. */
  app.delete("/api/timer", async () => {
    setTimer(db, null);
    return { timer: null };
  });

  /* ---------- Idea to Making nudge: one content idea a week, with a first step ---------- */

  const nudgeOut = () => {
    const week = weekStart(ctx().today);
    const n = getNudge(db, week);
    if (!n) return { nudge: null };
    const ideas = listIdeas(db);
    const c = n.status === "open" ? currentPick(n, ideas) : null;
    const accepted =
      n.status === "accepted" ? ideas.find((i) => i.id === n.picks[n.index]?.ideaId) : undefined;
    return {
      nudge: {
        week,
        status: n.status,
        source: n.source,
        idea: c?.idea ?? accepted ?? null,
        step: c?.pick.step ?? n.picks[n.index]?.step ?? null,
        /** how many picks are left to swap between, this one included */
        left: c?.left ?? 0,
      },
    };
  };
  const openNudge = (reply: { code: (n: number) => { send: (b: unknown) => unknown } }) => {
    const week = weekStart(ctx().today);
    const n = getNudge(db, week);
    const c = n?.status === "open" ? currentPick(n, listIdeas(db)) : null;
    if (!n || !c) return { error: reply.code(409).send({ error: "No pick waiting this week." }) } as const;
    return { n, c, week } as const;
  };

  app.get("/api/nudge", async () => nudgeOut());

  /** Move the pick to Making, with its first step on top of its notes. */
  app.post("/api/nudge/accept", async (_req, reply) => {
    const o = openNudge(reply);
    if ("error" in o) return o.error;
    updateIdea(db, o.c.idea.id, { stage: "making", details: withFirstStep(o.c.idea.details, o.c.pick.step) });
    setNudge(db, o.week, { index: o.n.picks.indexOf(o.c.pick), status: "accepted" });
    return nudgeOut();
  });

  /** Show the next pick (wraps around). */
  app.post("/api/nudge/swap", async (_req, reply) => {
    const o = openNudge(reply);
    if ("error" in o) return o.error;
    const live = new Set(nudgePool(listIdeas(db)).map((i) => i.id));
    const at = o.n.picks.indexOf(o.c.pick);
    for (let k = 1; k <= o.n.picks.length; k++) {
      const i = (at + k) % o.n.picks.length;
      if (live.has(o.n.picks[i]!.ideaId)) {
        setNudge(db, o.week, { index: i });
        break;
      }
    }
    return nudgeOut();
  });

  /** Not this week. A new pick comes next Monday. */
  app.post("/api/nudge/skip", async (_req, reply) => {
    const o = openNudge(reply);
    if ("error" in o) return o.error;
    setNudge(db, o.week, { status: "skipped" });
    return nudgeOut();
  });

  /** Undo a skip. */
  app.post("/api/nudge/reopen", async (_req, reply) => {
    const week = weekStart(ctx().today);
    if (getNudge(db, week)?.status !== "skipped")
      return reply.code(409).send({ error: "Nothing to bring back." });
    setNudge(db, week, { status: "open" });
    return nudgeOut();
  });

  /* ---------- ideas: words only, they never change a day's result ---------- */

  /** All ideas, pinned first then newest. Optional ?q= search and ?tag= filter. */
  app.get("/api/ideas", async (req, reply) => {
    const q = IdeaQuerySchema.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "That filter doesn't look right." });
    return sortIdeas(listIdeas(db).filter((i) => matchIdea(i, { text: q.data.q, tag: q.data.tag })));
  });

  /** Save an idea to a day. Any day up to today, locked or not; the day isn't marked edited. */
  app.post<{ Params: { date: string } }>("/api/days/:date/ideas", async (req, reply) => {
    const { today } = ctx();
    const date = req.params.date;
    const bad = checkDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = NewIdeaSchema.safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: firstIssue(body.error, "That idea doesn't look right.") });
    const problem = ideaProblem(body.data.text, countIdeasOn(db, date));
    if (problem) return reply.code(400).send({ error: problem });
    const { text, tag, ...extra } = body.data;
    return reply.code(201).send(addIdea(db, date, cleanIdeaText(text), tag, extra));
  });

  app.patch<{ Params: { id: string } }>("/api/ideas/:id", async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || !getIdea(db, id))
      return reply.code(404).send({ error: "That idea is gone." });
    const body = IdeaPatchSchema.safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({ error: firstIssue(body.error, "That change doesn't look right.") });
    const patch = { ...body.data };
    if (patch.text !== undefined) {
      const problem = ideaProblem(patch.text);
      if (problem) return reply.code(400).send({ error: problem });
      patch.text = cleanIdeaText(patch.text);
    }
    return updateIdea(db, id, patch);
  });

  app.delete<{ Params: { id: string } }>("/api/ideas/:id", async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || !deleteIdea(db, id))
      return reply.code(404).send({ error: "That idea is gone." });
    return { ok: true };
  });

  /* ---------- plan (9 AM to 2 AM, lunch and dinner blocked) ---------- */

  const planOut = (date: string) => {
    const plan = getPlan(db, date) ?? null;
    return { date, plan, items: planItems(plan?.blocks ?? []) };
  };
  const checkPlanDate = (date: string, today: string): string | null => {
    if (!isDateKey(date)) return "That isn't a real date.";
    if (date < today) return "That day is over. Plans are for today or later.";
    if (date > addDays(today, PLAN_RULES.daysAhead))
      return `Plans can be made up to ${PLAN_RULES.daysAhead} days ahead.`;
    return null;
  };

  /** A day's plan with the meals filled in. Any real date; an empty plan when nothing is set. */
  app.get<{ Params: { date: string } }>("/api/plan/:date", async (req, reply) => {
    if (!isDateKey(req.params.date)) return reply.code(400).send({ error: "That isn't a real date." });
    return planOut(req.params.date);
  });

  /** Replace a day's plan (Claude sends this after Siddh's list). Never touches the day's log. */
  app.put<{ Params: { date: string } }>("/api/plan/:date", async (req, reply) => {
    const { today } = ctx();
    const date = req.params.date;
    const bad = checkPlanDate(date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = PlanSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That plan doesn't look right." });
    const problem = planProblem(body.data.blocks);
    if (problem) return reply.code(400).send({ error: problem });
    savePlan(db, date, body.data.dump, body.data.blocks);
    return planOut(date);
  });

  app.delete<{ Params: { date: string } }>("/api/plan/:date", async (req, reply) => {
    if (!isDateKey(req.params.date) || !deletePlan(db, req.params.date))
      return reply.code(404).send({ error: "There's no plan for that day." });
    return { ok: true };
  });

  /** Add one block by hand. Makes the day's plan if there isn't one yet. */
  app.post<{ Params: { date: string } }>("/api/plan/:date/blocks", async (req, reply) => {
    const date = req.params.date;
    const bad = checkPlanDate(date, ctx().today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = NewBlockSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That block doesn't look right." });
    const next = withBlock(getPlan(db, date)?.blocks ?? [], body.data);
    const problem = planProblem(next);
    if (problem) return reply.code(400).send({ error: problem });
    const id = writeBlocks(db, date, next);
    return reply.code(201).send({ ...planOut(date), id });
  });

  /**
   * Change a block: tick it off, or move, resize, rename or retype it. Ticking works on any day;
   * every other change is for today or later, like a new plan.
   */
  app.patch<{ Params: { id: string } }>("/api/plan/blocks/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const body = BlockPatchSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That change doesn't look right." });
    const date = Number.isInteger(id) ? blockDate(db, id) : undefined;
    if (!date) return reply.code(404).send({ error: "That block is gone." });
    const { done, ...rest } = body.data;
    if (Object.keys(rest).length === 0) {
      setBlockDone(db, id, done!);
      return planOut(date);
    }
    const bad = checkPlanDate(date, ctx().today);
    if (bad) return reply.code(400).send({ error: bad });
    const next = withEdit(getPlan(db, date)!.blocks, id, body.data);
    const problem = planProblem(next);
    if (problem) return reply.code(400).send({ error: problem });
    writeBlocks(db, date, next);
    return planOut(date);
  });

  /** Take a block off the plan. Today or later only. */
  app.delete<{ Params: { id: string } }>("/api/plan/blocks/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const date = Number.isInteger(id) ? blockDate(db, id) : undefined;
    if (!date) return reply.code(404).send({ error: "That block is gone." });
    const bad = checkPlanDate(date, ctx().today);
    if (bad) return reply.code(400).send({ error: bad });
    deleteBlock(db, id);
    return planOut(date);
  });

  /* ---------- finished Claude threads (a record only) ---------- */

  /** Threads finished on a day. `readAt` is null when that day hasn't been read from Claude. */
  app.get<{ Params: { date: string } }>("/api/threads/:date", async (req, reply) => {
    const { date } = req.params;
    if (!isDateKey(date)) return reply.code(400).send({ error: "That isn't a real date." });
    const { threads, readAt } = threadsOn(db, date);
    return { date, readAt, threads: dayThreads(threads, date) };
  });

  /* ---------- health (workouts, lifts, bodyweight) ---------- */

  const fitnessOut = () => {
    const { today, start } = ctx();
    const profile = getProfile(db);
    const workouts = listWorkouts(db);
    const weighIns = listWeighIns(db);
    return {
      today,
      profile,
      workouts,
      weighIns,
      stats: fitnessStats(workouts, weighIns, profile, today),
      progress: {
        lifts: BIG_THREE.map((id) => liftProgress(workouts, id)),
        goal: bodyGoal(profile, weighIns, today),
      },
      ...focusOut(today, start),
    };
  };

  /** Focus: the stat, the quick options (built-in + your own) and recent sessions with what each earned. */
  const focusOut = (today: string, start: string) => {
    const custom = listFocusActivities(db, { archived: true });
    const sessions = listFocusSessions(db);
    return {
      focus: focusStats(loadDays(db).values(), start, today, sessions, custom),
      focusActivities: [...FOCUS_ACTIVITIES, ...custom.filter((a) => !a.archived)],
      focusSessions: scoreSessions(sessions, custom, start, today).slice(0, 30),
    };
  };

  /** Everything the Health page shows. */
  app.get("/api/fitness", async () => fitnessOut());

  app.put("/api/fitness/profile", async (req, reply) => {
    const body = ProfileSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "Those body details don't look right." });
    const was = getProfile(db);
    const next = { ...was, ...body.data };
    if (next.goalWeight == null) Object.assign(next, { goalKind: null, goalSince: null });
    else if (next.goalWeight !== was.goalWeight || next.goalKind !== was.goalKind) {
      // a new or changed goal: check it points the right way, and count progress from today
      const { today } = ctx();
      const bw = bodyweightOn(listWeighIns(db), today);
      const kind = next.goalKind ?? goalKindFor(next.goalWeight, bw ?? next.goalWeight);
      const problem = goalProblem(kind, next.goalWeight, bw);
      if (problem) return reply.code(400).send({ error: problem });
      Object.assign(next, { goalKind: kind, goalSince: today });
    }
    saveProfile(db, next);
    return fitnessOut();
  });

  const readWorkout = (raw: unknown, today: string) => {
    const body = WorkoutSchema.safeParse(raw);
    if (!body.success) return { error: "That workout doesn't look right." } as const;
    const w = {
      ...body.data,
      name: body.data.name.trim() || autoName(body.data.exercises),
      notes: body.data.notes.trim(),
      exercises: body.data.exercises.map((e) => ({
        exercise: e.exercise.startsWith("c:") ? customId(e.exercise.slice(2)) : e.exercise,
        ...(e.exercise.startsWith("c:") ? { muscle: e.muscle ?? "core" } : {}),
        sets: e.sets,
      })),
    };
    const bad = checkDate(w.date, today) ?? workoutProblem(w);
    return bad ? ({ error: bad } as const) : ({ w } as const);
  };

  /** Add the workout to its day on the Record as one Physical entry (once, open days only). */
  const addToRecord = (id: number, w: { date: string; name: string; minutes: number }, today: string) => {
    if (w.minutes < 1 || isLocked(w.date, today)) return false;
    const log = loadDay(db, w.date) ?? empty(w.date);
    const entries = [...log.entries, { pillar: "ex" as const, label: w.name, amount: w.minutes }];
    if (validateDay({ entries, diary: log.diary }).length) return false;
    saveDay(db, w.date, { entries, diary: log.diary }, { edited: false });
    markWorkoutRecorded(db, id);
    return true;
  };

  app.post("/api/fitness/workouts", async (req, reply) => {
    const { today } = ctx();
    const r = readWorkout(req.body, today);
    if ("error" in r) return reply.code(400).send({ error: r.error });
    const { addToRecord: add, ...w } = r.w;
    const id = saveWorkout(db, w)!;
    const recorded = add ? addToRecord(id, w, today) : false;
    return { id, recorded, ...fitnessOut() };
  });

  app.put<{ Params: { id: string } }>("/api/fitness/workouts/:id", async (req, reply) => {
    const { today } = ctx();
    const id = Number(req.params.id);
    const r = readWorkout(req.body, today);
    if ("error" in r) return reply.code(400).send({ error: r.error });
    const { addToRecord: add, ...w } = r.w;
    if (!Number.isInteger(id) || saveWorkout(db, w, id) == null)
      return reply.code(404).send({ error: "That workout is gone." });
    const already = listWorkouts(db, id)[0]?.recordedAt;
    const recorded = add && !already ? addToRecord(id, w, today) : false;
    return { id, recorded, ...fitnessOut() };
  });

  app.delete<{ Params: { id: string } }>("/api/fitness/workouts/:id", async (req, reply) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || !deleteWorkout(db, id))
      return reply.code(404).send({ error: "That workout is gone." });
    return fitnessOut();
  });

  app.put<{ Params: { date: string } }>("/api/fitness/weigh-ins/:date", async (req, reply) => {
    const { today } = ctx();
    const bad = checkDate(req.params.date, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = z.object({ weight: z.number() }).safeParse(req.body);
    const problem = body.success ? bodyweightProblem(body.data.weight) : "That bodyweight looks off.";
    if (problem || !body.success) return reply.code(400).send({ error: problem });
    saveWeighIn(db, req.params.date, Math.round(body.data.weight * 10) / 10);
    return fitnessOut();
  });

  app.delete<{ Params: { date: string } }>("/api/fitness/weigh-ins/:date", async (req, reply) => {
    if (!deleteWeighIn(db, req.params.date)) return reply.code(404).send({ error: "No weigh-in that day." });
    return fitnessOut();
  });

  /* ---------- focus training: Health only, never changes a day's result ---------- */

  const FocusSessionSchema = z.object({
    date: z.string().optional(),
    activity: z.string().max(60),
    minutes: z.number(),
  });
  /** A focus session also counts toward its daily win (reading onto Mental, and so on), or comes back off. */
  const focusToDay = (s: { date: string; activity: string; minutes: number }, sign: 1 | -1) => {
    const a = activityMap(listFocusActivities(db)).get(s.activity);
    if (!a) return;
    const log = loadDay(db, s.date) ?? empty(s.date);
    const same = listFocusSessions(db).filter((x) => x.date === s.date && x.activity === s.activity);
    const entries = focusEntry(log.entries, a, s, sign, same.length);
    if (!entries || validateDay({ entries, diary: log.diary }).length) return;
    saveDay(db, s.date, { entries, diary: log.diary }, { edited: isLocked(s.date, ctx().today) });
  };

  app.post("/api/fitness/focus/sessions", async (req, reply) => {
    const { today } = ctx();
    const body = FocusSessionSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That session doesn't look right." });
    const s = { ...body.data, date: body.data.date ?? today };
    if (!isDateKey(s.date)) return reply.code(400).send({ error: "That isn't a real date." });
    const acts = activityMap(listFocusActivities(db));
    const bad = focusSessionProblem(s, today, acts);
    if (bad) return reply.code(400).send({ error: bad });
    const id = addFocusSession(db, s);
    focusToDay(s, 1);
    return { id, ...fitnessOut() };
  });

  app.delete<{ Params: { id: string } }>("/api/fitness/focus/sessions/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const s = listFocusSessions(db).find((x) => x.id === id);
    if (!s || !deleteFocusSession(db, id)) return reply.code(404).send({ error: "That session is gone." });
    focusToDay(s, -1);
    return fitnessOut();
  });

  app.post("/api/fitness/focus/activities", async (req, reply) => {
    const body = z.object({ name: z.string().max(200), minMinutes: z.number() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That activity doesn't look right." });
    const bad = focusActivityProblem(body.data, listFocusActivities(db));
    if (bad) return reply.code(400).send({ error: bad });
    const name = body.data.name.trim().replace(/\s+/g, " ");
    const id = focusCustomId(name);
    saveFocusActivity(db, { id, name, minMinutes: body.data.minMinutes });
    return { id, ...fitnessOut() };
  });

  app.delete<{ Params: { id: string } }>("/api/fitness/focus/activities/:id", async (req, reply) => {
    if (!archiveFocusActivity(db, req.params.id))
      return reply.code(404).send({ error: "That activity is gone." });
    return fitnessOut();
  });

  /* ---------- weekly journey (reports Siddh sends; never changes a result) ---------- */

  const journeyOut = () => {
    const { today, start } = ctx();
    const reports = listJourney(db);
    const recaps = listRecaps(db);
    const profile = getProfile(db);
    const targets = getTargets(db);
    return {
      today,
      start,
      weeks: journeyWeeks(loadDays(db), reports, start, today, recaps),
      open: openItems(reports, start),
      shipped: shippedCount(recaps),
      health: {
        weeks: healthWeeks(
          {
            logs: loadDays(db),
            workouts: listWorkouts(db),
            weighIns: listWeighIns(db),
            profile,
            meals: listMeals(db),
            water: listWater(db),
            targets,
            sessions: listFocusSessions(db),
            activities: listFocusActivities(db, { archived: true }),
          },
          start,
          today,
        ),
        targets,
        unit: profile.unit,
      },
      rules: JOURNEY_RULES,
    };
  };

  /** Every week of the journey, newest first, with its record, hours and report (if any). */
  app.get("/api/journey", async () => journeyOut());

  app.get<{ Params: { week: string } }>("/api/journey/:week", async (req, reply) => {
    const report = getJourney(db, req.params.week);
    if (!report) return reply.code(404).send({ error: "No report for that week yet." });
    return report;
  });

  /** Save a week's report (Claude sends this after Siddh's report). Sending again replaces it. */
  app.put<{ Params: { week: string } }>("/api/journey/:week", async (req, reply) => {
    const { today, start } = ctx();
    const bad = weekProblem(req.params.week, start, today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = JourneySchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That report doesn't look right." });
    const input = cleanJourney(body.data);
    const problem = journeyProblem(input);
    if (problem) return reply.code(400).send({ error: problem });
    saveJourney(db, req.params.week, input);
    return journeyOut();
  });

  app.delete<{ Params: { week: string } }>("/api/journey/:week", async (req, reply) => {
    if (!deleteJourney(db, req.params.week))
      return reply.code(404).send({ error: "No report for that week." });
    return journeyOut();
  });

  /** Tick an open item done, or undo it. It stays in its week. */
  app.patch<{ Params: { id: string } }>("/api/journey/items/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const body = DoneSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That change doesn't look right." });
    const week = Number.isInteger(id) ? setJourneyItemDone(db, id, body.data.done) : undefined;
    if (!week) return reply.code(404).send({ error: "That item is gone." });
    return journeyOut();
  });

  /* ---------- nutrition: Health only, never changes a day's result ---------- */

  /** The day you're looking at (today unless another day is asked for) and its week. */
  const nutritionOut = (day?: string) => {
    const { today } = ctx();
    const date = day && isDateKey(day) && day <= today ? day : today;
    const meals = listMeals(db);
    const water = listWater(db);
    const targets = getTargets(db);
    return {
      today,
      targets,
      day: nutritionDay(date, meals, water.get(date) ?? 0, targets, today),
      week: nutritionWeek(meals, water, targets, today, date),
      saved: savedMeals(meals, today),
    };
  };
  /** Right now as minutes into today (after midnight and before the 4 AM lock counts past 24:00). */
  const minutesNow = (today: string) => {
    const n = now();
    return n.getHours() * 60 + n.getMinutes() + (keyOf(n) === today ? 0 : 1440);
  };
  const Grams = z.number().finite().default(0);
  const MealSchema = z.object({
    date: z.string(),
    at: z.number().int().optional(),
    name: z.string().max(MEAL_LIMITS.maxName * 2),
    kcal: z.number().finite(),
    protein: Grams,
    carbs: Grams,
    fat: Grams,
    estimate: z.boolean().default(false),
  });
  const readMeal = (raw: unknown) => {
    const { today } = ctx();
    const body = MealSchema.safeParse(raw);
    if (!body.success) return { error: "That meal doesn't look right." } as const;
    const b = body.data;
    const m = {
      date: b.date,
      at: b.at ?? (b.date === today ? minutesNow(today) : 720),
      name: b.name.trim(),
      kcal: Math.round(b.kcal),
      protein: Math.round(b.protein),
      carbs: Math.round(b.carbs),
      fat: Math.round(b.fat),
      estimate: b.estimate,
    };
    const bad = checkDate(m.date, today) ?? mealProblem(m);
    return bad ? ({ error: bad } as const) : ({ m } as const);
  };

  app.get("/api/nutrition", async (req) => {
    const q = z.object({ day: z.string().optional() }).safeParse(req.query);
    return nutritionOut(q.success ? q.data.day : undefined);
  });

  app.post("/api/nutrition/meals", async (req, reply) => {
    const r = readMeal(req.body);
    if ("error" in r) return reply.code(400).send({ error: r.error });
    const id = addMeal(db, r.m);
    return { id, ...nutritionOut(r.m.date) };
  });

  app.put<{ Params: { id: string } }>("/api/nutrition/meals/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const r = readMeal(req.body);
    if ("error" in r) return reply.code(400).send({ error: r.error });
    if (!Number.isInteger(id) || !updateMeal(db, id, r.m))
      return reply.code(404).send({ error: "That meal is gone." });
    return { id, ...nutritionOut(r.m.date) };
  });

  app.delete<{ Params: { id: string } }>("/api/nutrition/meals/:id", async (req, reply) => {
    const id = Number(req.params.id);
    const m = Number.isInteger(id) ? getMeal(db, id) : undefined;
    if (!m || !deleteMeal(db, id)) return reply.code(404).send({ error: "That meal is gone." });
    return nutritionOut(m.date);
  });

  app.put<{ Params: { date: string } }>("/api/nutrition/water/:date", async (req, reply) => {
    const bad = checkDate(req.params.date, ctx().today);
    if (bad) return reply.code(400).send({ error: bad });
    const body = z.object({ ml: z.number().int() }).safeParse(req.body);
    if (!body.success || body.data.ml < 0 || body.data.ml > MEAL_LIMITS.maxWater)
      return reply.code(400).send({ error: "That much water looks off." });
    setWater(db, req.params.date, body.data.ml);
    return nutritionOut(req.params.date);
  });

  const TargetsSchema = z.object({
    kcal: z.number().int(),
    protein: z.number().int(),
    carbs: z.number().int(),
    fat: z.number().int(),
    water: z.number().int(),
  });
  app.put("/api/nutrition/targets", async (req, reply) => {
    const body = TargetsSchema.safeParse(req.body);
    const problem = body.success ? targetsProblem(body.data) : "Those targets don't look right.";
    if (problem || !body.success) return reply.code(400).send({ error: problem });
    saveTargets(db, body.data);
    const q = z.object({ day: z.string().optional() }).safeParse(req.query);
    return nutritionOut(q.success ? q.data.day : undefined);
  });

  const dist = resolve(REPO_ROOT, "apps/web/dist");
  if (opts.serveWeb && existsSync(dist)) {
    app.register(fastifyStatic, { root: dist });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith("/api/")
        ? reply.code(404).send({ error: "Not found" })
        : reply.sendFile("index.html"),
    );
  }
  return app;
}
