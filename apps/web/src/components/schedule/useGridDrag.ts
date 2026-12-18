import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlanBlock, Span } from "@stack/core";
import { dragSpan, minuteAt, sameSpan, type Gesture } from "./grid-math.js";

/** A drag under way: which block (or a new one) and where it would land now. */
export interface Draft {
  gesture: Gesture;
  span: Span;
}

interface Options {
  /** the element whose top edge is 9 AM */
  grid: RefObject<HTMLElement | null>;
  hourPx: number;
  blocks: PlanBlock[];
  /** a block was dropped somewhere new */
  onMove: (id: number, span: Span) => void;
  /** open time was dragged across, or clicked */
  onCreate: (span: Span | null, minute: number) => void;
  /** a block was clicked or tapped */
  onPick: (id: number) => void;
}

/** pixels a mouse must travel before a press becomes a drag */
const SLOP = 4;
/** how long a finger holds before a block lifts, like Calendar on iPhone */
const HOLD_MS = 350;
/** a finger that moves this far before the hold ends is scrolling, not dragging */
const TOUCH_SLOP = 8;
/** within this many pixels of the window's edge, the page scrolls along */
const EDGE = 56;

interface Press {
  gesture: Gesture;
  x: number;
  y: number;
  touch: boolean;
  live: boolean;
  hold?: ReturnType<typeof setTimeout>;
  /** the last pointer y, for scrolling along at the edges */
  lastY: number;
}

/**
 * Pointer gestures for the schedule. Mouse: press and move to drag a block, its edges, or out a new
 * block on open time; a press that doesn't move is a click. Touch: tap to pick, hold to lift and
 * drag (so scrolling still scrolls). Escape cancels a drag. Every position goes through grid-math,
 * so a drop always fits the day.
 */
export function useGridDrag({ grid, hourPx, blocks, onMove, onCreate, onPick }: Options) {
  const [draft, setDraftState] = useState<Draft | null>(null);
  // mirrored in a ref so the drop reads the last position without a state updater
  const current = useRef<Draft | null>(null);
  const setDraft = (d: Draft | null) => {
    current.current = d;
    setDraftState(d);
  };
  const press = useRef<Press | null>(null);
  // the latest props, read from window listeners without re-binding them
  const live = useRef({ blocks, onMove, onCreate, onPick, hourPx });
  useEffect(() => {
    live.current = { blocks, onMove, onCreate, onPick, hourPx };
  });

  const minuteFor = (clientY: number) => {
    const top = grid.current?.getBoundingClientRect().top ?? 0;
    return minuteAt(clientY - top, live.current.hourPx);
  };

  const place = (p: Press, clientY: number) => {
    p.lastY = clientY;
    const span = dragSpan(live.current.blocks, p.gesture, minuteFor(clientY));
    setDraft(span ? { gesture: p.gesture, span } : null);
  };

  // follow the pointer while pressed; window listeners so a drag can leave the grid
  useEffect(() => {
    let frame = 0;
    // a touch we already acted on: its late click must not land on what just opened
    let swallow = false;
    const scrollAlong = () => {
      const p = press.current;
      if (!p?.live) return;
      const dy = p.lastY < EDGE ? -1 : p.lastY > innerHeight - EDGE ? 1 : 0;
      if (dy) {
        scrollBy(0, dy * 12);
        place(p, p.lastY);
      }
      frame = requestAnimationFrame(scrollAlong);
    };
    const end = (commit: boolean) => {
      const p = press.current;
      press.current = null;
      cancelAnimationFrame(frame);
      if (!p) return;
      clearTimeout(p.hold);
      document.documentElement.classList.remove("sched-dragging");
      const d = current.current;
      setDraft(null);
      if (commit && p.live && d) finish(p.gesture, d.span);
      if (commit && !p.live && !p.touch) tap(p);
    };
    const finish = (g: Gesture, span: Span) => {
      const { blocks: bs, onMove: move, onCreate: create } = live.current;
      if (g.kind === "create") return create(span, span.start);
      const b = bs.find((x) => x.id === g.id);
      if (b && !sameSpan(b, span)) move(g.id, span);
    };
    const tap = (p: Press) => {
      const { onPick: pick, onCreate: create, blocks: bs } = live.current;
      const g = p.gesture;
      if (g.kind === "create") create(null, g.anchor);
      else if (bs.some((b) => b.id === g.id)) pick(g.id);
    };
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (!p.live) {
        if (p.touch) {
          // moved before the hold: the finger is scrolling
          if (far > TOUCH_SLOP) end(false);
          return;
        }
        if (far < SLOP) return;
        p.live = true;
        document.documentElement.classList.add("sched-dragging");
        frame = requestAnimationFrame(scrollAlong);
      }
      place(p, e.clientY);
    };
    const up = (e: PointerEvent) => {
      const p = press.current;
      if (p?.touch) swallow = e.type === "pointerup";
      if (p?.touch && !p.live && e.type === "pointerup") {
        // a touch that never lifted is a tap
        press.current = null;
        clearTimeout(p.hold);
        tap(p);
        return;
      }
      end(e.type === "pointerup");
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && press.current) {
        e.preventDefault();
        end(false);
      }
    };
    // iOS: once a block is lifted, the finger drags it instead of scrolling the page
    const touchmove = (e: TouchEvent) => {
      if (press.current?.live) e.preventDefault();
    };
    const touchend = (e: TouchEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    addEventListener("keydown", key);
    addEventListener("touchmove", touchmove, { passive: false });
    addEventListener("touchend", touchend, { passive: false });
    return () => {
      removeEventListener("touchend", touchend);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      removeEventListener("keydown", key);
      removeEventListener("touchmove", touchmove);
      cancelAnimationFrame(frame);
    };
    // grid and hourPx are read through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Start a press. Call from onPointerDown on a block, an edge, or open time. */
  const begin = (e: React.PointerEvent, gesture: Gesture) => {
    if (e.button !== 0 || press.current) return;
    const touch = e.pointerType === "touch";
    // mouse: keep text from being selected while dragging
    if (!touch) e.preventDefault();
    e.stopPropagation();
    const p: Press = { gesture, x: e.clientX, y: e.clientY, touch, live: false, lastY: e.clientY };
    press.current = p;
    if (touch)
      p.hold = setTimeout(() => {
        if (press.current !== p) return;
        p.live = true;
        document.documentElement.classList.add("sched-dragging");
        place(p, p.y);
      }, HOLD_MS);
  };

  return {
    draft,
    /** press on a block's body */
    onBlock: (e: React.PointerEvent, b: PlanBlock) =>
      begin(e, { kind: "move", id: b.id!, grab: minuteFor(e.clientY) - b.start }),
    /** press on a block's top or bottom edge */
    onEdge: (e: React.PointerEvent, b: PlanBlock, edge: "start" | "end") =>
      begin(e, { kind: edge, id: b.id! }),
    /** press on open time */
    onOpen: (e: React.PointerEvent) => begin(e, { kind: "create", anchor: minuteFor(e.clientY) }),
  };
}
