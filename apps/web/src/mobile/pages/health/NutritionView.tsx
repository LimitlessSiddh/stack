import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Meal } from "@stack/core";
import {
  DayStepper,
  Fuel,
  MealSheet,
  MealsRail,
  Targets,
  Week,
  useNutritionPage,
} from "../../../components/Nutrition.js";

/** Nutrition on the phone: the Mac's page, stacked in one column. */
export function NutritionView({ onSaved }: { onSaved: (msg: string) => void }) {
  const n = useNutritionPage(onSaved);
  const [sheet, setSheet] = useState<{ meal?: Meal; n: number } | null>(null);
  const { data, sel } = n;
  if (n.error) return <p className="mh-err">Couldn't load Nutrition. Check the Mac is awake.</p>;
  if (!data) return <div aria-busy className="mh-wait" />;
  const { today, targets, day: d, week } = data;
  return (
    <div className="mnut" id="hpanel" role="tabpanel" aria-labelledby="htab-nutrition">
      <DayStepper sel={sel} today={today} onGo={n.go} />
      <Fuel d={d} targets={targets} today={today} busy={n.busy} onWater={(ml) => void n.water(ml)} />
      <MealsRail
        d={d}
        saved={data.saved}
        fresh={n.fresh}
        onLog={() => setSheet((s) => ({ n: (s?.n ?? 0) + 1 }))}
        onEdit={(meal) => setSheet((s) => ({ meal, n: (s?.n ?? 0) + 1 }))}
        onRepeat={(s) => void n.repeat(s)}
      />
      <Week week={week} targets={targets} today={today} sel={sel} onPick={n.go} />
      <Targets targets={targets} sel={sel} onDone={n.done} />
      {sheet ? (
        <InApp>
          <MealSheet
            key={sheet.n}
            date={sel}
            today={today}
            meal={sheet.meal}
            saved={data.saved}
            onClose={() => setSheet(null)}
            onDone={n.saved}
          />
        </InApp>
      ) : null}
    </div>
  );
}

/** The meal sheet goes to the app root, so it covers the whole screen, title and tab bar included. */
function InApp({ children }: { children: ReactNode }) {
  const root = document.querySelector(".m-app");
  const sheet = (
    <div className="mh">
      <div className="mnut">{children}</div>
    </div>
  );
  return root ? createPortal(sheet, root) : sheet;
}
