import Fastify, { type FastifyInstance } from "fastify";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  RULES,
  addDays,
  computeStats,
  dayResult,
  dayViews,
  isDateKey,
  isLocked,
  locksAt,
  logicalToday,
  monthOf,
  restDaysUsed,
  BOARD,
  IDEA_RULES,
  IDEA_STAGES,
  IDEA_TAGS,
  cleanIdeaText,
  ideaProblem,
  matchIdea,
  sortIdeas,
  validateDay,
  type DayLog,
} from "@stack/core";
import {
  REPO_ROOT,
  addIdea,
  countIdeasOn,
  deleteIdea,
  getIdea,
  listIdeas,
  loadDay,
  loadDays,
  saveDay,
  setRest,
  startDate,
  updateIdea,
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
  pillar: z.enum(["ex", "work", "grat"]),
  label: z.string().max(RULES.maxLabelLength),
  amount: z.number(),
});
const DaySchema = z.object({
  entries: z.array(EntrySchema).max(RULES.maxEntriesPerPillar * 3),
  diary: z.string().max(RULES.maxDiaryLength),
});
const RestSchema = z.object({ reason: z.string().trim().min(1).max(RULES.maxRestReasonLength) });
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

const empty = (date: string): DayLog => ({
  date,
  entries: [],
  diary: "",
  rest: null,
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
    return {
      today,
      start,
      locksAt: locksAt(today).toISOString(),
      stats: computeStats(logs, start, today),
      rules: RULES,
      restLeft: RULES.restDaysPerMonth - restDaysUsed(logs.values(), today),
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
      restLeft: RULES.restDaysPerMonth - restDaysUsed(logs.values(), req.params.date),
      ideas: listIdeas(db, req.params.date),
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
    const errs = validateDay(input);
    if (errs.length) return reply.code(400).send({ error: errs[0], errors: errs });
    saveDay(db, date, input, { edited: isLocked(date, today) });
    return dayOut(date, loadDay(db, date), start, today);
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
    if (!month.get(date)?.rest && restDaysUsed(month.values(), date) >= RULES.restDaysPerMonth)
      return reply.code(409).send({ error: `You've used both rest days for this month.` });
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
