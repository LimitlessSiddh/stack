import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Check, Lightbulb, Search, Shuffle, Star, X, type LucideIcon } from "lucide-react";
import {
  IDEA_RULES,
  IDEA_TAGS,
  IDEA_TAG_NAMES,
  addDays,
  dateOf,
  ideaCounts,
  ideaProblem,
  matchIdea,
  pickIdea,
  sortIdeas,
  type Idea,
  type IdeaTag,
} from "@stack/core";
import { ApiError, dropIdea, patchIdea, postIdea, useIdeas, useRefreshIdeas } from "../api.js";
import { MONTHS } from "../format.js";

export const Ico = ({ I, cls = "i" }: { I: LucideIcon; cls?: string }) => (
  <I className={cls} strokeWidth={1.75} aria-hidden />
);

/** "Today", "Dec 2" */
export const ideaDate = (k: string, today: string) => {
  if (k === today) return "Today";
  if (k === addDays(today, -1)) return "Yesterday";
  const d = dateOf(k);
  return `${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** Save an idea; returns an error message or null. */
export async function saveIdea(date: string, text: string, tag: IdeaTag): Promise<string | null> {
  const problem = ideaProblem(text);
  if (problem) return problem;
  try {
    await postIdea(date, text, tag);
    return null;
  } catch (e) {
    return e instanceof ApiError ? e.message : "Couldn't save. Is the app running?";
  }
}

export interface IdeasHandle {
  focusCapture: () => void;
  focusSearch: () => void;
}

export const IdeasPage = forwardRef<IdeasHandle, { today: string; onSaved: (msg: string) => void }>(
  function IdeasPage({ today, onSaved }, ref) {
    const { data: ideas, error } = useIdeas();
    const refresh = useRefreshIdeas();
    const [text, setText] = useState("");
    const [capTag, setCapTag] = useState<IdeaTag>("content");
    const [filter, setFilter] = useState<IdeaTag | "all">("all");
    const [query, setQuery] = useState("");
    const [hideUsed, setHideUsed] = useState(false);
    const [spotId, setSpotId] = useState<number | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const capRef = useRef<HTMLInputElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => ({
      focusCapture: () => capRef.current?.focus(),
      focusSearch: () => searchRef.current?.focus(),
    }));

    if (error) return <p className="err">{(error as Error).message}</p>;
    if (!ideas) return <div className="skeleton" style={{ height: 320, marginTop: 28 }} aria-busy />;

    const act = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        setErr(null);
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : "Couldn't save. Is the app running?");
      }
      refresh();
    };
    const submit = async () => {
      if (busy || !text.trim()) return;
      setBusy(true);
      const problem = await saveIdea(today, text, capTag);
      setBusy(false);
      setErr(problem);
      if (problem) return;
      setText("");
      onSaved("Saved to today");
      refresh();
    };

    const open = ideas.filter((i) => !i.used).length;
    const counts = ideaCounts(ideas);
    const shown = sortIdeas(ideas.filter((i) => matchIdea(i, { text: query, tag: filter, hideUsed })));
    const pinned = shown.filter((i) => i.pinned && !i.used);
    const rest = shown.filter((i) => !(i.pinned && !i.used));
    const spot = ideas.find((i) => i.id === spotId && !i.used) ?? pickIdea(ideas, null, () => 0);
    const filtering = !!query.trim() || filter !== "all" || hideUsed;

    const row = (i: Idea) => (
      <div className={`idea${i.used ? " used" : ""}`} key={i.id}>
        <button
          className={`star${i.pinned ? " on" : ""}`}
          aria-label={i.pinned ? "Unpin" : "Pin"}
          aria-pressed={i.pinned}
          onClick={() => act(() => patchIdea(i.id, { pinned: !i.pinned }))}
        >
          <Ico I={Star} cls="i s" />
        </button>
        <span className="txt">{i.text}</span>
        <span className="tagl" data-tag={i.tag}>
          {IDEA_TAG_NAMES[i.tag]}
        </span>
        <span className="when">{ideaDate(i.date, today)}</span>
        <span className="iacts">
          <button
            className="iact use"
            aria-label={i.used ? "Mark not used" : "Mark used"}
            onClick={() => act(() => patchIdea(i.id, { used: !i.used }))}
          >
            <Ico I={Check} cls="i s" />
          </button>
          <button className="iact del" aria-label="Delete" onClick={() => act(() => dropIdea(i.id))}>
            <Ico I={X} cls="i s" />
          </button>
        </span>
      </div>
    );

    return (
      <section className="ideas">
        <div>
          <div className="ihead">
            <h2>Ideas</h2>
            <span className="sub">
              {ideas.length} saved · {open} still open
            </span>
          </div>
          <div className="cap">
            <div className="r1">
              <div className="pi">
                <Ico I={Lightbulb} />
              </div>
              <input
                ref={capRef}
                className="q"
                value={text}
                maxLength={IDEA_RULES.maxLength}
                placeholder="What's the idea?"
                aria-label="New idea"
                autoComplete="off"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submit();
                  if (e.key === "Escape") e.currentTarget.blur();
                }}
              />
            </div>
            <div className="r2">
              {IDEA_TAGS.map((t) => (
                <button
                  key={t}
                  className={`chip${capTag === t ? " on" : ""}`}
                  data-tag={t}
                  aria-pressed={capTag === t}
                  onClick={() => {
                    setCapTag(t);
                    capRef.current?.focus();
                  }}
                >
                  {IDEA_TAG_NAMES[t]}
                </button>
              ))}
              <span className="hint">{busy ? "Saving…" : "Enter saves it to today"}</span>
            </div>
          </div>
          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}
          <div className="ibar">
            <label className="search">
              <Ico I={Search} cls="i s" />
              <input
                ref={searchRef}
                value={query}
                placeholder="Search ideas"
                aria-label="Search ideas"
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
                className={`chip${filter === "all" ? " on" : ""}`}
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
              >
                All<span className="c">{ideas.length}</span>
              </button>
              {IDEA_TAGS.map((t) => (
                <button
                  key={t}
                  className={`chip${filter === t ? " on" : ""}`}
                  data-tag={t}
                  aria-pressed={filter === t}
                  onClick={() => setFilter(t)}
                >
                  {IDEA_TAG_NAMES[t]}
                  <span className="c">{counts[t]}</span>
                </button>
              ))}
              <button
                className={`chip hide${hideUsed ? " on" : ""}`}
                aria-pressed={hideUsed}
                onClick={() => setHideUsed(!hideUsed)}
              >
                {hideUsed ? "Used hidden" : "Hide used"}
              </button>
            </div>
          </div>
          <div className="ilist">
            {pinned.length > 0 && (
              <>
                <div className="idate">Pinned</div>
                {pinned.map(row)}
              </>
            )}
            {rest.length > 0 && (
              <>
                <div className="idate">{pinned.length ? "Everything else" : "All ideas"} · newest first</div>
                {rest.map(row)}
              </>
            )}
            {!shown.length && (
              <p className="none">
                {filtering
                  ? "No ideas match that. Clear the filter to see them all."
                  : "No ideas yet. Type one above and press Enter."}
              </p>
            )}
          </div>
        </div>
        <aside className="rail">
          <div className="spot">
            <div className="k">
              <Ico I={Shuffle} cls="i s" />
              Out of ideas?
            </div>
            {spot ? (
              <>
                <p className="q">{spot.text}</p>
                <div className="m">
                  <span className="tagt" data-tag={spot.tag}>
                    {IDEA_TAG_NAMES[spot.tag]}
                  </span>{" "}
                  · saved {ideaDate(spot.date, today)}
                </div>
                <div className="b">
                  <button onClick={() => setSpotId(pickIdea(ideas, spot.id)?.id ?? null)}>
                    <Ico I={Shuffle} cls="i s" />
                    Another
                  </button>
                  <button onClick={() => act(() => patchIdea(spot.id, { used: true }))}>
                    <Ico I={Check} cls="i s" />
                    Mark used
                  </button>
                </div>
              </>
            ) : (
              <p className="q">
                {ideas.length
                  ? "Every idea is used. Go make a new one."
                  : "Save a few ideas and one shows up here when you're stuck."}
              </p>
            )}
          </div>
          <div className="card">
            <h3>Where your ideas come from</h3>
            {IDEA_TAGS.map((t) => (
              <div className="trow" key={t} data-tag={t}>
                <span>{IDEA_TAG_NAMES[t]}</span>
                <div className="meter">
                  <i style={{ width: `${Math.round((counts[t] / Math.max(1, ideas.length)) * 100)}%` }} />
                </div>
                <b>{counts[t]}</b>
              </div>
            ))}
          </div>
        </aside>
      </section>
    );
  },
);

/** The Ideas block in a day panel: that day's ideas plus a box to add one. */
export function DayIdeas({
  date,
  ideas,
  onSaved,
}: {
  date: string;
  ideas: Idea[];
  onSaved: (msg: string) => void;
}) {
  const refresh = useRefreshIdeas();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = sortIdeas(ideas);
  const submit = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const problem = await saveIdea(date, text, "random");
    setBusy(false);
    setErr(problem);
    if (problem) return;
    setText("");
    onSaved("Saved to this day");
    refresh();
  };
  return (
    <div className="blk">
      <h3 className="sec">
        <span>Ideas</span>
        <span>{mine.length ? `${mine.length} saved` : "Nothing yet"}</span>
      </h3>
      {mine.length > 0 && (
        <div className="dideas">
          {mine.map((i) => (
            <div className={`drow${i.used ? " used" : ""}`} key={i.id}>
              <span className={`b${i.pinned ? " on" : ""}`}>
                <Ico I={i.pinned ? Star : Lightbulb} cls="i s" />
              </span>
              <span className="t">{i.text}</span>
              <span className="tagl" data-tag={i.tag}>
                {IDEA_TAG_NAMES[i.tag]}
              </span>
            </div>
          ))}
        </div>
      )}
      <label className="dadd">
        <Ico I={Lightbulb} cls="i s" />
        <input
          value={text}
          maxLength={IDEA_RULES.maxLength}
          placeholder="Save an idea to this day"
          aria-label="Save an idea to this day"
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
        />
      </label>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
