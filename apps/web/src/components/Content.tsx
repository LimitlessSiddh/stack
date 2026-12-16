import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  Check,
  Clapperboard,
  Lightbulb,
  Minus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BOARD,
  IDEA_RULES,
  IDEA_STAGES,
  IDEA_STAGE_NAMES,
  cleanIdeaText,
  dateOf,
  freeBoardSpot,
  matchIdea,
  placeNew,
  syncStage,
  tidyBoard,
  type Idea,
  type IdeaPatch,
  type IdeaStage,
} from "@stack/core";
import { WeekPick } from "./WeekPick.js";
import { ApiError, dropIdea, patchIdea, postIdea, useIdeas, useRefreshIdeas } from "../api.js";
import { MONTHS } from "../format.js";
import { Ico, ideaDate } from "./Ideas.js";

const STAGE_ICON: Record<IdeaStage, LucideIcon> = { idea: Lightbulb, making: Clapperboard, posted: Check };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const longDay = (k: string, today: string) => {
  if (k === today) return "Today";
  const d = dateOf(k);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};
/** A small fixed tilt per note so the board feels like paper, never random between renders. */
const tilt = (id: number) => (((id * 37) % 7) - 3) * 0.45;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2;

interface View {
  x: number;
  y: number;
  s: number;
}
/** The note that is open: an existing idea, or a new one that is saved once it has a title. */
interface Draft {
  id: number | null;
  text: string;
  details: string;
  stage: IdeaStage;
  pinned: boolean;
  date: string;
  x: number;
  y: number;
}

export interface ContentHandle {
  newNote: () => void;
}

export const ContentPage = forwardRef<ContentHandle, { today: string; onSaved: (msg: string) => void }>(
  function ContentPage({ today, onSaved }, ref) {
    const { data: all, error } = useIdeas();
    const qc = useQueryClient();
    const refresh = useRefreshIdeas();
    const [view, setView] = useState<View>({ x: 24, y: 24, s: 1 });
    const [stage, setStage] = useState<IdeaStage | "all">("all");
    const [query, setQuery] = useState("");
    const [draft, setDraft] = useState<Draft | null>(null);
    const [shown, setShown] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const [fresh, setFresh] = useState<number | null>(null);
    const [dragId, setDragId] = useState<number | null>(null);
    const [panning, setPanning] = useState(false);
    const [glide, setGlide] = useState(false);
    const boardRef = useRef<HTMLDivElement>(null);
    const titleRef = useRef<HTMLTextAreaElement>(null);
    const descRef = useRef<HTMLTextAreaElement>(null);
    const fitted = useRef(false);
    const placing = useRef(false);
    const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const drag = useRef<{
      id: number | null;
      sx: number;
      sy: number;
      ox: number;
      oy: number;
      moved: boolean;
    } | null>(null);
    const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

    const notes = useMemo(() => (all ?? []).filter((i) => i.tag === "content"), [all]);
    const matches = (i: Idea) => matchIdea(i, { text: query, stage: stage === "all" ? undefined : stage });

    /** Change ideas in the cache right away so the board never jumps back while saving. */
    const local = (id: number, patch: IdeaPatch) =>
      qc.setQueryData<Idea[]>(["ideas"], (old) =>
        old?.map((i) => (i.id === id ? { ...i, ...syncStage(patch, i) } : i)),
      );
    const save = async (id: number, patch: IdeaPatch) => {
      local(id, patch);
      try {
        await patchIdea(id, patch);
        setErr(null);
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?");
        refresh();
      }
    };
    const saveSpots = async (spots: Map<number, { x: number; y: number }>) => {
      for (const [id, p] of spots) local(id, { boardX: p.x, boardY: p.y });
      await Promise.all(
        [...spots].map(([id, p]) => patchIdea(id, { boardX: p.x, boardY: p.y }).catch(() => null)),
      );
    };

    // notes without a spot (new from the Ideas page) get the next open one, once
    useEffect(() => {
      if (placing.current) return;
      const spots = placeNew(notes);
      if (!spots.size) return;
      placing.current = true;
      void saveSpots(spots).finally(() => (placing.current = false));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [notes]);

    const placed = notes.filter((i) => i.boardX !== null && i.boardY !== null);

    const fit = (animate = true) => {
      const list = placed.filter(matches);
      const b = boardRef.current?.getBoundingClientRect();
      if (!list.length || !b) return;
      const minX = Math.min(...list.map((i) => i.boardX!));
      const minY = Math.min(...list.map((i) => i.boardY!));
      const maxX = Math.max(...list.map((i) => i.boardX! + BOARD.noteW));
      const maxY = Math.max(...list.map((i) => i.boardY! + BOARD.noteH));
      const s = Math.max(
        MIN_ZOOM,
        Math.min(1, (b.width - 64) / (maxX - minX), (b.height - 110) / (maxY - minY)),
      );
      if (animate) {
        setGlide(true);
        setTimeout(() => setGlide(false), 380);
      }
      setView({ s, x: (b.width - (maxX - minX) * s) / 2 - minX * s, y: 32 - minY * s });
    };
    // fit once the notes are in
    useEffect(() => {
      if (fitted.current || !placed.length) return;
      fitted.current = true;
      fit(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [placed.length]);

    const zoomBy = (f: number, ax?: number, ay?: number) => {
      const b = boardRef.current!.getBoundingClientRect();
      setView((v) => {
        const cx = ax ?? b.width / 2;
        const cy = ay ?? b.height / 2;
        const s = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.s * f));
        const k = s / v.s;
        return { s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
      });
    };
    // wheel pans, ctrl/cmd + wheel (and trackpad pinch) zooms; needs a non-passive listener
    useEffect(() => {
      const el = boardRef.current;
      if (!el) return;
      const on = (e: WheelEvent) => {
        e.preventDefault();
        const b = el.getBoundingClientRect();
        if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX - b.left, e.clientY - b.top);
        else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      };
      el.addEventListener("wheel", on, { passive: false });
      return () => el.removeEventListener("wheel", on);
    }, [all]);

    /* ---------- the open note ---------- */
    const open = (i: Idea, focus: "title" | "desc" = "desc") => {
      setDraft({
        id: i.id,
        text: i.text,
        details: i.details,
        stage: i.stage,
        pinned: i.pinned,
        date: i.date,
        x: i.boardX ?? 0,
        y: i.boardY ?? 0,
      });
      requestAnimationFrame(() => {
        setShown(true);
        const el = focus === "title" ? titleRef.current : descRef.current;
        el?.focus();
        el?.setSelectionRange(el.value.length, el.value.length);
      });
    };
    const newNote = () => {
      const spot = freeBoardSpot(placed.map((i) => ({ x: i.boardX!, y: i.boardY! })));
      setDraft({ id: null, text: "", details: "", stage: "idea", pinned: false, date: today, ...spot });
      const b = boardRef.current?.getBoundingClientRect();
      if (b && (spot.y * view.s + view.y > b.height - 180 || spot.x * view.s + view.x > b.width - 220)) fit();
      requestAnimationFrame(() => {
        setShown(true);
        titleRef.current?.focus();
      });
    };
    useImperativeHandle(ref, () => ({ newNote }));

    /** Push the open note's words to the server (title only if it isn't empty). */
    const flush = async (d: Draft) => {
      clearTimeout(saveTimer.current);
      const text = cleanIdeaText(d.text);
      if (d.id === null) {
        if (!text) return null;
        try {
          const made = await postIdea(d.date, text, "content", {
            details: d.details,
            boardX: d.x,
            boardY: d.y,
          });
          if (d.stage !== "idea" || d.pinned) await patchIdea(made.id, { stage: d.stage, pinned: d.pinned });
          setFresh(made.id);
          onSaved("Saved to today");
          return made.id;
        } catch (e) {
          setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?");
          return null;
        }
      }
      const cur = notes.find((i) => i.id === d.id);
      const patch: IdeaPatch = {};
      if (text && text !== cur?.text) patch.text = text;
      if (d.details !== cur?.details) patch.details = d.details;
      if (Object.keys(patch).length) await save(d.id, patch);
      return d.id;
    };
    const edit = (patch: Partial<Draft>) => {
      if (!draft) return;
      const d = { ...draft, ...patch };
      setDraft(d);
      if (d.id === null) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flush(d), 600);
    };
    const setNoteStage = (s: IdeaStage) => {
      if (!draft) return;
      setDraft({ ...draft, stage: s });
      if (draft.id !== null) void save(draft.id, { stage: s });
    };
    const togglePin = () => {
      if (!draft) return;
      setDraft({ ...draft, pinned: !draft.pinned });
      if (draft.id !== null) void save(draft.id, { pinned: !draft.pinned });
    };
    const close = async () => {
      if (!draft) return;
      const d = draft;
      setShown(false);
      setTimeout(() => setDraft(null), 200);
      await flush(d);
      refresh();
    };
    const remove = async () => {
      if (!draft) return;
      const d = draft;
      clearTimeout(saveTimer.current);
      setShown(false);
      setTimeout(() => setDraft(null), 200);
      if (d.id === null) return;
      try {
        await dropIdea(d.id);
        onSaved("Deleted");
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : "Couldn't delete. Is the app running?");
      }
      refresh();
    };
    // grow the title box with its text
    useEffect(() => {
      const t = titleRef.current;
      if (!t) return;
      t.style.height = "auto";
      t.style.height = `${t.scrollHeight}px`;
    }, [draft?.text, draft?.id, shown]);
    useEffect(() => {
      if (!draft) return;
      const on = (e: KeyboardEvent) => e.key === "Escape" && void close();
      addEventListener("keydown", on);
      return () => removeEventListener("keydown", on);
    });
    useEffect(() => {
      if (fresh === null) return;
      const t = setTimeout(() => setFresh(null), 600);
      return () => clearTimeout(t);
    }, [fresh]);

    if (error) return <p className="err">{(error as Error).message}</p>;
    if (!all) return <div className="skeleton" style={{ height: 560, marginTop: 24 }} aria-busy />;

    /* ---------- drag a note, pan the board ---------- */
    const down = (e: React.PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest(".ctools")) return;
      const el = (e.target as HTMLElement).closest<HTMLElement>(".sticky");
      const i = el ? notes.find((n) => n.id === Number(el.dataset.id)) : undefined;
      drag.current = {
        id: i?.id ?? null,
        sx: e.clientX,
        sy: e.clientY,
        ox: i ? i.boardX! : view.x,
        oy: i ? i.boardY! : view.y,
        moved: false,
      };
      boardRef.current!.setPointerCapture(e.pointerId);
    };
    const move = (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      if (d.id !== null) {
        setDragId(d.id);
        const lim = (n: number) => Math.max(-BOARD.limit, Math.min(BOARD.limit, n));
        setDragPos({ x: lim(d.ox + dx / view.s), y: lim(d.oy + dy / view.s) });
      } else {
        setPanning(true);
        setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }));
      }
    };
    const up = () => {
      const d = drag.current;
      drag.current = null;
      setPanning(false);
      if (!d) return;
      if (d.id !== null && d.moved && dragPos) void save(d.id, { boardX: dragPos.x, boardY: dragPos.y });
      setDragId(null);
      setDragPos(null);
      if (d.id !== null && !d.moved) {
        const i = notes.find((n) => n.id === d.id);
        if (i) open(i);
      }
    };

    const tidy = async () => {
      await saveSpots(tidyBoard(notes));
      requestAnimationFrame(() => fit());
    };

    const making = notes.filter((i) => i.stage === "making").length;
    const posted = notes.filter((i) => i.stage === "posted").length;
    const g = 24 * view.s;

    return (
      <section className="content">
        <div className="chead">
          <h2>Content</h2>
          <span className="sub">
            {notes.length} {notes.length === 1 ? "idea" : "ideas"} · {making} in the works · {posted} posted
          </span>
          <label className="search">
            <Ico I={Search} cls="i s" />
            <input
              value={query}
              placeholder="Search content"
              aria-label="Search content"
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
            />
          </label>
          <div className="filters">
            <button
              className={`chip${stage === "all" ? " on" : ""}`}
              aria-pressed={stage === "all"}
              onClick={() => setStage("all")}
            >
              All<span className="c">{notes.length}</span>
            </button>
            {IDEA_STAGES.map((s) => (
              <button
                key={s}
                className={`chip tc-${s}${stage === s ? " on" : ""}`}
                aria-pressed={stage === s}
                onClick={() => setStage(s)}
              >
                <i className="tdot" />
                {IDEA_STAGE_NAMES[s]}
                <span className="c">{notes.filter((i) => i.stage === s).length}</span>
              </button>
            ))}
          </div>
          <button className="btn primary" onClick={newNote}>
            <Ico I={Plus} cls="i s" />
            New idea
          </button>
        </div>
        <WeekPick onSaved={onSaved} />
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        <div
          ref={boardRef}
          className={`board${panning ? " panning" : ""}`}
          role="region"
          aria-label="Content board"
          style={{
            backgroundSize: `${g}px ${g}px`,
            backgroundPosition: `${view.x - g / 2}px ${view.y - g / 2}px`,
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div
            className="world"
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
              transition: glide ? "transform .35s cubic-bezier(.2,.8,.2,1)" : undefined,
            }}
          >
            {placed.map((i) => {
              const pos = dragId === i.id && dragPos ? dragPos : { x: i.boardX!, y: i.boardY! };
              const StageIco = STAGE_ICON[i.stage];
              const cls = [
                "sticky",
                `tc-${i.stage}`,
                `s-${i.stage}`,
                i.pinned && "pin",
                !matches(i) && "dim",
                dragId === i.id && "drag",
                fresh === i.id && "fresh",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div
                  key={i.id}
                  className={cls}
                  data-id={i.id}
                  role="button"
                  tabIndex={matches(i) ? 0 : -1}
                  aria-label={i.text}
                  style={{ left: pos.x, top: pos.y, ["--r" as string]: `${tilt(i.id)}deg` }}
                  onKeyDown={(e) => e.key === "Enter" && open(i)}
                >
                  <div className="nd">
                    <span>{ideaDate(i.date, today)}</span>
                    <span className="st">
                      <StageIco strokeWidth={1.75} aria-hidden />
                      {IDEA_STAGE_NAMES[i.stage]}
                    </span>
                  </div>
                  <h4>{i.text}</h4>
                  {i.details.trim() ? <p>{i.details}</p> : <p className="empty-d">Add a description</p>}
                </div>
              );
            })}
          </div>
          {!notes.length && (
            <div className="cempty">
              <p>
                No content ideas yet.
                <br />
                Press <b>n</b> or New idea, or tag an idea Content on the Ideas page.
              </p>
            </div>
          )}
          <p className="chint">
            Drag a note to move it. Drag the board to look around. Click a note to open it.
          </p>
          <div className="ctools">
            <button aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
              <Ico I={Minus} cls="i s" />
            </button>
            <button className="zoom" aria-label="Reset zoom" onClick={() => setView((v) => ({ ...v, s: 1 }))}>
              {Math.round(view.s * 100)}%
            </button>
            <button aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
              <Ico I={Plus} cls="i s" />
            </button>
            <span className="sep" />
            <button onClick={() => fit()}>Fit</button>
            <button onClick={() => void tidy()}>Tidy</button>
          </div>
        </div>

        {draft && (
          <div
            className={`sheet${shown ? " show" : ""}`}
            onPointerDown={(e) => e.target === e.currentTarget && void close()}
          >
            <div className="sheet-card" role="dialog" aria-modal="true" aria-label="Content idea">
              <div className="sh-top">
                <span>{longDay(draft.date, today)} · Content</span>
                <button className="x" aria-label="Close" onClick={() => void close()}>
                  <Ico I={X} />
                </button>
              </div>
              <textarea
                ref={titleRef}
                className="ttl"
                rows={1}
                value={draft.text}
                placeholder="Title"
                maxLength={IDEA_RULES.maxLength}
                aria-label="Title"
                onChange={(e) => edit({ text: e.target.value.replace(/\n/g, " ") })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    descRef.current?.focus();
                  }
                }}
              />
              <textarea
                ref={descRef}
                className="dsc"
                value={draft.details}
                maxLength={IDEA_RULES.maxDetails}
                placeholder="What's the video? Hook, the beats, where it gets posted. Anything goes."
                aria-label="Description"
                onChange={(e) => edit({ details: e.target.value })}
              />
              <div className="sh-bot">
                <div className="seg" role="radiogroup" aria-label="Stage">
                  {IDEA_STAGES.map((s) => {
                    const S = STAGE_ICON[s];
                    return (
                      <button
                        key={s}
                        role="radio"
                        aria-checked={draft.stage === s}
                        className={`tc-${s}${draft.stage === s ? " on" : ""}`}
                        onClick={() => setNoteStage(s)}
                      >
                        <S strokeWidth={1.75} aria-hidden />
                        {IDEA_STAGE_NAMES[s]}
                      </button>
                    );
                  })}
                </div>
                <span className="grow" />
                <button
                  className={`btn icon${draft.pinned ? " on" : ""}`}
                  aria-label={draft.pinned ? "Unpin" : "Pin"}
                  aria-pressed={draft.pinned}
                  onClick={togglePin}
                >
                  <Ico I={Star} cls="i s" />
                </button>
                <button className="btn icon danger" aria-label="Delete" onClick={() => void remove()}>
                  <Ico I={Trash2} cls="i s" />
                </button>
                <button className="btn primary" onClick={() => void close()}>
                  Done
                </button>
              </div>
              <p className="sh-fine">
                {draft.id === null
                  ? "Saves when it has a title. Esc closes."
                  : "Saves as you type. Esc closes."}
              </p>
            </div>
          </div>
        )}
      </section>
    );
  },
);
