import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import PropTypes from "prop-types";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  Flame,
  LoaderCircle,
  Minus,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import {
  compareExercise,
  formatExerciseProgress,
  formatMuscleGroup,
  summarizeSession,
  getRoutineSetReference,
} from "../utils/sessionAnalytics";
import { useTrainingData } from "../context/TrainingContext";
import { useAuth } from "../context/AuthContext";
import { useRoutines } from "../context/RoutineContext";
import { getExerciseImageUrl } from "../utils/cloudinary";
import ExerciseThumbnail from "../components/analytics/ExerciseThumbnail";
import CalorieEstimateModal from "../components/analytics/CalorieEstimateModal";
import MobilePageHeader from "../components/layout/MobilePageHeader";
import { useUserProfile } from "../context/UserContext";
import { api } from "../services/api";
import {
  classifyExerciseLoad,
  getExerciseLoadMetrics,
  getTrainingLoadMetrics,
  hasRecordedSetData,
  isCompletedSet,
} from "../utils/trainingLoad";
import { restoreRecordedSetSlots } from "../utils/trainingExerciseRows";
import {
  getEntryReps,
  getEntryWeight,
  getTrainingEntryIssue,
  getTrainingSetEntries,
  isEntryMarkedDone,
  parseTrainingNumber,
} from "../utils/trainingSetData";
import { getWeightBasisLabel } from "../utils/weightConfig";
import { formatRecordedValue } from "../utils/trainingMetrics";
import {
  estimateTrainingCalories,
  summarizeCalorieEstimates,
} from "../utils/calorieEstimate";

const formatDateLong = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString(
        "es-BO",
        { weekday: "short", day: "2-digit", month: "long", year: "numeric" },
      )
    : "--";

const duration = (seconds) => {
  const minutes = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (!minutes) return "--";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest}m` : `${minutes} min`;
};

const EMPTY_LIST = [];
const safeArray = (value) => (Array.isArray(value) ? value : EMPTY_LIST);

const countLabel = (count, singular, plural) =>
  `${Number(count) || 0} ${Number(count) === 1 ? singular : plural}`;

const exerciseCountLabel = (count) =>
  countLabel(count, "ejercicio", "ejercicios");

const normalizeSession = (training, exerciseMeta, routineBranches) => ({
  ...training,
  id: String(
    training.id ||
      training._id ||
      `${training.date}-${training.routineId || ""}`,
  ),
  routineBranch:
    training.branch ||
    routineBranches.get(String(training.routineId || "")) ||
    "general",
  exercises: Array.isArray(training.exercises)
    ? training.exercises.map((exercise) => {
        const catalog = exerciseMeta.find(
          (item) => item.id === exercise.exerciseId,
        );
        return {
          ...exercise,
          exerciseName: exercise.exerciseName || catalog?.name || "Ejercicio",
          muscleGroup: exercise.muscleGroup || catalog?.muscle || "Sin grupo",
          weightBasis: exercise.weightBasis || catalog?.weightBasis,
          barWeightKg: exercise.barWeightKg ?? catalog?.barWeightKg,
          implementCount: exercise.implementCount ?? catalog?.implementCount,
          loadType: exercise.loadType || catalog?.loadType,
          equipment: exercise.equipment || catalog?.equipment,
          sets: safeArray(exercise.sets),
        };
      })
    : undefined,
});

const SESSION_HERO_IMAGES = Object.freeze({
  "lower a": "/images/routine-lower-a.webp",
  upper: "/images/routine-upper.webp",
  "lower b": "/images/workout-hero-model.webp",
  push: "/images/routine-push.webp",
  pull: "/images/routine-pull.webp",
});

const normalizeRoutineName = (value) =>
  String(value || "")
    .trim()
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ");

const getSessionHeroImage = (session, routine) => {
  const explicitImage =
    session?.heroImage ||
    session?.routineImage ||
    routine?.heroImage ||
    routine?.media?.image?.url ||
    routine?.image?.url ||
    routine?.image;
  if (typeof explicitImage === "string" && explicitImage.trim()) {
    return explicitImage;
  }
  const routineName = normalizeRoutineName(
    session?.routineName || routine?.name || routine?.raw?.name,
  );
  return SESSION_HERO_IMAGES[routineName] || "/images/workout-hero-model.webp";
};

function recordedMovementLabel(exercise, catalog, routine) {
  const mode = exercise.movementMode;
  if (mode !== "bilateral" && mode !== "unilateral") return "";
  let selectable = exercise.supportsUnilateral;
  if (selectable == null) {
    // Older records only stored the selected mode.
    selectable = mode === "unilateral" || catalog?.supportsUnilateral ||
      safeArray(routine?.exercises).some((slot) =>
        [slot, ...safeArray(slot.alternatives)].some((item) =>
          (item.exerciseId || item.id) === exercise.exerciseId &&
          (item.supportsUnilateral || item.movementMode === "unilateral"),
        ),
      );
  }
  return selectable ? (mode === "unilateral" ? "Unilateral" : "Bilateral") : "";
}

function SavedSeries({ exercise, sets, loadType }) {
  return (
    <ol className="session-summary-series">
      {sets.map((set, index) => {
        const recorded = set && hasRecordedSetData(set);
        const complete = recorded && isCompletedSet(set, exercise);
        const entries = recorded ? getTrainingSetEntries(set) : [];
        return (
          <li key={index} className="session-summary-series__row">
            <div className="session-summary-series__heading">
              <strong>Serie {index + 1}</strong>
              <span className={complete ? "is-complete" : ""}>
                {complete ? "Completa" : recorded ? "Pendiente" : "Sin datos"}
              </span>
            </div>
            {entries.map((entry, entryIndex) => {
              const weight = parseTrainingNumber(getEntryWeight(entry));
              const reps = parseTrainingNumber(getEntryReps(entry));
              const entryComplete =
                complete ||
                (isEntryMarkedDone(entry, set) &&
                  !getTrainingEntryIssue(entry, {
                    requiresWeight: loadType !== "cardio",
                    completed: true,
                  }));
              return (
                <div
                  className="session-summary-series__values"
                  key={entryIndex}
                >
                  {entries.length > 1 && (
                    <span className="session-summary-series__entry">
                      Entrada {entryIndex + 1}
                    </span>
                  )}
                  {(weight !== null || loadType !== "cardio") && (
                    <span>
                      {weight === null
                        ? "— kg"
                        : `${formatRecordedValue(weight)} kg`}
                    </span>
                  )}
                  <span>
                    {reps === null
                      ? "— reps"
                      : `${formatRecordedValue(reps)} reps`}
                  </span>
                  {entries.length > 1 && !complete && (
                    <span className="session-summary-series__entry">
                      {entryComplete ? "Completa" : "Pendiente"}
                    </span>
                  )}
                </div>
              );
            })}
          </li>
        );
      })}
    </ol>
  );
}

SavedSeries.propTypes = {
  exercise: PropTypes.object.isRequired,
  sets: PropTypes.array.isRequired,
  loadType: PropTypes.string.isRequired,
};

function MobileSessionPicker({ currentId, onClose, onSelect, sessions }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] sm:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-session-picker-title"
    >
      <button
        type="button"
        aria-label="Cerrar selector de sesiones"
        onClick={onClose}
        className="session-summary-picker__backdrop absolute inset-0 bg-black/55"
      />
      <section className="session-summary-picker absolute inset-x-0 bottom-0 flex max-h-[78dvh] flex-col rounded-t-2xl border-t border-[color:var(--border)] bg-[color:var(--card)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-[color:var(--border)] px-5 py-4">
          <div>
            <p className="session-summary-kicker text-[10px] font-black uppercase text-[#181918] dark:text-[#e2ff00]">
              Historial
            </p>
            <h2
              id="mobile-session-picker-title"
              className="mt-0.5 text-lg font-black"
            >
              Selecciona una sesión
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[color:var(--surface-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {sessions.map((session) => {
            const id = String(session.id || session._id || "");
            const isSelected = id === String(currentId || "");
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(id)}
                className={`session-summary-picker__option flex min-h-16 w-full items-center gap-3 border-b border-[color:var(--border)] px-4 py-3 text-left ${isSelected ? "is-selected bg-[color:var(--accent)] text-[color:var(--accent-contrast)]" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[10px] font-semibold ${isSelected ? "text-current" : "text-[color:var(--text-muted)]"}`}
                  >
                    {String(session.date || "").slice(0, 10) || "Sin fecha"}
                  </span>
                  <span className="mt-0.5 block truncate text-sm font-semibold">
                    {session.routineName || "Entrenamiento"}
                  </span>
                </span>
                {isSelected ? (
                  <Check className="h-5 w-5 shrink-0 text-current" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[color:var(--text-muted)]" />
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>,
    document.body,
  );
}

MobileSessionPicker.propTypes = {
  currentId: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  sessions: PropTypes.arrayOf(PropTypes.object).isRequired,
};

export default function SessionSummaryPage({
  sessions: propSessions = EMPTY_LIST,
  dataOwnerId,
  currentSession: propCurrentSession,
  onViewExerciseAnalytics = null,
  onNavigate = null,
  onBack = null,
}) {
  const {
    trainings: ctxTrainings = EMPTY_LIST,
    trainingsLoading = false,
    trainingsFetching = false,
    exercises: exerciseMeta = EMPTY_LIST,
  } = useTrainingData();
  const { routines = EMPTY_LIST } = useRoutines();
  const { profile } = useUserProfile();
  const { user } = useAuth();
  const ownerScope = String(dataOwnerId || user?.id || user?._id || "self");
  const [isSessionPickerOpen, setIsSessionPickerOpen] = useState(false);
  const [isCaloriesOpen, setIsCaloriesOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(() =>
    String(
      propCurrentSession?.id ||
        propCurrentSession?._id ||
        (typeof localStorage === "undefined"
          ? ""
          : localStorage.getItem("last_training_id")) ||
        "",
    ),
  );

  const routineBranches = useMemo(() => {
    const map = new Map();
    routines.forEach((routine) =>
      map.set(String(routine.id || routine._id), routine.branch || "general"),
    );
    return map;
  }, [routines]);

  const sortedSessions = useMemo(() => {
    const sessions = safeArray(propSessions).length
      ? propSessions
      : ctxTrainings;
    const normalized = sessions.map((training) =>
      normalizeSession(training, exerciseMeta, routineBranches),
    );
    if (propCurrentSession) {
      const initial = normalizeSession(
        propCurrentSession,
        exerciseMeta,
        routineBranches,
      );
      if (!normalized.some((session) => session.id === initial.id))
        normalized.unshift(initial);
    }
    return normalized.sort((left, right) =>
      String(right.date).localeCompare(String(left.date)),
    );
  }, [
    ctxTrainings,
    propSessions,
    propCurrentSession,
    exerciseMeta,
    routineBranches,
  ]);
  const initialSessionId = propCurrentSession?.id || propCurrentSession?._id;
  const selection =
    sortedSessions.find(
      ({ id }) => id === String(selectedId || initialSessionId || ""),
    ) || sortedSessions[0];
  const needsDetail = Boolean(selection && !Array.isArray(selection.exercises));
  const detailQuery = useQuery({
    queryKey: ["training-detail", ownerScope, selection?.id],
    queryFn: async ({ signal }) => {
      const training = await api.getTraining(selection.id, { signal });
      if (!Array.isArray(training?.exercises)) {
        throw new Error("El detalle recibido no incluye ejercicios.");
      }
      return training;
    },
    enabled: needsDetail,
    retry: false,
    staleTime: 30_000,
  });
  const currentRaw = useMemo(() => {
    if (!needsDetail || !detailQuery.data) return selection || null;
    return normalizeSession(
      { ...selection, ...detailQuery.data },
      exerciseMeta,
      routineBranches,
    );
  }, [needsDetail, detailQuery.data, selection, exerciseMeta, routineBranches]);
  const isSessionDetailLoading = needsDetail && detailQuery.isPending;
  const hasSessionDetailError =
    needsDetail && detailQuery.isError && !detailQuery.data;
  const currentRoutine = useMemo(() => {
    const routineId = String(currentRaw?.routineId || "");
    const routineName = normalizeRoutineName(currentRaw?.routineName);
    return (
      routines.find((routine) => {
        const candidateId = String(routine?.id || routine?._id || "");
        if (routineId && candidateId) return candidateId === routineId;
        return (
          routineName && normalizeRoutineName(routine?.name) === routineName
        );
      }) || null
    );
  }, [currentRaw?.routineId, currentRaw?.routineName, routines]);
  const sessionHeroImage = useMemo(
    () => getSessionHeroImage(currentRaw, currentRoutine),
    [currentRaw, currentRoutine],
  );
  const currentSummary = useMemo(
    () => summarizeSession(currentRaw || {}),
    [currentRaw],
  );
  const historySummaries = useMemo(
    () =>
      sortedSessions
        .filter((session) => Array.isArray(session.exercises))
        .map((session) => summarizeSession(session))
        .filter((item) => item.date),
    [sortedSessions],
  );

  useEffect(() => {
    if (!currentRaw?.id || typeof localStorage === "undefined") return;
    localStorage.setItem("last_training_id", String(currentRaw.id));
  }, [currentRaw?.id]);

  const selectSession = (id) => {
    setSelectedId(String(id || ""));
    setIsSessionPickerOpen(false);
    setIsCaloriesOpen(false);
  };

  const calorieEstimate = useMemo(
    () =>
      estimateTrainingCalories(currentRaw || {}, {
        weightKg: profile?.weight,
      }),
    [currentRaw, profile?.weight],
  );
  const calorieEstimateWithSession = useMemo(
    () => ({
      ...calorieEstimate,
      id: String(currentRaw?.id || currentRaw?._id || "current-session"),
      date: currentRaw?.date,
      routineName: currentRaw?.routineName || "Entrenamiento",
    }),
    [calorieEstimate, currentRaw],
  );
  const calorieSummary = useMemo(
    () => summarizeCalorieEstimates([calorieEstimate]),
    [calorieEstimate],
  );

  const sessionReference = useMemo(
    () => getRoutineSetReference(currentSummary, historySummaries),
    [currentSummary, historySummaries],
  );

  const muscleRows = useMemo(() => {
    const entries = Object.entries(currentSummary.groups || {}).map(
      ([muscleKey, today]) => ({
        muscleKey,
        today,
        label: formatMuscleGroup(muscleKey || "Otros"),
      }),
    );
    const totalSets = Math.max(
      1,
      entries.reduce((sum, entry) => sum + (entry.today?.setsCount || 0), 0),
    );
    return entries
      .map((entry) => ({
        ...entry,
        share: ((entry.today?.setsCount || 0) / totalSets) * 100,
      }))
      .sort(
        (left, right) =>
          (right.today?.setsCount || 0) - (left.today?.setsCount || 0),
      );
  }, [currentSummary.groups]);

  const exerciseRows = useMemo(
    () =>
      safeArray(currentRaw?.exercises).map((exercise, index) => ({
        exercise,
        order: Number(exercise.actualOrder || exercise.order) || index + 1,
        sets: restoreRecordedSetSlots(
          exercise.sets,
          exercise.plannedSetCount || 0,
        ),
        metrics: getExerciseLoadMetrics(exercise),
        comparison: compareExercise(
          currentSummary,
          historySummaries,
          exercise.exerciseId,
          index,
        ),
      })),
    [currentRaw?.exercises, currentSummary, historySummaries],
  );

  const sessionCounts = useMemo(() => {
    if (!currentRaw) return {};
    const counts = Array.isArray(currentRaw.exercises)
      ? getTrainingLoadMetrics(currentRaw)
      : currentRaw.volumeBreakdown || {};
    const recorded = counts.recordedSets;
    const completed = counts.completedSets;
    const planned = Math.max(
      Number(currentRaw.plannedSetCount) || 0,
      recorded || 0,
      exerciseRows.reduce((total, row) => total + row.sets.length, 0),
    );
    const isPartial = completed != null && completed < planned;
    const isComplete = currentRaw.plannedSetCount > 0 && completed === planned;
    return {
      completed,
      planned,
      unrecorded: Math.max(0, planned - (recorded || 0)),
      isPartial,
      label: isPartial
        ? "Sesión parcial guardada"
        : isComplete
          ? "Entrenamiento completado"
          : "Sesión guardada",
    };
  }, [currentRaw, exerciseRows]);
  const unlistedSetCount = Math.max(
    0,
    (sessionCounts.unrecorded || 0) -
      exerciseRows.reduce(
        (total, row) =>
          total +
          row.sets.filter((set) => !set || !hasRecordedSetData(set)).length,
        0,
      ),
  );

  const handleViewExercise = (exercise) => {
    const target = {
      id: exercise.exerciseId,
      name: exercise.exerciseName,
      muscle: exercise.muscleGroup,
      loadType: classifyExerciseLoad(exercise),
      movementMode: exercise.movementMode || "bilateral",
    };
    if (typeof localStorage !== "undefined") localStorage.setItem("last_exercise_id", target.id);
    if (onViewExerciseAnalytics) onViewExerciseAnalytics(target.id, target);
    else onNavigate?.("ejercicio_analitica", { analyticsExercise: target });
  };

  const sessionInsight = !currentRaw
    ? "Selecciona una sesión registrada para ver su análisis."
    : sessionReference.count < 2
      ? "Todavía no hay suficientes sesiones equivalentes para una comparación estable."
      : sessionReference.setsDelta >= 20
        ? `Completaste ${Math.round(sessionReference.setsDelta)}% más series que en tus sesiones recientes.`
        : sessionReference.setsDelta <= -20
          ? `Completaste ${Math.abs(Math.round(sessionReference.setsDelta))}% menos series que en tus sesiones recientes.`
          : "La cantidad de series se mantuvo cerca de tu promedio reciente.";

  return (
    <main className="session-summary-page analytics-shell mx-auto w-full max-w-md space-y-5 pb-8 text-[color:var(--text)] md:max-w-5xl md:space-y-4 md:pb-24 xl:max-w-6xl 2xl:max-w-[1280px]">
      <MobilePageHeader
        title="Resumen diario"
        variant="detail"
        onBack={() =>
          onBack ? onBack("dashboard") : onNavigate?.("dashboard")
        }
        className="session-summary-page__mobile-header"
      />

      <header className="session-summary-page__desktop-header hidden items-end justify-between gap-3 border-b border-[color:var(--border)] pb-4 md:flex">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase text-[#181918] dark:text-[#e2ff00]">
            Lectura posterior
          </p>
          <h1 className="mt-1 text-[30px] font-black uppercase leading-none md:text-[36px]">
            Resumen diario
          </h1>
          <p className="mt-2 text-[13px] font-semibold text-[color:var(--text-muted)]">
            Revisa tus series y compáralas con tu historial.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onBack ? onBack("dashboard") : onNavigate?.("dashboard")
          }
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] px-3 text-xs font-black uppercase text-[color:var(--text)] transition-colors hover:border-[#181918]/50 dark:hover:border-[#e2ff00]/50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Volver</span>
        </button>
      </header>

      {sortedSessions.length ? (
        <section
          className="session-summary-hero"
          aria-label="Resumen de la sesión"
        >
          <img
            key={sessionHeroImage}
            src={sessionHeroImage}
            alt=""
            className="session-summary-hero__image"
          />
          <div className="session-summary-hero__shade" aria-hidden="true" />
          <div className="session-summary-hero__content">
            <div className="session-summary-hero__topbar">
              <span className="session-summary-hero__status">
                {sessionCounts.isPartial ? (
                  <Flag aria-hidden="true" />
                ) : (
                  <Check aria-hidden="true" />
                )}
                {sessionCounts.label}
              </span>
              <button
                type="button"
                onClick={() => setIsSessionPickerOpen(true)}
                aria-haspopup="dialog"
                aria-label="Cambiar sesión"
                className="session-summary-hero__change sm:hidden"
              >
                <CalendarDays aria-hidden="true" />
              </button>
              <label className="session-summary-hero__select hidden sm:block">
                <span className="sr-only">Cambiar sesión</span>
                <select
                  value={currentRaw?.id || ""}
                  onChange={(event) => selectSession(event.target.value)}
                  className="theme-accent-focus"
                >
                  {sortedSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {String(session.date).slice(0, 10)} ·{" "}
                      {session.routineName || "Entrenamiento"}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="session-summary-hero__title">
              <p>Resumen diario · {formatDateLong(currentRaw?.date)}</p>
              <h1>{currentRaw?.routineName || "Entrenamiento"}</h1>
            </div>

            <div className="session-summary-hero__metrics">
              <div>
                <span>Tiempo</span>
                <strong>{duration(currentRaw?.durationSeconds)}</strong>
              </div>
              <div>
                <span>Ejercicios</span>
                <strong>
                  {Array.isArray(currentRaw?.exercises)
                    ? exerciseRows.length
                    : "—"}
                </strong>
              </div>
              <div>
                <span className="session-summary-hero__sets-label">
                  Series completas
                </span>
                <strong>
                  {sessionCounts.completed == null
                    ? "—"
                    : `${sessionCounts.completed} de ${sessionCounts.planned}`}
                </strong>
              </div>
              <button
                type="button"
                disabled={!calorieEstimate.available}
                onClick={() => setIsCaloriesOpen(true)}
                aria-label="Ver estimación de calorías"
              >
                <span>
                  <Flame aria-hidden="true" /> Calorías
                </span>
                <strong>
                  {calorieEstimate.available
                    ? `${calorieEstimate.calories} kcal`
                    : "--"}
                </strong>
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {isSessionPickerOpen ? (
        <MobileSessionPicker
          currentId={String(currentRaw?.id || "")}
          sessions={sortedSessions}
          onClose={() => setIsSessionPickerOpen(false)}
          onSelect={selectSession}
        />
      ) : null}

      {!sortedSessions.length ? (
        <section
          className="session-summary-empty grid min-h-[360px] place-items-center rounded-2xl bg-[color:var(--card)] px-6 py-12 text-center"
          role="status"
        >
          <div className="max-w-xs">
            {trainingsLoading || trainingsFetching ? (
              <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-[color:var(--text-muted)]" />
            ) : (
              <CalendarDays className="mx-auto h-8 w-8 text-[color:var(--text-muted)]" />
            )}
            <h2 className="mt-5 text-xl font-semibold">
              {trainingsLoading || trainingsFetching
                ? "Preparando tu resumen"
                : "Aún no hay entrenamientos"}
            </h2>
            <p className="mt-2 text-sm font-normal leading-6 text-[color:var(--text-muted)]">
              {trainingsLoading || trainingsFetching
                ? "Estamos cargando los datos de tu última sesión."
                : "Cuando termines una sesión, aquí verás sus ejercicios, series, repeticiones y duración."}
            </p>
            {!trainingsLoading && !trainingsFetching ? (
              <button
                type="button"
                onClick={() => onNavigate?.("registrar")}
                className="mt-6 h-12 rounded-xl bg-[color:var(--accent)] px-6 text-sm font-semibold text-[color:var(--accent-contrast)]"
              >
                Empezar entrenamiento
              </button>
            ) : null}
          </div>
        </section>
      ) : isSessionDetailLoading ? (
        <section
          className="session-summary-loading flex min-h-[300px] flex-col items-center justify-center rounded-2xl bg-[color:var(--card)] px-6 text-center"
          role="status"
        >
          <LoaderCircle className="h-8 w-8 animate-spin text-[color:var(--text-muted)]" />
          <h2 className="mt-5 text-lg font-semibold">Cargando el detalle</h2>
          <p className="mt-2 text-sm font-normal text-[color:var(--text-muted)]">
            Estamos preparando las series y comparaciones de esta sesión.
          </p>
        </section>
      ) : hasSessionDetailError ? (
        <section className="session-summary-loading flex min-h-[220px] flex-col items-center justify-center rounded-2xl bg-[color:var(--card)] px-6 text-center">
          <h2 className="text-lg font-semibold" role="alert">
            No pudimos cargar el detalle de la sesión
          </h2>
          <button
            type="button"
            disabled={detailQuery.isFetching}
            className="mt-4 h-11 rounded-control border border-[color:var(--border-strong)] px-4 text-sm font-semibold"
            onClick={() => detailQuery.refetch()}
          >
            {detailQuery.isFetching ? "Cargando…" : "Reintentar"}
          </button>
        </section>
      ) : (
        <>
          <CalorieEstimateModal
            open={isCaloriesOpen}
            onClose={() => setIsCaloriesOpen(false)}
            summary={calorieSummary}
            estimates={
              calorieEstimate.available ? [calorieEstimateWithSession] : []
            }
            periodLabel={sessionCounts.label}
          />

          <div className="session-summary-details">
            <section className="session-summary-insight rounded-xl bg-[color:var(--accent)] px-5 py-4 text-[color:var(--accent-contrast)]">
              <p className="text-[10px] font-black uppercase text-current">
                Lectura de la sesión
              </p>
              <p className="mt-1 text-[13px] font-semibold text-current/80">
                {sessionInsight}
              </p>
            </section>

            <section className="session-summary-section session-summary-muscle-section">
              <div className="session-summary-muscle-card overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--card)]">
                {muscleRows.length ? (
                  <>
                    <div className="session-summary-muscle-lead flex items-end justify-between gap-5 p-5">
                      <div className="min-w-0">
                        <p className="session-summary-kicker text-[10px] font-black uppercase text-[color:var(--text-muted)]">
                          Enfoque muscular
                        </p>
                        <h2 className="mt-1 truncate text-2xl font-semibold">
                          {muscleRows[0].label}
                        </h2>
                        <p className="mt-1 text-sm font-normal text-[color:var(--text-muted)]">
                          {countLabel(
                            muscleRows[0].today?.setsCount,
                            "serie completa",
                            "series completas",
                          )}
                        </p>
                      </div>
                      <strong
                        className="session-summary-muscle-lead__share shrink-0 tabular-nums"
                        aria-label={`${Math.round(muscleRows[0].share)} por ciento de las series completadas`}
                      >
                        {Math.round(muscleRows[0].share)}%
                      </strong>
                    </div>

                    <div
                      className="session-summary-muscle-distribution"
                      role="img"
                      aria-label="Distribución de series por grupo muscular"
                    >
                      {muscleRows.slice(0, 4).map((muscle) => (
                        <span
                          key={muscle.muscleKey}
                          style={{ width: `${muscle.share}%` }}
                        />
                      ))}
                    </div>

                    <div className="session-summary-muscle-legend">
                      {muscleRows.slice(0, 4).map((muscle, index) => (
                        <div key={muscle.muscleKey}>
                          <span aria-hidden="true" data-muscle-index={index} />
                          <p>{muscle.label}</p>
                          <strong>{Math.round(muscle.share)}%</strong>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="px-5 py-7 text-center text-sm font-normal leading-6 text-[color:var(--text-muted)]">
                    Esta sesión no tiene suficientes series para calcular el
                    enfoque muscular.
                  </p>
                )}
              </div>
            </section>

            <section className="session-summary-section session-summary-exercises-section">
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <p className="session-summary-kicker text-[10px] font-black uppercase text-[#181918] dark:text-[#e2ff00]">
                    Detalle
                  </p>
                  <h2 className="mt-1 text-xl font-black uppercase">
                    Series de la sesión
                  </h2>
                </div>
                <span className="text-[11px] font-bold text-[color:var(--text-muted)]">
                  {exerciseCountLabel(exerciseRows.length)}
                </span>
              </div>
              <div className="session-summary-list session-summary-exercise-list divide-y divide-[color:var(--border)] border border-[color:var(--border)] bg-[color:var(--card)]">
                {exerciseRows.length ? (
                  exerciseRows.map(
                    ({ exercise, order, metrics, sets, comparison }, index) => {
                      const progress = formatExerciseProgress(comparison);
                      const ProgressIcon =
                        progress.direction === "up"
                          ? TrendingUp
                          : progress.direction === "down"
                            ? TrendingDown
                            : Minus;
                      const meta = exerciseMeta.find(
                        (item) => item.id === exercise.exerciseId,
                      );
                      const movementLabel = recordedMovementLabel(exercise, meta, currentRoutine);
                      const image = meta
                        ? getExerciseImageUrl(meta, { width: 240, height: 240 })
                        : "";
                      return (
                        <details
                          key={`${currentRaw.id}-${index}`}
                          open={exerciseRows.length === 1 || undefined}
                          className="session-summary-exercise"
                        >
                          <summary className="session-summary-exercise-toggle group grid w-full cursor-pointer grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 text-left sm:grid-cols-[92px_minmax(0,1fr)_auto]">
                            <span className="relative h-20 w-[76px] border border-[color:var(--border)] sm:h-24 sm:w-[92px]">
                              <ExerciseThumbnail
                                src={image}
                                className="h-full w-full"
                              />
                              <span className="session-summary-exercise-order absolute left-0 top-0 grid h-5 min-w-5 place-items-center bg-[#1a1a1a] px-1 text-[9px] font-black text-white dark:bg-[#e2ff00] dark:text-black">
                                {order}
                              </span>
                            </span>
                            <span className="min-w-0">
                              <strong className="block truncate text-sm font-black uppercase">
                                {exercise.exerciseName}
                              </strong>
                              <span className="mt-0.5 block truncate text-[10px] font-semibold text-[color:var(--text-muted)]">
                                {formatMuscleGroup(exercise.muscleGroup || "Sin grupo")}
                                {" · "}
                                {countLabel(metrics.completedSets, "serie", "series")}
                                {" · "}
                                {countLabel(comparison?.today?.repsTotal, "repetición", "repeticiones")}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 justify-self-end">
                              <span
                                className={`min-w-[3.75rem] text-right ${
                                  progress.direction === "up"
                                    ? "text-emerald-600 dark:text-emerald-300"
                                    : progress.direction === "down"
                                      ? "text-red-600 dark:text-red-300"
                                      : "text-[color:var(--text-muted)]"
                                }`}
                                aria-label={`${progress.detail}: ${progress.label}`}
                              >
                                <span className="flex items-center justify-end gap-1 text-sm font-black tabular-nums">
                                  <ProgressIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  {progress.label}
                                </span>
                                <span className="mt-0.5 block text-[9px] font-semibold">
                                  {progress.detail}
                                </span>
                              </span>
                              <ChevronDown
                                size={18}
                                className="session-summary-exercise-toggle__arrow"
                                aria-hidden="true"
                              />
                            </span>
                          </summary>
                          <div className="session-summary-exercise__detail">
                            {movementLabel && (
                              <p className="session-summary-series__basis">{movementLabel}</p>
                            )}
                            {exercise.weightBasis &&
                              exercise.weightBasis !== "legacy" && (
                                <p className="session-summary-series__basis">
                                  {getWeightBasisLabel(exercise)}
                                </p>
                              )}
                            <SavedSeries
                              exercise={exercise}
                              sets={sets}
                              loadType={metrics.loadType}
                            />
                            {exercise.exerciseId && (
                              <button
                                className="session-summary-exercise__analytics"
                                type="button"
                                onClick={() =>
                                  handleViewExercise(exercise)
                                }
                              >
                                <span className="ml-auto inline-flex items-center gap-1">
                                  Ver analítica{" "}
                                  <ChevronRight size={16} aria-hidden="true" />
                                </span>
                              </button>
                            )}
                          </div>
                        </details>
                      );
                    },
                  )
                ) : (
                  <div className="px-4 py-10 text-center">
                    <CalendarDays className="mx-auto h-7 w-7 text-[color:var(--text-muted)]" />
                    <p className="mt-3 text-sm font-semibold text-[color:var(--text-muted)]">
                      Esta sesión no contiene series registradas.
                    </p>
                  </div>
                )}
              </div>
              {unlistedSetCount > 0 && (
                <p className="mt-2 px-1 text-xs text-[color:var(--text-muted)]">
                  {countLabel(
                    unlistedSetCount,
                    "serie adicional sin datos",
                    "series adicionales sin datos",
                  )}
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}

SessionSummaryPage.propTypes = {
  sessions: PropTypes.arrayOf(PropTypes.object),
  dataOwnerId: PropTypes.string,
  currentSession: PropTypes.object,
  onViewExerciseAnalytics: PropTypes.func,
  onNavigate: PropTypes.func,
  onBack: PropTypes.func,
};
