import { useCallback, useState } from "react";
import { MessageSquareText, Plus, Timer } from "lucide-react";
import {
  PLAN_RULES,
  addDays,
  dateOf,
  firstOpenSlot,
  planFocus,
  type BlockDraft,
  type Span,
} from "@stack/core";
import { usePlan } from "../../api.js";
import { useTick } from "../../components/Plan.js";
import { usePlanMinute } from "../../components/plan-ui.js";
import { BlockForm } from "../../components/schedule/BlockForm.js";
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
export function PhoneToday({ today, onSaved }: PageProps) {
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const [timer, setTimer] = useState(false);
  // stable, so the open sheet keeps focus where it is
  const closeTimer = useCallback(() => setTimer(false), []);
  const date = day === "today" ? today : addDays(today, 1);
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

  return (
    <>
      <LargeTitle
        title="Today"
        sub={`${dayName(date)} · 9 AM to 2 AM`}
        actions={
          <>
            <IconButton I={Plus} label="New block" big onClick={newBlock} />
            <IconButton I={Timer} label="Work timer" big onClick={() => setTimer(true)} />
          </>
        }
      />
      <Segmented
        label="Day"
        value={day}
        onChange={setDay}
        options={[
          { id: "today", name: "Today" },
          { id: "tomorrow", name: "Tomorrow" },
        ]}
      />
      {error ? <p className="mt-msg">{(error as Error).message}</p> : null}
      {data && !data.plan ? (
        <p className="mt-msg">
          <MessageSquareText className="m-i" strokeWidth={1.75} aria-hidden />
          <span>
            <b>Nothing planned yet.</b> Tap a time to add a block, or text Claude your list.
          </span>
        </p>
      ) : null}
      {data ? (
        <Timeline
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
      <TimerSheet open={timer} onClose={closeTimer} today={today} onSaved={onSaved} />
    </>
  );
}
