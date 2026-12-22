import type { ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { shippedGroups, type WeekRecap } from "@stack/core";

/** The Sunday recap under the top section, edge to edge: good, bad, next week, a card per project, then health. */
export function JourneyRecap({ r, health }: { r: WeekRecap; health: ReactNode }) {
  const { groups, also } = shippedGroups(r);
  return (
    <div className="jr-recap">
      <div className="jr-thirds">
        <section>
          <h2 className="jr-lbl jr-h">
            <i className="jr-mark w" aria-hidden />
            What I did good
          </h2>
          <p>{r.good}</p>
        </section>
        <section>
          <h2 className="jr-lbl jr-h">
            <i className="jr-mark l" aria-hidden />
            What I did bad
          </h2>
          <p>{r.bad}</p>
        </section>
        {r.tips.length > 0 && (
          <section className="jr-next">
            <h2 className="jr-lbl jr-h">Next week</h2>
            <ul>
              {r.tips.map((t) => (
                <li key={t}>
                  <ArrowRight className="i s" strokeWidth={2.2} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {(groups.length > 0 || also.length > 0) && (
        <section aria-label="Shipped">
          <div className="jr-h jr-ship-h">
            <h2 className="jr-lbl">{r.shipped.length} shipped</h2>
            {also.length > 0 && (
              <p>
                {groups.length ? "Also worked on" : "Worked on"}: {also.join(", ")}
              </p>
            )}
          </div>
          {/* two or four cards sit in pairs, any other count in threes; the last card fills its row */}
          <div className={`jr-cards${groups.length === 2 || groups.length === 4 ? " pairs" : ""}`}>
            {groups.map((g) => (
              <article key={g.project}>
                <div className="jr-row">
                  <h3>{g.project}</h3>
                  <span className="jr-ticks" aria-hidden>
                    {g.items.map((t) => (
                      <i key={t} />
                    ))}
                  </span>
                </div>
                <ul>
                  {g.items.map((t) => (
                    <li key={t}>
                      <Check strokeWidth={2.2} aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      )}
      {health}
    </div>
  );
}
