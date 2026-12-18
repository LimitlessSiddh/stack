import { useState } from "react";
import { Check, ChevronRight, Search, Shuffle, Star, X } from "lucide-react";
import {
  IDEA_TAGS,
  IDEA_TAG_NAMES,
  ideaCounts,
  matchIdea,
  pickIdea,
  sortIdeas,
  type Idea,
  type IdeaTag,
} from "@stack/core";
import { Ico } from "../../phone-ui.js";
import { monthDay } from "./boardData.js";
import type { useIdeaActions } from "./useIdeaActions.js";

/** The vault: search, filter by tag, pinned first, a random pick, then everything newest first. */
export function Vault({
  ideas,
  actions,
  onOpen,
}: {
  ideas: Idea[];
  actions: ReturnType<typeof useIdeaActions>;
  onOpen: (i: Idea) => void;
}) {
  const [filter, setFilter] = useState<IdeaTag | "all">("all");
  const [query, setQuery] = useState("");
  const [hideUsed, setHideUsed] = useState(false);
  const [spotOpen, setSpotOpen] = useState(false);
  const [spotId, setSpotId] = useState<number | null>(null);

  const counts = ideaCounts(ideas);
  const shown = sortIdeas(ideas.filter((i) => matchIdea(i, { text: query, tag: filter, hideUsed })));
  const pinned = shown.filter((i) => i.pinned && !i.used);
  const rest = shown.filter((i) => !(i.pinned && !i.used));
  const spot = ideas.find((i) => i.id === spotId && !i.used) ?? pickIdea(ideas, null, () => 0);
  const filtering = !!query.trim() || filter !== "all" || hideUsed;

  const row = (i: Idea, big = false) => (
    <li className={`mi-irow${big ? " big" : ""}${i.used ? " used" : ""}`} key={i.id}>
      <button
        className={`mi-star${i.pinned ? " on" : ""}`}
        aria-label={i.pinned ? "Unpin" : "Pin"}
        aria-pressed={i.pinned}
        onClick={() => void actions.patch(i.id, { pinned: !i.pinned })}
      >
        <Star className="m-i s" strokeWidth={1.75} fill={i.pinned ? "currentColor" : "none"} aria-hidden />
      </button>
      <button className="mi-iopen" onClick={() => onOpen(i)}>
        <span className="mi-itxt">{i.text}</span>
        <span className="mi-imeta">
          <span className="m-num">{monthDay(i.date)}</span>
          <span>{i.used ? "Used" : IDEA_TAG_NAMES[i.tag]}</span>
        </span>
      </button>
    </li>
  );

  return (
    <>
      <label className="mi-search">
        <Ico I={Search} size={17} />
        <input
          type="search"
          value={query}
          placeholder="Search ideas"
          aria-label="Search ideas"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button className="mi-clear" aria-label="Clear search" onClick={() => setQuery("")}>
            <X className="m-i s" strokeWidth={2.25} aria-hidden />
          </button>
        )}
      </label>
      <div className="m-chips mi-filters">
        <button
          className={`m-chip${filter === "all" ? " on" : ""}`}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          All<span className="mi-c m-num">{ideas.length}</span>
        </button>
        {IDEA_TAGS.map((t) => (
          <button
            key={t}
            className={`m-chip${filter === t ? " on" : ""}`}
            aria-pressed={filter === t}
            onClick={() => setFilter(t)}
          >
            {IDEA_TAG_NAMES[t]}
            <span className="mi-c m-num">{counts[t]}</span>
          </button>
        ))}
        <button
          className={`m-chip${hideUsed ? " on" : ""}`}
          aria-pressed={hideUsed}
          onClick={() => setHideUsed(!hideUsed)}
        >
          Hide used
        </button>
      </div>

      {pinned.length > 0 && (
        <section className="mi-sec">
          <h2 className="mi-k">Pinned</h2>
          <ul className="mi-list">{pinned.map((i) => row(i, true))}</ul>
        </section>
      )}

      {!filtering && (
        <section className={`mi-spot${spotOpen ? " open" : ""}`} aria-label="Out of ideas?">
          <button className="mi-spot-head" aria-expanded={spotOpen} onClick={() => setSpotOpen(!spotOpen)}>
            <span className="mi-spot-i">
              <Ico I={Shuffle} size={17} />
            </span>
            <span className="mi-spot-t">
              <b>Out of ideas?</b>
              <span>Pull a random one from the vault</span>
            </span>
            <ChevronRight className="m-i s mi-chev" strokeWidth={1.75} aria-hidden />
          </button>
          {spotOpen &&
            (spot ? (
              <div className="mi-spot-body">
                <button className="mi-spot-q" onClick={() => onOpen(spot)}>
                  {spot.text}
                </button>
                <p className="mi-spot-m">
                  {IDEA_TAG_NAMES[spot.tag]} · saved {monthDay(spot.date)}
                </p>
                <div className="mi-spot-b">
                  <button className="mi-pill" onClick={() => setSpotId(pickIdea(ideas, spot.id)?.id ?? null)}>
                    <Ico I={Shuffle} size={17} />
                    Another
                  </button>
                  <button className="mi-pill" onClick={() => void actions.patch(spot.id, { used: true })}>
                    <Ico I={Check} size={17} />
                    Mark used
                  </button>
                </div>
              </div>
            ) : (
              <p className="mi-spot-m mi-spot-body">
                {ideas.length
                  ? "Every idea is used. Go make a new one."
                  : "Save a few ideas and one shows up here."}
              </p>
            ))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="mi-sec">
          <h2 className="mi-k">Newest first</h2>
          <ul className="mi-list">{rest.map((i) => row(i))}</ul>
        </section>
      )}
      {!shown.length && (
        <p className="mi-none">{filtering ? "No ideas match that." : "No ideas yet. Tap + to save one."}</p>
      )}
    </>
  );
}
