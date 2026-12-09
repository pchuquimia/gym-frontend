import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useProgressData } from "../hooks/useProgressData";
import AppChart from "../components/progress/AppChart";
import ProgressOverview from "../components/progress/ProgressOverview";
import ProgressFilters from "../components/progress/ProgressFilters";
import ActivityHeatmap from "../components/progress/ActivityHeatmap";
import ExerciseProgress from "../components/progress/ExerciseProgress";
import RecentWorkouts from "../components/progress/RecentWorkouts";
import {
  change,
  dateLabel,
  daysBetween,
  filterSessions,
  number,
  personalRecords,
  planning,
  prepareTrainings,
  rangeFor,
  recordsInSelection,
  shiftDay,
  timeline,
  todayKey,
  totals,
  type Filters,
  type Period,
  type Plan,
  type Routine,
  type Training,
} from "../utils/progressDashboard";
import "../styles/progress-dashboard.css";

const EMPTY_TRAININGS: Training[] = [];
const EMPTY_PLANS: Plan[] = [];
const EMPTY_ROUTINES: Routine[] = [];

interface Props {
  dataOwnerId?: string;
  coachAthlete?: { id: string; name: string } | null;
  onNavigate: (page: string) => void;
}

export default function ProgressDashboard({
  dataOwnerId = "",
  coachAthlete,
  onNavigate,
}: Props) {
  const { user } = useAuth() as { user: { id?: string; _id?: string } | null };
  const owner = dataOwnerId || String(user?.id || user?._id || "");

  return (
    <ProgressContent
      key={owner}
      owner={owner}
      athleteName={dataOwnerId ? coachAthlete?.name : undefined}
      onNavigate={onNavigate}
    />
  );
}

function ProgressContent({
  owner,
  athleteName,
  onNavigate,
}: {
  owner: string;
  athleteName?: string;
  onNavigate: (page: string) => void;
}) {
  const queries = useProgressData(owner);
  const raw = queries.trainings.data || EMPTY_TRAININGS;
  const plans = queries.plans.data || EMPTY_PLANS;
  const routines = queries.routines.data || EMPTY_ROUTINES;
  const sessions = useMemo(() => prepareTrainings(raw), [raw]);
  const today = todayKey();
  const [period, setPeriod] = useState<Period | "">("1M");
  const [customDates, setCustomDates] = useState({ from: "", to: "" });
  const [dimensions, setDimensions] = useState({
    plan: "",
    exercise: "",
    muscle: "",
    load: "",
  });

  const filters = useMemo<Filters>(
    () => ({
      ...dimensions,
      ...(period ? rangeFor(period, today, sessions[0]?.date) : customDates),
    }),
    [dimensions, period, today, sessions, customDates],
  );
  const validRange =
    filters.from <= filters.to &&
    filters.to <= today &&
    daysBetween(filters.from, filters.to) <= 36525;
  const current = useMemo(
    () => (validRange ? filterSessions(sessions, filters) : []),
    [sessions, filters, validRange],
  );
  const previousFilters = useMemo(() => {
    const days = validRange ? daysBetween(filters.from, filters.to) : 1;
    return {
      ...filters,
      from: shiftDay(filters.from || today, -days),
      to: shiftDay(filters.from || today, -1),
    };
  }, [filters, validRange, today]);
  const previous = useMemo(
    () => (validRange ? filterSessions(sessions, previousFilters) : []),
    [sessions, previousFilters, validRange],
  );
  const summary = useMemo(
    () => totals(current, filters.from || today, filters.to || today),
    [current, filters, today],
  );
  const prev = useMemo(
    () => totals(previous, previousFilters.from, previousFilters.to),
    [previous, previousFilters],
  );
  const allRecords = useMemo(() => personalRecords(sessions), [sessions]);
  const records = useMemo(
    () => recordsInSelection(allRecords, current),
    [allRecords, current],
  );
  const selectedPlan = plans.find((plan) => plan._id === filters.plan);
  const partial = Boolean(filters.exercise || filters.muscle || filters.load);
  const planned = useMemo(
    () =>
      validRange && !partial
        ? planning(selectedPlan, current, routines, filters.from, filters.to)
        : null,
    [selectedPlan, current, routines, filters, partial, validRange],
  );
  const frequency = useMemo(
    () =>
      validRange ? timeline(current, filters.from, filters.to, "week") : [],
    [current, filters, validRange],
  );
  const muscleRows = useMemo(() => {
    const map = new Map<string, number>();
    current.forEach((session) =>
      session.exercises.forEach((exercise) =>
        map.set(
          exercise.stats.muscle,
          (map.get(exercise.stats.muscle) || 0) + exercise.stats.completedSets,
        ),
      ),
    );
    return [...map].sort((left, right) => right[1] - left[1]);
  }, [current]);
  const latestStrength = (() => {
    for (
      let sessionIndex = current.length - 1;
      sessionIndex >= 0;
      sessionIndex -= 1
    ) {
      const session = current[sessionIndex];
      for (
        let exerciseIndex = session.exercises.length - 1;
        exerciseIndex >= 0;
        exerciseIndex -= 1
      ) {
        const exercise = session.exercises[exerciseIndex];
        const performance = exercise.stats.performance;
        if (performance?.metricType === "strength") {
          return {
            name: exercise.exerciseName || exercise.name || exercise.exerciseId,
            value: performance.metric,
            date: session.date,
            detail: `${number(performance.topSet.weightKg)} kg × ${performance.topSet.reps} reps`,
          };
        }
      }
    }
    return null;
  })();

  const handleFilters = (next: Filters) => {
    if (next.from !== filters.from || next.to !== filters.to) {
      setPeriod("");
      setCustomDates({ from: next.from, to: next.to });
    }
    setDimensions({
      plan: next.plan,
      exercise: next.exercise,
      muscle: next.muscle,
      load: next.load,
    });
  };
  const reset = () => {
    setPeriod("1M");
    setDimensions({ plan: "", exercise: "", muscle: "", load: "" });
  };
  const isLoading = queries.trainings.isPending;
  const canCompare = period !== "ALL" && validRange;
  const delta = canCompare ? change(summary.sets, prev.sets) : null;

  return (
    <section
      className="progress-dashboard mx-auto w-full max-w-md pb-10 md:max-w-5xl xl:max-w-6xl 2xl:max-w-[1280px]"
      aria-label="Analíticas de entrenamiento"
    >
      <header className="app-page-header">
        <h1 className="app-page-title">Analíticas</h1>
        {athleteName && <p className="text-sm text-[color:var(--text-muted)]">{athleteName}</p>}
      </header>

      <div className="progress-exercise-access">
        <button
          type="button"
          onClick={() => onNavigate("ejercicio_analitica")}
          aria-labelledby="progress-exercise-title"
          aria-describedby="progress-exercise-description"
        >
          <span className="progress-exercise-access__copy">
            <strong id="progress-exercise-title">Analítica por ejercicio</strong>
            <span id="progress-exercise-description">
              Consulta el historial de peso, repeticiones y series de cada ejercicio.
            </span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>

      <ProgressFilters
        filters={filters}
        period={period}
        plans={plans}
        sessions={sessions}
        onChange={handleFilters}
        onPeriod={setPeriod}
        onReset={reset}
      />

      {queries.plans.isError ? (
        <section className="progress-message" role="alert">
          <p>
            No pudimos cargar tus planificaciones. El historial sigue
            disponible.
          </p>
          <button onClick={() => void queries.plans.refetch()}>
            Reintentar planes
          </button>
        </section>
      ) : null}

      {!validRange ? (
        <p className="progress-message" role="alert">
          Elige un período válido que termine hoy o antes.
        </p>
      ) : (
        <p className="progress-date-context">
          {dateLabel(filters.from)} — {dateLabel(filters.to)}
          {partial ? " · Vista filtrada" : ""}
          {queries.trainings.isFetching && !isLoading ? " · Actualizando…" : ""}
        </p>
      )}

      {queries.trainings.isError ? (
        <section className="progress-message" role="alert">
          <h2>No pudimos cargar tus analíticas</h2>
          <button onClick={() => void queries.trainings.refetch()}>
            Reintentar
          </button>
        </section>
      ) : (
        <>
          <ProgressOverview
            isLoading={isLoading}
            planned={planned}
            summary={summary}
            prev={canCompare ? prev : null}
            delta={delta}
            records={records}
            latestStrength={latestStrength}
          />

          {!isLoading && !current.length ? (
            <div className="progress-message">
              <h2>No hay entrenamientos en este período</h2>
              <button onClick={reset}>Restablecer filtros</button>{" "}
              <button onClick={() => onNavigate("registrar")}>
                Registrar entrenamiento
              </button>
            </div>
          ) : null}

          {!queries.trainings.isError && current.length ? (
            <>
              {!isLoading ? <ExerciseProgress sessions={current} /> : null}

              <div className="progress-two-column progress-visual-grid">
                <section className="progress-section">
                  <p className="progress-kicker">SESIONES</p>
                  <h2>Entrenamientos por semana</h2>
                  <AppChart
                    loading={isLoading}
                    title="Sesiones por semana"
                    kind="bar"
                    description="Tu ritmo de entrenamiento semana a semana."
                    unit="sesiones"
                    labels={frequency.map((point) => dateLabel(point.date))}
                    series={[
                      {
                        name: "Sesiones",
                        values: frequency.map((point) => point.sessions),
                        token: "--success",
                      },
                    ]}
                  />
                </section>

                <section className="progress-section">
                  <p className="progress-kicker">ZONAS MUSCULARES</p>
                  <h2>Dónde entrenas más</h2>
                  <AppChart
                    loading={isLoading}
                    title="Series por zona muscular"
                    kind="bar"
                    horizontal
                    height={Math.max(240, muscleRows.length * 38)}
                    description="Series realizadas por grupo muscular."
                    unit="series"
                    labels={muscleRows.map(([muscle]) => muscle)}
                    series={[
                      {
                        name: "Series",
                        values: muscleRows.map(([, sets]) => sets),
                      },
                    ]}
                    onSelect={(index) =>
                      handleFilters({
                        ...filters,
                        muscle: muscleRows[index][0],
                      })
                    }
                  />
                  {filters.muscle ? (
                    <button
                      className="progress-reset"
                      onClick={() => handleFilters({ ...filters, muscle: "" })}
                    >
                      Ver todos los músculos
                    </button>
                  ) : null}
                </section>
              </div>

              {!isLoading && validRange ? (
                <ActivityHeatmap
                  sessions={current}
                  from={filters.from}
                  to={filters.to}
                  onSelect={(date) =>
                    handleFilters({ ...filters, from: date, to: date })
                  }
                />
              ) : null}

              {!isLoading ? <RecentWorkouts sessions={current} /> : null}
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
