import { useCallback, useState } from "react";
import { MessageSquareText, Plus, Timer } from "lucide-react";
import {
  PLAN_RULES,
  THREAD_RULES,
  addDays,
  dateOf,
  firstOpenSlot,
  planFocus,
  type BlockDraft,
  type Span,
} from "@stack/core";
import { usePlan, useThreads } from "../../api.js";
import { useTick } from "../../components/Plan.js";
import { usePlanMinute } from "../../components/plan-ui.js";
import { BlockForm } from "../../components/schedule/BlockForm.js";
import { DayNav } from "../../components/schedule/DayNav.js";
import { ThreadDetail, ThreadList } from "../../components/schedule/ThreadList.js";
import { threadsNote } from "../../components/schedule/thread-text.js";
import { useFresh, useSchedule } from "../../components/schedule/useSchedule.js";
import "../../components/schedule/schedule.css";
import { MONTHS, WEEKDAYS } from "../../format.js";
import { IconButton, LargeTitle, Segmented, Sheet } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import { Timeline } from "./today/Timeline.js";
import { TimerSheet } from "./today/TimerSheet.js";
import "./today.css";

/** "Wednesday, Dec 16" */
const dayName = (k: string) => {
  const d = dateOf(k);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]!.slice(0, 3)} ${d.getDate()}`;
};

/** Today's plan as a Calendar day view, with the work timer one tap away. */
export function PhoneToday({ today, start, onSaved }: PageProps) {
  // the day picked by hand; null follows today, even past midnight
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [view, setView] = useState<"plan" | "threads">("plan");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [timer, setTimer] = useState(false);
  // stable, so the open sheet keeps focus where it is
  const closeTimer = useCallback(() => setTimer(false), []);
  const tomorrow = addDays(today, 1);
  const date = pickedDay ?? today;
  const over = date < today;
  // going back in time is to see what got done, so past days open on their threads
  const setDate = (d: string) => {
    setPickedDay(d === today ? null : d);
    if (d < today !== over) setView(d < today ? "threads" : "plan");
  };
  const { data: read } = useThreads(date);
  const threads = read?.threads ?? [];
  const showThreads = view === "threads" && date <= today;
  const closeThread = useCallback(() => setThreadId(null), []);
  const { data, error } = usePlan(date);
  const { minute } = usePlanMinute(date);
  const tick = useTick(onSaved);
  const items = data?.items ?? [];
  const blocks = data?.plan?.blocks ?? [];
  const at = date === today ? minute : -Infinity;
  const focus = planFocus(items, at);
  const s = useSchedule(date, blocks, onSaved);
  const fresh = useFresh(s.last?.at);
  const { setSel } = s;
  const close = useCallback(() => setSel(null), [setSel]);

  const picked =
    s.sel?.mode === "edit" ? items.find((b) => b.id === (s.sel as { id: number }).id) : undefined;
  const newBlock = () => {
    const span = firstOpenSlot(blocks, 60, Number.isFinite(at) ? at : PLAN_RULES.dayStart);
    if (span) s.setSel({ mode: "new", span });
    else onSaved("The day is full. Make room first.");
  };
  const move = (id: number, span: Span) => {
    const b = blocks.find((x) => x.id === id);
    void s.edit(id, span, `Moved ${b?.title ?? "block"}`);
  };
  const save = async (v: BlockDraft) => {
    const sel = s.sel;
    if (!sel) return;
    s.setSel(null);
    if (sel.mode === "new") await s.add(v);
    else await s.edit(sel.id, v);
  };
  const initial: BlockDraft | null =
    s.sel?.mode === "new"
      ? { start: s.sel.span.start, end: s.sel.span.end, title: "", kind: "work", priority: null }
      : picked
        ? {
            start: picked.start,
            end: picked.end,
            title: picked.title,
            kind: picked.kind as BlockDraft["kind"],
            priority: picked.priority,
          }
        : null;
  // the sheet keeps its last contents while it slides away
  const live = initial && s.sel ? { sel: s.sel, initial, picked } : null;
  const [last, setLast] = useState(live);
  if (live && (live.sel !== last?.sel || live.picked !== last?.picked)) setLast(live);
  const form = live ?? last;
  const thread = threads.find((t) => t.id === threadId) ?? null;
  const [lastThread, setLastThread] = useState(thread);
  if (thread && thread !== lastThread) setLastThread(thread);

  return (
    <>
      <LargeTitle
        title="Today"
        sub={`${dayName(date)} · 9 AM to 2 AM`}
        actions={
          <>
            {over || showThreads ? null : <IconButton I={Plus} label="New block" big onClick={newBlock} />}
            <IconButton I={Timer} label="Work timer" big onClick={() => setTimer(true)} />
          </>
        }
      />
      <DayNav className="mt-days" date={date} today={today} start={start} onChange={setDate}>
        <Segmented
          label="Day"
          value={date === today ? "today" : date === tomorrow ? "tomorrow" : null}
          onChange={(d) => setDate(d === "today" ? today : tomorrow)}
          options={[
            { id: "today", name: "Today" },
            { id: "tomorrow", name: "Tomorrow" },
          ]}
        />
      </DayNav>
      {date <= today ? (
        <div className="mt-view">
          <Segmented
            label="Show"
            value={view}
            onChange={setView}
            options={[
              { id: "plan", name: "Planned" },
              {
                id: "threads",
                name: (
                  <>
                    Threads
                    {threads.length ? <span className="c">{threads.length}</span> : null}
                  </>
                ),
              },
            ]}
          />
        </div>
      ) : null}
      {error ? <p className="mt-msg">{(error as Error).message}</p> : null}
      {showThreads && read && !threads.length ? (
        <p className="mt-msg">{threadsNote(date, today, read.readAt, THREAD_RULES.readAt)}</p>
      ) : null}
      {!showThreads && over && data && !data.plan ? <p className="mt-msg">Nothing was planned</p> : null}
      {!showThreads && !over && data && !data.plan ? (
        <p className="mt-msg">
          <MessageSquareText className="m-i" strokeWidth={1.75} aria-hidden />
          <span>
            <b>Nothing planned yet.</b> Tap a time to add a block, or text Claude your list.
          </span>
        </p>
      ) : null}
      {showThreads ? (
        <div className="mt-threads">
          <ThreadList threads={threads} picked={threadId} onPick={setThreadId} />
        </div>
      ) : data ? (
        <Timeline
          locked={over}
          key={date}
          items={items}
          blocks={blocks}
          minute={at}
          nowBlock={focus.live ? focus.current : null}
          pickedId={picked?.id ?? null}
          pending={s.sel?.mode === "new" ? s.sel.span : null}
          onPick={(id) => s.setSel({ mode: "edit", id })}
          onCreate={(span) => s.setSel({ mode: "new", span })}
          onMove={move}
        />
      ) : (
        <div className="mt-day" aria-busy />
      )}
      <Sheet open={!!live} onClose={close} title={form?.sel.mode === "new" ? "New block" : "Edit block"}>
        {form ? (
          <BlockForm
            compact
            mode={form.sel.mode}
            id={form.picked?.id}
            initial={form.initial}
            done={form.picked?.done}
            blocks={blocks}
            onSave={(v) => void save(v)}
            onCancel={close}
            onDelete={form.picked ? () => void s.remove(form.picked!.id!) : undefined}
            onDone={form.picked ? () => tick(form.picked!) : undefined}
          />
        ) : null}
      </Sheet>
      <button
        className={`undo-pill m-undo${s.last && fresh ? " on" : ""}`}
        onClick={() => void s.undo()}
        tabIndex={s.last && fresh ? 0 : -1}
      >
        <span className="tt">{s.last?.label ?? ""}</span>
        <b>Undo</b>
      </button>
      <Sheet
        open={!!thread}
        onClose={closeThread}
        title={thread?.open ? "Open thread" : "Finished thread"}
        closeText="Close"
      >
        {lastThread ? (
          <>
            <h2 className="mt-thread-title">{lastThread.title}</h2>
            <ThreadDetail t={lastThread} />
          </>
        ) : null}
      </Sheet>
      <TimerSheet open={timer} onClose={closeTimer} today={today} onSaved={onSaved} />
    </>
  );
}
