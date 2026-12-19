import { useCallback, useState } from "react";
import { Plus } from "lucide-react";
import type { FocusActivity } from "@stack/core";
import { useFitness, useFitnessSaved, type FitnessOut } from "../../api.js";
import { IconButton, LargeTitle, Pushed, Segmented } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import { HealthSwitch, keepTab, startTab, type HealthTab } from "../../components/HealthSwitch.js";
import { AddSheet, FocusSheet, FocusView } from "./health/FocusView.js";
import { NutritionView } from "./health/NutritionView.js";
import { LogSheet, type LogStart } from "./health/LogSheet.js";
import { ReportScreen } from "./health/Report.js";
import { WeighSheet } from "./health/WeighSheet.js";
import { WorkoutView, type W } from "./health/WorkoutView.js";
import "./health.css";

type View = "workout" | "focus";

/** Health on the phone: Body (workouts and focus training) or Nutrition, switched under the title. */
export function PhoneHealth(props: PageProps) {
  const { onSaved } = props;
  const [tab, setTabState] = useState<HealthTab>(startTab);
  const setTab = useCallback((t: HealthTab) => {
    setTabState(t);
    keepTab(t);
    scrollTo({ top: 0 });
  }, []);
  if (tab === "nutrition")
    return (
      <div className="mh">
        <LargeTitle title="Health" />
        <HealthSwitch tab={tab} onTab={setTab} keys={false} />
        <NutritionView onSaved={onSaved} />
      </div>
    );
  return <BodyView {...props} tab={tab} onTab={setTab} />;
}

/** Body on the phone: Workout (your character, workouts, progress) and Focus training. */
function BodyView({ onSaved, tab, onTab }: PageProps & { tab: HealthTab; onTab: (t: HealthTab) => void }) {
  const { data, error } = useFitness();
  const saved = useFitnessSaved();
  // remembered with the Mac's Workout / Focus choice
  const [view, setViewState] = useState<View>(() =>
    localStorage.getItem("stack.rail") === "focus" ? "focus" : "workout",
  );
  const setView = (v: View) => {
    setViewState(v);
    localStorage.setItem("stack.rail", v);
    scrollTo({ top: 0 });
  };
  const [chart, setChart] = useState<string | null>(null);
  const [report, setReport] = useState<{ id: number; open: boolean } | null>(null);
  const [log, setLog] = useState<{ start: LogStart; open: boolean; n: number } | null>(null);
  const [weigh, setWeigh] = useState(false);
  const [pick, setPick] = useState<{ act: FocusActivity; open: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  // stable closers, so an open sheet keeps focus in the field you're typing in
  const closeLog = useCallback(() => setLog((l) => l && { ...l, open: false }), []);
  const closeWeigh = useCallback(() => setWeigh(false), []);
  const closePick = useCallback(() => setPick((p) => p && { ...p, open: false }), []);
  const closeAdd = useCallback(() => setAdding(false), []);

  if (error)
    return (
      <div className="mh">
        <LargeTitle title="Health" />
        <p className="mh-err">Couldn't load Health. Check the Mac is awake.</p>
      </div>
    );
  if (!data)
    return (
      <>
        <LargeTitle title="Health" />
        <div aria-busy className="mh-wait" />
      </>
    );

  const done = (out: FitnessOut, msg: string, recordChanged = false) => {
    saved(out, recordChanged);
    onSaved(msg);
  };
  const openLog = (start: LogStart) => setLog((l) => ({ start, open: true, n: (l?.n ?? 0) + 1 }));
  const chartId = chart ?? data.progress.lifts.find((l) => l.sessions.length)?.exercise ?? "body";
  const shown: W | undefined = report ? data.workouts.find((w) => w.id === report.id) : undefined;
  const lastAct =
    data.focusActivities.find((a) => a.id === data.focusSessions[0]?.activity) ?? data.focusActivities[0] ?? null;

  return (
    <div className="mh">
      <LargeTitle
        title="Health"
        actions={
          view === "workout" ? (
            <IconButton I={Plus} label="Log workout" big onClick={() => openLog({ date: data.today })} />
          ) : (
            <IconButton
              I={Plus}
              label="Log training"
              big
              onClick={() => (lastAct ? setPick({ act: lastAct, open: true }) : setAdding(true))}
            />
          )
        }
      />
      <HealthSwitch tab={tab} onTab={onTab} keys={false} />
      <div className="mh-seg">
        <Segmented
          label="Health view"
          value={view}
          onChange={setView}
          options={[
            { id: "workout", name: "Workout" },
            { id: "focus", name: "Focus" },
          ]}
        />
      </div>

      {view === "workout" ? (
        <WorkoutView
          data={data}
          chart={chartId}
          onChart={setChart}
          onOpen={(w) => setReport({ id: w.id, open: true })}
          onLog={() => openLog({ date: data.today })}
          onWeigh={() => setWeigh(true)}
          onFocus={() => setView("focus")}
          onSaved={(out, msg) => done(out, msg)}
        />
      ) : (
        <FocusView
          data={data}
          onPick={(act) => setPick({ act, open: true })}
          onAdd={() => setAdding(true)}
          onDone={(out, msg) => done(out, msg)}
        />
      )}

      <Pushed open={!!report?.open && !!shown} onBack={() => setReport((r) => r && { ...r, open: false })}>
        {shown ? (
          <ReportScreen
            data={data}
            w={shown}
            onBack={() => setReport((r) => r && { ...r, open: false })}
            onEdit={() => openLog({ workout: shown, date: shown.date })}
          />
        ) : null}
      </Pushed>

      {log ? (
        <LogSheet
          key={log.n}
          open={log.open}
          start={log.start}
          data={data}
          onClose={closeLog}
          onSaved={(out, msg, rec) => {
            done(out, msg, rec);
            // a deleted workout has no report to go back to
            if (report && !out.workouts.some((w) => w.id === report.id)) setReport(null);
          }}
        />
      ) : null}
      <WeighSheet open={weigh} data={data} onClose={closeWeigh} onDone={(out, msg) => done(out, msg)} />
      <FocusSheet
        open={!!pick?.open}
        act={pick?.act ?? null}
        data={data}
        onClose={closePick}
        onDone={(out, msg) => done(out, msg)}
      />
      <AddSheet open={adding} onClose={closeAdd} onDone={(out, msg) => done(out, msg)} />
    </div>
  );
}
