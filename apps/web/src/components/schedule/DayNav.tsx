import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@stack/core";

/** Step a day back or forward around the Today and Tomorrow tabs. Goes back to the first day of the record. */
export function DayNav({
  date,
  today,
  start,
  onChange,
  className,
  children,
}: {
  date: string;
  today: string;
  start: string;
  onChange: (date: string) => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <button
        className="day-step"
        aria-label="Previous day"
        disabled={date <= start}
        onClick={() => onChange(addDays(date, -1))}
      >
        <ChevronLeft className="i" strokeWidth={1.75} aria-hidden />
      </button>
      {children}
      <button
        className="day-step"
        aria-label="Next day"
        disabled={date > today}
        onClick={() => onChange(addDays(date, 1))}
      >
        <ChevronRight className="i" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
