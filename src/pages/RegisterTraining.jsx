import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import "./register-training-overlays.css";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDot,
  Dumbbell,
  Flag,
  Hourglass,
  LoaderCircle,
  MapPin,
  Minimize2,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "../utils/toast";
import optionalExercisesEquipment from "../assets/optional-exercises-equipment.webp";
import { scoreExerciseSearch } from "../utils/exerciseSearch";
import {
  collapseRepeatedTrainingRows,
  getMissingRoutineSlots,
  restoreRecordedSetSlots,
} from "../utils/trainingExerciseRows";
import Card from "../components/ui/card";
import Button from "../components/ui/button";
import Badge from "../components/ui/badge";
import Modal from "../components/shared/Modal";
import ModalSurface from "../components/shared/ModalSurface";
import RoutineSelector from "../components/training/RoutineSelector";
import ExerciseCard from "../components/training/ExerciseCard";
import ExerciseOrderPanel from "../components/training/ExerciseOrderPanel";
import ActivePlanWorkoutPlanner from "../components/training/ActivePlanWorkoutPlanner";
import RestTimingControl from "../components/training/RestTimingControl";
import TrainingSessionOptions from "../components/training/TrainingSessionOptions";
import AutoRestCountdownModal from "../components/training/AutoRestCountdownModal";
import AutoRestCompleteModal from "../components/training/AutoRestCompleteModal";
import TrainingCompletePage from "../components/training/TrainingCompletePage";
import TrainingScheduleConfirmation from "../components/training/TrainingScheduleConfirmation";
import TrainingMovementConfirmation from "../components/training/TrainingMovementConfirmation";
import TrainingRemovalConfirmation from "../components/training/TrainingRemovalConfirmation";
import MobileMenuButton from "../components/layout/MobileMenuButton";
import MobilePageHeader from "../components/layout/MobilePageHeader";
import ProfileAvatar from "../components/profile/ProfileAvatar";
import ExerciseThumbnail from "../components/analytics/ExerciseThumbnail";
import ExercisePickerOption from "../components/library/ExercisePickerOption";
import OperationLoader from "../components/system/OperationLoader";
import { useRoutines } from "../context/RoutineContext";
import { useTrainingData } from "../context/TrainingContext";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../context/UserContext";
import { useDashboardBootstrap } from "../context/DashboardBootstrapContext";
import { api } from "../services/api";
import {
  fetchCachedTrainingPlans,
  getTrainingPlansQueryKey,
  replaceTrainingPlan,
} from "../queries/trainingPlanQueries";
import { getExerciseImageUrl } from "../utils/cloudinary";
import {
  canAccessActiveTraining,
  clearActiveTrainingSnapshot,
  clearCompletedLocalDraft,
  getUserId,
  readActiveTrainingSnapshot,
} from "../utils/activeTraining";
import {
  findAutoFlowDestination,
  getAutoFlowActionLabel,
  markExerciseStartedInPlace,
} from "../utils/autoWorkoutFlow";
import { getWeightBasisLabel, inferWeightConfig, normalizeWeightBasis } from "../utils/weightConfig";
import { getTrainingLoadMetrics } from "../utils/trainingLoad";
import {
  getDraftSetEntries,
  getEntryReps,
  getEntryWeight,
  hasTrainingValue,
  parseTrainingNumber,
} from "../utils/trainingSetData";
import {
  computeCompatibleRecentBySet,
  getBestCompatibleReference,
  getCompletedHistorySetEntries,
  getCompatibleExerciseHistoryKeys,
  getLatestCompatibleReference,
  getHistoryLiftValues,
  getHistoryWeightConfig,
  isBetterHistoryLift,
  isPreviousHistoryTraining,
} from "../utils/historyCompatibility";
import { loadAllTrainingHistory } from "../utils/loadTrainingHistory";
import {
  buildExerciseTrackingRows,
  collectExerciseTrackingPlanTrainings,
  collectExerciseTrackingRoutineTrainings,
  getExerciseTrackingBestEntryKeysBySet,
  getExerciseTrackingEntryKey,
  getExerciseTrackingRoutineLabel,
  getInitialExerciseTrackingScope,
} from "../utils/exerciseTracking";
import {
  getTrainingCompletionIssue,
  getTrainingDraftEntryError,
  getTrainingEntryErrorMessage,
  getDuplicateTraining,
  getTrainingSaveErrorMessage,
  hasRecordedTrainingData,
  isTrainingScheduleConfirmationRequired,
  serializeTrainingSets,
} from "../utils/trainingSubmission";
import {
  getTrainingPlanLineageIds,
  resolveRoutinePlanContext,
} from "../utils/trainingPlanContext";
import {
  requestTrainingPlanExtension,
  TRAINING_PLAN_LIST_INTENT_KEY,
} from "../utils/trainingPlanNavigation";
import { QUICK_PLAN_INTENT_KEY } from "../utils/quickPlan";
import { getQuickPlanDraftKey, listQuickPlanDrafts } from "../utils/quickPlanDraft";
import { buildSuggestedRoutines } from "../utils/suggestedRoutines";
import RoutineDetails from "../components/training/RoutineDetails";
import { getCurrentPlanWeek } from "../utils/trainingPlanDates";
import { estimateTrainingCalories } from "../utils/calorieEstimate";
import {
  getTrainingDraftSyncLabel,
  isCancelledTrainingSnapshot,
  parseTrainingSnapshot,
  selectTrainingDraftForOwner,
} from "../utils/trainingDraft";
import {
  buildFallbackTimeEvents,
  calculateTimingSummary,
  createTimeEvent,
  getEventTime,
  hasOpenRestInterval,
  normalizeAutoRestDuration,
  normalizeTimeEvents,
  removeLatestSetCompletion,
  restoreRestTimer,
  resolveSetWorkEstimate,
} from "../utils/trainingTiming";
import { prepareTrainingPhoto } from "../utils/trainingPhoto";

const getLocalISODate = (value) => {
  if (value) return value.slice(0, 10);
  const d = new Date();
  const offsetMs = d.getTimezoneOffset() * 60000;
  const local = new Date(d.getTime() - offsetMs);
  return local.toISOString().slice(0, 10);
};
const SNAPSHOT_KEY = "active_training_snapshot";
const REST_TIMING_PREFERENCE_KEY = "rest_timing_enabled";
const readRestTimingPreference = () =>
  typeof window === "undefined" || localStorage.getItem(REST_TIMING_PREFERENCE_KEY) !== "false";
const CANCELLED_REMOTE_DRAFT_KEY = "cancelled_active_training_draft";
const TRAINING_ROUTINES_RETURN_KEY = "training_routines_return";
const TRAINING_ROUTINE_EDIT_TARGET_KEY = "training_routine_edit_target";
const ROUTINE_UPDATED_DURING_TRAINING_KEY = "routine_updated_during_training";
const TRAINING_PLAN_ROUTINE_INTENT_KEY = "training_plan_routine_intent";
const BRANCH_OPTIONS = ["sopocachi", "miraflores"];
const DEFAULT_BRANCH = "sopocachi";
const formatExerciseCount = (count) => {
  const total = Number(count) || 0;
  return `${total} ${total === 1 ? "ejercicio" : "ejercicios"}`;
};
const TRAINING_COMPLETION_HERO_IMAGES = Object.freeze({
  "lower a": "/images/routine-lower-a.webp",
  upper: "/images/routine-upper.webp",
  "lower b": "/images/workout-hero-model.webp",
  push: "/images/routine-push.webp",
  pull: "/images/routine-pull.webp",
});
const getTrainingCompletionHeroImage = (routine) => {
  const routineName = String(routine?.name || routine?.raw?.name || "")
    .trim()
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ");
  return (
    TRAINING_COMPLETION_HERO_IMAGES[routineName] ||
    "/images/workout-hero-model.webp"
  );
};
const createTrainingRequestId = () => {
  const browserCrypto = typeof window !== "undefined" ? window.crypto : null;
  const id =
    browserCrypto && typeof browserCrypto.randomUUID === "function"
      ? browserCrypto.randomUUID()
      : "";
  return `training_${id || `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
};
const normalizeBranch = (value) =>
  BRANCH_OPTIONS.includes(value) ? value : DEFAULT_BRANCH;

const toValidDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const normalized = trimmed.length <= 10 ? `${trimmed}T00:00:00` : trimmed;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
};

const formatLongDate = (iso) => {
  const d = toValidDate(iso);
  if (!d) return "--";
  return d.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const formatShort = (iso) => {
  const d = toValidDate(iso);
  if (!d) return "--";
  return d.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
  });
};

const formatEntryValue = (entry = {}) => {
  const weightRaw = getEntryWeight(entry) ?? null;
  const repsRaw = getEntryReps(entry) ?? null;
  const hasWeight = weightRaw !== null && weightRaw !== "";
  const hasReps = repsRaw !== null && repsRaw !== "";
  if (!hasWeight && !hasReps) return "--";
  if (!hasWeight && hasReps) return `${repsRaw} ${Number(repsRaw) === 1 ? "repetición" : "repeticiones"}`;
  const weightLabel = hasWeight ? `${weightRaw}kg` : "--kg";
  const repsLabel = hasReps ? repsRaw : "--";
  return `${weightLabel} x ${repsLabel}`;
};

const buildPrevText = (meta, fallback) => {
  if (meta && (meta.weight != null || meta.reps != null || meta.date)) {
    const dateLabel = meta.date ? formatShort(meta.date) : "--";
    return `${formatEntryValue(meta)} | ${dateLabel}`;
  }
  return fallback || "Sin referencia";
};

const formatHistoryLift = (meta) => buildPrevText(meta, "");

const formatDuration = (sec) => {
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
};

const formatMinuteDuration = (sec) => {
  const totalSeconds = Math.max(0, Math.floor(Number(sec) || 0));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

function AnimatedTimerSegment({ value, reduceMotion }) {
  return (
    <span className="relative inline-grid h-[1em] min-w-[2ch] overflow-hidden text-center leading-none">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          className="col-start-1 row-start-1"
          initial={reduceMotion ? false : { y: "55%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { y: "-55%", opacity: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.22,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function TrainingOverlayPresence({ children }) {
  return createPortal(
    <AnimatePresence>{children}</AnimatePresence>,
    document.body,
  );
}

function AnimatedMinuteTimer({
  seconds,
  running = false,
  reduceMotion = false,
  className = "",
}) {
  const [minutesValue, secondsValue] = formatMinuteDuration(seconds).split(":");

  return (
    <span
      className={`inline-flex items-center tabular-nums ${className}`}
      role="timer"
      aria-label={`${Number(minutesValue)} minutos y ${Number(secondsValue)} segundos`}
    >
      <span aria-hidden="true" className="inline-flex items-center">
        <AnimatedTimerSegment
          value={minutesValue}
          reduceMotion={reduceMotion}
        />
        <motion.span
          className="mx-[0.08em] -translate-y-[0.04em]"
          animate={
            running && !reduceMotion
              ? { opacity: [1, 0.28, 1] }
              : { opacity: 1 }
          }
          transition={
            running && !reduceMotion
              ? { duration: 1, ease: "easeInOut", repeat: Infinity }
              : { duration: 0.15 }
          }
        >
          :
        </motion.span>
        <AnimatedTimerSegment
          value={secondsValue}
          reduceMotion={reduceMotion}
        />
      </span>
    </span>
  );
}

const branchMeta = {
  sopocachi: {
    title: "Sopocachi",
    subtitle: "Av. 20 de Octubre",
  },
  miraflores: {
    title: "Miraflores",
    subtitle: "Av. Busch",
  },
  general: {
    title: "General",
    subtitle: "Disponible en todas las sucursales",
  },
};

const getBranchTitle = (branch) =>
  branchMeta[normalizeBranch(branch)]?.title || branch || "Sucursal";

const formatRelativeSessionDate = (value) => {
  const date = toValidDate(value);
  if (!date) return "Sin registros anteriores";
  const today = toValidDate(getLocalISODate());
  const days = Math.max(
    0,
    Math.round((today.getTime() - date.getTime()) / 86400000),
  );
  if (days === 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 7) return `Hace ${days} días`;
  if (days < 14) return "Hace 1 semana";
  if (days < 30) return `Hace ${Math.floor(days / 7)} semanas`;
  return formatShort(value);
};

function SetupStep({ number, title, subtitle, active = false, done = false }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-black ${
          done
            ? "bg-[#1a1a1a] text-white dark:bg-[#e2ff00] dark:text-black"
            : active
              ? "bg-[#181918] text-white dark:bg-[#e2ff00] dark:text-black"
              : "bg-[color:var(--card)] text-[color:var(--text-muted)] dark:bg-[#252525]"
        }`}
      >
        {number}
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold leading-tight text-[color:var(--text)]">
          {title}
        </h2>
        <p className="mt-0.5 text-sm font-medium text-[color:var(--text-muted)]">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

function BranchCard({ branch, selected, compact = false, onClick }) {
  const meta = branchMeta[normalizeBranch(branch)] || {
    title: branch,
    subtitle: "Sucursal disponible",
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
        selected
          ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--accent-contrast)]"
          : "border-transparent bg-[color:var(--card)]"
      } ${compact ? "py-2.5" : "py-3.5"}`}
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg ${
          selected
            ? "border border-current bg-transparent text-current"
            : "bg-[color:var(--bg)] text-[#181918] dark:text-[#e2ff00]"
        }`}
      >
        <MapPin className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-base font-black ${
            selected ? "text-current" : "text-[color:var(--text)]"
          }`}
        >
          {meta.title}
        </span>
        {!compact ? (
          <span
            className={`mt-0.5 block truncate text-xs font-semibold ${
              selected ? "text-current/80" : "text-[color:var(--text-muted)]"
            }`}
          >
            {meta.subtitle}
          </span>
        ) : null}
      </span>
      {selected ? (
        <CircleDot className="h-5 w-5 shrink-0 text-current" />
      ) : (
        <Circle className="h-5 w-5 shrink-0 text-[color:var(--text-muted)]" />
      )}
    </button>
  );
}

function RoutineSetupCard({ routine, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`group relative w-full border-2 bg-[#fbfaff] p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#181918]/25 dark:bg-[#1b1b1b] dark:focus-visible:ring-[#e2ff00]/25 ${
        selected
          ? "border-[#181918] dark:border-[#e2ff00]"
          : "border-transparent hover:border-[#8e8e93] dark:hover:border-[#5a5a5a]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-condensed line-clamp-2 text-2xl font-bold uppercase leading-none text-[#1a1a1a] dark:text-white">
            {routine.name}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {routine.kind ? (
          <span className="font-condensed bg-[#1a1a1a] px-2 py-1 text-xs font-bold uppercase leading-none text-white">
            {routine.kind}
          </span>
        ) : null}
        {routine.optionalExerciseCount ? (
          <span className="font-condensed bg-[#1a1a1a] px-2 py-1 text-xs font-bold uppercase leading-none text-white">
            {routine.optionalExerciseCount} opcional
          </span>
        ) : null}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#e2e2e2] pt-3 dark:border-[#353535]">
        <p className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#555752] dark:text-[#d7d7d7]">
          <Timer className="h-3.5 w-3.5" />
          <span className="font-bold">
            {formatRelativeSessionDate(routine.lastDateRaw)}
          </span>
        </p>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase text-[#555752] dark:text-white">
          <Dumbbell className="h-3.5 w-3.5" />
          {formatExerciseCount(routine.exerciseCount)}
        </span>
      </div>
    </button>
  );
}

const parseDecimal = (value) => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(String(value).replace(",", "."));
  return Number.isNaN(parsed) ? null : parsed;
};

const normalizeSeriesType = (value) => {
  if (value === "triserie") return "triserie";
  if (value === "biserie") return "biserie";
  return "serie";
};

const normalizeMovementMode = (value) =>
  value === "unilateral" ? "unilateral" : "bilateral";

const getMovementHistoryKey = (key, movementMode = "bilateral") =>
  `${key}::${normalizeMovementMode(movementMode)}`;

const getPositionHistoryKey = (
  key,
  movementMode = "bilateral",
  order = null,
) =>
  order ? `${getMovementHistoryKey(key, movementMode)}::order-${order}` : null;

const getExerciseOrder = (exercise = {}, fallbackIndex = null) => {
  const rawOrder =
    exercise.startedOrder ??
    exercise.actualOrder ??
    exercise.order ??
    exercise.exerciseOrder;
  const parsed = Number(rawOrder);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return fallbackIndex != null ? fallbackIndex + 1 : null;
};

const getPlannedExerciseOrder = (exercise = {}, fallbackIndex = null) => {
  const rawOrder =
    exercise.plannedOrder ?? exercise.programmedOrder ?? exercise.routineOrder;
  const parsed = Number(rawOrder);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return fallbackIndex != null ? fallbackIndex + 1 : null;
};

const getExerciseSignatureId = (exercise = {}) =>
  exercise.exerciseId ||
  exercise.id ||
  slugify(exercise.exerciseName || exercise.name || "");

const getExerciseOrderSignature = (exercises = []) =>
  (Array.isArray(exercises) ? exercises : [])
    .map((exercise, index) => ({
      id: getExerciseSignatureId(exercise),
      order: getExerciseOrder(exercise, index),
      index,
    }))
    .filter((entry) => entry.id)
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map((entry) => entry.id)
    .join("|");

const getRoutineDefinitionSignature = (routine = {}) =>
  JSON.stringify({
    name: routine.name || "",
    branch: normalizeBranch(routine.branch),
    exerciseOrderMode:
      routine.exerciseOrderMode === "muscle_blocks" ? "muscle_blocks" : "free",
    exercises: (routine.exercises || []).map((exercise) => ({
      exerciseId: exercise.exerciseId || exercise.id || "",
      name: exercise.name || "",
      sets: Number(exercise.sets) || 1,
      movementMode: normalizeMovementMode(exercise.movementMode),
      isExtra: Boolean(exercise.isExtra),
      alternatives: (exercise.alternatives || []).map(
        (alternative) => alternative.exerciseId || alternative.id || "",
      ),
    })),
  });

const buildExerciseDisplayGroups = (items = [], orderMode = "free") => {
  if (orderMode === "muscle_blocks") {
    const groups = new Map();
    items.forEach((exercise) => {
      const muscle = exercise.muscle || "Sin grupo";
      if (!groups.has(muscle)) groups.set(muscle, []);
      groups.get(muscle).push(exercise);
    });
    return Array.from(groups.entries()).map(([muscle, exercises], index) => ({
      key: `muscle-${muscle}-${index}`,
      muscle,
      items: exercises,
    }));
  }

  return items.reduce((groups, exercise) => {
    const muscle = exercise.muscle || "Sin grupo";
    const current = groups[groups.length - 1];
    if (current?.muscle === muscle) {
      current.items.push(exercise);
      return groups;
    }
    groups.push({
      key: `sequence-${groups.length}-${muscle}`,
      muscle,
      items: [exercise],
    });
    return groups;
  }, []);
};

const getTrainingOrderSignature = (training = {}) =>
  training.orderSignature ||
  getExerciseOrderSignature(training.exercises || []);

const filterHistoryByOrderSignature = (trainings = [], signature = "") => {
  if (!signature) return [];
  return (trainings || []).filter(
    (training) => getTrainingOrderSignature(training) === signature,
  );
};

const getOrderContext = (plannedOrder, actualOrder, isExtra = false) => {
  if (isExtra) return "extra";
  if (!plannedOrder || !actualOrder) return "normal";
  if (actualOrder === 1) return plannedOrder === 1 ? "first" : "early";
  if (actualOrder === plannedOrder) return "normal";
  if (actualOrder < plannedOrder) return "early";
  return "fatigued";
};

const getMovementHistoryKeys = (exercise = {}) => {
  const mode = normalizeMovementMode(exercise.movementMode);
  return getExerciseKeys(exercise).map((key) =>
    getMovementHistoryKey(key, mode),
  );
};

const getPositionHistoryKeys = (exercise = {}, fallbackIndex = null) => {
  const mode = normalizeMovementMode(exercise.movementMode);
  const order = getExerciseOrder(exercise, fallbackIndex);
  if (!order) return [];
  return getExerciseKeys(exercise)
    .map((key) => getPositionHistoryKey(key, mode, order))
    .filter(Boolean);
};

const getMuscleGroupKey = (exercise = {}) =>
  slugify(
    exercise.muscleGroup ||
      exercise.muscle ||
      exercise.primaryMuscleGroup ||
      "sin-grupo",
  );

const getMuscleSequenceContext = (exercises = [], muscleGroupKey = "") => {
  if (!muscleGroupKey) return "";
  const signature = (exercises || [])
    .map((exercise, index) => ({
      exercise,
      index,
      order: getExerciseOrder(exercise, index),
    }))
    .filter(({ exercise }) => getMuscleGroupKey(exercise) === muscleGroupKey)
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ exercise }) => getExerciseSignatureId(exercise))
    .filter(Boolean)
    .join("|");
  return signature ? `muscle-${muscleGroupKey}::sequence-${signature}` : "";
};

const getMuscleSequenceHistoryKeys = (exercise = {}, exercises = []) => {
  const context = getMuscleSequenceContext(
    exercises,
    getMuscleGroupKey(exercise),
  );
  if (!context) return [];
  const mode = normalizeMovementMode(exercise.movementMode);
  return getExerciseKeys(exercise).map(
    (key) => `${getMovementHistoryKey(key, mode)}::${context}`,
  );
};

const getMuscleSequenceContexts = (exercises = []) =>
  new Set(
    (exercises || [])
      .map((exercise) =>
        getMuscleSequenceContext(exercises, getMuscleGroupKey(exercise)),
      )
      .filter(Boolean),
  );

const filterHistoryByMuscleSequences = (
  trainings = [],
  currentExercises = [],
) => filterHistoryByMuscleContexts(trainings, getMuscleSequenceContexts(currentExercises));

const filterHistoryByMuscleContexts = (trainings = [], currentContexts = new Set()) => {
  if (!currentContexts.size) return [];
  return (trainings || []).filter((training) => {
    const trainingContexts = getMuscleSequenceContexts(
      training.exercises || [],
    );
    return [...trainingContexts].some((context) =>
      currentContexts.has(context),
    );
  });
};

const getSeriesCount = (seriesType) => {
  if (seriesType === "triserie") return 3;
  if (seriesType === "biserie") return 2;
  return 1;
};

const inferSeriesTypeFromSets = (sets = []) => {
  let maxEntries = 0;
  let foundType = null;
  (Array.isArray(sets) ? sets : []).forEach((set) => {
    if (set?.seriesType) foundType = normalizeSeriesType(set.seriesType);
    const entriesCount = Array.isArray(set?.entries) ? set.entries.length : 0;
    if (entriesCount > maxEntries) maxEntries = entriesCount;
  });
  if (maxEntries >= 3) return "triserie";
  if (maxEntries === 2) return "biserie";
  return foundType || null;
};

const getRecordedSeriesType = (set, fallback) => {
  const count = Math.max(set?.entries?.length || 0, getSeriesCount(set?.seriesType || fallback));
  if (count >= 3) return "triserie";
  return count === 2 ? "biserie" : "serie";
};

const normalizeEntries = ({
  entries = [],
  seriesType,
  setId,
  fallbackPrev,
  previousByIndex = [],
  compareByIndex = [],
  replaceHistory = false,
}) => {
  const count = getSeriesCount(seriesType);
  const normalized = (Array.isArray(entries) ? entries : [])
    .filter(Boolean)
    .map((entry, idx) => {
      const prevMeta = previousByIndex[idx] || {};
      const compareMeta = compareByIndex[idx] || {};
      const hasPrevMeta =
        prevMeta &&
        (prevMeta.weight != null || prevMeta.reps != null || prevMeta.date);
      const hasCompareMeta =
        compareMeta &&
        (compareMeta.weight != null ||
          compareMeta.reps != null ||
          compareMeta.date);
      const previousWeight = hasPrevMeta
        ? (prevMeta.weight ?? null)
        : (replaceHistory ? null : entry.previousWeight ?? null);
      const previousReps = hasPrevMeta
        ? (prevMeta.reps ?? null)
        : (replaceHistory ? null : entry.previousReps ?? null);
      const previousDate = hasPrevMeta
        ? (prevMeta.date ?? null)
        : (replaceHistory ? null : entry.previousDate ?? null);
      const previousCompareWeight = hasCompareMeta
        ? (compareMeta.weight ?? null)
        : (replaceHistory ? null : entry.previousCompareWeight ?? null);
      const previousCompareReps = hasCompareMeta
        ? (compareMeta.reps ?? null)
        : (replaceHistory ? null : entry.previousCompareReps ?? null);
      const previousCompareDate = hasCompareMeta
        ? (compareMeta.date ?? null)
        : (replaceHistory ? null : entry.previousCompareDate ?? null);
      const previousText = hasPrevMeta
        ? buildPrevText(prevMeta, fallbackPrev)
        : replaceHistory ? "Sin referencia" : entry.previousText || buildPrevText(prevMeta, fallbackPrev);
      return {
        id: entry.id || `${setId}-entry-${idx}`,
        previousText,
        previousWeight,
        previousReps,
        previousDate,
        previousCompareWeight,
        previousCompareReps,
        previousCompareDate,
        kg: entry.kg ?? entry.weightKg ?? entry.weight ?? "",
        reps: getEntryReps(entry) ?? "",
        savedReps: entry.savedReps,
        done: Boolean(entry.done),
        completedAt: entry.completedAt || null,
        userEdited: Boolean(entry.userEdited),
      };
    });
  while (normalized.length < count) {
    const prevMeta = previousByIndex[normalized.length] || {};
    const compareMeta = compareByIndex[normalized.length] || {};
    normalized.push({
      id: `${setId}-entry-${normalized.length}`,
      previousText: buildPrevText(
        prevMeta,
        replaceHistory ? "Sin referencia" : fallbackPrev || normalized[0]?.previousText,
      ),
      previousWeight: prevMeta.weight ?? null,
      previousReps: prevMeta.reps ?? null,
      previousDate: prevMeta.date ?? null,
      previousCompareWeight: compareMeta.weight ?? null,
      previousCompareReps: compareMeta.reps ?? null,
      previousCompareDate: compareMeta.date ?? null,
      kg: "",
      reps: "",
      done: false,
      completedAt: null,
      userEdited: false,
    });
  }
  return normalized.slice(0, count);
};

const isSetDone = (set) => {
  const entries = Array.isArray(set?.entries) ? set.entries : [];
  if (!entries.length) return Boolean(set?.done);
  return entries.every((entry) => entry.done);
};

const slugify = (text) =>
  text
    ?.toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

const getExerciseKeys = (exercise = {}) => {
  const keys = new Set();
  if (exercise.exerciseId) keys.add(exercise.exerciseId);
  if (exercise.id) keys.add(exercise.id);
  const name = exercise.exerciseName || exercise.name;
  const slug = slugify(name || "");
  if (slug) keys.add(slug);
  return Array.from(keys);
};

const isRemovedRoutineExercise = (exercise, removedIds) =>
  [
    exercise.id,
    ...(exercise.variants || []).map((variant) => variant.exerciseId),
  ].some((id) => removedIds.has(String(id)));

const findExerciseMeta = (library = [], exercise = {}) => {
  const name = exercise.exerciseName || exercise.name || "";
  return (
    library.find(
      (m) =>
        m.id === exercise.exerciseId ||
        m.id === exercise.id ||
        m.id === exercise.exerciseName ||
        m.name?.toLowerCase() === name.toLowerCase(),
    ) || null
  );
};

const buildVariantList = (baseExercise, library = []) => {
  const variants = [];
  const seen = new Set();
  const addVariant = (entry) => {
    if (!entry) return;
    const meta = findExerciseMeta(library, entry) || {};
    const exerciseId =
      entry.exerciseId || entry.id || meta.id || slugify(entry.name || "");
    if (!exerciseId || seen.has(exerciseId)) return;
    seen.add(exerciseId);
    variants.push({
      exerciseId,
      name: meta.name || entry.name || entry.exerciseName || "Ejercicio",
      muscle: entry.muscle || meta.muscle || "Sin grupo",
      image: entry.image || meta.image || "",
      imagePublicId: entry.imagePublicId || meta.imagePublicId || "",
      supportsUnilateral: Boolean(
        entry.supportsUnilateral ||
        entry.movementMode === "unilateral" ||
        meta.supportsUnilateral,
      ),
      movementMode: normalizeMovementMode(
        entry.movementMode || meta.movementMode,
      ),
    });
  };
  addVariant(baseExercise);
  (baseExercise?.alternatives || []).forEach(addVariant);
  return variants;
};

const findRoutineSlot = (routineExercises = [], exercise = {}) => {
  if (!Array.isArray(routineExercises) || !routineExercises.length) return null;
  const keys = getExerciseKeys(exercise);
  if (!keys.length) return null;
  const keySet = new Set(keys);
  const matches = (item) => getExerciseKeys(item).some((key) => keySet.has(key));
  const positionedSlot = routineExercises[Number(exercise.plannedOrder) - 1];
  if (
    positionedSlot &&
    (matches(positionedSlot) || positionedSlot.alternatives?.some(matches))
  ) {
    return positionedSlot;
  }
  return (
    routineExercises.find(matches) ||
    routineExercises.find((item) => item.alternatives?.some(matches)) ||
    null
  );
};

const findRoutineMovementSource = (routineExercises = [], exercise = {}) => {
  if (!Array.isArray(routineExercises) || !routineExercises.length) return null;
  const keys = getExerciseKeys(exercise);
  if (!keys.length) return null;
  const keySet = new Set(keys);
  for (const item of routineExercises) {
    if (getExerciseKeys(item).some((key) => keySet.has(key))) return item;
    const alternative = (item.alternatives || []).find((alt) =>
      getExerciseKeys(alt).some((key) => keySet.has(key)),
    );
    if (alternative) return alternative;
  }
  return null;
};

const getRoutineMovementConfig = (routineExercises = [], exercise = {}) => {
  const source = findRoutineMovementSource(routineExercises, exercise);
  if (!source) {
    return {
      supportsUnilateral: Boolean(exercise.supportsUnilateral),
      movementMode: normalizeMovementMode(exercise.movementMode),
    };
  }
  const supportsUnilateral = Boolean(
    source.supportsUnilateral ||
    source.movementMode === "unilateral" ||
    exercise.supportsUnilateral ||
    exercise.movementMode === "unilateral",
  );
  return {
    supportsUnilateral,
    movementMode: supportsUnilateral
      ? normalizeMovementMode(source.movementMode || exercise.movementMode)
      : "bilateral",
  };
};

const pickVariantIndex = (variants = [], exercise = {}) => {
  if (!variants.length) return 0;
  const byId = variants.findIndex(
    (variant) =>
      variant.exerciseId === exercise.exerciseId ||
      variant.exerciseId === exercise.id,
  );
  if (byId >= 0) return byId;
  const nameSlug = slugify(exercise.exerciseName || exercise.name || "");
  if (!nameSlug) return 0;
  const byName = variants.findIndex(
    (variant) => slugify(variant.name || "") === nameSlug,
  );
  return byName >= 0 ? byName : 0;
};

const wrapIndex = (index, length) => {
  if (!length) return 0;
  const next = index % length;
  return next < 0 ? next + length : next;
};

const hasEntryValue = (value) =>
  value !== null && value !== undefined && value !== "";

const setHasInput = (set) =>
  getDraftSetEntries(set).some((entry) =>
    hasEntryValue(getEntryWeight(entry)) || hasEntryValue(getEntryReps(entry)) || entry.done,
  );

const exerciseHasInput = (exercise) => (exercise?.sets || []).some(setHasInput);

const exerciseHasUserInput = (exercise) =>
  (exercise?.sets || []).some((set) => getDraftSetEntries(set).some(
    (entry) => entry.userEdited || entry.done || entry.completedAt,
  ));

const mergeSetsToRoutineCount = (currentSets = [], templateSets = []) => {
  if (!Array.isArray(templateSets) || !templateSets.length) {
    return currentSets;
  }
  const resized = templateSets.map((templateSet, idx) => {
    const currentSet = currentSets[idx];
    if (!currentSet) return templateSet;
    return {
      ...templateSet,
      ...currentSet,
      id: currentSet.id || templateSet.id,
      prSummary: templateSet.prSummary || currentSet.prSummary,
      entries: currentSet.entries?.length
        ? currentSet.entries
        : templateSet.entries,
    };
  });
  const extraWithData = currentSets
    .slice(templateSets.length)
    .filter(setHasInput)
    .map((set) => ({ ...set, keptFromPreviousRoutine: true }));
  return [...resized, ...extraWithData];
};

const getHistoryLookupKeys = (
  exercise = {},
  fallbackIndex = null,
  exercises = [],
) =>
  Array.from(
    new Set([
      ...getMuscleSequenceHistoryKeys(exercise, exercises),
      ...getPositionHistoryKeys(exercise, fallbackIndex),
      ...getMovementHistoryKeys(exercise),
    ]),
  );

const pickMapKey = (map, keys = []) => {
  if (!map) return null;
  return keys.find((key) => key && map.has(key)) || null;
};

const seedEntriesFromHistory = ({
  setId,
  seriesType,
  sourceEntries = [],
  sourceDate = null,
  previousByIndex = [],
  perSet: _perSet = null,
  best: _best = null,
  fallbackPrev = "Sin referencia",
}) => {
  const count = getSeriesCount(seriesType);
  return Array.from({ length: count }).map((_, idx) => {
    const previous = previousByIndex[idx] || null;
    const sourceEntry = sourceEntries[idx] || null;
    const sourceWeight = parseDecimal(
      sourceEntry?.weightKg ?? sourceEntry?.weight ?? sourceEntry?.kg,
    );
    const sourceReps = parseDecimal(sourceEntry?.reps);
    const hasSource = sourceWeight !== null || sourceReps !== null;
    const sourceMeta = hasSource
      ? { weight: sourceWeight, reps: sourceReps, date: sourceDate }
      : null;
    const weight =
      sourceWeight ??
      previous?.weight ?? "";
    const reps =
      sourceReps ??
      previous?.reps ?? "";
    return {
      id: `${setId}-entry-${idx}`,
      previousText:
        sourceEntry?.previousText ||
        buildPrevText(sourceMeta || previous, fallbackPrev),
      kg: weight ?? "",
      reps: reps ?? "",
      done: false,
    };
  });
};

const findLatestHistoryExerciseSnapshot = (
  trainings = [],
  historyKeys = [],
  movementMode = "bilateral",
  branchFilter = null,
  referenceOptions = {},
) => {
  const targetKeys = new Set(historyKeys.filter(Boolean));
  if (!targetKeys.size) return null;
  const targetMode = normalizeMovementMode(movementMode);
  let latest = null;
  trainings.forEach((tr) => {
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    if (!isPreviousHistoryTraining(tr, referenceOptions)) return;
    const date = tr.date || tr.createdAt;
    const ts = getDateTimestamp(date);
    (tr.exercises || []).forEach((ex) => {
      if (normalizeMovementMode(ex?.movementMode) !== targetMode) return;
      const matches = getCompatibleExerciseHistoryKeys(ex).some(
        (key) => targetKeys.has(key),
      );
      if (!matches) return;
      const completedSets = (ex.sets || []).flatMap((set, index) =>
        getCompletedHistorySetEntries(set, ex).length
          ? [{ ...set, order: Number(set.order) || index + 1 }]
          : [],
      );
      if (!completedSets.length) return;
      if (!latest || ts > latest.ts) {
        latest = {
          exercise: {
            ...ex,
            plannedSetCount: ex.plannedSetCount ?? ex.sets.length,
            sets: completedSets,
          },
          date,
          ts,
        };
      }
    });
  });
  return latest;
};

const getDateTimestamp = (value) => {
  if (!value) return 0;
  const normalized = value.length <= 10 ? `${value}T00:00:00` : value;
  const ts = Date.parse(normalized);
  return Number.isNaN(ts) ? 0 : ts;
};

const computeLatestSeriesTypeFromHistory = (
  trainings = [],
  routineId = null,
  branchFilter = null,
) => {
  const map = new Map();
  trainings.forEach((tr) => {
    if (routineId && tr?.routineId && tr.routineId !== routineId) return;
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    const ts = getDateTimestamp(tr?.date || tr?.createdAt);
    (tr?.exercises || []).forEach((ex, exIdx) => {
      const completedSets = (ex.sets || []).filter(
        (set) => getCompletedHistorySetEntries(set, ex).length,
      );
      if (!completedSets.length) return;
      const rawType =
        ex?.seriesType ||
        completedSets[0]?.seriesType ||
        inferSeriesTypeFromSets(completedSets);
      if (!rawType) return;
      const type = normalizeSeriesType(rawType);
      const keys = getHistoryLookupKeys(ex, exIdx, tr.exercises || []);
      if (!keys.length) return;
      keys.forEach((key) => {
        const current = map.get(key);
        if (!current || ts > current.ts) {
          map.set(key, { type, ts });
        }
      });
    });
  });
  return map;
};

const computeLatestSetupNotesFromHistory = (
  trainings = [],
  branchFilter = null,
) => {
  const map = new Map();
  trainings.forEach((tr) => {
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    const ts = getDateTimestamp(tr?.date || tr?.createdAt);
    (tr?.exercises || []).forEach((ex, exIdx) => {
      const note = String(ex?.setupNote || "").trim();
      getHistoryLookupKeys(ex, exIdx, tr.exercises || []).forEach((key) => {
        const current = map.get(key);
        if (!current || ts > current.ts) map.set(key, { note, ts });
      });
    });
  });
  return map;
};

const shouldIncludeBranch = (training, branchFilter = null) =>
  !branchFilter ||
  (training?.branch &&
    normalizeBranch(training.branch) === normalizeBranch(branchFilter));

const formatBranchLabel = (branch) => {
  if (!branch) return "Sin sucursal";
  const value = normalizeBranch(branch);
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const getRemoteBranchLabel = (branch, selectedBranch) => {
  if (!branch || !selectedBranch) return "";
  return normalizeBranch(branch) !== normalizeBranch(selectedBranch)
    ? formatBranchLabel(branch)
    : "";
};

const computeBestFromHistory = (trainings = [], branchFilter = null) => {
  const map = new Map();
  trainings.forEach((tr) => {
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    const date = tr.date || tr.createdAt;
    const ts = getDateTimestamp(date) || Number.POSITIVE_INFINITY;
    const branch = tr.branch ? normalizeBranch(tr.branch) : "";
    (tr.exercises || []).forEach((ex, exIdx) => {
      const keys = getHistoryLookupKeys(ex, exIdx, tr.exercises || []);
      if (!keys.length) return;
      const config = getHistoryWeightConfig(ex);
      const sets = ex.sets || [];
      sets.forEach((s) => {
        const entries = getCompletedHistorySetEntries(s, ex);
        entries.forEach((entry) => {
          const record = { ...getHistoryLiftValues(entry, config), date, ts, branch };
          keys.forEach((key) => {
            if (isBetterHistoryLift(record, map.get(key))) map.set(key, record);
          });
        });
      });
    });
  });
  return map;
};

const computeBestBySetFromHistory = (trainings = [], branchFilter = null) => {
  const map = new Map();
  trainings.forEach((tr) => {
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    const date = tr.date || tr.createdAt;
    const ts = getDateTimestamp(date) || Number.POSITIVE_INFINITY;
    const branch = tr.branch ? normalizeBranch(tr.branch) : "";
    (tr.exercises || []).forEach((ex, exIdx) => {
      const keys = getHistoryLookupKeys(ex, exIdx, tr.exercises || []);
      if (!keys.length) return;
      const config = getHistoryWeightConfig(ex);
      keys.forEach((key) => {
        const arr = map.get(key) || [];
        const sets = restoreRecordedSetSlots(
          ex.sets || [],
          Number(ex.plannedSetCount) || 0,
        );
        sets.forEach((s, idx) => {
          if (!s) return;
          const entries = getCompletedHistorySetEntries(s, ex);
          entries.forEach((entry) => {
            const record = { ...getHistoryLiftValues(entry, config), date, ts, branch };
            if (isBetterHistoryLift(record, arr[idx])) arr[idx] = record;
          });
        });
        map.set(key, arr);
      });
    });
  });
  return map;
};

const computeRecentBySetFromHistory = (
  trainings = [],
  cutoffDate = null,
  branchFilter = null,
) => {
  const map = new Map();
  const cutoffTs = cutoffDate ? getDateTimestamp(cutoffDate) : null;
  trainings.forEach((tr) => {
    if (!shouldIncludeBranch(tr, branchFilter)) return;
    const date = tr.date || tr.createdAt;
    const ts = getDateTimestamp(date);
    const branch = tr.branch ? normalizeBranch(tr.branch) : "";
    if (cutoffTs && ts > cutoffTs) return;
    (tr.exercises || []).forEach((ex, exIdx) => {
      const keys = getHistoryLookupKeys(ex, exIdx, tr.exercises || []);
      if (!keys.length) return;
      keys.forEach((key) => {
        const arr = map.get(key) || [];
        const sets = restoreRecordedSetSlots(
          ex.sets || [],
          Number(ex.plannedSetCount) || 0,
        );
        sets.forEach((s, sIdx) => {
          if (!s) return;
          const entries = getCompletedHistorySetEntries(s, ex);
          if (!entries.length) return;
          if (!arr[sIdx]) arr[sIdx] = [];
          entries.forEach((entry, entryIdx) => {
            const weightRaw =
              entry.weightKg ?? entry.weight ?? entry.kg ?? null;
            const repsRaw = entry.reps ?? entry.repetitions ?? null;
            const weight = parseDecimal(weightRaw);
            const reps = parseDecimal(repsRaw);
            const record = { weight, reps, date, ts, branch };
            const slot = arr[sIdx][entryIdx] || {
              latest: null,
              previous: null,
            };
            if (!slot.latest || ts > slot.latest.ts) {
              slot.previous = slot.latest;
              slot.latest = record;
            } else if (!slot.previous || ts > slot.previous.ts) {
              slot.previous = record;
            }
            arr[sIdx][entryIdx] = slot;
          });
        });
        map.set(key, arr);
      });
    });
  });
  return map;
};

function DevTrainingDateControl({ value, onChange }) {
  if (!import.meta.env.DEV) return null;

  return (
    <label
      className={`relative grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border bg-[color:var(--card)] transition-colors hover:border-[#181918] dark:hover:border-[#d8ff00] ${
        value !== getLocalISODate()
          ? "border-[#181918] text-[#181918] dark:border-[#d8ff00] dark:text-[#d8ff00]"
          : "border-[color:var(--border)] text-[color:var(--text)]"
      }`}
      title={`Fecha de prueba: ${formatLongDate(value)}`}
      aria-label={`Cambiar fecha de prueba. Fecha actual: ${formatLongDate(value)}`}
    >
      <CalendarDays className="h-4 w-4" />
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value || getLocalISODate())}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label="Seleccionar fecha de prueba"
      />
    </label>
  );
}

export default function RegisterTraining({
  onNavigate = () => {},
  onBack = null,
  coachAthlete = null,
}) {
  const reduceMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const dashboardBootstrap = useDashboardBootstrap();
  const { user: authUser } = useAuth();
  const { profile } = useUserProfile();
  const isAdmin = authUser?.role === "Admin";
  const {
    routines,
    loading: routinesLoading,
    error: routinesError,
    reloadRoutines,
    addRoutine,
  } = useRoutines();
  const {
    exercises: libraryExercises,
    addTraining,
    updateTraining,
    addPhoto,
    trainings,
    trainingsError,
    reloadTrainings,
    branch: userBranch,
    locationMode,
    allowedBranches,
    setBranch,
    dataOwnerId,
  } = useTrainingData();
  const draftOwnerId = String(dataOwnerId || getUserId(authUser) || "");
  const exerciseHistoryCountsQuery = useQuery({
    queryKey: ["register-training-exercise-history-counts", draftOwnerId],
    queryFn: () =>
      api.getExerciseHistoryCounts({ athleteId: dataOwnerId || undefined }),
    enabled: Boolean(draftOwnerId),
    staleTime: 60_000,
  });
  const storedExerciseHistoryById = useMemo(
    () =>
      new Map(
        (exerciseHistoryCountsQuery.data?.exercises || [])
          .filter((item) => Number(item.trainingCount) > 0)
          .map((item) => [String(item.exerciseId), item]),
      ),
    [exerciseHistoryCountsQuery.data?.exercises],
  );

  const [durationSeconds, setDurationSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [timeEvents, setTimeEvents] = useState([]);
  const [activeExerciseId, setActiveExerciseId] = useState("");
  const [nowMs, setNowMs] = useState(Date.now);
  const [selectedRoutineId, setSelectedRoutineId] = useState(null);
  const [selectedRoutine, setSelectedRoutine] = useState(null);
  const [routineToPreview, setRoutineToPreview] = useState(null);
  const [creatingSuggestedRoutine, setCreatingSuggestedRoutine] = useState(false);
  const creatingSuggestedRoutineRef = useRef(false);
  const [showAllRoutineOptions, setShowAllRoutineOptions] = useState(false);
  const [exercises, setExercises] = useState([]);
  const exercisesRef = useRef(exercises);
  const removalUndoRef = useRef(null);
  const clearRemovalUndo = useCallback(() => {
    const undo = removalUndoRef.current;
    if (!undo) return;
    removalUndoRef.current = null;
    const notice = toast
      .getToasts()
      .find((item) => item.action?.onClick === undo);
    if (notice) toast.dismiss(notice.id);
  }, []);
  const removedExerciseIdsRef = useRef(new Set());
  const [removedExerciseIds, setRemovedExerciseIds] = useState([]);
  exercisesRef.current = exercises;
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [optionalExerciseSelection, setOptionalExerciseSelection] = useState(null);
  const [isOrderingExercises, setIsOrderingExercises] = useState(false);
  const [showSeriesRemoval, setShowSeriesRemoval] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState("");
  const [selectedLibraryExerciseIds, setSelectedLibraryExerciseIds] = useState([]);
  const [expandedExerciseId, setExpandedExerciseId] = useState("");
  const [trackingExerciseId, setTrackingExerciseId] = useState("");
  const [showTracking, setShowTracking] = useState(false);
  const [historyViewScope, setHistoryViewScope] = useState("routine");
  const [historyMovementMode, setHistoryMovementMode] = useState("bilateral");
  const [sessionDate, setSessionDate] = useState(getLocalISODate);
  const [trainingPhotoFile, setTrainingPhotoFile] = useState(null);
  const [trainingPhotoPreview, setTrainingPhotoPreview] = useState("");
  const [trainingPhotoError, setTrainingPhotoError] = useState("");
  const [trainingPhotoProcessing, setTrainingPhotoProcessing] = useState(false);
  const [pendingPhotoTraining, setPendingPhotoTraining] = useState(null);
  const [trainingSaveError, setTrainingSaveError] = useState("");
  const [historyWriteConflict, setHistoryWriteConflict] = useState(false);
  const [reloadHistoryConfirmation, setReloadHistoryConfirmation] =
    useState(false);
  const [recoverDraftConfirmation, setRecoverDraftConfirmation] =
    useState(false);
  const completionSaveButton = useRef(null);
  useEffect(() => {
    if (trainingSaveError) completionSaveButton.current?.focus();
  }, [trainingSaveError]);
  const [finishWarningOpen, setFinishWarningOpen] = useState(false);
  const [finishWarningExercises, setFinishWarningExercises] = useState([]);
  const [hiddenEntriesWarning, setHiddenEntriesWarning] = useState(null);
  const approvedHiddenEntriesRef = useRef("");
  const [bodyweightConfirmation, setBodyweightConfirmation] = useState(null);
  const [pendingMovementChange, setPendingMovementChange] = useState(null);
  const movementChangeTriggerRef = useRef(null);
  const [completionPageOpen, setCompletionPageOpen] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [loadingTraining, setLoadingTraining] = useState(false);
  const [historyTrainings, setHistoryTrainings] = useState([]);
  const [completeHistoryScope, setCompleteHistoryScope] = useState(null);
  const [planHistoryTrainings, setPlanHistoryTrainings] = useState([]);
  const [generalHistoryTrainings, setGeneralHistoryTrainings] = useState([]);
  const [loadingGeneralHistory, setLoadingGeneralHistory] = useState(false);
  const [generalHistoryError, setGeneralHistoryError] = useState("");
  const [generalHistoryReloadKey, setGeneralHistoryReloadKey] = useState(0);
  const [editingId, setEditingId] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isHistoryReadOnly, setIsHistoryReadOnly] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState(() =>
    normalizeBranch(userBranch),
  );
  const [branchConfirmed, setBranchConfirmed] = useState(false);
  const [setupStarted, setSetupStarted] = useState(false);
  const planCacheScope = String(
    dataOwnerId || authUser?.id || authUser?._id || "self",
  );
  const bootstrapActivePlan = dashboardBootstrap.data?.activePlan || null;
  const cachedTrainingPlans = queryClient.getQueryData(
    getTrainingPlansQueryKey(planCacheScope),
  );
  const [trainingPlans, setTrainingPlans] = useState(() =>
    Array.isArray(cachedTrainingPlans)
      ? cachedTrainingPlans
      : bootstrapActivePlan
        ? [bootstrapActivePlan]
        : [],
  );
  const [activeTrainingPlan, setActiveTrainingPlan] = useState(
    () =>
      (Array.isArray(cachedTrainingPlans)
        ? cachedTrainingPlans.find((plan) => plan.status === "active")
        : null) || bootstrapActivePlan,
  );
  const [trainingPlanLoading, setTrainingPlanLoading] = useState(true);
  const [trainingPlanError, setTrainingPlanError] = useState("");
  const [trainingsSynced, setTrainingsSynced] = useState(false);
  const selectedPlanWeek = getCurrentPlanWeek(activeTrainingPlan, sessionDate);
  const [advancingPlanCycle, setAdvancingPlanCycle] = useState(false);
  const [pendingPlanRoutineId, setPendingPlanRoutineId] = useState("");
  const [selectedPlanContext, setSelectedPlanContext] = useState(null);
  const [pendingScheduleChange, setPendingScheduleChange] = useState(null);
  const [pendingSameDayTraining, setPendingSameDayTraining] = useState(null);
  const [pendingReplacement, setPendingReplacement] = useState(null);
  const [remoteDraftSnapshot, setRemoteDraftSnapshot] = useState(null);
  const [remoteDraftLookupComplete, setRemoteDraftLookupComplete] =
    useState(false);
  const [draftSyncStatus, setDraftSyncStatus] = useState("idle");
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [desktopSessionMenuOpen, setDesktopSessionMenuOpen] = useState(false);
  const initializedTrainingScreen = useRef(false);
  const routineLoadRequestRef = useRef(0);
  const loadedHistoryRoutineRef = useRef("");
  const lastUpdateRef = useRef(nowMs);
  const timerRef = useRef(null);
  const datePickerRef = useRef(null);
  const restTimerRef = useRef(null);
  const exerciseFocusTimerRef = useRef(null);
  const completionFocusTimerRef = useRef(null);
  const completionAnnouncedRef = useRef(false);
  const resumedAfterCompletionRef = useRef(false);
  const restEventOpenRef = useRef(false);
  const [restTimerOpen, setRestTimerOpen] = useState(false);
  const [restTimerMinimized, setRestTimerMinimized] = useState(true);
  const [autoRestDurationSeconds, setAutoRestDurationSeconds] = useState(120);
  const [restMinutesInput, setRestMinutesInput] = useState(2);
  const [restDurationSeconds, setRestDurationSeconds] = useState(120);
  const [restRemainingSeconds, setRestRemainingSeconds] = useState(120);
  const [restTimerRunning, setRestTimerRunning] = useState(false);
  const [restTimerStarted, setRestTimerStarted] = useState(false);
  const [restDeadlineMs, setRestDeadlineMs] = useState(null);
  const [autoFlowEnabled, setAutoFlowEnabled] = useState(readRestTimingPreference);
  const [autoFlowTarget, setAutoFlowTarget] = useState(null);
  const [autoFlowPrompt, setAutoFlowPrompt] = useState(null);
  const restVibratedRef = useRef(false);
  const autoFlowEnabledRef = useRef(autoFlowEnabled);
  const autoFlowTargetRef = useRef(null);
  const autoFlowPromptRef = useRef(null);
  const completeAutoFlowRef = useRef(null);
  autoFlowEnabledRef.current = autoFlowEnabled;
  autoFlowTargetRef.current = autoFlowTarget;
  autoFlowPromptRef.current = autoFlowPrompt;

  const updateAutoFlowTarget = (target) => {
    autoFlowTargetRef.current = target;
    setAutoFlowTarget(target);
  };
  const updateAutoFlowPrompt = (prompt) => {
    autoFlowPromptRef.current = prompt;
    setAutoFlowPrompt(prompt);
  };
  const loadTrainingByIdRef = useRef(null);
  const loadHistoryForRoutineRef = useRef(null);
  const mergeRoutineIntoActiveExercisesRef = useRef(null);
  const applyHistoryToExercisesRef = useRef(null);
  const buildExercisesForRoutineRef = useRef(null);
  const notifyRestCompleteRef = useRef(null);
  const restAudioContextRef = useRef(null);
  const startSetupSessionRef = useRef(null);
  const startPlanRoutineRef = useRef(null);
  const resetStateRef = useRef(null);
  const desktopSessionMenuRef = useRef(null);
  const finalizingRef = useRef(false);
  const trainingRequestIdRef = useRef("");
  const submittedTrainingRequestRef = useRef("");
  const historyEditRef = useRef(null);
  const replacementTrainingRef = useRef(null);
  const remoteDraftSyncingRef = useRef(false);
  const remoteDraftOperationRef = useRef(null);
  const remoteDraftVersionRef = useRef({
    ownerId: "",
    updatedAt: null,
    conflict: false,
  });
  const confirmedAccountDraftRef = useRef(null);
  const remoteDraftEpochRef = useRef(0);
  const lastRemoteDraftSyncRef = useRef(0);
  const persistTrainingSnapshotRef = useRef(null);
  const discardedTrainingRef = useRef(false);

  useEffect(
    () => clearRemovalUndo,
    [clearRemovalUndo, draftOwnerId, editingId, selectedRoutineId, sessionDate],
  );

  useEffect(() => {
    if (!desktopSessionMenuOpen) return undefined;
    desktopSessionMenuRef.current?.querySelector("[data-session-options-close]")?.focus({ preventScroll: true });
    const closeMenu = (event) => {
      if (event.type === "keydown" && event.key !== "Escape") {
        return;
      }
      if (
        event.type === "pointerdown" &&
        desktopSessionMenuRef.current?.contains(event.target)
      ) {
        return;
      }
      setDesktopSessionMenuOpen(false);
      if (event.type === "keydown") {
        desktopSessionMenuRef.current?.querySelector("button")?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeMenu);
    };
  }, [desktopSessionMenuOpen]);

  useEffect(() => {
    const breakpoint = window.matchMedia("(min-width: 768px)");
    const closeOptions = () => {
      setSessionMenuOpen(false);
      setDesktopSessionMenuOpen(false);
    };
    breakpoint.addEventListener("change", closeOptions);
    return () => breakpoint.removeEventListener("change", closeOptions);
  }, []);

  const locationDisabled = locationMode === "disabled";
  const requiresBranchSelection = locationMode === "multiple";
  const branchReady = !requiresBranchSelection || branchConfirmed;
  const effectiveBranch = locationDisabled
    ? ""
    : setupStarted || isEditing || requiresBranchSelection
      ? selectedBranch
      : normalizeBranch(userBranch);
  const historyBranchFilter = requiresBranchSelection
    ? effectiveBranch || null
    : null;

  const handleDevTrainingDateChange = (nextDate) => {
    const normalizedDate = nextDate.slice(0, 10);
    setSessionDate(normalizedDate);
    setPendingSameDayTraining(null);
    toast.success(`Fecha de prueba: ${formatLongDate(normalizedDate)}`);
  };

  const loadActiveTrainingPlan = useCallback(
    async ({ force = false } = {}) => {
      setTrainingPlanLoading(true);
      setTrainingPlanError("");
      try {
        const plans = await fetchCachedTrainingPlans(queryClient, {
          athleteId: dataOwnerId || "",
          scopeId: planCacheScope,
          force,
        });
        setTrainingPlans(plans || []);
        const active =
          (plans || []).find((plan) => plan.status === "active") || null;
        setActiveTrainingPlan(active);
      } catch (error) {
        if (error?.status === 401) return;
        setTrainingPlanError(
          error.message || "No se pudo cargar la planificación",
        );
      } finally {
        setTrainingPlanLoading(false);
      }
    },
    [dataOwnerId, planCacheScope, queryClient],
  );

  useEffect(() => {
    loadActiveTrainingPlan({ force: true });
  }, [loadActiveTrainingPlan]);

  useEffect(() => {
    let active = true;
    setTrainingsSynced(false);
    reloadTrainings().finally(() => {
      if (active) setTrainingsSynced(true);
    });
    return () => {
      active = false;
    };
  }, [reloadTrainings]);

  const latestCompletedTrainingPlan = useMemo(
    () =>
      [...trainingPlans]
        .filter((plan) => plan.status === "completed")
        .sort(
          (a, b) =>
            new Date(b.endDate || b.updatedAt || 0).getTime() -
            new Date(a.endDate || a.updatedAt || 0).getTime(),
        )[0] || null,
    [trainingPlans],
  );
  const continuationPlan = useMemo(() => {
    if (!latestCompletedTrainingPlan) return null;
    const completedPlanId = String(
      latestCompletedTrainingPlan._id || latestCompletedTrainingPlan.id || "",
    );
    return (
      trainingPlans.find(
        (plan) =>
          ["draft", "scheduled", "paused"].includes(plan.status) &&
          String(plan.sourcePlanId || "") === completedPlanId,
      ) || null
    );
  }, [latestCompletedTrainingPlan, trainingPlans]);
  const scheduledTrainingPlan = useMemo(
    () => trainingPlans.find((plan) => plan.status === "scheduled") || null,
    [trainingPlans],
  );

  const handleExtendCompletedPlan = () => {
    const planId = String(
      latestCompletedTrainingPlan?._id || latestCompletedTrainingPlan?.id || "",
    );
    if (!planId) return;
    requestTrainingPlanExtension(planId);
    onNavigate?.("rutinas");
  };

  const branchOptions = useMemo(() => {
    const configured = (allowedBranches || []).filter((branch) =>
      BRANCH_OPTIONS.includes(branch),
    );
    return configured.length ? configured : BRANCH_OPTIONS;
  }, [allowedBranches]);

  const latestRoutineDates = useMemo(() => {
    const map = new Map();
    (trainings || []).forEach((tr) => {
      const routineId = tr?.routineId;
      if (!routineId) return;
      const ts = getDateTimestamp(tr.date || tr.createdAt);
      if (!ts) return;
      const current = map.get(routineId);
      if (!current || ts > current.ts) {
        map.set(routineId, { date: tr.date || tr.createdAt, ts });
      }
    });
    return map;
  }, [trainings]);

  const toRoutineOption = useCallback(
    (r) => {
      const primaryExercises = (r.exercises || []).filter(
        (exercise) => !exercise.isExtra,
      );
      const optionalExercises = (r.exercises || []).filter(
        (exercise) => exercise.isExtra,
      );
      return {
        id: r.id,
        name: r.name,
        location: normalizeBranch(r.branch),
        progressScopeId: r.progressScopeId || "",
        progressMode: r.progressMode || "fresh",
        sourceRoutineId: r.sourceRoutineId || null,
        exerciseCount: primaryExercises.length,
        optionalExerciseCount: optionalExercises.length,
        estimatedDuration:
          Number(r.estimatedDuration || r.durationMinutes || r.duration) ||
          Math.max(20, primaryExercises.length * 7),
        kind:
          r.assignmentType === "plan"
            ? "Plan semanal"
            : r.assignmentType === "extra"
              ? "Sesión extra"
              : "Rutina personal",
        lastDateRaw: latestRoutineDates.get(r.id)?.date || "",
        lastDate: latestRoutineDates.get(r.id)?.date
          ? formatShort(latestRoutineDates.get(r.id).date)
          : "",
        raw: r,
      };
    },
    [latestRoutineDates],
  );

  const allRoutineOptions = useMemo(
    () =>
      (routines || [])
        .filter((r) => r.isAvailableForTraining !== false)
        .map((r) => toRoutineOption(r)),
    [routines, toRoutineOption],
  );

  const routineOptions = useMemo(() => {
    const filtered =
      (routines || []).filter(
        (r) =>
          r.isAvailableForTraining !== false &&
          (effectiveBranch
            ? [effectiveBranch, "general"].includes(normalizeBranch(r.branch))
            : true),
      ) || [];
    return filtered.map((r) => toRoutineOption(r));
  }, [routines, effectiveBranch, toRoutineOption]);
  const visibleRoutineOptions = useMemo(() => {
    if (showAllRoutineOptions || routineOptions.length <= 3) {
      return routineOptions;
    }
    const initial = routineOptions.slice(0, 3);
    const selected = routineOptions.find(
      (routine) => routine.id === selectedRoutineId,
    );
    if (selected && !initial.some((routine) => routine.id === selected.id)) {
      return [selected, ...initial.slice(0, 2)];
    }
    return initial;
  }, [routineOptions, selectedRoutineId, showAllRoutineOptions]);

  const currentBranch =
    effectiveBranch || (locationDisabled ? "" : selectedRoutine?.location);
  const getPreviewExercises = (routine) => (routine.exercises || []).map((exercise) => {
    const meta = findExerciseMeta(libraryExercises, exercise);
    return {
      ...meta,
      ...exercise,
      muscle: exercise.muscle || exercise.muscleGroup || meta?.muscle,
      image: exercise.image || meta?.image,
    };
  });
  const allowStandaloneRoutines = authUser?.role === "Cliente" &&
    authUser?.trainingMode !== "coach_managed";
  const suggestedRoutines = useMemo(
    () => allowStandaloneRoutines && !activeTrainingPlan
      ? buildSuggestedRoutines(libraryExercises, profile, currentBranch)
      : [],
    [allowStandaloneRoutines, activeTrainingPlan, libraryExercises, profile, currentBranch],
  );
  const selectedProgressScopeId =
    selectedRoutine?.progressScopeId ||
    selectedRoutine?.raw?.progressScopeId ||
    "";
  const resolveHistoryPlanId = useCallback(
    (routine, planContext = null) => {
      if (planContext?.standalone) return "";
      const explicitPlanId = String(planContext?.planId || "");
      if (explicitPlanId) return explicitPlanId;
      const assignedPlanId = String(routine?.raw?.trainingPlanId || "");
      if (assignedPlanId) return assignedPlanId;
      const routineId = String(routine?.id || routine?.raw?._id || "");
      const belongsToActivePlan = (
        activeTrainingPlan?.weeklySchedule || []
      ).some((day) => String(day.routineId || "") === routineId);
      return belongsToActivePlan
        ? String(activeTrainingPlan?._id || activeTrainingPlan?.id || "")
        : "";
    },
    [activeTrainingPlan],
  );
  const selectedHistoryPlanId = resolveHistoryPlanId(
    selectedRoutine,
    selectedPlanContext,
  );
  const selectedHistoryPlan = useMemo(() => {
    const plan = (trainingPlans || []).find(
      (candidate) =>
        String(candidate?._id || candidate?.id || "") === selectedHistoryPlanId,
    );
    if (plan) return plan;
    return String(activeTrainingPlan?._id || activeTrainingPlan?.id || "") ===
      selectedHistoryPlanId
      ? activeTrainingPlan
      : null;
  }, [activeTrainingPlan, selectedHistoryPlanId, trainingPlans]);
  const historyPlanCandidates = useMemo(() => {
    const unique = new Map();
    [...(trainingPlans || []), activeTrainingPlan]
      .filter(Boolean)
      .forEach((plan) => {
        const id = String(plan?._id || plan?.id || "").trim();
        if (id) unique.set(id, plan);
      });
    return Array.from(unique.values());
  }, [activeTrainingPlan, trainingPlans]);
  const selectedHistoryPlanIds = useMemo(
    () =>
      getTrainingPlanLineageIds(selectedHistoryPlanId, historyPlanCandidates),
    [historyPlanCandidates, selectedHistoryPlanId],
  );
  const selectedHistoryPlanSlotId = useMemo(() => {
    if (selectedPlanContext?.standalone) return "";
    const explicitSlotId = String(selectedPlanContext?.slotId || "").trim();
    if (explicitSlotId) return explicitSlotId;
    const assignedSlotId = String(
      selectedRoutine?.raw?.trainingPlanSlotId || "",
    ).trim();
    if (assignedSlotId) return assignedSlotId;
    const routineId = String(
      selectedRoutineId ||
        selectedRoutine?.id ||
        selectedRoutine?.raw?._id ||
        "",
    ).trim();
    if (!routineId) return "";
    const matchingSlots = (selectedHistoryPlan?.weeklySchedule || []).filter(
      (day) =>
        day?.type === "training" &&
        String(day?.routineId || "").trim() === routineId,
    );
    return matchingSlots.length === 1
      ? String(matchingSlots[0]?.slotId || "").trim()
      : "";
  }, [
    selectedHistoryPlan,
    selectedPlanContext?.standalone,
    selectedPlanContext?.slotId,
    selectedRoutine,
    selectedRoutineId,
  ]);
  const selectedHistoryPlanRoutineIds = useMemo(() => {
    const selectedPlanIdSet = new Set(selectedHistoryPlanIds);
    return Array.from(
      new Set(
        historyPlanCandidates
          .filter((plan) =>
            selectedPlanIdSet.has(String(plan?._id || plan?.id || "").trim()),
          )
          .flatMap((plan) => plan?.weeklySchedule || [])
          .map((day) => String(day?.routineId || "").trim())
          .filter(Boolean),
      ),
    );
  }, [historyPlanCandidates, selectedHistoryPlanIds]);
  const libraryExerciseOptions = useMemo(() => {
    const seen = new Set(exercises.map(({ id }) => id));
    return (libraryExercises || [])
      .filter((ex) => {
        if (!ex.id || seen.has(ex.id)) return false;
        seen.add(ex.id);
        return true;
      })
      .filter((ex) => {
        if (!currentBranch) return true;
        const branches = ex.branches || [];
        return branches.includes(currentBranch) || branches.includes("general");
      })
      .map((ex) => ({
        id: ex.id,
        name: ex.name,
        aliases: Array.isArray(ex.aliases) ? ex.aliases : [],
        muscle: ex.muscle || ex.muscleGroup || "Sin grupo",
        equipment: ex.equipment || [],
        image: ex.image || "",
        imagePublicId: ex.imagePublicId || "",
        supportsUnilateral: Boolean(ex.supportsUnilateral),
        branches: ex.branches || [],
      }));
  }, [libraryExercises, currentBranch, exercises]);
  const muscleGroupOptions = useMemo(() => {
    const set = new Set();
    libraryExerciseOptions.forEach((ex) => {
      if (ex.muscle) set.add(ex.muscle);
    });
    return Array.from(set);
  }, [libraryExerciseOptions]);
  const filteredLibraryExercises = useMemo(() => {
    const search = exerciseSearch.trim();
    return libraryExerciseOptions
      .filter(
        (ex) =>
          search || !selectedMuscleGroup || ex.muscle === selectedMuscleGroup,
      )
      .map((ex) => ({
        ...ex,
        searchScore: search ? scoreExerciseSearch(ex, search) : 0,
      }))
      .filter((ex) => !search || ex.searchScore > 0)
      .sort((a, b) =>
        search
          ? b.searchScore - a.searchScore || a.name.localeCompare(b.name)
          : 0,
      );
  }, [libraryExerciseOptions, exerciseSearch, selectedMuscleGroup]);
  const sessionLocked =
    setupStarted &&
    (hasStarted ||
      isRunning ||
      durationSeconds > 0 ||
      exercises.some(exerciseHasUserInput));

  const activeOrderExercises = useMemo(
    () =>
      exercises.length
        ? exercises
        : (
            selectedRoutine?.raw?.exercises ||
            selectedRoutine?.exercises ||
            []
          ).filter((exercise) => !exercise.isExtra),
    [exercises, selectedRoutine],
  );
  const activeMuscleSequenceSignature = [...getMuscleSequenceContexts(activeOrderExercises)]
    .sort().join("\n");
  const orderMatchedHistoryTrainings = useMemo(
    () =>
      filterHistoryByMuscleContexts(
        historyTrainings,
        new Set(activeMuscleSequenceSignature.split("\n").filter(Boolean)),
      ),
    [historyTrainings, activeMuscleSequenceSignature],
  );
  const referenceHistoryTrainings = useMemo(
    () => [...historyTrainings, ...planHistoryTrainings],
    [historyTrainings, planHistoryTrainings],
  );
  const hasCompleteHistory = completeHistoryScope?.routineId === selectedRoutineId &&
    completeHistoryScope?.planId === selectedHistoryPlanId;
  const historyCompatibleRecentBySet = useMemo(
    () =>
      computeCompatibleRecentBySet(referenceHistoryTrainings, {
        branch: historyBranchFilter || "",
        beforeDate: sessionDate,
        excludeTrainingId: editingId || "",
      }),
    [referenceHistoryTrainings, historyBranchFilter, sessionDate, editingId],
  );
  const historyBest = useMemo(
    () =>
      computeBestFromHistory(orderMatchedHistoryTrainings, historyBranchFilter),
    [orderMatchedHistoryTrainings, historyBranchFilter],
  );
  const historyGlobalBest = useMemo(
    () => computeBestFromHistory(historyTrainings),
    [historyTrainings],
  );
  const historyBestBySet = useMemo(
    () =>
      computeBestBySetFromHistory(
        orderMatchedHistoryTrainings,
        historyBranchFilter,
      ),
    [orderMatchedHistoryTrainings, historyBranchFilter],
  );
  const historyRecentBySet = useMemo(
    () =>
      computeRecentBySetFromHistory(
        orderMatchedHistoryTrainings,
        historyBranchFilter,
      ),
    [orderMatchedHistoryTrainings, historyBranchFilter],
  );
  const historySeriesTypeMap = useMemo(
    () =>
      computeLatestSeriesTypeFromHistory(
        orderMatchedHistoryTrainings,
        selectedRoutineId,
        historyBranchFilter,
      ),
    [orderMatchedHistoryTrainings, selectedRoutineId, historyBranchFilter],
  );
  const historySetupNotes = useMemo(
    () =>
      computeLatestSetupNotesFromHistory(
        orderMatchedHistoryTrainings,
        historyBranchFilter,
      ),
    [orderMatchedHistoryTrainings, historyBranchFilter],
  );

  const timingSummary = useMemo(
    () => calculateTimingSummary(timeEvents, nowMs),
    [timeEvents, nowMs],
  );

  useEffect(() => {
    setDurationSeconds(timingSummary.durationSeconds);
    setActiveExerciseId(timingSummary.activeExerciseId);
  }, [timingSummary]);

  useEffect(() => {
    if (!trainingPhotoFile) {
      setTrainingPhotoPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(trainingPhotoFile);
    setTrainingPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [trainingPhotoFile]);

  const buildExercisesForRoutine = (
    routine,
    training,
    _bestMap = historyBest,
    _bestBySetMap = historyBestBySet,
    _recentBySetMap = historyRecentBySet,
    seriesTypeMap = historySeriesTypeMap,
    includeExtras = false,
    compatibleRecentBySetMap = historyCompatibleRecentBySet,
    continuing = false,
  ) => {
    const recordedExercises = collapseRepeatedTrainingRows(
      training?.exercises || [],
    );
    const trainingList =
      recordedExercises.length &&
      recordedExercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        name: ex.exerciseName,
        muscle: ex.muscleGroup,
        order: ex.order,
        plannedOrder: ex.plannedOrder,
        actualOrder: ex.actualOrder ?? ex.order,
        orderContext: ex.orderContext,
        sets: ex.sets?.length || 3,
        movementMode: normalizeMovementMode(ex.movementMode),
      }));
    const routineList = (routine?.exercises || []).length
      ? routine.exercises
      : recordedExercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          name: ex.exerciseName,
          muscle: ex.muscleGroup,
          order: ex.order,
          plannedOrder: ex.plannedOrder,
          actualOrder: ex.actualOrder ?? ex.order,
          orderContext: ex.orderContext,
          sets: ex.sets?.length || 3,
          movementMode: normalizeMovementMode(ex.movementMode),
        }));
    const list = trainingList?.length
      ? trainingList
      : includeExtras
        ? routineList
        : routineList.filter((ex) => !ex.isExtra);
    const representedSlots =
      continuing && trainingList?.length
        ? new Set(
            trainingList.map((exercise) => findRoutineSlot(routineList, exercise)),
          )
        : null;
    const lastSavedOrder = representedSlots
      ? Math.max(0, ...trainingList.map(getExerciseOrder))
      : 0;
    const pendingExercises = representedSlots
      ? routineList.flatMap((exercise, index) =>
          exercise.isExtra || representedSlots.has(exercise)
            ? []
            : [{ ...exercise, plannedOrder: getPlannedExerciseOrder(exercise, index) }],
        )
      : [];
    const trainingById = new Map();
    const trainingByPosition = new Map();
    recordedExercises.forEach((ex, exIdx) => {
      getPositionHistoryKeys(ex, exIdx).forEach((key) => {
        trainingByPosition.set(key, ex);
      });
      getExerciseKeys(ex).forEach((key) => {
        trainingById.set(key, ex);
      });
    });

    const safeSeriesTypeMap = seriesTypeMap || new Map();
    return [...list, ...pendingExercises].map((ex, idx) => {
      const meta = findExerciseMeta(libraryExercises, ex) || {};
      const routineExercises = routine?.exercises || routineList;
      const matchedSlot = findRoutineSlot(routineExercises, ex);
      const routineSlot = matchedSlot || routineExercises[idx] || ex;
      const variants = buildVariantList(routineSlot, libraryExercises);
      const currentCandidate = {
        exerciseId:
          ex.exerciseId || ex.id || meta.id || slugify(ex.name || `ex-${idx}`),
        name: meta.name || ex.name || ex.exerciseName || "Ejercicio",
        muscle: ex.muscle || ex.muscleGroup || meta.muscle || "Sin grupo",
        image: ex.image || meta.image || "",
        imagePublicId: ex.imagePublicId || meta.imagePublicId || "",
        supportsUnilateral: Boolean(
          ex.supportsUnilateral ||
          routineSlot?.supportsUnilateral ||
          meta.supportsUnilateral,
        ),
      };
      const hasCurrent = variants.some(
        (variant) => variant.exerciseId === currentCandidate.exerciseId,
      );
      if (!hasCurrent && currentCandidate.exerciseId)
        variants.push(currentCandidate);
      const variantIndex = pickVariantIndex(variants, ex);
      const activeVariant =
        variants[variantIndex] || variants[0] || currentCandidate;
      const id =
        activeVariant?.exerciseId ||
        ex.exerciseId ||
        ex.id ||
        slugify(ex.name || `ex-${idx}`);
      const nameKey = slugify(
        activeVariant?.name ||
          ex.name ||
          meta.name ||
          ex.exerciseName ||
          ex.exerciseId ||
          "",
      );
      const setsCount = Number(ex.sets) || 3;
      const isPendingExercise = idx >= list.length;
      const currentOrder = isPendingExercise
        ? lastSavedOrder + idx - list.length + 1
        : getExerciseOrder(ex, idx);
      const plannedOrder = getPlannedExerciseOrder(
        ex.plannedOrder ? ex : routineSlot,
        idx,
      );
      const trainingPositionKeys = [id, nameKey]
        .filter(Boolean)
        .map((key) =>
          getPositionHistoryKey(
            key,
            normalizeMovementMode(ex.movementMode || routineSlot?.movementMode),
            currentOrder,
          ),
        )
        .filter(Boolean);
      const trainingEx = isPendingExercise
        ? null
        : trainingPositionKeys
            .map((key) => trainingByPosition.get(key))
            .find(Boolean) ||
          trainingById.get(id) ||
          (nameKey ? trainingById.get(nameKey) : null);
      const supportsUnilateral = Boolean(
        routineSlot?.supportsUnilateral ||
        routineSlot?.movementMode === "unilateral" ||
        ex.supportsUnilateral ||
        ex.movementMode === "unilateral" ||
        activeVariant?.supportsUnilateral ||
        meta.supportsUnilateral,
      );
      const movementMode = supportsUnilateral
        ? normalizeMovementMode(
            trainingEx?.movementMode ||
              ex.movementMode ||
              routineSlot?.movementMode,
          )
        : "bilateral";
      const catalogWeightConfig = inferWeightConfig({
        ...meta,
        ...routineSlot,
        ...ex,
        name: activeVariant?.name || ex.name || meta.name,
        movementMode: "bilateral",
        equipment: meta.equipment || ex.equipment || [],
      });
      const savedWeightConfig = trainingEx
        ? {
            weightBasis: normalizeWeightBasis(trainingEx.weightBasis, "legacy"),
            barWeightKg: Math.max(0, Number(trainingEx.barWeightKg || 0)),
            implementCount: Math.max(1, Number(trainingEx.implementCount || 1)),
          }
        : catalogWeightConfig;
      const weightConfig = {
        ...savedWeightConfig,
        implementCount:
          !trainingEx &&
          movementMode === "unilateral" &&
          savedWeightConfig.weightBasis === "per_implement"
            ? 1
            : savedWeightConfig.implementCount,
      };
      const baseHistoryKeys = [id, nameKey]
        .filter(Boolean)
        .map((key) => getMovementHistoryKey(key, movementMode));
      const muscleSequenceHistoryKeys = getMuscleSequenceHistoryKeys(
        {
          ...ex,
          exerciseId: id,
          name: activeVariant?.name || ex.name,
          muscleGroup:
            ex.muscleGroup || ex.muscle || meta.muscle || "Sin grupo",
          movementMode,
        },
        list,
      );
      const localHistoryKeys = muscleSequenceHistoryKeys.length
        ? muscleSequenceHistoryKeys
        : baseHistoryKeys;
      const historySeriesType =
        safeSeriesTypeMap.get(localHistoryKeys[0]) ||
        localHistoryKeys.map((key) => safeSeriesTypeMap.get(key)).find(Boolean);
      const inferredSeriesType = trainingEx
        ? inferSeriesTypeFromSets(trainingEx.sets)
        : null;
      const seriesType = normalizeSeriesType(
        trainingEx?.seriesType ||
          trainingEx?.sets?.[0]?.seriesType ||
          (inferredSeriesType && inferredSeriesType !== "serie"
            ? inferredSeriesType
            : null) ||
          historySeriesType?.type ||
          inferredSeriesType ||
          ex.seriesType,
      );
      const globalBest =
        baseHistoryKeys
          .map((key) => historyGlobalBest.get(key))
          .find(Boolean) || null;
      const compatibleHistoryKeys = getCompatibleExerciseHistoryKeys({
        exerciseId: id,
        name: activeVariant?.name || ex.name,
        loadType: trainingEx?.loadType || ex.loadType || meta.loadType,
        movementMode,
        ...weightConfig,
      });
      const compatibleRecentBySet =
        compatibleHistoryKeys
          .map((key) => compatibleRecentBySetMap.get(key))
          .find(Boolean) || [];
      const hasCompatibleHistory = compatibleHistoryKeys.some((key) =>
        compatibleRecentBySetMap.has(key),
      );
      const replaceHistory = hasCompleteHistory || hasCompatibleHistory || Boolean(training);
      const bestScope = {
        routineId: routine?._id || routine?.id || selectedRoutineId,
        progressScopeId: routine?.progressScopeId || selectedProgressScopeId,
      };
      const best = getBestCompatibleReference(compatibleRecentBySet, bestScope);
      const bestBySet = compatibleRecentBySet.map((entries) =>
        getBestCompatibleReference([entries], bestScope),
      );
      const latestReference = getLatestCompatibleReference(
        compatibleRecentBySet,
      );
      const currentRoutineId = String(routine?._id || routine?.id || "");
      const referenceSourceText = latestReference
        ? latestReference.routineId &&
          String(latestReference.routineId) !== currentRoutineId
          ? `Plan · ${latestReference.routineName || "otra rutina"}`
          : "Esta rutina"
        : "";
      const setupNoteEntry = localHistoryKeys
        .map((key) => historySetupNotes.get(key))
        .find(Boolean);
      const prSummary = best ? formatHistoryLift(best) : "";
      const savedSets = trainingEx?.sets || [];
      const savedPlanCount = trainingEx?.plannedSetCount;
      const setSlots =
        savedSets.length
          ? restoreRecordedSetSlots(
              savedSets,
              Math.max(savedPlanCount || 0, continuing && matchedSlot ? Number(matchedSlot.sets) || 3 : 0),
            )
          : savedSets;
      const sets = savedSets.length > 0
          ? setSlots.map((s, sIdx) => {
              const setId = s?.id || `${id}-set-${sIdx}`;
              const setType = getRecordedSeriesType(s, s ? trainingEx.seriesType : seriesType);
              const perSet = bestBySet[sIdx];
              const perSetSummary = perSet
                ? formatHistoryLift(perSet)
                : hasCompatibleHistory ? "" : s?.prSummary || "";
              const fallbackPrev = s
                ? `${formatEntryValue(s)} | ${formatShort(training?.date)}`
                : "Sin referencia";
              const recentEntries = compatibleRecentBySet[sIdx] || [];
              const previousByIndex = recentEntries.map((slot) => slot?.latest);
              const compareByIndex = recentEntries.map(
                (slot) => slot?.previous,
              );
              const legacyComplete = s && getCompletedHistorySetEntries(s, trainingEx).length > 0;
              const seedEntries = !s
                ? []
                : s.entries?.length
                  ? s.entries
                  : [{
                      id: s.id,
                      previousText: fallbackPrev,
                      kg: getEntryWeight(s) ?? "",
                      reps: getEntryReps(s) ?? "",
                      done: s.done,
                      completedAt: s.completedAt,
                    }];
              return {
                id: setId,
                seriesType: setType,
                prSummary: perSetSummary,
                prBranchLabel: perSet
                  ? getRemoteBranchLabel(perSet.branch, effectiveBranch)
                  : s?.prBranchLabel || "",
                entries: normalizeEntries({
                  entries: seedEntries.map((entry) => ({
                    ...entry,
                    done: entry.done ?? s?.done ?? legacyComplete,
                    savedReps: getEntryReps(entry),
                    userEdited: true,
                  })),
                  seriesType: setType,
                  setId,
                  fallbackPrev: buildPrevText(previousByIndex[0], fallbackPrev),
                  previousByIndex,
                  compareByIndex,
                  replaceHistory,
                }),
              };
            })
          : Array.from({ length: setsCount }).map((_, sIdx) => {
              const setId = `${id}-set-${sIdx}`;
              const perSet = bestBySet[sIdx];
              const perSetSummary = perSet ? formatHistoryLift(perSet) : "";
              const recentEntries = compatibleRecentBySet[sIdx] || [];
              const previousByIndex = recentEntries.map((slot) => slot?.latest);
              const compareByIndex = recentEntries.map(
                (slot) => slot?.previous,
              );
              const fallbackPrev = perSet
                ? formatHistoryLift(perSet)
                : best
                  ? formatHistoryLift(best)
                  : "Sin referencia";
              const defaultKg =
                seriesType === "serie"
                  ? (previousByIndex[0]?.weight ?? "")
                  : "";
              const defaultReps =
                seriesType === "serie"
                  ? (previousByIndex[0]?.reps ?? "")
                  : "";
              return {
                id: setId,
                prSummary: perSetSummary,
                prBranchLabel: perSet
                  ? getRemoteBranchLabel(perSet.branch, effectiveBranch)
                  : "",
                entries: normalizeEntries({
                  entries: [
                    {
                      previousText: buildPrevText(
                        previousByIndex[0],
                        fallbackPrev,
                      ),
                      kg: defaultKg,
                      reps: defaultReps,
                      done: false,
                    },
                  ],
                  seriesType,
                  setId,
                  fallbackPrev: buildPrevText(previousByIndex[0], fallbackPrev),
                  previousByIndex,
                  compareByIndex,
                  replaceHistory,
                }),
              };
            });
      const headerText = best
        ? `Aquí: ${formatHistoryLift(best)}`
        : "Sin referencia aquí";
      const globalPrText =
        globalBest &&
        (isBetterHistoryLift(globalBest, best) ||
          normalizeBranch(globalBest.branch) !==
            normalizeBranch(effectiveBranch))
          ? `Mejor global: ${formatEntryValue(globalBest)}${
              locationDisabled
                ? ""
                : ` · ${formatBranchLabel(globalBest.branch)}`
            }`
          : "";
      return {
        id,
        plannedSetCount: savedPlanCount,
        name: activeVariant?.name || ex.name || meta.name || "Ejercicio",
        order: currentOrder,
        plannedOrder,
        actualOrder: currentOrder,
        orderContext: getOrderContext(
          plannedOrder,
          currentOrder,
          ex.orderContext === "extra" || Boolean(ex.isExtra ?? routineSlot?.isExtra),
        ),
        prText: headerText,
        globalPrText,
        referenceSourceText,
        image: activeVariant?.image || ex.image || meta.image || "",
        imagePublicId:
          activeVariant?.imagePublicId ||
          ex.imagePublicId ||
          meta.imagePublicId ||
          "",
        muscle:
          activeVariant?.muscle ||
          ex.muscle ||
          ex.muscleGroup ||
          meta.muscle ||
          meta.muscleGroup ||
          "Sin grupo",
        primaryMuscleGroup:
          trainingEx?.primaryMuscleGroup ||
          meta.primaryMuscleGroup ||
          ex.muscleGroup ||
          ex.muscle ||
          "",
        primaryMuscles: trainingEx?.primaryMuscles || meta.primaryMuscles || [],
        secondaryMuscles:
          trainingEx?.secondaryMuscles || meta.secondaryMuscles || [],
        stabilizerMuscles:
          trainingEx?.stabilizerMuscles || meta.stabilizerMuscles || [],
        equipment: trainingEx?.equipment || meta.equipment || [],
        loadType: trainingEx?.loadType || ex.loadType || meta.loadType || "",
        ...weightConfig,
        bilateralImplementCount: Math.max(
          1,
          Number(catalogWeightConfig.implementCount || 1),
        ),
        isExtra: Boolean(ex.isExtra ?? routineSlot?.isExtra),
        supportsUnilateral,
        movementMode,
        seriesType,
        setupNote:
          trainingEx?.setupNote ?? setupNoteEntry?.note ?? ex.setupNote ?? "",
        prSummary,
        prWeight: best?.weight ?? null,
        variants,
        variantIndex,
        sets,
      };
    });
  };

  const applyHistoryToExercises = (
    list,
    _bestMap = historyBest,
    _bestBySetMap = historyBestBySet,
    _recentBySetMap = historyRecentBySet,
    seriesTypeMap = historySeriesTypeMap,
    sourceHistory = referenceHistoryTrainings,
    compatibleRecentBySetMap = historyCompatibleRecentBySet,
  ) =>
    (list || []).map((ex, idx) => {
      const id = ex.id || ex.exerciseId || slugify(ex.name || `ex-${idx}`);
      const keys = getExerciseKeys({
        ...ex,
        id,
        exerciseId: ex.exerciseId || ex.id,
      });
      const movementMode = normalizeMovementMode(ex.movementMode);
      const currentOrder = getExerciseOrder(ex, idx);
      const baseHistoryKeys = keys.map((key) =>
        getMovementHistoryKey(key, movementMode),
      );
      const muscleSequenceHistoryKeys = getMuscleSequenceHistoryKeys(
        { ...ex, id, exerciseId: ex.exerciseId || ex.id, movementMode },
        list,
      );
      const localHistoryKeys = muscleSequenceHistoryKeys.length
        ? muscleSequenceHistoryKeys
        : baseHistoryKeys;
      const findGlobalKey = (map) =>
        baseHistoryKeys.find((key) => map.has(key));
      const globalBestKey = findGlobalKey(historyGlobalBest);
      const globalBest = historyGlobalBest.get(globalBestKey);
      const compatibleHistoryKey = getCompatibleExerciseHistoryKeys(ex).find(
        (key) => compatibleRecentBySetMap.has(key),
      );
      const recentBySet =
        compatibleRecentBySetMap.get(compatibleHistoryKey) || [];
      const hasCompatibleHistory = compatibleHistoryKey !== undefined;
      const replaceHistory = hasCompleteHistory || hasCompatibleHistory;
      const bestScope = {
        routineId: selectedRoutineId,
        progressScopeId: selectedProgressScopeId,
      };
      const best = getBestCompatibleReference(recentBySet, bestScope);
      const bestBySet = recentBySet.map((entries) =>
        getBestCompatibleReference([entries], bestScope),
      );
      const latestReference = getLatestCompatibleReference(recentBySet);
      const referenceSourceText = latestReference
        ? latestReference.routineId &&
          String(latestReference.routineId) !== String(selectedRoutineId || "")
          ? `Plan · ${latestReference.routineName || "otra rutina"}`
          : "Esta rutina"
        : replaceHistory ? "" : ex.referenceSourceText || "";
      const seriesTypeEntry = localHistoryKeys
        .map((key) => seriesTypeMap?.get(key))
        .find(Boolean);
      const setupNoteEntry = localHistoryKeys
        .map((key) => historySetupNotes.get(key))
        .find(Boolean);
      const historySeriesType = seriesTypeEntry?.type || null;
      const inferredSeriesType = inferSeriesTypeFromSets(ex.sets);
      const shouldReloadInputs = Boolean(ex.reloadMovementHistory);
      const latestHistory = shouldReloadInputs
        ? findLatestHistoryExerciseSnapshot(
            sourceHistory,
            getCompatibleExerciseHistoryKeys(ex),
            movementMode,
            historyBranchFilter,
            { beforeDate: sessionDate, excludeTrainingId: editingId || "" },
          )
        : null;
      const latestExercise = latestHistory?.exercise || null;
      const latestSeriesType =
        latestExercise?.seriesType ||
        latestExercise?.sets?.[0]?.seriesType ||
        inferSeriesTypeFromSets(latestExercise?.sets);
      const seriesType = normalizeSeriesType(
        shouldReloadInputs
          ? latestSeriesType ||
              historySeriesType ||
              ex.seriesType ||
              inferredSeriesType
          : ex.seriesType ||
              (inferredSeriesType && inferredSeriesType !== "serie"
                ? inferredSeriesType
                : null) ||
              historySeriesType ||
              inferredSeriesType,
      );
      const prSummary = best
        ? formatHistoryLift(best)
        : shouldReloadInputs || replaceHistory
          ? ""
          : ex.prSummary || "";
      const prText = best
        ? `Aquí: ${formatHistoryLift(best)}`
        : !shouldReloadInputs && !replaceHistory && ex.prText?.startsWith("Aquí:")
          ? ex.prText
          : "Sin referencia aquí";
      const globalPrText =
        globalBest &&
        (isBetterHistoryLift(globalBest, best) ||
          normalizeBranch(globalBest.branch) !==
            normalizeBranch(effectiveBranch))
          ? `Mejor global: ${formatEntryValue(globalBest)}${
              locationDisabled
                ? ""
                : ` · ${formatBranchLabel(globalBest.branch)}`
            }`
          : ex.globalPrText || "";
      const sourceSets =
        shouldReloadInputs && latestExercise?.sets?.length
          ? restoreRecordedSetSlots(
              latestExercise.sets,
              Number(latestExercise.plannedSetCount) || 0,
            )
          : ex.sets || [];
      const sets = sourceSets.map((recordedSet, sIdx) => {
        const set = recordedSet || {};
        const setType = getRecordedSeriesType(
          set,
          shouldReloadInputs && recordedSet && latestExercise ? latestExercise.seriesType : seriesType,
        );
        const setId = `${id}-${movementMode}-set-${sIdx}`;
        const perSet = bestBySet[sIdx];
        const perSetSummary = perSet
          ? formatHistoryLift(perSet)
          : shouldReloadInputs || replaceHistory
            ? ""
            : set.prSummary || "";
        const recentEntries =
          shouldReloadInputs && !latestExercise ? [] : recentBySet[sIdx] || [];
        const previousByIndex = recentEntries.map((slot) => slot?.latest);
        const compareByIndex = recentEntries.map((slot) => slot?.previous);
        const fallbackPrev = perSet
          ? formatHistoryLift(perSet)
          : best
            ? formatHistoryLift(best)
            : "Sin referencia";
        const sourceEntries =
          shouldReloadInputs && !latestExercise
            ? []
            : Array.isArray(set.entries)
              ? set.entries
              : set.entries && typeof set.entries === "object"
                ? [set.entries]
                : set.weightKg != null || set.reps != null
                  ? [set]
                  : [];
        const seedEntries = shouldReloadInputs
          ? seedEntriesFromHistory({
              setId,
              seriesType: setType,
              sourceEntries,
              sourceDate: latestHistory?.date,
              previousByIndex,
              perSet: latestExercise ? perSet : null,
              best: latestExercise ? best : null,
              fallbackPrev,
            })
          : Array.isArray(set.entries) && set.entries.length
            ? set.entries
            : [
                {
                  id: set.id,
                  previousText: set.previousText,
                  kg: set.kg ?? set.weightKg ?? "",
                  reps: set.reps ?? "",
                  done: set.done ?? false,
                },
              ];
        return {
          ...set,
          seriesType: setType,
          id: setId,
          done: false,
          prSummary: perSetSummary,
          prBranchLabel: perSet
            ? getRemoteBranchLabel(perSet.branch, effectiveBranch)
            : set.prBranchLabel || "",
          entries: normalizeEntries({
            entries: seedEntries,
            seriesType: setType,
            setId,
            fallbackPrev: buildPrevText(previousByIndex[0], fallbackPrev),
            previousByIndex,
            compareByIndex,
            replaceHistory,
          }),
        };
      });
      return {
        ...ex,
        id,
        order: currentOrder,
        actualOrder: ex.startedOrder || currentOrder,
        plannedOrder: getPlannedExerciseOrder(ex, idx),
        orderContext: getOrderContext(
          getPlannedExerciseOrder(ex, idx),
          ex.startedOrder || currentOrder,
          Boolean(ex.isExtra),
        ),
        reloadMovementHistory: undefined,
        movementMode,
        seriesType,
        setupNote: ex.setupNoteEdited
          ? ex.setupNote
          : (latestExercise?.setupNote ??
            setupNoteEntry?.note ??
            ex.setupNote ??
            ""),
        weightBasis: ex.weightBasis,
        barWeightKg: Number(ex.barWeightKg || 0),
        implementCount: Math.max(1, Number(ex.implementCount || 1)),
        prSummary,
        prWeight: best?.weight ?? (replaceHistory ? null : ex.prWeight) ?? null,
        prText,
        globalPrText,
        referenceSourceText,
        sets,
      };
    });

  const applyExerciseOrder = (nextOrder) => {
    const orderedExercises = (nextOrder || []).map((ex, idx) => ({
      ...ex,
      order: idx + 1,
      actualOrder: idx + 1,
      plannedOrder: getPlannedExerciseOrder(ex, idx),
      orderContext: getOrderContext(
        getPlannedExerciseOrder(ex, idx),
        idx + 1,
        Boolean(ex.isExtra),
      ),
      reloadMovementHistory: !exerciseHasUserInput(ex),
    }));
    const matchingHistory = filterHistoryByMuscleSequences(
      historyTrainings,
      orderedExercises,
    );
    return applyHistoryToExercises(
      orderedExercises,
      computeBestFromHistory(matchingHistory, historyBranchFilter),
      computeBestBySetFromHistory(matchingHistory, historyBranchFilter),
      computeRecentBySetFromHistory(matchingHistory, historyBranchFilter),
      computeLatestSeriesTypeFromHistory(
        matchingHistory,
        selectedRoutineId,
        historyBranchFilter,
      ),
      referenceHistoryTrainings,
    );
  };

  useEffect(() => {
    if (!removedExerciseIds.length) return;
    const removed = new Set(removedExerciseIds);
    setExercises((current) => {
      const filtered = current.filter(
        (exercise) => !removed.has(String(exercise.id || "")),
      );
      if (filtered.length === current.length) return current;
      return filtered.map((exercise, index) => ({
        ...exercise,
        order: index + 1,
        actualOrder: index + 1,
      }));
    });
  }, [exercises, removedExerciseIds]);

  const mergeRoutineIntoActiveExercises = (currentList = [], routine) => {
    const routineTemplate = buildExercisesForRoutine(
      routine,
      null,
      historyBest,
      historyBestBySet,
      historyRecentBySet,
      historySeriesTypeMap,
    ).filter(
      (exercise) =>
        !isRemovedRoutineExercise(exercise, removedExerciseIdsRef.current),
    );
    if (!routineTemplate.length) {
      return {
        exercises: currentList,
        added: 0,
        removed: 0,
        keptRemoved: 0,
        resized: 0,
        reordered: 0,
      };
    }

    const currentByKey = new Map();
    currentList.forEach((ex) => {
      getExerciseKeys(ex).forEach((key) => {
        if (key && !currentByKey.has(key)) currentByKey.set(key, ex);
      });
    });

    const used = new Set();
    let added = 0;
    let resized = 0;
    let reordered = 0;
    const merged = routineTemplate.map((template, idx) => {
      const match =
        [template, ...(template.variants || [])]
          .flatMap((candidate) => getExerciseKeys(candidate))
          .map((key) => currentByKey.get(key))
          .find((candidate) => candidate && !used.has(candidate.id)) || null;
      if (!match) {
        added += 1;
        return template;
      }
      used.add(match.id);
      const movementConfig = getRoutineMovementConfig(
        routine?.exercises || [],
        template,
      );
      const mergedSets = match.setsRemovedForSession
        ? match.sets
        : mergeSetsToRoutineCount(match.sets || [], template.sets || []);
      if ((match.sets || []).length !== mergedSets.length) resized += 1;
      const nextPlannedOrder = template.plannedOrder || idx + 1;
      if (getPlannedExerciseOrder(match) !== nextPlannedOrder) reordered += 1;
      const variantIndex = (template.variants || []).findIndex(
        (variant) => variant.exerciseId === match.id,
      );
      const activeVariant =
        variantIndex >= 0 ? template.variants[variantIndex] : null;
      return {
        ...template,
        ...match,
        name: activeVariant?.name || template.name,
        muscle: activeVariant?.muscle || template.muscle,
        image: activeVariant?.image || template.image,
        imagePublicId: activeVariant?.imagePublicId || template.imagePublicId,
        variants: template.variants,
        variantIndex: variantIndex >= 0 ? variantIndex : template.variantIndex,
        supportsUnilateral: movementConfig.supportsUnilateral,
        movementMode: movementConfig.supportsUnilateral
          ? normalizeMovementMode(match.movementMode || template.movementMode)
          : "bilateral",
        isExtra: Boolean(template.isExtra),
        removedFromRoutine: false,
        plannedOrder: nextPlannedOrder,
        order: template.order || idx + 1,
        actualOrder:
          match.startedOrder || match.actualOrder || nextPlannedOrder,
        prText: template.prText,
        globalPrText: template.globalPrText,
        prSummary: template.prSummary,
        prWeight: template.prWeight,
        sets: mergedSets,
      };
    });

    let removed = 0;
    let keptRemoved = 0;
    const orphaned = currentList
      .filter((ex) => !used.has(ex.id))
      .map((ex) => {
        const shouldKeep =
          exerciseHasInput(ex) ||
          ex.startedOrder ||
          activeExerciseId === ex.id ||
          timingSummary.exerciseDurations.has(ex.id);
        if (!shouldKeep) {
          removed += 1;
          return null;
        }
        keptRemoved += 1;
        return {
          ...ex,
          isExtra: true,
          removedFromRoutine: true,
          orderContext: "extra",
        };
      })
      .filter(Boolean);

    return {
      exercises: applyHistoryToExercises(
        [...merged, ...orphaned],
        historyBest,
        historyBestBySet,
        historyRecentBySet,
        historySeriesTypeMap,
      ),
      added,
      removed,
      keptRemoved,
      resized,
      reordered,
    };
  };

  const handleMoveExercise = (exerciseId, direction) => {
    setExercises((prev) => {
      const currentIndex = prev.findIndex((ex) => ex.id === exerciseId);
      const nextIndex = currentIndex + direction;
      if (currentIndex < 0 || nextIndex < 0 || nextIndex >= prev.length) {
        return prev;
      }
      const nextOrder = [...prev];
      const [item] = nextOrder.splice(currentIndex, 1);
      nextOrder.splice(nextIndex, 0, item);
      return applyExerciseOrder(nextOrder);
    });
  };

  const focusExerciseBelowToolbar = useCallback(
    (exerciseId, { delay = 320, setId = "", highlight = false } = {}) => {
      if (typeof document === "undefined" || typeof window === "undefined") {
        return;
      }
      if (exerciseFocusTimerRef.current) {
        window.clearTimeout(exerciseFocusTimerRef.current);
      }
      exerciseFocusTimerRef.current = window.setTimeout(
        () => {
          exerciseFocusTimerRef.current = null;
          const exerciseElement = Array.from(
            document.querySelectorAll("[data-exercise-id]"),
          ).find(
            (element) =>
              String(element.dataset.exerciseId) === String(exerciseId) &&
              element.getClientRects().length > 0,
          );
          if (!exerciseElement) return;

          const setElement = setId
            ? Array.from(
                exerciseElement.querySelectorAll("[data-set-id]"),
              ).find(
                (element) => String(element.dataset.setId) === String(setId),
              )
            : null;
          const target = setElement || exerciseElement;
          const visibleToolbar = [
            document.querySelector("[data-training-header]"),
            document.querySelector("[data-training-session-bar]"),
          ].find((element) => {
            if (
              !element ||
              element.getClientRects().length === 0 ||
              window.getComputedStyle(element).visibility === "hidden"
            ) {
              return false;
            }
            const rect = element.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < window.innerHeight;
          });
          const toolbarRect = visibleToolbar?.getBoundingClientRect();
          const toolbarStyle = visibleToolbar
            ? window.getComputedStyle(visibleToolbar)
            : null;
          const toolbarBottom = toolbarRect
            ? toolbarStyle?.position === "sticky"
              ? Math.max(
                  0,
                  (Number.parseFloat(toolbarStyle.top) || 0) +
                    toolbarRect.height,
                )
              : Math.max(0, toolbarRect.bottom)
            : 0;
          const topGap = window.matchMedia("(min-width: 768px)").matches
            ? 18
            : 12;
          const targetTop =
            target.getBoundingClientRect().top +
            window.scrollY -
            toolbarBottom -
            topGap;

          window.scrollTo({
            top: Math.max(0, targetTop),
            behavior: reduceMotion ? "auto" : "smooth",
          });

          if (
            highlight &&
            !reduceMotion &&
            typeof target.animate === "function"
          ) {
            target.animate(
              [
                { boxShadow: "0 0 0 0 rgba(24,25,24,0)" },
                { boxShadow: "0 0 0 3px rgba(24,25,24,0.38)" },
                { boxShadow: "0 0 0 0 rgba(24,25,24,0)" },
              ],
              { duration: 700, easing: "ease-out" },
            );
          }
        },
        reduceMotion ? Math.min(delay, 80) : delay,
      );
    },
    [reduceMotion],
  );

  const handleToggleExercise = useCallback(
    (exerciseId) => {
      const willOpen = expandedExerciseId !== exerciseId;
      setExpandedExerciseId(willOpen ? exerciseId : "");
      if (willOpen) {
        focusExerciseBelowToolbar(exerciseId, { delay: 340 });
      } else if (exerciseFocusTimerRef.current) {
        window.clearTimeout(exerciseFocusTimerRef.current);
        exerciseFocusTimerRef.current = null;
      }
    },
    [expandedExerciseId, focusExerciseBelowToolbar],
  );

  useEffect(
    () => () => {
      if (exerciseFocusTimerRef.current) {
        window.clearTimeout(exerciseFocusTimerRef.current);
      }
    },
    [],
  );

  const handleStartExerciseNow = (exerciseId, { silent = false } = {}) => {
    const now = Date.now();
    setExercises((previous) =>
      markExerciseStartedInPlace(previous, exerciseId),
    );
    if (activeExerciseId === exerciseId && isRunning) {
      if (!silent) toast.message("Este ejercicio ya esta en curso.");
      return;
    }
    if (autoFlowTargetRef.current || autoFlowPromptRef.current) {
      updateAutoFlowTarget(null);
      updateAutoFlowPrompt(null);
    }
    const wasResting = restEventOpenRef.current;
    restEventOpenRef.current = false;
    if (wasResting) {
      setRestTimerRunning(false);
      setRestDeadlineMs(null);
      updateAutoFlowTarget(null);
    }
    setTimeEvents((prev) => [
      ...prev,
      ...(wasResting ? [createTimeEvent("rest_end", null, now)] : []),
      ...(!isRunning
        ? [
            createTimeEvent(
              prev.length ? "session_resume" : "session_start",
              null,
              now,
            ),
          ]
        : []),
      createTimeEvent("exercise_selected", exerciseId, now),
    ]);
    lastUpdateRef.current = now;
    setNowMs(now);
    setIsRunning(true);
    setHasStarted(true);
    setExpandedExerciseId(exerciseId);
    if (!silent) {
      focusExerciseBelowToolbar(exerciseId, {
        delay: 360,
        highlight: true,
      });
    }
  };

  const completeAutoFlow = () => {
    const pendingTarget = autoFlowTargetRef.current;
    if (!pendingTarget || autoFlowPromptRef.current) return;
    if (!autoFlowEnabledRef.current) return;

    const destination = findAutoFlowDestination(
      exercisesRef.current,
      pendingTarget.exerciseId,
    );
    if (!destination) return;
    updateAutoFlowPrompt(destination);
    setRestTimerOpen(true);
    setRestTimerMinimized(false);
  };
  completeAutoFlowRef.current = completeAutoFlow;

  const beginFlowDestination = (destination) => {
    if (!destination || destination.type === "complete") return;
    const destinationExercise = exercisesRef.current.find(
      (exercise) =>
        String(exercise.id) === String(destination.exerciseId || ""),
    );
    const destinationSet =
      destination.type === "set"
        ? (destinationExercise?.sets || []).find(
            (set) => String(set.id) === String(destination.setId || ""),
          )
        : (destinationExercise?.sets || []).find((set) => !isSetDone(set));
    const now = Date.now();

    if (destination.type === "exercise") {
      handleStartExerciseNow(destination.exerciseId, { silent: true });
    } else {
      setExpandedExerciseId(destination.exerciseId);
    }
    if (destinationSet) {
      setTimeEvents((prev) => [
        ...prev,
        createTimeEvent("set_start", destination.exerciseId, now, {
          setId: destinationSet.id,
          source: "manual",
        }),
      ]);
    }

    focusExerciseBelowToolbar(destination.exerciseId, {
      delay: 380,
      highlight: true,
    });
  };

  const handleConfirmAutoFlowAdvance = (destination) => {
    if (!autoFlowTargetRef.current || !destination) return;
    updateAutoFlowPrompt(null);
    updateAutoFlowTarget(null);
    setRestTimerOpen(false);
    setRestTimerMinimized(true);
    setRestTimerStarted(false);
    setRestRemainingSeconds(restDurationSeconds);
    setRestDeadlineMs(null);

    beginFlowDestination(destination);
    if (isAdmin) {
      const messages = {
        complete: "Todas las series de la rutina están completas.",
        exercise: "Siguiente ejercicio preparado.",
        set: "Siguiente serie iniciada.",
      };
      toast.success(messages[destination.type]);
    }
  };

  const loadTrainingForDate = async (
    date,
    routineId,
    bestMap = historyBest,
    bestBySetMap = historyBestBySet,
    recentBySetMap = historyRecentBySet,
    seriesTypeMap = historySeriesTypeMap,
    options = {},
  ) => {
    const {
      requestId = null,
      promptForExisting = false,
      compatibleRecentBySetMap = historyCompatibleRecentBySet,
    } = options;
    const isCurrentRequest = () =>
      requestId == null || routineLoadRequestRef.current === requestId;
    if (!allRoutineOptions.length || !routineId) {
      if (isCurrentRequest()) setExercises([]);
      return;
    }
    const routine = allRoutineOptions.find((r) => r.id === routineId);
    if (!routine) {
      if (isCurrentRequest()) setExercises([]);
      return;
    }
    try {
      const resp = await api.getTrainings({
        athleteId: dataOwnerId,
        from: date,
        to: date,
        limit: 1,
        fields:
          "date,routineId,routineName,updatedAt,progressScopeId,orderSignature,branch,durationSeconds,timeEvents,exerciseDurations,exercises.exerciseId,exercises.exerciseName,exercises.muscleGroup,exercises.order,exercises.plannedOrder,exercises.actualOrder,exercises.orderContext,exercises.movementMode,exercises.seriesType,exercises.plannedSetCount,exercises.setupNote,exercises.loadType,exercises.weightBasis,exercises.barWeightKg,exercises.implementCount,exercises.sets.order,exercises.sets.seriesType,exercises.sets.weightKg,exercises.sets.reps,exercises.sets.done,exercises.sets.entries.weightKg,exercises.sets.entries.reps,exercises.sets.entries.done,exercises.sets.entries.completedAt,exercises.sets.entries.previousText",
        meta: false,
        routineId: routine.id,
      });
      const list = Array.isArray(resp) ? resp : resp?.items || [];
      const trainingMatch = list.find((t) => {
        if (!t) return false;
        if (t.date !== date) return false;
        if (routine.id && t.routineId) return t.routineId === routine.id;
        return true;
      });
      if (!isCurrentRequest()) return;
      if (trainingMatch && promptForExisting) {
        setPendingSameDayTraining({
          training: trainingMatch,
          routine,
          bestMap,
          bestBySetMap,
          recentBySetMap,
          seriesTypeMap,
          compatibleRecentBySetMap,
        });
        setExercises(
          buildExercisesForRoutine(
            routine.raw,
            null,
            bestMap,
            bestBySetMap,
            recentBySetMap,
            seriesTypeMap,
            false,
            compatibleRecentBySetMap,
          ),
        );
        setDurationSeconds(0);
        setTimeEvents([]);
        return;
      }
      setPendingSameDayTraining(null);
      setExercises(
        buildExercisesForRoutine(
          routine.raw,
          trainingMatch,
          bestMap,
          bestBySetMap,
          recentBySetMap,
          seriesTypeMap,
          false,
          compatibleRecentBySetMap,
        ),
      );
      setDurationSeconds(Number(trainingMatch?.durationSeconds) || 0);
      const loadedEvents = normalizeTimeEvents(trainingMatch?.timeEvents);
      setTimeEvents(
        loadedEvents.length
          ? loadedEvents
          : buildFallbackTimeEvents(trainingMatch?.durationSeconds),
      );
    } catch (e) {
      if (!isCurrentRequest()) return;
      if (e?.status === 401) return;
      console.warn("No se pudo cargar entrenamiento previo", e);
      setPendingSameDayTraining(null);
      setDurationSeconds(0);
      setTimeEvents([]);
      setExercises(
        buildExercisesForRoutine(
          routine.raw,
          null,
          bestMap,
          bestBySetMap,
          recentBySetMap,
          seriesTypeMap,
          false,
          compatibleRecentBySetMap,
        ),
      );
    }
  };

  const loadTrainingById = async (id, { readOnly = false, preserveOnFailure = false } = {}) => {
    if (!id) return;
    const requestId = routineLoadRequestRef.current + 1;
    routineLoadRequestRef.current = requestId;
    setLoadingTraining(true);
    try {
      const training = await api.getTraining(id);
      if (requestId !== routineLoadRequestRef.current) return;
      const routineId = training.routineId || allRoutineOptions[0]?.id;
      const routine =
        allRoutineOptions.find((r) => r.id === routineId) ||
        allRoutineOptions[0];
      if (!routine) throw new Error("No hay una rutina asociada al registro.");
      historyEditRef.current = {
        requestId: createTrainingRequestId(),
        expectedUpdatedAt: training.updatedAt || null,
      };
      setHistoryWriteConflict(false);
      const branch = normalizeBranch(training.branch || routine.location);
      setCompletionPageOpen(false);
      setSelectedBranch(branch);
      setSessionDate(training.date);
      setSelectedRoutineId(routine.id);
      setSelectedRoutine(routine);
      setSelectedPlanContext(
        training.trainingPlanId
          ? {
              planId: String(training.trainingPlanId),
              slotId: String(training.trainingPlanSlotId || ""),
            }
          : null,
      );
      setIsEditing(true);
      setIsHistoryReadOnly(readOnly);
      const historyResult = await loadHistoryForRoutine(routine.id, {
        commit: false,
        planId: training.trainingPlanId || "",
      });
      if (requestId !== routineLoadRequestRef.current) return;
      const hist = historyResult.routineHistory;
      loadedHistoryRoutineRef.current = routine.id;
      setHistoryTrainings(hist);
      setPlanHistoryTrainings(historyResult.planHistory);
      setCompleteHistoryScope(historyResult.complete
        ? { routineId: routine.id, planId: historyResult.historyPlanId }
        : null);
      const matchingHist = filterHistoryByOrderSignature(
        hist,
        getTrainingOrderSignature(training),
      );
      const bestMap = computeBestFromHistory(matchingHist, branch);
      const bestBySetMap = computeBestBySetFromHistory(matchingHist, branch);
      const recentBySetMap = computeRecentBySetFromHistory(
        matchingHist,
        branch,
      );
      const seriesTypeMap = computeLatestSeriesTypeFromHistory(
        matchingHist,
        routine.id,
        branch,
      );
      const compatibleRecentMap = computeCompatibleRecentBySet(
        [...hist, ...historyResult.planHistory],
        { branch, beforeDate: training.date, excludeTrainingId: training._id || id },
      );
      const loadedExercises = buildExercisesForRoutine(
        routine.raw,
        training,
        bestMap,
        bestBySetMap,
        recentBySetMap,
        seriesTypeMap,
        false,
        compatibleRecentMap,
      );
      clearRemovalUndo();
      historyEditRef.current.plannedSetCount = training.plannedSetCount;
      historyEditRef.current.visibleSetCount = loadedExercises.reduce(
        (count, exercise) => count + exercise.sets.length,
        0,
      );
      setExercises(loadedExercises);
      if (training.durationSeconds)
        setDurationSeconds(training.durationSeconds);
      const loadedEvents = normalizeTimeEvents(training.timeEvents);
      setTimeEvents(
        loadedEvents.length
          ? loadedEvents
          : buildFallbackTimeEvents(training.durationSeconds),
      );
    } catch (e) {
      if (requestId !== routineLoadRequestRef.current) return;
      if (e?.status === 401) return;
      if (preserveOnFailure) {
        toast.error("No se pudo cargar la versión guardada. Tus cambios siguen en pantalla.");
        return;
      }
      console.warn("No se pudo cargar el entrenamiento a editar", e);
      if (typeof localStorage !== "undefined")
        localStorage.removeItem("edit_training_id");
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem("view_training_id");
        localStorage.removeItem("view_training_date");
      }
      setEditingId("");
      setIsEditing(false);
      setIsHistoryReadOnly(false);
      if (readOnly) {
        resetStateRef.current?.();
        toast.error("La sesión consultada ya no está disponible.");
        return;
      }
      // fallback: cargar rutina inicial en la fecha actual
      const routine =
        allRoutineOptions.find((r) => r.id === selectedRoutineId) ||
        allRoutineOptions[0];
      if (routine) {
        await loadHistoryForRoutine(routine.id);
        await loadTrainingForDate(sessionDate, routine.id);
      }
    } finally {
      if (requestId === routineLoadRequestRef.current) {
        setLoadingTraining(false);
      }
    }
  };
  const loadHistoryForRoutine = async (_routineId, options = {}) => {
    const {
      commit = true,
      planContext = selectedPlanContext,
      planId = "",
    } = options;
    const routine =
      allRoutineOptions.find((item) => item.id === _routineId) ||
      routineOptions.find((item) => item.id === _routineId);
    const progressScopeId =
      routine?.progressScopeId || routine?.raw?.progressScopeId || "";
    const historyPlanId =
      String(planId || "") || resolveHistoryPlanId(routine, planContext);
    const splitHistory = (items = []) => {
      const routineHistory = progressScopeId
        ? items.filter(
            (training) => training.progressScopeId === progressScopeId,
          )
        : items.filter((training) => training.routineId === _routineId);
      const planHistory = historyPlanId
        ? items.filter(
            (training) =>
              String(training.trainingPlanId || "") === historyPlanId,
          )
        : [];
      return { routineHistory, planHistory, historyPlanId };
    };
    try {
      let resp;
      try {
        resp = await loadAllTrainingHistory(api.getTrainings, {
          athleteId: dataOwnerId,
          fields:
            "date,routineId,routineName,trainingPlanId,trainingPlanSlotId,progressScopeId,orderSignature,branch,exercises.exerciseId,exercises.exerciseName,exercises.muscleGroup,exercises.order,exercises.plannedOrder,exercises.actualOrder,exercises.orderContext,exercises.movementMode,exercises.seriesType,exercises.plannedSetCount,exercises.setupNote,exercises.loadType,exercises.weightBasis,exercises.barWeightKg,exercises.implementCount,exercises.sets.order,exercises.sets.seriesType,exercises.sets.weightKg,exercises.sets.reps,exercises.sets.done,exercises.sets.entries.weightKg,exercises.sets.entries.reps,exercises.sets.entries.done,exercises.sets.entries.completedAt,exercises.sets.entries.previousText",
          progressScopeId,
          includeTrainingPlanId: historyPlanId,
        });
      } catch (projectionError) {
        console.warn(
          "No se pudo cargar historial optimizado, intentando historial completo",
          projectionError,
        );
        resp = await loadAllTrainingHistory(api.getTrainings, {
          athleteId: dataOwnerId,
          fields:
            "date,routineId,routineName,trainingPlanId,trainingPlanSlotId,progressScopeId,orderSignature,branch,exercises",
          progressScopeId,
          includeTrainingPlanId: historyPlanId,
        });
      }
      const result = { ...splitHistory(resp), complete: true };
      if (commit) {
        loadedHistoryRoutineRef.current = _routineId;
        setHistoryTrainings(result.routineHistory);
        setPlanHistoryTrainings(result.planHistory);
        setCompleteHistoryScope({ routineId: _routineId, planId: historyPlanId });
      }
      return result;
    } catch (e) {
      console.warn("No se pudo cargar historial general", e);
      if (commit) setCompleteHistoryScope(null);
      if (Array.isArray(trainings) && trainings.length) {
        const result = splitHistory(trainings);
        if (commit) {
          loadedHistoryRoutineRef.current = _routineId;
          setHistoryTrainings(result.routineHistory);
          setPlanHistoryTrainings(result.planHistory);
        }
        return result;
      }
      if (commit) {
        loadedHistoryRoutineRef.current = _routineId;
        setHistoryTrainings([]);
        setCompleteHistoryScope(null);
        setPlanHistoryTrainings([]);
      }
      return { routineHistory: [], planHistory: [], historyPlanId };
    }
  };

  loadTrainingByIdRef.current = loadTrainingById;
  loadHistoryForRoutineRef.current = loadHistoryForRoutine;
  mergeRoutineIntoActiveExercisesRef.current = mergeRoutineIntoActiveExercises;
  applyHistoryToExercisesRef.current = applyHistoryToExercises;
  buildExercisesForRoutineRef.current = buildExercisesForRoutine;

  useEffect(() => {
    if (!allRoutineOptions.length) return;
    if (initializedTrainingScreen.current) return;
    initializedTrainingScreen.current = true;
    const viewId =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("view_training_id")
        : "";
    const viewDate =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("view_training_date")
        : "";
    const editId =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("edit_training_id")
        : "";
    const editDate =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("edit_training_date")
        : "";
    if (viewId) {
      setEditingId(viewId);
      (async () => {
        await loadTrainingByIdRef.current?.(viewId, { readOnly: true });
        if (viewDate) setSessionDate(viewDate);
      })();
    } else if (editId) {
      setEditingId(editId);
      (async () => {
        await loadTrainingByIdRef.current?.(editId);
        if (editDate) setSessionDate(editDate);
      })();
    } else {
      setIsEditing(false);
      setIsHistoryReadOnly(false);
      // esperar a que el usuario seleccione rutina
      setSelectedRoutineId(null);
      setSelectedRoutine(null);
      setExercises([]);
      setHistoryTrainings([]);
      setCompleteHistoryScope(null);
      setPlanHistoryTrainings([]);
      setDurationSeconds(0);
      setIsRunning(false);
    }
  }, [allRoutineOptions]);

  useEffect(() => {
    if (!selectedRoutineId) return;
    if (loadedHistoryRoutineRef.current === selectedRoutineId) return;
    if (loadingTraining) return;
    loadHistoryForRoutineRef.current?.(selectedRoutineId);
  }, [selectedRoutineId, loadingTraining]);

  useEffect(() => {
    if (!selectedRoutineId || !routineOptions.length) return;
    const latestRoutine = routineOptions.find(
      (r) => r.id === selectedRoutineId,
    );
    if (!latestRoutine) return;
    const previousRaw = selectedRoutine?.raw;
    const previousDefinition = previousRaw
      ? getRoutineDefinitionSignature(previousRaw)
      : "";
    const latestDefinition = getRoutineDefinitionSignature(
      latestRoutine.raw || {},
    );
    setSelectedRoutine((current) =>
      current?.raw === latestRoutine.raw ? current : latestRoutine,
    );
    const routineExercises = latestRoutine.raw?.exercises || [];
    if (!routineExercises.length) return;
    if (!exercisesRef.current.length) return;
    // Context refreshes can recreate the routine object without changing it.
    // Only merge a real template edit; otherwise a session-only deletion would
    // be immediately reinserted when the exercise count changes.
    if (previousDefinition === latestDefinition) return;

    let shouldNotify = false;
    if (typeof localStorage !== "undefined") {
      try {
        const rawMarker = localStorage.getItem(
          ROUTINE_UPDATED_DURING_TRAINING_KEY,
        );
        const marker = rawMarker ? JSON.parse(rawMarker) : null;
        shouldNotify = marker?.routineId === selectedRoutineId;
        if (shouldNotify) {
          localStorage.removeItem(ROUTINE_UPDATED_DURING_TRAINING_KEY);
        }
      } catch {
        localStorage.removeItem(ROUTINE_UPDATED_DURING_TRAINING_KEY);
      }
    }

    setExercises((prev) => {
      const result = mergeRoutineIntoActiveExercisesRef.current(
        prev,
        latestRoutine.raw,
      );
      if (shouldNotify) {
        const details = [];
        if (result.added) details.push(`${result.added} agregados`);
        if (result.resized)
          details.push(`${result.resized} con series ajustadas`);
        if (result.reordered) details.push(`${result.reordered} reordenados`);
        if (result.removed) details.push(`${result.removed} quitados`);
        if (result.keptRemoved)
          details.push(`${result.keptRemoved} mantenidos por tener datos`);
        toast.success(
          details.length
            ? `Rutina actualizada: ${details.join(", ")}.`
            : "Rutina actualizada. Tus registros se mantuvieron.",
        );
      }
      return result.exercises;
    });
  }, [selectedRoutineId, routineOptions, selectedRoutine]);

  useEffect(() => {
    const needsRoutineHistory = !historyTrainings.length;
    const needsPlanHistory =
      Boolean(selectedHistoryPlanId) && !planHistoryTrainings.length;
    if (!needsRoutineHistory && !needsPlanHistory) return;
    if (!selectedRoutineId) return;
    if (!trainings.length) return;
    if (needsRoutineHistory) {
      const scopedTrainings = selectedProgressScopeId
        ? trainings.filter(
            (training) => training.progressScopeId === selectedProgressScopeId,
          )
        : trainings.filter(
            (training) => training.routineId === selectedRoutineId,
          );
      if (scopedTrainings.length) setHistoryTrainings(scopedTrainings);
    }
    if (needsPlanHistory) {
      const scopedPlanTrainings = trainings.filter(
        (training) =>
          String(training.trainingPlanId || "") === selectedHistoryPlanId,
      );
      if (scopedPlanTrainings.length)
        setPlanHistoryTrainings(scopedPlanTrainings);
    }
  }, [
    trainings,
    historyTrainings.length,
    planHistoryTrainings.length,
    selectedRoutineId,
    selectedProgressScopeId,
    selectedHistoryPlanId,
  ]);

  useEffect(() => {
    if (!allRoutineOptions.length || isEditing || selectedRoutineId) return;
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(TRAINING_PLAN_ROUTINE_INTENT_KEY);
    if (!raw) return;
    let intent;
    try {
      intent = JSON.parse(raw);
    } catch {
      // Ignore stale or malformed navigation intents.
    }
    const routine = allRoutineOptions.find(
      (item) => String(item.id) === String(intent?.routineId),
    );
    const isCurrent =
      Date.now() - Number(intent?.createdAt || 0) <= 5 * 60 * 1000;
    const shouldStart = intent?.startStandalone || intent?.startSession;
    if (
      isCurrent &&
      routine &&
      shouldStart &&
      (!branchReady || !remoteDraftLookupComplete || loadingTraining ||
        (intent.startSession && trainingPlanLoading))
    ) {
      return;
    }
    localStorage.removeItem(TRAINING_PLAN_ROUTINE_INTENT_KEY);
    if (!isCurrent || !routine) return;

    if (shouldStart) {
      const snapshot = selectTrainingDraftForOwner(
        localStorage.getItem(SNAPSHOT_KEY),
        remoteDraftSnapshot,
        { user: authUser, athlete: coachAthlete, ownerId: draftOwnerId },
      );
      const hasResumableDraft =
        snapshot &&
        allRoutineOptions.some(
          (option) => option.id === snapshot.selectedRoutineId,
        );
      const matchesActivePlan = String(activeTrainingPlan?._id || activeTrainingPlan?.id || "") === String(intent.planId);
      if (!hasResumableDraft && (intent.startStandalone || matchesActivePlan)) {
        startPlanRoutineRef.current?.(routine.id, intent.slotId, {
          standalone: Boolean(intent.startStandalone),
        });
      }
      return;
    }

    discardedTrainingRef.current = false;
    setSelectedRoutineId(routine.id);
    setSelectedRoutine(routine);
    setSelectedBranch(normalizeBranch(routine.location));
    setSelectedPlanContext({
      planId: String(intent.planId || ""),
      slotId: String(intent.slotId || ""),
    });
  }, [
    activeTrainingPlan,
    allRoutineOptions,
    authUser,
    branchReady,
    coachAthlete,
    draftOwnerId,
    isEditing,
    loadingTraining,
    remoteDraftLookupComplete,
    remoteDraftSnapshot,
    selectedRoutineId,
    trainingPlanLoading,
  ]);

  useEffect(() => {
    let active = true;
    if (remoteDraftVersionRef.current.ownerId !== draftOwnerId) {
      remoteDraftVersionRef.current = { ownerId: draftOwnerId, updatedAt: null, conflict: false };
    }
    const draftVersion = remoteDraftVersionRef.current;
    const lookupEpoch = remoteDraftEpochRef.current;
    const fallbackTimer = window.setTimeout(() => {
      if (active && lookupEpoch === remoteDraftEpochRef.current) {
        setRemoteDraftLookupComplete(true);
      }
    }, 500);

    setRemoteDraftSnapshot(null);
    setRemoteDraftLookupComplete(false);
    if (!draftOwnerId || isEditing || authUser?.isDemo) {
      window.clearTimeout(fallbackTimer);
      setRemoteDraftLookupComplete(true);
      return () => {
        active = false;
      };
    }

    const candidate = selectTrainingDraftForOwner(readActiveTrainingSnapshot(), null, {
      user: authUser, athlete: coachAthlete, ownerId: draftOwnerId,
    });
    const lookup = api
      .getActiveTrainingDraft(draftOwnerId, candidate)
      .then(async (response) => {
        if (!active || lookupEpoch !== remoteDraftEpochRef.current) return;
        if (clearCompletedLocalDraft(candidate, response, getUserId(authUser)) &&
            trainingRequestIdRef.current === candidate.trainingRequestId) {
          // The offline fallback may already have opened this stale copy.
          // Reset only the editor, leaving any newer account draft intact.
          resetStateRef.current?.({ keepDraft: true });
        }
        const receivedSnapshot = parseTrainingSnapshot(response?.draft?.snapshot);
        const updatedAt = response?.draft?.updatedAt || null;
        const remoteSnapshot = receivedSnapshot
          ? { ...receivedSnapshot, remoteDraftUpdatedAt: updatedAt }
          : null;
        const cancelledDraft = parseTrainingSnapshot(
          localStorage.getItem(CANCELLED_REMOTE_DRAFT_KEY),
        );
        const shouldDiscardRemote = isCancelledTrainingSnapshot(
          remoteSnapshot,
          cancelledDraft,
          draftOwnerId,
          updatedAt,
        );
        const localDraft = readActiveTrainingSnapshot();
        if (
          !shouldDiscardRemote &&
          remoteSnapshot &&
          localDraft?.trainingRequestId === trainingRequestIdRef.current &&
          String(localDraft.ownerId || draftOwnerId) === draftOwnerId &&
          localDraft.remoteDraftUpdatedAt !== undefined &&
          localDraft.remoteDraftUpdatedAt !== updatedAt
        ) {
          draftVersion.conflict = true;
          setDraftSyncStatus("conflict");
        } else if (!draftVersion.conflict) {
          draftVersion.updatedAt = updatedAt;
        }
        if (shouldDiscardRemote) {
          setRemoteDraftSnapshot(null);
          await api
            .deleteActiveTrainingDraft(draftOwnerId, remoteSnapshot.trainingRequestId, updatedAt)
            .then(() => { if (!draftVersion.conflict) draftVersion.updatedAt = null; })
            .catch(() => {});
        } else {
          setRemoteDraftSnapshot(remoteSnapshot);
        }
        setRemoteDraftLookupComplete(true);
      })
      .catch(() => {
        if (!active || lookupEpoch !== remoteDraftEpochRef.current) return;
        setRemoteDraftLookupComplete(true);
      })
      .finally(() => window.clearTimeout(fallbackTimer));
    remoteDraftOperationRef.current = lookup;

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
    };
  }, [authUser, coachAthlete, draftOwnerId, isEditing]);

  // Restaura primero el snapshot mas reciente disponible. El almacenamiento
  // local permite abrir la sesion sin red y el remoto permite cambiar de equipo.
  useEffect(() => {
    if (discardedTrainingRef.current) return;
    if (!allRoutineOptions.length) return;
    if (isEditing || loadingTraining) return;
    if (selectedRoutineId) return;
    if (!remoteDraftLookupComplete) return;
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    try {
      const localSnapshot = parseTrainingSnapshot(raw);
      if (
        localStorage.getItem("edit_training_id") ||
        localStorage.getItem("view_training_id")
      ) return;
      const scope = { user: authUser, athlete: coachAthlete, ownerId: draftOwnerId };
      const confirmedDraft = selectTrainingDraftForOwner(confirmedAccountDraftRef.current, null, scope);
      const localDraft = selectTrainingDraftForOwner(localSnapshot, null, scope);
      const remoteVersion = remoteDraftVersionRef.current;
      const hasDivergentCopies = !confirmedDraft && localDraft && remoteDraftSnapshot &&
        localDraft.remoteDraftUpdatedAt !== undefined &&
        localDraft.remoteDraftUpdatedAt !== remoteVersion.updatedAt;
      const snap = confirmedDraft || (hasDivergentCopies
        ? localDraft
        : selectTrainingDraftForOwner(localDraft, remoteDraftSnapshot, scope));
      if (!snap) {
        if (raw && !localSnapshot) localStorage.removeItem(SNAPSHOT_KEY);
        return;
      }
      if (snap === localDraft && localDraft.remoteDraftUpdatedAt !== undefined) {
        remoteVersion.updatedAt = localDraft.remoteDraftUpdatedAt;
      }
      if (hasDivergentCopies) {
        remoteVersion.updatedAt = localDraft.remoteDraftUpdatedAt;
        remoteVersion.conflict = true;
        setDraftSyncStatus("conflict");
      }
      if (
        remoteDraftSnapshot &&
        snap === remoteDraftSnapshot &&
        snap !== localSnapshot
      ) {
        localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
        setDraftSyncStatus("saved");
        toast.success("Entrenamiento recuperado desde tu cuenta.");
      }
      const routine = allRoutineOptions.find(
        (r) => r.id === snap.selectedRoutineId,
      );
      if (!routine) return;
      clearRemovalUndo();
      confirmedAccountDraftRef.current = null;
      trainingRequestIdRef.current =
        snap.trainingRequestId || createTrainingRequestId();
      submittedTrainingRequestRef.current = snap.submittedTrainingRequestId || "";
      replacementTrainingRef.current = snap.replacementTraining || null;
      const now = Date.now();
      const baseSeconds =
        Number(snap.durationSeconds ?? snap.elapsed ?? 0) || 0;
      const extraSeconds =
        snap.isRunning && snap.lastUpdate
          ? Math.max(0, Math.floor((now - snap.lastUpdate) / 1000))
          : 0;
      const totalSeconds = baseSeconds + extraSeconds;
      const restoredEvents = normalizeTimeEvents(snap.timeEvents);
      const fallbackEvents =
        restoredEvents.length || !totalSeconds
          ? restoredEvents
          : [
              createTimeEvent("session_start", null, now - totalSeconds * 1000),
              ...(snap.isRunning
                ? []
                : [createTimeEvent("session_pause", null, now)]),
            ];
      const rest = restoreRestTimer(snap, now);
      const restoredAutoFlowEnabled = typeof snap.autoFlowEnabled === "boolean"
        ? snap.autoFlowEnabled
        : readRestTimingPreference();
      const restoredAutoFlowTarget =
        restoredAutoFlowEnabled && snap.autoFlowTarget
          ? snap.autoFlowTarget
          : null;
      const restWasOpen = hasOpenRestInterval(fallbackEvents);
      const restoredTimeEvents =
        restWasOpen && !rest.running
          ? normalizeTimeEvents([
              ...fallbackEvents,
              createTimeEvent(
                "rest_end",
                null,
                rest.deadlineMs && rest.deadlineMs <= now
                  ? rest.deadlineMs
                  : now,
              ),
            ])
          : fallbackEvents;
      restEventOpenRef.current = rest.running && restWasOpen;
      setSelectedBranch(
        normalizeBranch(snap.selectedBranch || routine.location),
      );
      setBranchConfirmed(true);
      setSelectedRoutineId(snap.selectedRoutineId);
      setSelectedRoutine(routine);
      setSelectedPlanContext(snap.selectedPlanContext || null);
      removedExerciseIdsRef.current = new Set(
        Array.isArray(snap.removedExerciseIds)
          ? snap.removedExerciseIds.map(String)
          : [],
      );
      setRemovedExerciseIds(Array.from(removedExerciseIdsRef.current));
      setSessionDate(snap.sessionDate || getLocalISODate());
      lastUpdateRef.current = now;
      setNowMs(now);
      setDurationSeconds(totalSeconds);
      setTimeEvents(restoredTimeEvents);
      setIsRunning(Boolean(snap.isRunning));
      setActiveExerciseId(snap.activeExerciseId || "");
      setHasStarted(
        Boolean(snap.hasStarted) || Boolean(snap.isRunning) || totalSeconds > 0,
      );
      setSetupStarted(true);
      setCompletionPageOpen(Boolean(snap.completionPageOpen));
      resumedAfterCompletionRef.current = Boolean(snap.resumedAfterCompletion);
      setAutoRestDurationSeconds(normalizeAutoRestDuration(
        snap.autoRestDurationSeconds ?? snap.restDurationSeconds,
      ));
      setRestDurationSeconds(rest.durationSeconds);
      setRestMinutesInput(Math.max(1, rest.durationSeconds / 60));
      setAutoFlowEnabled(restoredAutoFlowEnabled);
      autoFlowEnabledRef.current = restoredAutoFlowEnabled;
      updateAutoFlowPrompt(null);
      updateAutoFlowTarget(restoredAutoFlowTarget);
      setRestTimerStarted(rest.started);
      setRestTimerRunning(rest.running);
      setRestDeadlineMs(rest.running ? rest.deadlineMs : null);
      setRestRemainingSeconds(rest.remainingSeconds);
      if (Array.isArray(snap.exercises)) {
        const restoredExercises = snap.exercises.map((ex) => {
          const seriesType = normalizeSeriesType(ex.seriesType);
          const sets = (ex.sets || []).map((set, idx) => {
            const setType = getRecordedSeriesType(set, seriesType);
            const setId = set.id || `${ex.id}-set-${idx}`;
            const fallbackPrev =
              set.entries?.[0]?.previousText ||
              set.previousText ||
              "Sin referencia";
            const seedEntries =
              Array.isArray(set.entries) && set.entries.length
                ? set.entries
                : [
                    {
                      id: set.id,
                      previousText: fallbackPrev,
                      kg: set.kg ?? "",
                      reps: set.reps ?? "",
                      done: set.done ?? false,
                    },
                  ];
            return {
              ...set,
              seriesType: setType,
              id: setId,
              entries: normalizeEntries({
                entries: seedEntries,
                seriesType: setType,
                setId,
                fallbackPrev,
                compareByIndex: (set.entries || []).map((entry) => ({
                  weight: entry.previousCompareWeight ?? null,
                  reps: entry.previousCompareReps ?? null,
                  date: entry.previousCompareDate ?? null,
                })),
              }),
            };
          });
          return {
            ...ex,
            movementMode: normalizeMovementMode(ex.movementMode),
            seriesType,
            sets,
          };
        });
        let nextExercises = restoredExercises;
        let mergeResult = null;
        let routineWasUpdated = false;
        try {
          const rawMarker = localStorage.getItem(
            ROUTINE_UPDATED_DURING_TRAINING_KEY,
          );
          const marker = rawMarker ? JSON.parse(rawMarker) : null;
          routineWasUpdated = marker?.routineId === snap.selectedRoutineId;
        } catch {
          localStorage.removeItem(ROUTINE_UPDATED_DURING_TRAINING_KEY);
        }
        const snapshotRoutine = snap.selectedRoutine?.raw;
        if (snapshotRoutine && routine.raw) {
          routineWasUpdated =
            routineWasUpdated ||
            getRoutineDefinitionSignature(snapshotRoutine) !==
              getRoutineDefinitionSignature(routine.raw);
        }

        if (
          routineWasUpdated &&
          routine.raw &&
          mergeRoutineIntoActiveExercisesRef.current
        ) {
          mergeResult = mergeRoutineIntoActiveExercisesRef.current(
            restoredExercises,
            routine.raw,
          );
          nextExercises = mergeResult.exercises;
          localStorage.removeItem(ROUTINE_UPDATED_DURING_TRAINING_KEY);
        }
        exercisesRef.current = nextExercises;
        setExercises(nextExercises);

        if (restoredAutoFlowTarget && rest.started && rest.remainingSeconds === 0) {
          window.setTimeout(() => completeAutoFlowRef.current?.(), 0);
        }

        if (mergeResult) {
          const details = [];
          if (mergeResult.added) details.push(`${mergeResult.added} agregados`);
          if (mergeResult.resized)
            details.push(`${mergeResult.resized} con series ajustadas`);
          if (mergeResult.reordered)
            details.push(`${mergeResult.reordered} reordenados`);
          if (mergeResult.removed)
            details.push(`${mergeResult.removed} quitados`);
          if (mergeResult.keptRemoved)
            details.push(
              `${mergeResult.keptRemoved} mantenidos por tener datos`,
            );
          toast.success(
            details.length
              ? `Rutina actualizada: ${details.join(", ")}.`
              : "Rutina actualizada. Tus registros se mantuvieron.",
          );
        }
      }
    } catch (e) {
      console.warn("No se pudo restaurar el entrenamiento activo", e);
    }
  }, [
    allRoutineOptions,
    authUser,
    coachAthlete,
    dataOwnerId,
    draftOwnerId,
    remoteDraftLookupComplete,
    remoteDraftSnapshot,
    isAdmin,
    isEditing,
    loadingTraining,
    selectedRoutineId,
  ]);

  useEffect(() => {
    if (!referenceHistoryTrainings.length && !hasCompleteHistory) return;
    if (!exercises.length) return;
    setExercises((prev) =>
      applyHistoryToExercisesRef.current(
        prev,
        historyBest,
        historyBestBySet,
        historyRecentBySet,
      ),
    );
  }, [
    referenceHistoryTrainings,
    historyCompatibleRecentBySet,
    hasCompleteHistory,
    historyBest,
    historyGlobalBest,
    historyBestBySet,
    historyRecentBySet,
    historySeriesTypeMap,
    historySetupNotes,
    historyBranchFilter,
    exercises.length,
  ]);

  // En modo múltiple se recuerda la última sede elegida.
  useEffect(() => {
    if (!requiresBranchSelection || !branchConfirmed || !selectedBranch) return;
    if (typeof setBranch === "function") setBranch(selectedBranch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranch, branchConfirmed, requiresBranchSelection]);

  const persistTrainingSnapshot = useCallback(() => {
    if (discardedTrainingRef.current) return;
    if (confirmedAccountDraftRef.current) return;
    if (isEditing || isHistoryReadOnly) return;
    if (typeof localStorage === "undefined") return;
    if (!selectedRoutineId || !setupStarted) return;
    try {
      const now = Date.now();
      // Only starting or restoring a session may allocate its ID. A delayed
      // autosave must never recreate a session after resetState cleared it.
      if (!trainingRequestIdRef.current) return;
      const liveTimingSummary = calculateTimingSummary(timeEvents, now);
      const liveDurationSeconds = liveTimingSummary.durationSeconds;
      const snapshot = {
        ownerId: dataOwnerId || "",
        athleteName: coachAthlete?.name || "",
        startedById: getUserId(authUser),
        startedByName: authUser?.name || authUser?.email || "",
        trainingRequestId: trainingRequestIdRef.current,
        submittedTrainingRequestId: submittedTrainingRequestRef.current,
        remoteDraftUpdatedAt: remoteDraftVersionRef.current.updatedAt,
        replacementTraining: replacementTrainingRef.current,
        selectedRoutineId,
        selectedRoutine,
        selectedBranch,
        selectedPlanContext,
        sessionDate,
        durationSeconds: liveDurationSeconds,
        elapsed: liveDurationSeconds,
        setupStarted,
        completionPageOpen,
        resumedAfterCompletion: resumedAfterCompletionRef.current,
        isRunning,
        hasStarted,
        activeExerciseId,
        lastUpdate: now,
        timeEvents,
        autoRestDurationSeconds,
        restTimerRunning,
        restTimerStarted,
        restDurationSeconds,
        restRemainingSeconds,
        restDeadlineMs,
        autoFlowEnabled,
        autoFlowTarget: autoFlowEnabled ? autoFlowTarget : null,
        exercises,
        removedExerciseIds: Array.from(removedExerciseIdsRef.current),
      };
      lastUpdateRef.current = now;
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
      window.dispatchEvent(new Event("active-training-updated"));
      return snapshot;
    } catch (e) {
      console.warn("No se pudo guardar el estado del entrenamiento", e);
      return null;
    }
  }, [
    selectedRoutineId,
    selectedRoutine,
    selectedBranch,
    selectedPlanContext,
    sessionDate,
    setupStarted,
    completionPageOpen,
    isEditing,
    isHistoryReadOnly,
    isRunning,
    hasStarted,
    activeExerciseId,
    timeEvents,
    autoRestDurationSeconds,
    restTimerRunning,
    restTimerStarted,
    restDurationSeconds,
    restRemainingSeconds,
    restDeadlineMs,
    autoFlowEnabled,
    autoFlowTarget,
    exercises,
    dataOwnerId,
    coachAthlete?.name,
    authUser,
  ]);
  persistTrainingSnapshotRef.current = persistTrainingSnapshot;

  // Guardar snapshot local del entrenamiento en curso
  useEffect(() => {
    const timeoutId = window.setTimeout(persistTrainingSnapshot, 250);
    return () => window.clearTimeout(timeoutId);
  }, [persistTrainingSnapshot]);

  const syncRemoteTrainingDraft = useCallback(
    async ({ force = false } = {}) => {
      if (!draftOwnerId || authUser?.isDemo) return;
      const pendingEpoch = remoteDraftEpochRef.current;
      await remoteDraftOperationRef.current;
      if (pendingEpoch !== remoteDraftEpochRef.current) return;
      if (remoteDraftVersionRef.current.ownerId !== draftOwnerId) return;
      const snapshot = persistTrainingSnapshotRef.current?.();
      if (!snapshot?.selectedRoutineId || !snapshot?.trainingRequestId) return;
      const remoteVersion = remoteDraftVersionRef.current;
      if (remoteVersion.conflict) {
        setDraftSyncStatus("conflict");
        return;
      }
      if (finalizingRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setDraftSyncStatus("offline");
        return;
      }
      if (remoteDraftSyncingRef.current) return;
      if (!force && Date.now() - lastRemoteDraftSyncRef.current < 4_000) return;

      const syncEpoch = remoteDraftEpochRef.current;
      remoteDraftSyncingRef.current = true;
      setDraftSyncStatus("saving");
      try {
        const response = await api.saveActiveTrainingDraft({
          ownerId: draftOwnerId,
          snapshot,
          expectedUpdatedAt: remoteVersion.updatedAt,
        });
        const updatedAt = response?.draft?.updatedAt || null;
        if (remoteVersion.ownerId !== remoteDraftVersionRef.current.ownerId) return;
        if (syncEpoch !== remoteDraftEpochRef.current) {
          await api
            .deleteActiveTrainingDraft(draftOwnerId, snapshot.trainingRequestId, updatedAt)
            .catch(() => {});
          return;
        }
        remoteVersion.updatedAt = updatedAt;
        persistTrainingSnapshotRef.current?.();
        lastRemoteDraftSyncRef.current = Date.now();
        setRemoteDraftSnapshot(snapshot);
        setDraftSyncStatus("saved");
      } catch (error) {
        if (syncEpoch !== remoteDraftEpochRef.current || remoteVersion !== remoteDraftVersionRef.current) return;
        if (error?.code === "STALE_TRAINING_DRAFT") {
          remoteVersion.conflict = true;
          setDraftSyncStatus("conflict");
          return;
        }
        setDraftSyncStatus(
          typeof navigator !== "undefined" && navigator.onLine === false
            ? "offline"
            : "error",
        );
      } finally {
        remoteDraftSyncingRef.current = false;
      }
    },
    [authUser?.isDemo, draftOwnerId],
  );

  const deleteRemoteTrainingDraft = useCallback(() => {
    remoteDraftEpochRef.current += 1;
    setRemoteDraftSnapshot(null);
    lastRemoteDraftSyncRef.current = 0;
    const remoteVersion = remoteDraftVersionRef.current;
    remoteDraftVersionRef.current = { ownerId: draftOwnerId, updatedAt: null, conflict: remoteVersion.conflict };
    if (remoteVersion.conflict) {
      setDraftSyncStatus("idle");
      return;
    }
    const localSnapshot =
      typeof localStorage !== "undefined"
        ? parseTrainingSnapshot(readActiveTrainingSnapshot())
        : null;
    const cancelledSnapshot = [localSnapshot, remoteDraftSnapshot].find(
      (snapshot) =>
        snapshot &&
        canAccessActiveTraining(snapshot, authUser, coachAthlete) &&
        String(snapshot.ownerId || draftOwnerId) === draftOwnerId,
    );
    const cancelledRequestId =
      trainingRequestIdRef.current || cancelledSnapshot?.trainingRequestId;
    const cancelledRoutineId =
      selectedRoutineId || cancelledSnapshot?.selectedRoutineId;
    if (
      cancelledRequestId &&
      cancelledRoutineId &&
      typeof localStorage !== "undefined"
    ) {
      // A pending save can finish after DELETE; keep this marker so a later
      // lookup never restores the cancelled request.
      localStorage.setItem(
        CANCELLED_REMOTE_DRAFT_KEY,
        JSON.stringify({
          selectedRoutineId: cancelledRoutineId,
          trainingRequestId: cancelledRequestId,
          ownerId: draftOwnerId,
          remoteDraftUpdatedAt: remoteVersion.updatedAt,
          lastUpdate: Date.now(),
        }),
      );
    }
    if (!draftOwnerId || !cancelledRequestId || authUser?.isDemo) {
      setDraftSyncStatus("idle");
      return;
    }
    const deletion = api
      .deleteActiveTrainingDraft(draftOwnerId, cancelledRequestId, remoteVersion.updatedAt)
      .then(() => {
        setDraftSyncStatus("idle");
      })
      .catch(() => {
        setDraftSyncStatus(
          typeof navigator !== "undefined" && navigator.onLine === false
            ? "offline"
            : "error",
        );
      });
    remoteDraftOperationRef.current = deletion;
  }, [
    authUser,
    coachAthlete,
    draftOwnerId,
    remoteDraftSnapshot,
    selectedRoutineId,
  ]);

  useEffect(() => {
    if (!setupStarted || !selectedRoutineId || isEditing || isHistoryReadOnly)
      return undefined;
    const timeoutId = window.setTimeout(() => syncRemoteTrainingDraft(), 1_500);
    return () => window.clearTimeout(timeoutId);
  }, [
    exercises,
    isEditing,
    isHistoryReadOnly,
    isRunning,
    selectedRoutineId,
    setupStarted,
    syncRemoteTrainingDraft,
    timeEvents,
  ]);

  useEffect(() => {
    if (!setupStarted || !selectedRoutineId || isEditing || isHistoryReadOnly)
      return undefined;
    const intervalId = window.setInterval(
      () => syncRemoteTrainingDraft({ force: true }),
      15_000,
    );
    return () => window.clearInterval(intervalId);
  }, [
    isEditing,
    isHistoryReadOnly,
    selectedRoutineId,
    setupStarted,
    syncRemoteTrainingDraft,
  ]);

  useEffect(() => {
    const handleOffline = () => {
      if (setupStarted) setDraftSyncStatus("offline");
    };
    const handleOnline = () => {
      if (setupStarted) syncRemoteTrainingDraft({ force: true });
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [setupStarted, syncRemoteTrainingDraft]);

  useEffect(() => {
    const persistNow = () => persistTrainingSnapshot();
    window.addEventListener("persist-active-training", persistNow);
    window.addEventListener("popstate", persistNow);
    window.addEventListener("pagehide", persistNow);
    return () => {
      window.removeEventListener("persist-active-training", persistNow);
      window.removeEventListener("popstate", persistNow);
      window.removeEventListener("pagehide", persistNow);
    };
  }, [persistTrainingSnapshot]);

  const handleEditRoutineFromTraining = useCallback(() => {
    if (!selectedRoutineId) {
      toast.message("Selecciona una rutina para editarla.");
      return;
    }
    persistTrainingSnapshot();
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(
        TRAINING_ROUTINES_RETURN_KEY,
        JSON.stringify({
          from: "registrar",
          selectedRoutineId,
          savedAt: Date.now(),
        }),
      );
      localStorage.setItem(
        TRAINING_ROUTINE_EDIT_TARGET_KEY,
        JSON.stringify({
          routineId: selectedRoutineId,
          savedAt: Date.now(),
        }),
      );
    }
    onNavigate?.("rutinas");
  }, [selectedRoutineId, persistTrainingSnapshot, onNavigate]);

  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return undefined;
    }
    timerRef.current = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      lastUpdateRef.current = now;
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [isRunning]);

  useEffect(() => {
    const handleVisibility = () => {
      if (!isRunning) return;
      const now = Date.now();
      setNowMs(now);
      lastUpdateRef.current = now;
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [isRunning]);

  const ensureRestAudioContext = async () => {
    if (typeof window === "undefined") return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!restAudioContextRef.current) {
      restAudioContextRef.current = new AudioContextClass();
    }
    if (restAudioContextRef.current.state === "suspended") {
      try {
        await restAudioContextRef.current.resume();
      } catch {
        return restAudioContextRef.current;
      }
    }
    return restAudioContextRef.current;
  };

  const playRestCompleteSound = async () => {
    const audioContext = await ensureRestAudioContext();
    if (!audioContext) return;

    const now = audioContext.currentTime;
    const notes = [
      { at: 0, freq: 880 },
      { at: 0.18, freq: 1174.66 },
      { at: 0.36, freq: 1567.98 },
    ];

    notes.forEach(({ at, freq }) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(freq, now + at);
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(0.18, now + at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.14);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + at);
      oscillator.stop(now + at + 0.16);
    });
  };

  const notifyRestComplete = () => {
    if (restVibratedRef.current) return;
    restVibratedRef.current = true;
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([220, 120, 220, 120, 320]);
    }
    playRestCompleteSound();
  };
  notifyRestCompleteRef.current = notifyRestComplete;

  useEffect(() => {
    if (!restTimerRunning || !restDeadlineMs) {
      if (restTimerRef.current) clearInterval(restTimerRef.current);
      return undefined;
    }

    const syncRemaining = () => {
      const remaining = Math.max(
        0,
        Math.ceil((restDeadlineMs - Date.now()) / 1000),
      );
      setRestRemainingSeconds(remaining);
      if (remaining <= 0) {
        clearInterval(restTimerRef.current);
        setRestTimerRunning(false);
        if (restEventOpenRef.current) {
          restEventOpenRef.current = false;
          setTimeEvents((prev) => [
            ...prev,
            createTimeEvent("rest_end", null, restDeadlineMs),
          ]);
        }
        notifyRestCompleteRef.current?.();
        completeAutoFlowRef.current?.();
      }
    };

    syncRemaining();
    restTimerRef.current = setInterval(syncRemaining, 500);
    return () => clearInterval(restTimerRef.current);
  }, [restDeadlineMs, restTimerRunning]);

  useEffect(() => {
    const handleVisibility = () => {
      if (!restTimerStarted || !restDeadlineMs) return;
      const remaining = Math.max(
        0,
        Math.ceil((restDeadlineMs - Date.now()) / 1000),
      );
      setRestRemainingSeconds(remaining);
      if (remaining <= 0) {
        setRestTimerRunning(false);
        if (restEventOpenRef.current) {
          restEventOpenRef.current = false;
          setTimeEvents((prev) => [
            ...prev,
            createTimeEvent("rest_end", null, restDeadlineMs),
          ]);
        }
        notifyRestCompleteRef.current?.();
        completeAutoFlowRef.current?.();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleVisibility);
    };
  }, [restDeadlineMs, restTimerStarted]);

  const handleOpenRestTimer = () => {
    setRestTimerOpen(true);
    setRestTimerMinimized(false);
  };

  const handleStartRestTimer = (
    minutes = restMinutesInput,
    { minimized = false, origin, restType = "between_sets", recordRest = isRunning } = {},
  ) => {
    const parsedMinutes = Math.max(1, Number(minutes) || 1);
    const seconds = parsedMinutes * 60;
    updateAutoFlowPrompt(null);
    restVibratedRef.current = false;
    ensureRestAudioContext();
    setRestMinutesInput(parsedMinutes);
    setRestDurationSeconds(seconds);
    setRestRemainingSeconds(seconds);
    const now = Date.now();
    const nextDeadline = now + seconds * 1000;
    const wasResting = restEventOpenRef.current;
    if (origin) updateAutoFlowTarget(origin);
    restEventOpenRef.current = recordRest;
    if (wasResting || recordRest) {
      setTimeEvents((prev) => [
        ...prev,
        ...(wasResting ? [createTimeEvent("rest_end", null, now)] : []),
        ...(recordRest
          ? [
              createTimeEvent(
                "rest_start",
                origin?.exerciseId || activeExerciseId || null,
                now,
                {
                  setId: origin?.setId,
                  restType,
                },
              ),
            ]
          : []),
      ]);
    }
    setRestDeadlineMs(nextDeadline);
    setRestTimerStarted(true);
    setRestTimerRunning(true);
    setRestTimerOpen(true);
    setRestTimerMinimized(minimized);
  };

  const handleAutoFlowToggle = (enabled) => {
    if (enabled === autoFlowEnabledRef.current) return;
    setAutoFlowEnabled(enabled);
    autoFlowEnabledRef.current = enabled;
    localStorage.setItem(REST_TIMING_PREFERENCE_KEY, String(enabled));
    if (!enabled) {
      const now = Date.now();
      if (restEventOpenRef.current) {
        restEventOpenRef.current = false;
        setTimeEvents((prev) => [
          ...prev,
          createTimeEvent("rest_end", null, now),
        ]);
      }
      setRestTimerOpen(false);
      setRestTimerMinimized(true);
      setRestTimerRunning(false);
      setRestTimerStarted(false);
      setRestRemainingSeconds(restDurationSeconds);
      setRestDeadlineMs(null);
      updateAutoFlowTarget(null);
      updateAutoFlowPrompt(null);
      restVibratedRef.current = false;
    }
  };

  const handleAutoFlowDurationChange = (seconds) => {
    setAutoRestDurationSeconds(normalizeAutoRestDuration(seconds));
  };

  const handleToggleRestTimer = () => {
    if (!restTimerStarted) {
      handleStartRestTimer();
      return;
    }
    if (restRemainingSeconds <= 0) {
      handleStartRestTimer(restMinutesInput);
      return;
    }
    if (restTimerRunning) {
      const now = Date.now();
      if (restEventOpenRef.current) {
        restEventOpenRef.current = false;
        setTimeEvents((prev) => [
          ...prev,
          createTimeEvent("rest_end", null, now),
        ]);
      }
      setRestTimerRunning(false);
      setRestDeadlineMs(null);
      return;
    }
    ensureRestAudioContext();
    const now = Date.now();
    if (isRunning && !restEventOpenRef.current) {
      restEventOpenRef.current = true;
      setTimeEvents((prev) => [
        ...prev,
        createTimeEvent("rest_start", null, now),
      ]);
    }
    setRestDeadlineMs(now + restRemainingSeconds * 1000);
    setRestTimerRunning(true);
  };

  const handleResetRestTimer = () => {
    const now = Date.now();
    if (restEventOpenRef.current) {
      restEventOpenRef.current = false;
      setTimeEvents((prev) => [
        ...prev,
        createTimeEvent("rest_end", null, now),
      ]);
    }
    const seconds = Math.max(1, Number(restMinutesInput) || 1) * 60;
    setRestDurationSeconds(seconds);
    setRestRemainingSeconds(seconds);
    setRestTimerRunning(false);
    setRestTimerStarted(false);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    restVibratedRef.current = false;
  };

  const handleCloseRestTimer = () => {
    const now = Date.now();
    if (restEventOpenRef.current) {
      restEventOpenRef.current = false;
      setTimeEvents((prev) => [
        ...prev,
        createTimeEvent("rest_end", null, now),
      ]);
    }
    setRestTimerOpen(false);
    setRestTimerMinimized(true);
    setRestTimerRunning(false);
    setRestTimerStarted(false);
    setRestRemainingSeconds(restDurationSeconds);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    restVibratedRef.current = false;
  };

  const handleStart = () => {
    const now = Date.now();
    lastUpdateRef.current = now;
    setNowMs(now);
    setTimeEvents((prev) => [
      ...prev,
      createTimeEvent(
        prev.length ? "session_resume" : "session_start",
        null,
        now,
      ),
    ]);
    setIsRunning(true);
    setHasStarted(true);
  };

  const handleSameDayTrainingChoice = (continueExisting) => {
    const pending = pendingSameDayTraining;
    if (!pending) return;
    const {
      training,
      routine,
      bestMap,
      bestBySetMap,
      recentBySetMap,
      seriesTypeMap,
      compatibleRecentBySetMap,
    } = pending;
    replacementTrainingRef.current = {
      id: training._id || training.id,
      updatedAt: training.updatedAt || null,
      date: training.date,
      routineId: routine.id,
    };
    setExercises(
      buildExercisesForRoutine(
        routine.raw,
        continueExisting ? training : null,
        bestMap,
        bestBySetMap,
        recentBySetMap,
        seriesTypeMap,
        false,
        compatibleRecentBySetMap,
        continueExisting,
      ),
    );
    if (continueExisting) {
      const loadedEvents = normalizeTimeEvents(training.timeEvents);
      setDurationSeconds(Number(training.durationSeconds) || 0);
      setTimeEvents(
        loadedEvents.length
          ? loadedEvents
          : buildFallbackTimeEvents(training.durationSeconds),
      );
      toast.message("Sesión de hoy cargada para continuar.");
    } else {
      setDurationSeconds(0);
      setTimeEvents([]);
      toast.message("Se reemplazará la sesión de hoy al guardar.");
    }
    setPendingSameDayTraining(null);
  };

  const handleCloseSameDayWarning = () => {
    routineLoadRequestRef.current += 1;
    loadedHistoryRoutineRef.current = "";
    replacementTrainingRef.current = null;
    setPendingSameDayTraining(null);
    setPendingPlanRoutineId("");
    setSelectedRoutineId(null);
    setSelectedRoutine(null);
    setSelectedPlanContext(null);
    setHistoryTrainings([]);
    setCompleteHistoryScope(null);
    setPlanHistoryTrainings([]);
    setExercises([]);
    setDurationSeconds(0);
    setTimeEvents([]);
  };

  const handleStartSetupSession = () => {
    if (!branchReady) {
      toast.message("Selecciona una sucursal para continuar.");
      return;
    }
    if (!selectedRoutineId) {
      toast.message("Selecciona una rutina para iniciar.");
      return;
    }
    if (loadingTraining) {
      toast.message("Espera mientras cargamos la rutina.");
      return;
    }
    if (pendingSameDayTraining) {
      toast.message("Elige si deseas continuar o reiniciar la sesión de hoy.");
      return;
    }
    if (!exercises.length) {
      toast.error("La rutina todavía no tiene ejercicios disponibles.");
      return;
    }
    if (!trainingRequestIdRef.current) {
      trainingRequestIdRef.current = createTrainingRequestId();
    }
    discardedTrainingRef.current = false;
    const firstExercise =
      exercises.find((exercise) => !exercise.isExtra) || exercises[0];
    setExpandedExerciseId(firstExercise.id);
    setSetupStarted(true);
    if (!isRunning) handleStart();
  };
  startSetupSessionRef.current = handleStartSetupSession;

  const handlePause = () => {
    const now = Date.now();
    lastUpdateRef.current = now;
    setNowMs(now);
    if (isRunning) {
      const wasResting = restEventOpenRef.current;
      restEventOpenRef.current = false;
      setTimeEvents((prev) => [
        ...prev,
        ...(wasResting ? [createTimeEvent("rest_end", null, now)] : []),
        createTimeEvent("session_pause", null, now),
      ]);
    }
    setRestTimerRunning(false);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    setIsRunning(false);
  };

  const pauseForRoutineCompletion = () => {
    const now = Date.now();
    const wasResting = restEventOpenRef.current;
    restEventOpenRef.current = false;
    lastUpdateRef.current = now;
    setNowMs(now);
    setTimeEvents((prev) => [
      ...prev,
      ...(wasResting ? [createTimeEvent("rest_end", null, now)] : []),
      createTimeEvent("session_pause", null, now),
    ]);
    setIsRunning(false);
    setRestTimerOpen(false);
    setRestTimerMinimized(true);
    setRestTimerRunning(false);
    setRestTimerStarted(false);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    resumedAfterCompletionRef.current = false;
    setCompletionPageOpen(true);
  };

  const handleDismissCompletionPage = () => {
    if (finalizingRef.current) return;
    setTrainingSaveError("");
    setCompletionPageOpen(false);
    resumedAfterCompletionRef.current = true;
    handleStart();
  };

  const clearTrainingDraft = () => {
    if (editingId || isEditing || isHistoryReadOnly) return;
    if (discardedTrainingRef.current) return;
    discardedTrainingRef.current = true;
    deleteRemoteTrainingDraft();
    if (typeof localStorage !== "undefined") {
      const active = readActiveTrainingSnapshot();
      if (
        active &&
        canAccessActiveTraining(active, authUser, coachAthlete) &&
        String(active.ownerId || draftOwnerId) === draftOwnerId &&
        (!trainingRequestIdRef.current ||
          active.trainingRequestId === trainingRequestIdRef.current)
      ) {
        clearActiveTrainingSnapshot(getUserId(authUser));
      }
      window.dispatchEvent(new Event("active-training-updated"));
    }
  };

  const resetState = ({ keepDraft = false } = {}) => {
    setAutoFlowEnabled(readRestTimingPreference());
    setShowSeriesRemoval(false);
    clearRemovalUndo();
    if (!keepDraft) {
      confirmedAccountDraftRef.current = null;
      clearTrainingDraft();
    }
    setRemoteDraftLookupComplete(true);
    routineLoadRequestRef.current += 1;
    loadedHistoryRoutineRef.current = "";
    removedExerciseIdsRef.current = new Set();
    setRemovedExerciseIds([]);
    if (timerRef.current) clearInterval(timerRef.current);
    setIsRunning(false);
    setTimeEvents([]);
    restEventOpenRef.current = false;
    setRestTimerRunning(false);
    setRestTimerStarted(false);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    setActiveExerciseId("");
    setExpandedExerciseId("");
    setNowMs(Date.now());
    setDurationSeconds(0);
    setHasStarted(false);
    setSetupStarted(false);
    setPendingSameDayTraining(null);
    setLoadingTraining(false);
    setBranchConfirmed(false);
    setSelectedBranch(DEFAULT_BRANCH);
    setSelectedRoutineId("");
    setSelectedRoutine(null);
    setSelectedPlanContext(null);
    setExercises([]);
    setIsOrderingExercises(false);
    setShowExercisePicker(false);
    setExerciseSearch("");
    setSelectedMuscleGroup("");
    setShowTracking(false);
    setTrackingExerciseId("");
    setTrainingPhotoFile(null);
    setTrainingPhotoPreview("");
    setTrainingPhotoError("");
    setTrainingPhotoProcessing(false);
    setPendingPhotoTraining(null);
    setTrainingSaveError("");
    setHistoryWriteConflict(false);
    setReloadHistoryConfirmation(false);
    setRecoverDraftConfirmation(false);
    setFinishWarningOpen(false);
    setFinishWarningExercises([]);
    setHiddenEntriesWarning(null);
    approvedHiddenEntriesRef.current = "";
    setBodyweightConfirmation(null);
    setPendingMovementChange(null);
    setCompletionPageOpen(false);
    resumedAfterCompletionRef.current = false;
    finalizingRef.current = false;
    trainingRequestIdRef.current = "";
    submittedTrainingRequestRef.current = "";
    historyEditRef.current = null;
    replacementTrainingRef.current = null;
    setPendingReplacement(null);
    setIsFinalizing(false);
    setSessionDate(getLocalISODate());
    setEditingId("");
    setIsEditing(false);
    setIsHistoryReadOnly(false);
    setHasStarted(false);
    setSessionMenuOpen(false);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(TRAINING_ROUTINES_RETURN_KEY);
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
      localStorage.removeItem("view_training_id");
      localStorage.removeItem("view_training_date");
    }
  };
  resetStateRef.current = resetState;

  const recoverAccountDraft = async () => {
    const previousVersion = remoteDraftVersionRef.current;
    setRecoverDraftConfirmation(false);
    try {
      const response = await api.getActiveTrainingDraft(draftOwnerId);
      if (previousVersion !== remoteDraftVersionRef.current) return;
      const accountDraft = selectTrainingDraftForOwner(null, response?.draft?.snapshot, {
        user: authUser,
        athlete: coachAthlete,
        ownerId: draftOwnerId,
      });
      if (!accountDraft || !allRoutineOptions.some((routine) => routine.id === accountDraft.selectedRoutineId)) {
        toast.error("La copia de la cuenta ya no está disponible. Conservamos tu sesión actual.");
        return;
      }
      const updatedAt = response.draft.updatedAt || null;
      const snapshot = { ...accountDraft, remoteDraftUpdatedAt: updatedAt };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
      confirmedAccountDraftRef.current = snapshot;
      remoteDraftVersionRef.current = { ownerId: draftOwnerId, updatedAt, conflict: false };
      discardedTrainingRef.current = false;
      resetState({ keepDraft: true });
      setRemoteDraftSnapshot(snapshot);
      setDraftSyncStatus("saved");
    } catch {
      toast.error("No se pudo recuperar la copia de la cuenta. Tu sesión sigue en este dispositivo.");
    }
  };

  useEffect(() => {
    const openDefaultTrainingPage = () => resetStateRef.current?.();
    window.addEventListener(
      "open-default-training-page",
      openDefaultTrainingPage,
    );
    return () =>
      window.removeEventListener(
        "open-default-training-page",
        openDefaultTrainingPage,
      );
  }, []);

  const handleSelectRoutine = (id, planContext = null) => {
    if (!id || id === "sin-rutina") return;
    if (sessionLocked) {
      toast.message("Finaliza o cancela la sesión antes de cambiar de rutina.");
      return;
    }
    const found =
      routineOptions.find((r) => r.id === id) ||
      allRoutineOptions.find((r) => r.id === id);
    if (!found) {
      setPendingPlanRoutineId("");
      toast.error("La rutina seleccionada ya no está disponible.");
      return;
    }
    discardedTrainingRef.current = false;
    replacementTrainingRef.current = null;
    const resolvedPlanContext = resolveRoutinePlanContext(
      found,
      planContext,
      trainingPlans,
    );
    const requestId = routineLoadRequestRef.current + 1;
    routineLoadRequestRef.current = requestId;
    removedExerciseIdsRef.current = new Set();
    setRemovedExerciseIds([]);
    const branch = locationDisabled
      ? ""
      : effectiveBranch || normalizeBranch(found?.location);
    const branchFilter = requiresBranchSelection ? branch : null;
    setSelectedBranch(branch);
    setBranchConfirmed(true);
    setSelectedRoutineId(id);
    setSelectedRoutine(found);
    setSelectedPlanContext(resolvedPlanContext);
    setLoadingTraining(true);
    setPendingSameDayTraining(null);
    setHistoryTrainings([]);
    setCompleteHistoryScope(null);
    setPlanHistoryTrainings([]);
    setExercises([]);
    setDurationSeconds(0);
    setIsRunning(false);
    setHasStarted(false);
    setSetupStarted(false);
    setTimeEvents([]);
    setActiveExerciseId("");
    setExpandedExerciseId("");
    setIsOrderingExercises(false);
    setNowMs(Date.now());
    (async () => {
      const historyResult = await loadHistoryForRoutine(id, {
        commit: false,
        planContext: resolvedPlanContext,
      });
      if (routineLoadRequestRef.current !== requestId) return;
      const hist = historyResult.routineHistory;
      loadedHistoryRoutineRef.current = id;
      setHistoryTrainings(hist);
      setPlanHistoryTrainings(historyResult.planHistory);
      setCompleteHistoryScope(historyResult.complete
        ? { routineId: id, planId: historyResult.historyPlanId }
        : null);
      const primaryRoutineExercises = (found?.raw?.exercises || []).filter(
        (exercise) => !exercise.isExtra,
      );
      const matchingHist = filterHistoryByMuscleSequences(
        hist,
        primaryRoutineExercises,
      );
      const bestMap = computeBestFromHistory(matchingHist, branchFilter);
      const bestBySetMap = computeBestBySetFromHistory(
        matchingHist,
        branchFilter,
      );
      const recentBySetMap = computeRecentBySetFromHistory(
        matchingHist,
        branchFilter,
      );
      const seriesTypeMap = computeLatestSeriesTypeFromHistory(
        matchingHist,
        id,
        branchFilter,
      );
      const compatibleRecentMap = computeCompatibleRecentBySet(
        [...hist, ...historyResult.planHistory],
        { branch: branchFilter || "", beforeDate: sessionDate },
      );
      await loadTrainingForDate(
        sessionDate,
        id,
        bestMap,
        bestBySetMap,
        recentBySetMap,
        seriesTypeMap,
        {
          requestId,
          promptForExisting: true,
          compatibleRecentBySetMap: compatibleRecentMap,
        },
      );
    })()
      .catch((error) => {
        if (routineLoadRequestRef.current !== requestId) return;
        if (error?.status === 401) return;
        console.error("No se pudo preparar la rutina", error);
        setPendingPlanRoutineId("");
        toast.error("No se pudo cargar la rutina seleccionada.");
      })
      .finally(() => {
        if (routineLoadRequestRef.current === requestId) {
          setLoadingTraining(false);
        }
      });
  };

  const handleStartPlanRoutine = (routineId, slotId, selection = {}) => {
    if (!routineId || loadingTraining) return;
    const scheduleOverride = selection.isScheduleOverride
      ? {
          acknowledged: true,
          scheduledDate: selection.scheduledDate || "",
          selectedDayIndex: Number(selection.dayIndex) + 1,
          scheduleMode:
            selection.scheduleMode ||
            activeTrainingPlan?.scheduleMode ||
            "fixed",
          acknowledgedAt: new Date().toISOString(),
        }
      : null;
    const planContext = selection.standalone
      ? { standalone: true }
      : {
          planId: String(
            activeTrainingPlan?._id || activeTrainingPlan?.id || "",
          ),
          slotId: String(slotId || ""),
          scheduleOverride,
        };
    setSelectedPlanContext(planContext);
    setPendingPlanRoutineId(String(routineId));
    if (String(selectedRoutineId) !== String(routineId) || !exercises.length) {
      handleSelectRoutine(routineId, planContext);
      return;
    }
    setPendingPlanRoutineId("");
    startSetupSessionRef.current?.();
  };
  useLayoutEffect(() => {
    startPlanRoutineRef.current = handleStartPlanRoutine;
  });

  const startPreviewedRoutine = async () => {
    const routine = routineToPreview;
    if (!routine || creatingSuggestedRoutineRef.current) return;
    if (!routine.suggested) {
      setRoutineToPreview(null);
      handleStartPlanRoutine(routine.id || routine._id, "", { standalone: true });
      return;
    }
    creatingSuggestedRoutineRef.current = true;
    setCreatingSuggestedRoutine(true);
    try {
      const saved = await addRoutine({
        id: createTrainingRequestId().replace(/^training_/, "routine_"),
        name: routine.name,
        templateGroup: routine.templateGroup,
        description: routine.description,
        branch: routine.branch,
        level: routine.level,
        exercises: routine.exercises,
      });
      localStorage.setItem(TRAINING_PLAN_ROUTINE_INTENT_KEY, JSON.stringify({
        routineId: saved._id || saved.id,
        startStandalone: true,
        createdAt: Date.now(),
      }));
      setRoutineToPreview(null);
      await queryClient.invalidateQueries({ queryKey: ["dashboard-bootstrap", "activity"] });
    } catch (error) {
      toast.error(error.message || "No se pudo preparar esta rutina.");
    } finally {
      creatingSuggestedRoutineRef.current = false;
      setCreatingSuggestedRoutine(false);
    }
  };

  useEffect(() => {
    if (
      !pendingPlanRoutineId ||
      loadingTraining ||
      pendingSameDayTraining ||
      String(selectedRoutineId) !== String(pendingPlanRoutineId) ||
      !exercises.length
    ) {
      return;
    }
    setPendingPlanRoutineId("");
    startSetupSessionRef.current?.();
  }, [
    exercises.length,
    loadingTraining,
    pendingPlanRoutineId,
    pendingSameDayTraining,
    selectedRoutineId,
  ]);

  const handleAdvancePlanCycle = async () => {
    if (!activeTrainingPlan || advancingPlanCycle) return;
    setAdvancingPlanCycle(true);
    try {
      const saved = await api.advanceTrainingPlanCycle(
        activeTrainingPlan._id || activeTrainingPlan.id,
      );
      setActiveTrainingPlan(saved);
      setTrainingPlans((current) => replaceTrainingPlan(current, saved));
      queryClient.setQueryData(
        getTrainingPlansQueryKey(planCacheScope),
        (current = []) => replaceTrainingPlan(current, saved),
      );
      toast.success("Ciclo actualizado");
    } catch (error) {
      toast.error(error.message || "No se pudo avanzar el ciclo");
    } finally {
      setAdvancingPlanCycle(false);
    }
  };

  const handleBranchChange = (value) => {
    if (sessionLocked) {
      toast.message("Finaliza o cancela la sesión antes de cambiar de sede.");
      return;
    }
    routineLoadRequestRef.current += 1;
    loadedHistoryRoutineRef.current = "";
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(TRAINING_ROUTINES_RETURN_KEY);
    }
    setSelectedBranch(normalizeBranch(value));
    setBranchConfirmed(true);
    setSelectedRoutineId(null);
    setSelectedRoutine(null);
    setShowAllRoutineOptions(false);
    setPendingSameDayTraining(null);
    setHistoryTrainings([]);
    setCompleteHistoryScope(null);
    setPlanHistoryTrainings([]);
    setLoadingTraining(false);
    setDurationSeconds(0);
    setTimeEvents([]);
    setExercises([]);
    setIsOrderingExercises(false);
    setExpandedExerciseId("");
    setSetupStarted(false);
  };

  const handleReopenBranchSelection = () => {
    if (sessionLocked) return;
    routineLoadRequestRef.current += 1;
    loadedHistoryRoutineRef.current = "";
    setBranchConfirmed(false);
    setSelectedRoutineId(null);
    setSelectedRoutine(null);
    setShowAllRoutineOptions(false);
    setPendingSameDayTraining(null);
    setHistoryTrainings([]);
    setCompleteHistoryScope(null);
    setPlanHistoryTrainings([]);
    setExercises([]);
    setLoadingTraining(false);
    setDurationSeconds(0);
    setTimeEvents([]);
  };

  const handleExitEdit = async () => {
    routineLoadRequestRef.current += 1;
    loadedHistoryRoutineRef.current = "";
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
      localStorage.removeItem("view_training_id");
      localStorage.removeItem("view_training_date");
      localStorage.removeItem(TRAINING_ROUTINES_RETURN_KEY);
    }
    if (timerRef.current) clearInterval(timerRef.current);
    setEditingId("");
    setIsEditing(false);
    setIsHistoryReadOnly(false);
    setHasStarted(false);
    setBranchConfirmed(false);
    setSelectedRoutineId(null);
    setSelectedRoutine(null);
    setPendingSameDayTraining(null);
    setExercises([]);
    setShowExercisePicker(false);
    setExerciseSearch("");
    setSelectedMuscleGroup("");
    setShowTracking(false);
    setTrackingExerciseId("");
    setTrainingPhotoFile(null);
    setTrainingPhotoPreview("");
    setTrainingPhotoError("");
    setTrainingPhotoProcessing(false);
    setHistoryTrainings([]);
    setCompleteHistoryScope(null);
    setPlanHistoryTrainings([]);
    setDurationSeconds(0);
    setIsRunning(false);
    setTimeEvents([]);
    setActiveExerciseId("");
    setExpandedExerciseId("");
    setNowMs(Date.now());
  };

  const handleEnableHistoryEdit = () => {
    if (!editingId) return;
    setIsHistoryReadOnly(false);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("view_training_id");
      localStorage.removeItem("view_training_date");
      localStorage.setItem("edit_training_id", editingId);
      localStorage.setItem("edit_training_date", sessionDate);
    }
    toast.success("Modo edición activado");
  };

  const handleHistoryDateChange = (value) => {
    const nextDate = String(value || getLocalISODate()).slice(0, 10);
    setSessionDate(nextDate);
    if (typeof localStorage !== "undefined" && editingId) {
      localStorage.setItem("edit_training_date", nextDate);
    }
    toast.success(`Nueva fecha: ${formatLongDate(nextDate)}`);
  };

  const handleExitHistoryView = () => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("view_training_id");
      localStorage.removeItem("view_training_date");
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
    }
    setIsHistoryReadOnly(false);
    setIsEditing(false);
    if (onBack) onBack("admin_sesiones");
    else onNavigate("admin_sesiones");
  };

  const handleSeriesTypeChange = (exerciseId, value) => {
    const nextType = normalizeSeriesType(value);
    clearRemovalUndo();
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              seriesType: nextType,
              sets: ex.sets.map((set) => {
                const activeEntries = set.entries?.length ? set.entries : [set];
                const allEntries = getDraftSetEntries(set);
                return {
                  ...set,
                  seriesType: nextType,
                  entries: normalizeEntries({
                    entries: allEntries,
                    seriesType: nextType,
                    setId: set.id,
                    fallbackPrev: activeEntries[0].previousText || "Sin referencia",
                  }),
                  hiddenEntries: allEntries.slice(getSeriesCount(nextType)),
                };
              }),
            }
          : ex,
      ),
    );
  };

  const handleSetupNoteChange = (exerciseId, value) => {
    const setupNote = String(value || "").slice(0, 240);
    setExercises((prev) =>
      prev.map((exercise) =>
        exercise.id === exerciseId
          ? { ...exercise, setupNote, setupNoteEdited: true }
          : exercise,
      ),
    );
  };

  const applyMovementModeChange = (exerciseId, nextMode) => {
    const exercise = exercisesRef.current.find((item) => item.id === exerciseId);
    if (
      !exercise ||
      isHistoryReadOnly ||
      finalizingRef.current ||
      normalizeMovementMode(exercise.movementMode) === nextMode
    ) {
      return;
    }
    clearRemovalUndo();
    setExercises((current) => {
      const nextList = current.map((item) => {
        if (item.id !== exerciseId) return item;
        return {
          ...item,
          movementMode: nextMode,
          implementCount:
            item.weightBasis === "per_implement"
              ? nextMode === "unilateral"
                ? 1
                : Math.max(
                    1,
                    Number(item.bilateralImplementCount ?? item.implementCount ?? 1),
                  )
              : item.implementCount,
          reloadMovementHistory: true,
          sets: item.sets.map((set) => ({
            ...set,
            done: false,
            completedAt: null,
            hiddenEntries: [],
            entries: [],
          })),
        };
      });
      return applyHistoryToExercises(
        nextList,
        historyBest,
        historyBestBySet,
        historyRecentBySet,
        historySeriesTypeMap,
      );
    });
    removeWorkoutSetEvents(exerciseId);
    setBodyweightConfirmation(null);
  };

  const handleMovementModeChange = (exerciseId, value) => {
    const exercise = exercisesRef.current.find((item) => item.id === exerciseId);
    const nextMode = normalizeMovementMode(value);
    if (
      !exercise ||
      isHistoryReadOnly ||
      finalizingRef.current ||
      normalizeMovementMode(exercise.movementMode) === nextMode
    ) {
      return;
    }
    if (exerciseHasInput(exercise)) {
      movementChangeTriggerRef.current = document.activeElement;
      setPendingMovementChange({
        exerciseId,
        exerciseName: exercise.name,
        previousMode: normalizeMovementMode(exercise.movementMode),
        nextMode,
      });
      return;
    }
    applyMovementModeChange(exerciseId, nextMode);
  };

  const confirmMovementModeChange = () => {
    const pending = pendingMovementChange;
    setPendingMovementChange(null);
    const exercise = exercisesRef.current.find(
      (item) => item.id === pending?.exerciseId,
    );
    if (
      !exercise ||
      normalizeMovementMode(exercise.movementMode) !== pending.previousMode
    ) {
      return;
    }
    applyMovementModeChange(pending.exerciseId, pending.nextMode);
  };

  const handleSwapVariant = (exerciseId, direction = 1) => {
    const currentTarget = exercisesRef.current.find(
      (exercise) => exercise.id === exerciseId,
    );
    const currentVariants = Array.isArray(currentTarget?.variants)
      ? currentTarget.variants
      : [];
    if (!currentTarget || currentVariants.length < 2) return;
    const requestedIndex = wrapIndex(
      (typeof currentTarget.variantIndex === "number"
        ? currentTarget.variantIndex
        : 0) + direction,
      currentVariants.length,
    );
    const requestedExerciseId = currentVariants[requestedIndex]?.exerciseId;
    if (!requestedExerciseId) return;
    if (
      exercisesRef.current.some(
        (exercise) =>
          exercise.id !== exerciseId &&
          String(exercise.id) === String(requestedExerciseId),
      )
    ) {
      toast.message("Este ejercicio ya está en la sesión.");
      return;
    }
    restoreRemovedExercise(requestedExerciseId);

    setExpandedExerciseId((current) =>
      current === currentTarget.id ? requestedExerciseId : current,
    );
    setTrackingExerciseId((current) =>
      current === currentTarget.id ? requestedExerciseId : current,
    );
    setTimeEvents((current) =>
      current.map((event) =>
        String(event.exerciseId || "") === String(currentTarget.id)
          ? { ...event, exerciseId: requestedExerciseId }
          : event,
      ),
    );

    setExercises((prev) => {
      const targetIndex = prev.findIndex((ex) => ex.id === exerciseId);
      if (targetIndex < 0) return prev;
      const target = prev[targetIndex];
      const targetVariants = Array.isArray(target.variants)
        ? target.variants
        : [];
      if (targetVariants.length < 2) return prev;
      const nextIndex = wrapIndex(
        (typeof target.variantIndex === "number" ? target.variantIndex : 0) +
          direction,
        targetVariants.length,
      );
      const variant = targetVariants[nextIndex] || targetVariants[0];
      const nextExerciseId = variant.exerciseId;
      const template = buildExercisesForRoutine(
        {
          exercises: [
            {
              exerciseId: nextExerciseId,
              name: variant.name,
              muscle: variant.muscle || target.muscle,
              sets: target.sets?.length || 3,
              image: variant.image || "",
              imagePublicId: variant.imagePublicId || "",
              isExtra: target.isExtra,
              supportsUnilateral: Boolean(variant.supportsUnilateral),
              movementMode: normalizeMovementMode(variant.movementMode),
              seriesType: target.seriesType,
            },
          ],
        },
        null,
        historyBest,
        historyBestBySet,
        historyRecentBySet,
        historySeriesTypeMap,
        true,
      );
      const selectedExercise = template?.[0] || {};
      const updated = {
        ...target,
        ...selectedExercise,
        id: nextExerciseId,
        name: variant.name,
        muscle: variant.muscle || target.muscle,
        image: variant.image || selectedExercise.image || "",
        imagePublicId:
          variant.imagePublicId || selectedExercise.imagePublicId || "",
        variants: targetVariants,
        variantIndex: nextIndex,
        isExtra: target.isExtra,
        order: target.order,
        plannedOrder: target.plannedOrder,
        actualOrder: target.actualOrder,
        orderContext: target.orderContext,
        startedOrder: target.startedOrder,
        reloadMovementHistory: true,
      };
      const nextList = prev.map((exercise, index) =>
        index === targetIndex ? updated : exercise,
      );

      const matchingHistory = filterHistoryByMuscleSequences(
        historyTrainings,
        nextList,
      );
      return applyHistoryToExercises(
        nextList,
        computeBestFromHistory(matchingHistory, historyBranchFilter),
        computeBestBySetFromHistory(matchingHistory, historyBranchFilter),
        computeRecentBySetFromHistory(matchingHistory, historyBranchFilter),
        computeLatestSeriesTypeFromHistory(
          matchingHistory,
          selectedRoutineId,
          historyBranchFilter,
        ),
        referenceHistoryTrainings,
      );
    });
  };

  const handleAddSet = (exerciseId) => {
    const newSetId = `${exerciseId}-set-${Date.now()}`;
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? (() => {
              const setIndex = ex.sets.length;
              const compatibleKey = getCompatibleExerciseHistoryKeys(ex).find(
                (key) => historyCompatibleRecentBySet.has(key),
              );
              const recentBySet = historyCompatibleRecentBySet.get(compatibleKey) ||
                [];
              const perSet = getBestCompatibleReference([recentBySet[setIndex]], {
                routineId: selectedRoutineId,
                progressScopeId: selectedProgressScopeId,
              });
              const recentEntries = recentBySet[setIndex] || [];
              const previousByIndex = recentEntries.map((slot) => slot?.latest);
              const compareByIndex = recentEntries.map(
                (slot) => slot?.previous,
              );
              const fallbackPrev = perSet
                ? formatHistoryLift(perSet)
                : "Sin referencia";
              return {
                ...ex,
                sets: [
                  ...ex.sets,
                  {
                    id: newSetId,
                    prSummary: perSet ? formatHistoryLift(perSet) : "",
                    prBranchLabel: perSet
                      ? getRemoteBranchLabel(perSet.branch, effectiveBranch)
                      : "",
                    entries: normalizeEntries({
                      entries: [
                        {
                          previousText: buildPrevText(
                            previousByIndex[0],
                            fallbackPrev,
                          ),
                          kg: "",
                          reps: "",
                          done: false,
                        },
                      ],
                      seriesType: normalizeSeriesType(ex.seriesType),
                      setId: newSetId,
                      fallbackPrev: buildPrevText(
                        previousByIndex[0],
                        fallbackPrev,
                      ),
                      previousByIndex,
                      compareByIndex,
                      replaceHistory: hasCompleteHistory || compatibleKey !== undefined,
                    }),
                  },
                ],
              };
            })()
          : ex,
      ),
    );
  };

  const handleUpdateEntry = (exerciseId, setId, entryId, field, value) => {
    const exercise = exercises.find((item) => item.id === exerciseId);
    const set = exercise?.sets.find((item) => item.id === setId);
    const entry = set?.entries?.find((item) => item.id === entryId);
    const completionIssue = entry?.done
      ? getTrainingCompletionIssue(exercise, { ...entry, [field]: value })
      : null;
    const invalidatesCompletion = Boolean(
      completionIssue &&
      (completionIssue !== "confirm_bodyweight" ||
        (field === "kg" && parseTrainingNumber(getEntryWeight(entry)) !== 0)),
    );
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id === setId
                  ? {
                      ...s,
                      entries: (s.entries || []).map((entry) =>
                        entry.id === entryId
                          ? {
                              ...entry,
                              [field]: value,
                              userEdited: true,
                              ...(invalidatesCompletion && { done: false, completedAt: null }),
                            }
                          : entry,
                      ),
                    }
                  : s,
              ),
            }
          : ex,
      ),
    );
    if (invalidatesCompletion && !isEditing && !isHistoryReadOnly && isSetDone(set)) {
      removeCompletedSetTiming(exerciseId, setId);
    }
  };

  const removeCompletedSetTiming = (exerciseId, setId) => {
    setTimeEvents((prev) => removeLatestSetCompletion(prev, exerciseId, setId));
    const pendingTarget = autoFlowTargetRef.current;
    if (pendingTarget?.exerciseId === exerciseId && pendingTarget.setId === setId) {
      handleCloseRestTimer();
    }
  };

  const handleToggleEntry = (
    exerciseId,
    setId,
    entryId,
    { bodyweightConfirmed = false } = {},
  ) => {
    const targetExercise = exercises.find((ex) => ex.id === exerciseId);
    const targetSet = targetExercise?.sets?.find((set) => set.id === setId);
    const targetEntry = targetSet?.entries?.find(
      (entry) => entry.id === entryId,
    );
    if (targetEntry && !targetEntry.done) {
      const completionIssue = getTrainingCompletionIssue(
        targetExercise,
        targetEntry,
      );
      if (completionIssue && completionIssue !== "confirm_bodyweight") {
        toast.error(getTrainingEntryErrorMessage(completionIssue, targetExercise));
        return;
      }
      if (completionIssue === "confirm_bodyweight" && !bodyweightConfirmed) {
        setBodyweightConfirmation({
          exerciseId,
          setId,
          entryId,
          exerciseName: targetExercise?.name || "Ejercicio",
        });
        return;
      }
    }
    const completesSet =
      targetEntry &&
      !targetEntry.done &&
      (targetSet?.entries || []).every(
        (entry) => entry.id === entryId || entry.done,
      );
    const reopensCompletedSet =
      targetEntry?.done &&
      (targetSet?.entries || []).every((entry) => entry.done);
    const completesExercise =
      targetEntry &&
      !targetEntry.done &&
      targetExercise?.sets?.every((set) => {
        const entries = set.entries || [];
        return entries.length
          ? entries.every((entry) => entry.id === entryId || entry.done)
          : Boolean(set.done);
      });
    const completesRoutine =
      completesExercise &&
      exercises.every((exercise) => {
        if (exercise.id === exerciseId) return true;
        return (exercise.sets || []).every((set) => isSetDone(set));
      });
    const completedAtMs = Date.now();
    if (targetEntry && !targetEntry.done && !isEditing && !isHistoryReadOnly) {
      handleStartExerciseNow(exerciseId, { silent: true });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(completesExercise ? [18, 24, 18] : 12);
      }
    }
    const completedAt = new Date(completedAtMs).toISOString();
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id === setId
                  ? {
                      ...s,
                      entries: (s.entries || []).map((entry) =>
                        entry.id === entryId
                          ? {
                              ...entry,
                              done: !entry.done,
                              completedAt:
                                entry.done || isEditing ? null : completedAt,
                              userEdited: true,
                            }
                          : entry,
                      ),
                    }
                  : s,
              ),
            }
          : ex,
      ),
    );
    if (completesSet && !isEditing && !isHistoryReadOnly && targetSet) {
      const workEstimate = resolveSetWorkEstimate({
        events: timeEvents,
        exerciseId,
        setId,
        set: targetSet,
        completedAtMs,
      });
      setTimeEvents((prev) => [
        ...prev,
        createTimeEvent("set_complete", exerciseId, completedAtMs, {
          setId,
          ...workEstimate,
        }),
        ...(completesExercise
          ? [createTimeEvent("exercise_selected", null, completedAtMs)]
          : []),
      ]);
    } else if (reopensCompletedSet && !isEditing && !isHistoryReadOnly) {
      removeCompletedSetTiming(exerciseId, setId);
    }
    if (
      completesSet &&
      !completesRoutine &&
      !isEditing &&
      !isHistoryReadOnly &&
      autoFlowEnabledRef.current
    ) {
      handleStartRestTimer(autoRestDurationSeconds / 60, {
        minimized: false,
        origin: { exerciseId, setId },
        recordRest: true,
        restType: completesExercise ? "between_exercises" : "between_sets",
      });
    }
    if (completesRoutine && !isEditing && !isHistoryReadOnly) {
      pauseForRoutineCompletion();
    }
    if (completesExercise) {
      setExpandedExerciseId((current) =>
        current === exerciseId ? "" : current,
      );
      if (typeof document !== "undefined") {
        window.setTimeout(() => {
          const target = Array.from(
            document.querySelectorAll("[data-exercise-id]"),
          ).find(
            (element) =>
              element.dataset.exerciseId === exerciseId &&
              element.getClientRects().length > 0,
          );
          target?.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "center",
          });
        }, 280);
      }
    }
  };

  const offerRemovalUndo = (message, restore) => {
    const undo = () => {
      if (removalUndoRef.current !== undo || finalizingRef.current) return;
      removalUndoRef.current = null;
      restore();
    };
    const expire = () => {
      if (removalUndoRef.current === undo) removalUndoRef.current = null;
    };
    removalUndoRef.current = undo;
    toast.message(message, {
      duration: 8000,
      action: { label: "Deshacer", onClick: undo },
      onDismiss: expire,
      onAutoClose: expire,
    });
  };

  const removeWorkoutSetEvents = (exerciseId, setId) => {
    if (isEditing) return [];
    const matches = (event) =>
      event.exerciseId === exerciseId &&
      (event.type === "set_start" || event.type === "set_complete") &&
      (setId == null || event.setId === setId);
    setTimeEvents((current) => current.filter((event) => !matches(event)));
    const origin = autoFlowTargetRef.current;
    if (
      origin?.exerciseId === exerciseId &&
      (setId == null || origin.setId === setId)
    ) {
      handleCloseRestTimer();
    }
    return timeEvents.filter(matches);
  };

  const restoreWorkoutSetEvents = (events) => {
    if (events.length) {
      setTimeEvents((current) => normalizeTimeEvents([...current, ...events]));
    }
  };

  const keepWorkoutOpenAfterRemoval = (remaining) => {
    const sets = remaining.flatMap((exercise) => exercise.sets);
    if (sets.length && sets.every(isSetDone)) {
      // An explicit deletion may complete the remaining list. Keep the user
      // in the editor so the change can be undone before they finish.
      completionAnnouncedRef.current = true;
    }
  };

  const handleRemoveSet = (exerciseId, setId) => {
    const exercise = exercisesRef.current.find((item) => item.id === exerciseId);
    const index = exercise?.sets.findIndex((set) => set.id === setId) ?? -1;
    if (index < 0 || isHistoryReadOnly || finalizingRef.current) return;
    const removed = exercise.sets[index];
    const withoutSet = (items) =>
      items.map((item) =>
        item.id === exerciseId
          ? {
              ...item,
              setsRemovedForSession: true,
              sets: item.sets.filter((set) => set.id !== setId),
            }
          : item,
      );
    keepWorkoutOpenAfterRemoval(withoutSet(exercisesRef.current));
    setExercises(withoutSet);
    const removedEvents = removeWorkoutSetEvents(exerciseId, setId);
    offerRemovalUndo("Serie quitada", () => {
      const current = exercisesRef.current.find((item) => item.id === exerciseId);
      if (!current || current.sets.some((set) => set.id === setId)) return;
      setExercises((items) =>
        items.map((item) => {
          if (item.id !== exerciseId) return item;
          const sets = [...item.sets];
          sets.splice(index, 0, removed);
          return {
            ...item,
            sets,
            setsRemovedForSession: exercise.setsRemovedForSession,
          };
        }),
      );
      restoreWorkoutSetEvents(removedEvents);
    });
  };

  const handleRemoveExercise = (exerciseId) => {
    const index = exercisesRef.current.findIndex(
      (item) => item.id === exerciseId,
    );
    if (index < 0 || isHistoryReadOnly || finalizingRef.current) return;
    const removed = exercisesRef.current[index];
    const wasExpanded = expandedExerciseId === exerciseId;
    const normalizedExerciseId = String(exerciseId);
    removedExerciseIdsRef.current.add(normalizedExerciseId);
    setRemovedExerciseIds((current) =>
      current.includes(normalizedExerciseId)
        ? current
        : [...current, normalizedExerciseId],
    );
    const withoutExercise = (items) =>
      items.filter((item) => item.id !== exerciseId);
    keepWorkoutOpenAfterRemoval(withoutExercise(exercisesRef.current));
    setExercises((current) => applyExerciseOrder(withoutExercise(current)));
    setExpandedExerciseId((current) => (current === exerciseId ? "" : current));
    setActiveExerciseId((current) => (current === exerciseId ? "" : current));
    const removedEvents = removeWorkoutSetEvents(exerciseId);
    if (!isEditing && isRunning && activeExerciseId === exerciseId) {
      setTimeEvents((current) => [
        ...current,
        createTimeEvent("exercise_selected"),
      ]);
    }
    if (trackingExerciseId === exerciseId) {
      setShowTracking(false);
      setTrackingExerciseId("");
    }
    window.requestAnimationFrame(() => {
      const available = Array.from(
        document.querySelectorAll("[data-exercise-options]"),
      ).filter((button) => button.getClientRects().length);
      const nextControl =
        available[Math.min(index, available.length - 1)] ||
        document.querySelector("[data-add-training-exercise]");
      nextControl?.focus({ preventScroll: true });
    });
    offerRemovalUndo("Ejercicio quitado de la sesión", () => {
      if (exercisesRef.current.some((item) => item.id === exerciseId)) return;
      restoreRemovedExercise(exerciseId);
      setExercises((current) => {
        const restored = [...current];
        restored.splice(index, 0, removed);
        return applyExerciseOrder(restored).map((item) => {
          if (item.id !== exerciseId) return item;
          const { order, actualOrder, plannedOrder, orderContext } = item;
          return { ...removed, order, actualOrder, plannedOrder, orderContext };
        });
      });
      if (wasExpanded) setExpandedExerciseId((current) => current || exerciseId);
      restoreWorkoutSetEvents(removedEvents);
    });
  };

  const restoreRemovedExercise = (exerciseId) => {
    const normalizedExerciseId = String(exerciseId);
    if (!removedExerciseIdsRef.current.delete(normalizedExerciseId)) return;
    setRemovedExerciseIds((current) =>
      current.filter((id) => id !== normalizedExerciseId),
    );
  };

  const handleAddExtraExercises = (selection) => {
    if (!selection.length) return;
    selection.forEach(({ id }) => restoreRemovedExercise(id));
    setExercises((prev) => {
      const addedIds = new Set(prev.map(({ id }) => id));
      const next = [...prev];
      for (const exercise of selection) {
        if (addedIds.has(exercise.id)) continue;
        addedIds.add(exercise.id);
        const appendedOrder = next.length + 1;
        next.push({
          ...JSON.parse(JSON.stringify(exercise)),
          isExtra: true,
          order: appendedOrder,
          plannedOrder: appendedOrder,
          actualOrder: appendedOrder,
        });
      }
      return next.length === prev.length ? prev : applyExerciseOrder(next);
    });
    setOptionalExerciseSelection(null);
    toast.success(selection.length === 1 ? "Ejercicio agregado" : `${selection.length} ejercicios agregados`);
  };

  const handleRestoreRoutineExercise = (exercise) => {
    if (
      !exercise ||
      exercisesRef.current.some((item) => item.id === exercise.id)
    )
      return;
    restoreRemovedExercise(exercise.id);
    const clone = JSON.parse(JSON.stringify(exercise));
    setExercises((prev) => {
      if (prev.some((item) => item.id === clone.id)) return prev;
      return applyExerciseOrder([
        ...prev,
        {
          ...clone,
          isExtra: false,
          actualOrder: prev.length + 1,
        },
      ]);
    });
    toast.success(`${exercise.name} agregado a la sesión.`);
  };

  const addCustomExercise = () => {
    const newExerciseId = `extra-${Date.now()}`;
    const newSetId = `${newExerciseId}-set-1`;
    setExercises((prev) =>
      applyExerciseOrder([
        ...prev,
        {
          id: newExerciseId,
          name: "Nuevo ejercicio",
          prText: "Sin referencia previa",
          muscle: "Sin grupo",
          supportsUnilateral: false,
          movementMode: "bilateral",
          seriesType: "serie",
          sets: [
            {
              id: newSetId,
              entries: normalizeEntries({
                entries: [
                  {
                    previousText: "Sin referencia",
                    kg: "",
                    reps: "",
                    done: false,
                  },
                ],
                seriesType: "serie",
                setId: newSetId,
                fallbackPrev: "Sin referencia",
              }),
            },
          ],
        },
      ]),
    );
  };

  const buildLibraryExercise = (exercise) => {
    const exerciseId = exercise.id;
    const nameKey = slugify(exercise.name || "");
    const supportsUnilateral = Boolean(exercise.supportsUnilateral);
    const movementMode = "bilateral";
    const keys = [exerciseId, nameKey]
      .filter(Boolean)
      .map((key) => getMovementHistoryKey(key, movementMode));
    const globalBestKey = pickMapKey(historyGlobalBest, keys);
    const compatibleKey = pickMapKey(
      historyCompatibleRecentBySet,
      getCompatibleExerciseHistoryKeys({ ...exercise, exerciseId, movementMode }),
    );
    const recentBySet = historyCompatibleRecentBySet.get(compatibleKey) || [];
    const bestScope = { routineId: selectedRoutineId, progressScopeId: selectedProgressScopeId };
    const best = getBestCompatibleReference(recentBySet, bestScope);
    const seriesKey = pickMapKey(historySeriesTypeMap, keys);
    const globalBest = globalBestKey
      ? historyGlobalBest.get(globalBestKey)
      : null;
    const seriesFromHistory = seriesKey
      ? historySeriesTypeMap.get(seriesKey)?.type
      : null;
    const seriesType = normalizeSeriesType(
      seriesFromHistory || exercise.seriesType || "serie",
    );
    const prText = best
      ? `Aquí: ${formatHistoryLift(best)}`
      : "Sin referencia aquí";
    const globalPrText =
      globalBest &&
      (isBetterHistoryLift(globalBest, best) ||
        normalizeBranch(globalBest.branch) !== normalizeBranch(effectiveBranch))
        ? `Mejor global: ${formatEntryValue(globalBest)}${
            locationDisabled ? "" : ` · ${formatBranchLabel(globalBest.branch)}`
          }`
        : "";
    const prSummary = best ? formatHistoryLift(best) : "";
    const perSet = getBestCompatibleReference([recentBySet[0]], bestScope);
    const perSetSummary = perSet ? formatHistoryLift(perSet) : "";
    const recentEntries = recentBySet[0] || [];
    const previousByIndex = recentEntries.map((slot) => slot?.latest);
    const compareByIndex = recentEntries.map((slot) => slot?.previous);
    const fallbackPrev = perSet
      ? formatHistoryLift(perSet)
      : prSummary || "Sin referencia";
    const newSetId = `${exerciseId}-set-${Date.now()}`;

    return {
      id: exerciseId,
      name: exercise.name || "Ejercicio",
      prText,
      globalPrText,
      prSummary,
      prWeight: best?.weight ?? null,
      image: exercise.image || "",
      imagePublicId: exercise.imagePublicId || "",
      muscle: exercise.muscle || exercise.muscleGroup || "Sin grupo",
      primaryMuscleGroup:
        exercise.primaryMuscleGroup || exercise.muscle || "",
      primaryMuscles: exercise.primaryMuscles || [],
      secondaryMuscles: exercise.secondaryMuscles || [],
      stabilizerMuscles: exercise.stabilizerMuscles || [],
      equipment: exercise.equipment || [],
      loadType: exercise.loadType || "",
      ...inferWeightConfig({ ...exercise, movementMode }),
      supportsUnilateral,
      movementMode,
      seriesType,
      sets: [
        {
          id: newSetId,
          prSummary: perSetSummary,
          prBranchLabel: perSet
            ? getRemoteBranchLabel(perSet.branch, effectiveBranch)
            : "",
          entries: normalizeEntries({
            entries: [
              {
                previousText: buildPrevText(
                  previousByIndex[0],
                  fallbackPrev,
                ),
                kg: "",
                reps: "",
                done: false,
              },
            ],
            seriesType,
            setId: newSetId,
            fallbackPrev: buildPrevText(
              previousByIndex[0],
              fallbackPrev,
            ),
            previousByIndex,
            compareByIndex,
          }),
        },
      ],
    };
  };

  const handleAddSelectedLibraryExercises = () => {
    const options = new Map(
      libraryExerciseOptions.map((exercise) => [exercise.id, exercise]),
    );
    const selected = selectedLibraryExerciseIds.map((id) => options.get(id)).filter(Boolean);
    if (!selected.length) return;
    selected.forEach(({ id }) => restoreRemovedExercise(id));
    const additions = selected.map(buildLibraryExercise);
    setExercises((current) => {
      const existingIds = new Set(current.map(({ id }) => id));
      const newExercises = additions.filter(({ id }) => !existingIds.has(id));
      return newExercises.length ? applyExerciseOrder([...current, ...newExercises]) : current;
    });
    setShowExercisePicker(false);
    toast.success(selected.length === 1 ? "Ejercicio agregado" : `${selected.length} ejercicios agregados`);
  };

  const toggleLibraryExercise = (id) => {
    setSelectedLibraryExerciseIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const handleAddExercise = () => {
    setExerciseSearch("");
    setSelectedMuscleGroup("");
    setSelectedLibraryExerciseIds([]);
    setShowExercisePicker(true);
  };

  const handleTrainingPhotoChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setTrainingPhotoProcessing(true);
    setTrainingPhotoError("");
    try {
      const preparedPhoto = await prepareTrainingPhoto(file);
      setTrainingPhotoFile(preparedPhoto);
    } catch (error) {
      setTrainingPhotoError(
        error?.message || "No se pudo preparar la foto seleccionada.",
      );
    } finally {
      setTrainingPhotoProcessing(false);
    }
  };

  const clearTrainingPhoto = () => {
    setTrainingPhotoFile(null);
    setTrainingPhotoError("");
  };

  const getLastCompletedEntryTime = () => {
    const timestamps = exercises.flatMap((ex) =>
      (ex.sets || []).flatMap((set) =>
        (set.entries || [])
          .filter((entry) => entry.done && entry.completedAt)
          .map((entry) => Date.parse(entry.completedAt))
          .filter((time) => Number.isFinite(time)),
      ),
    );
    return timestamps.length ? Math.max(...timestamps) : null;
  };

  const getIncompleteExercisesForFinish = () =>
    exercises.filter((exercise) => {
      const sets = Array.isArray(exercise.sets) ? exercise.sets : [];
      if (!sets.length) return false;
      return !sets.every((set) => isSetDone(set));
    });

  const completeFinalization = (savedTrainingId, warnings = []) => {
    const warningText = warnings
      .map((warning) => warning?.message)
      .filter(Boolean)
      .join(" ");
    if (warningText)
      toast.warning("Entrenamiento guardado", {
        description: warningText,
        duration: 8000,
      });
    else toast.success("Entrenamiento guardado correctamente.");
    setPendingScheduleChange(null);
    resetState();
    if (typeof onNavigate === "function") {
      window.setTimeout(() => {
        onNavigate("resumen_sesion", { trainingId: savedTrainingId });
      }, 0);
    }
  };

  const confirmFinishTraining = async ({ scheduleOverride } = {}) => {
    if (finalizingRef.current) return;
    if (!pendingPhotoTraining) {
      const entryError = getTrainingDraftEntryError(exercises);
      if (entryError) {
        if (completionPageOpen) setTrainingSaveError(entryError);
        else toast.error(entryError);
        return;
      }
      const hiddenEntries = exercises.flatMap((exercise) =>
        (exercise.sets || []).flatMap((set) =>
          (set.hiddenEntries || [])
            .filter(
              (entry) =>
                entry.done ||
                entry.completedAt ||
                (entry.userEdited &&
                  (hasTrainingValue(getEntryWeight(entry)) ||
                    hasTrainingValue(getEntryReps(entry)))),
            )
            .map((entry) => ({
              exerciseId: exercise.id,
              setId: set.id,
              entryId: entry.id,
              weight: getEntryWeight(entry),
              reps: getEntryReps(entry),
              done: entry.done,
            })),
        ),
      );
      const key = JSON.stringify(hiddenEntries);
      if (hiddenEntries.length && approvedHiddenEntriesRef.current !== key) {
        setHiddenEntriesWarning({
          key,
          count: hiddenEntries.length,
          exerciseId: hiddenEntries[0].exerciseId,
          scheduleOverride,
        });
        return;
      }
    }
    finalizingRef.current = true;
    setIsFinalizing(true);
    setTrainingSaveError("");
    setSessionMenuOpen(false);
    setDesktopSessionMenuOpen(false);
    const releaseFinalization = () => {
      finalizingRef.current = false;
      setIsFinalizing(false);
    };
    const uploadTrainingPhoto = async (savedTrainingId) => {
      if (!trainingPhotoFile) return;
      const routineLabel = selectedRoutine?.name
        ? `Entrenamiento - ${selectedRoutine.name}`
        : "Foto en entrenamiento";
      await addPhoto({
        file: trainingPhotoFile,
        date: sessionDate || getLocalISODate(),
        label: routineLabel,
        routineName: selectedRoutine?.name || "",
        type: "gym",
        view: "front",
        visibility: "private",
        sessionId: String(savedTrainingId),
      });
    };

    if (pendingPhotoTraining) {
      try {
        await uploadTrainingPhoto(pendingPhotoTraining.id);
        completeFinalization(
          pendingPhotoTraining.id,
          pendingPhotoTraining.warnings,
        );
      } catch (error) {
        console.error("No se pudo reintentar la foto", error);
        setTrainingPhotoError(
          "La foto todavía no pudo subirse. Puedes reintentar o continuar sin ella.",
        );
        releaseFinalization();
      }
      return;
    }
    const finishAt = Date.now();
    const lastCompletedAt = getLastCompletedEntryTime();
    const lastTimeEvent = timeEvents.at(-1);
    const pausedAt =
      !isRunning && ["session_pause", "session_end"].includes(lastTimeEvent?.type)
        ? getEventTime(lastTimeEvent)
        : null;
    const effectiveFinishAt =
      !editingId &&
      !resumedAfterCompletionRef.current &&
      lastCompletedAt &&
      lastCompletedAt <= finishAt
        ? lastCompletedAt
        : pausedAt ?? finishAt;
    const effectiveEvents = timeEvents.filter((event) => {
      const eventTime = getEventTime(event);
      return eventTime != null && eventTime <= effectiveFinishAt;
    });
    const effectiveRestWasOpen = hasOpenRestInterval(effectiveEvents);
    restEventOpenRef.current = false;
    const finalTimeEvents = normalizeTimeEvents([
      ...effectiveEvents,
      ...(effectiveRestWasOpen
        ? [createTimeEvent("rest_end", null, effectiveFinishAt)]
        : []),
      ...(timeEvents.length && effectiveEvents.at(-1)?.type !== "session_end"
        ? [createTimeEvent("session_end", null, effectiveFinishAt)]
        : []),
    ]);
    const finalTimingSummary = calculateTimingSummary(
      finalTimeEvents,
      effectiveFinishAt,
    );
    setIsRunning(false);
    setRestTimerRunning(false);
    setRestTimerStarted(false);
    setRestDeadlineMs(null);
    updateAutoFlowTarget(null);
    updateAutoFlowPrompt(null);
    if (isRunning && timeEvents.length) {
      setTimeEvents([
        ...effectiveEvents,
        createTimeEvent("session_pause", null, effectiveFinishAt),
      ]);
    }
    setNowMs(effectiveFinishAt);
    if (timerRef.current) clearInterval(timerRef.current);
    const dateStr = sessionDate || getLocalISODate();
    const chosenReplacement = replacementTrainingRef.current;
    const replacement =
      chosenReplacement?.id &&
      chosenReplacement.date === dateStr &&
      chosenReplacement.routineId === selectedRoutineId
        ? chosenReplacement
        : null;
    try {
      if (!selectedRoutineId || !selectedRoutine) {
        throw new Error("Selecciona una rutina antes de guardar.");
      }
      if (!editingId) {
        if (
          !trainingRequestIdRef.current ||
          (remoteDraftVersionRef.current.conflict && !submittedTrainingRequestRef.current)
        ) {
          // A divergent local copy must reach the normal duplicate check.
          trainingRequestIdRef.current = createTrainingRequestId();
        }
        submittedTrainingRequestRef.current = trainingRequestIdRef.current;
        persistTrainingSnapshot();
      }
      const resolvedPlanContext = resolveRoutinePlanContext(
        selectedRoutine,
        scheduleOverride
          ? { ...selectedPlanContext, scheduleOverride }
          : selectedPlanContext,
        trainingPlans,
      );
      const {
        requestId,
        expectedUpdatedAt,
        plannedSetCount: savedPlannedSetCount,
        visibleSetCount = totalSets,
      } = historyEditRef.current || {};
      const editedPlanCount = totalSets + Math.max(0, (savedPlannedSetCount || 0) - visibleSetCount);
      const payload = {
        id: editingId ? undefined : trainingRequestIdRef.current,
        date: dateStr,
        routineId: editingId ? undefined : selectedRoutine.id,
        routineName: editingId ? undefined : selectedRoutine.name,
        trainingPlanId: resolvedPlanContext?.planId || null,
        trainingPlanSlotId: resolvedPlanContext?.slotId || null,
        scheduleOverride: resolvedPlanContext?.scheduleOverride
          ? {
              ...resolvedPlanContext.scheduleOverride,
              actualDate: dateStr,
            }
          : undefined,
        progressScopeId: selectedRoutine?.progressScopeId || "",
        orderSignature: getExerciseOrderSignature(exercises),
        branch: locationDisabled
          ? null
          : normalizeBranch(effectiveBranch || selectedRoutine?.location),
        durationSeconds: finalTimeEvents.length
          ? finalTimingSummary.durationSeconds
          : durationSeconds,
        workSeconds: finalTimingSummary.workSeconds,
        restSeconds: finalTimingSummary.restSeconds,
        preparationSeconds: finalTimingSummary.preparationSeconds,
        pauseSeconds: finalTimingSummary.pauseSeconds,
        timeEvents: finalTimeEvents,
        exerciseDurations: finalTimingSummary.exerciseDurationsPayload,
        plannedSetCount: editingId ? editedPlanCount : totalSets,
        exercises: exercises
          .map((ex, exIdx) => {
            const seriesType = normalizeSeriesType(ex.seriesType);
            const sets = serializeTrainingSets(ex.sets, seriesType);
            return {
              exerciseId: ex.id,
              exerciseName: ex.name,
              muscleGroup: ex.muscle,
              primaryMuscleGroup: ex.primaryMuscleGroup || ex.muscle || "",
              primaryMuscles: ex.primaryMuscles || [],
              secondaryMuscles: ex.secondaryMuscles || [],
              stabilizerMuscles: ex.stabilizerMuscles || [],
              equipment: ex.equipment || [],
              loadType: ex.loadType || "",
              weightBasis: normalizeWeightBasis(ex.weightBasis, "legacy"),
              barWeightKg: Math.max(0, Number(ex.barWeightKg || 0)),
              implementCount: Math.min(
                4,
                Math.max(1, Number(ex.implementCount || 1)),
              ),
              order: ex.startedOrder || ex.actualOrder || exIdx + 1,
              plannedOrder: getPlannedExerciseOrder(ex, exIdx),
              actualOrder: ex.startedOrder || ex.actualOrder || exIdx + 1,
              orderContext: getOrderContext(
                getPlannedExerciseOrder(ex, exIdx),
                ex.startedOrder || ex.actualOrder || exIdx + 1,
                Boolean(ex.isExtra),
              ),
              supportsUnilateral: ex.supportsUnilateral,
              movementMode: normalizeMovementMode(ex.movementMode),
              seriesType,
              plannedSetCount: ex.sets.length,
              setupNote: String(ex.setupNote || "")
                .trim()
                .slice(0, 240),
              sets,
            };
          })
          .filter((ex) => ex.sets.length > 0),
      };
      let savedTraining;
      if (editingId) {
        savedTraining = await updateTraining(editingId, {
          ...payload,
          edit: { requestId, expectedUpdatedAt },
        });
        setEditingId("");
        setIsEditing(false);
      } else if (replacement) {
        savedTraining = await updateTraining(replacement.id, {
          ...payload,
          replacement: {
            requestId: trainingRequestIdRef.current,
            expectedUpdatedAt: replacement.updatedAt,
          },
        });
      } else {
        savedTraining = await addTraining(payload);
      }
      const savedTrainingId = savedTraining?.id || savedTraining?._id || "";
      if (!savedTrainingId) {
        throw new Error("La base de datos no devolvió la sesión guardada");
      }
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem("last_training_id", String(savedTrainingId));
        } catch (error) {
          console.warn("No se pudo guardar el acceso local al resumen", error);
        }
      }
      if (trainingPhotoFile) {
        clearTrainingDraft();
        setPendingPhotoTraining({
          id: savedTrainingId,
          warnings: savedTraining?.registrationWarnings,
        });
        try {
          await uploadTrainingPhoto(savedTrainingId);
        } catch (err) {
          console.error("No se pudo subir la foto", err);
          setTrainingPhotoError(
            "La foto no pudo subirse. Puedes reintentar o continuar sin ella.",
          );
          releaseFinalization();
          return;
        }
      }
      completeFinalization(
        savedTrainingId,
        savedTraining?.registrationWarnings,
      );
    } catch (err) {
      releaseFinalization();
      if (editingId && err.code === "TRAINING_EDIT_CHANGED") {
        setHistoryWriteConflict(true);
        return;
      }
      const duplicate = getDuplicateTraining(err);
      if (duplicate && !editingId && !replacement) {
        setPendingReplacement({
          ...duplicate,
          date: dateStr,
          routineId: selectedRoutineId,
        });
        return;
      }
      if (
        replacement &&
        (err.code === "TRAINING_REPLACEMENT_CHANGED" || err.status === 404)
      ) {
        replacementTrainingRef.current = null;
        persistTrainingSnapshot();
      }
      if (isTrainingScheduleConfirmationRequired(err)) {
        const details = err.details || err.response?.data?.details || {};
        const context = resolveRoutinePlanContext(
          selectedRoutine,
          selectedPlanContext,
          trainingPlans,
        );
        const plan = trainingPlans.find(
          (item) => String(item._id || item.id) === String(context?.planId),
        );
        const slot = plan?.weeklySchedule?.find(
          (day) => String(day.slotId) === String(context?.slotId),
        );
        setPendingScheduleChange({
          actualDate: details.actualDate || sessionDate || getLocalISODate(),
          selectedDayIndex: details.selectedDayIndex || slot?.dayIndex,
          scheduleMode: details.scheduleMode || plan?.scheduleMode,
        });
        return;
      }
      console.error("No se pudo guardar el entrenamiento", err);
      const message = getTrainingSaveErrorMessage(err);
      if (completionPageOpen) setTrainingSaveError(message);
      else {
        toast.error(
          `No se pudo guardar ${selectedRoutine?.name || "el entrenamiento"}`,
          { description: message, duration: 8000 },
        );
      }
    }
  };

  const handleFinish = async () => {
    if (finalizingRef.current) return;
    const entryError = getTrainingDraftEntryError(exercises);
    if (entryError) {
      toast.error(entryError);
      return;
    }
    if (!hasRecordedTrainingData(exercises)) {
      toast.error("Registra al menos una serie antes de finalizar.");
      return;
    }
    if (isEditing) {
      await confirmFinishTraining();
      return;
    }
    const incompleteExercises = getIncompleteExercisesForFinish();
    if (incompleteExercises.length) {
      setFinishWarningExercises(incompleteExercises);
      setFinishWarningOpen(true);
      return;
    }
    pauseForRoutineCompletion();
  };

  const handleConfirmEarlyFinish = () => {
    setFinishWarningOpen(false);
    setFinishWarningExercises([]);
    setBodyweightConfirmation(null);
    pauseForRoutineCompletion();
  };

  const handleReturnToPendingExercise = (exerciseId) => {
    const targetId =
      exerciseId || finishWarningExercises.find((exercise) => exercise.id)?.id;
    setFinishWarningOpen(false);
    if (!targetId) return;
    setExpandedExerciseId(targetId);
    focusExerciseBelowToolbar(targetId, { delay: 180 });
  };

  const performCancel = () => {
    setSessionMenuOpen(false);
    setDesktopSessionMenuOpen(false);
    setCancelConfirmOpen(false);
    if (isEditing) {
      handleExitEdit();
      toast.message("Edición cancelada");
      return;
    }
    resetState();
    toast.message("Entrenamiento cancelado");
  };

  const handleCancel = () => {
    setSessionMenuOpen(false);
    setDesktopSessionMenuOpen(false);
    if (isEditing || sessionLocked) {
      setCancelConfirmOpen(true);
      return;
    }
    performCancel();
  };

  const totalSets = useMemo(
    () => exercises.reduce((acc, ex) => acc + ex.sets.length, 0),
    [exercises],
  );
  const doneSets = useMemo(
    () =>
      exercises.reduce(
        (acc, ex) => acc + ex.sets.filter((set) => isSetDone(set)).length,
        0,
      ),
    [exercises],
  );
  const calorieEstimate = useMemo(
    () =>
      estimateTrainingCalories(
        {
          durationSeconds,
          workSeconds: timingSummary.workSeconds,
          restSeconds: timingSummary.restSeconds,
          preparationSeconds: timingSummary.preparationSeconds,
          exercises,
        },
        { weightKg: profile?.weight },
      ),
    [
      durationSeconds,
      exercises,
      profile?.weight,
      timingSummary.restSeconds,
      timingSummary.preparationSeconds,
      timingSummary.workSeconds,
    ],
  );
  const allSetsDone = totalSets > 0 && doneSets === totalSets;
  const completedExercises = useMemo(
    () =>
      exercises.reduce(
        (acc, ex) =>
          acc +
          (ex.sets.length > 0 && ex.sets.every((set) => isSetDone(set))
            ? 1
            : 0),
        0,
      ),
    [exercises],
  );
  const sessionComplete = Boolean(
    selectedRoutineId && allSetsDone && !isHistoryReadOnly,
  );
  const showFinishButton =
    !isHistoryReadOnly &&
    (isEditing || hasStarted || isRunning || durationSeconds > 0);
  const showCancelButton =
    !isHistoryReadOnly && (hasStarted || isRunning || durationSeconds > 0);
  const showMobileTrainingBar =
    isEditing || isHistoryReadOnly || hasStarted || isRunning || durationSeconds > 0;
  const progressPct = totalSets
    ? Math.min(100, Math.round((doneSets / totalSets) * 100))
    : 0;
  const selectorRoutine = selectedRoutine || null;
  const { groupedExercises, exercisePositions } = useMemo(() => {
    const hasExecutionOrder = isEditing || isHistoryReadOnly ||
      exercises.some((exercise) => exercise.startedOrder);
    const ordered = hasExecutionOrder
      ? [...exercises].sort((left, right) => {
          const leftOrder = (isEditing || isHistoryReadOnly)
            ? getExerciseOrder(left)
            : left.startedOrder;
          const rightOrder = (isEditing || isHistoryReadOnly)
            ? getExerciseOrder(right)
            : right.startedOrder;
          if (!leftOrder && !rightOrder) return 0;
          return (leftOrder || Infinity) - (rightOrder || Infinity);
        })
      : exercises;
    const groups = buildExerciseDisplayGroups(
      ordered,
      hasExecutionOrder ? "free" : selectedRoutine?.raw?.exerciseOrderMode,
    );
    return {
      groupedExercises: groups,
      exercisePositions: new Map(
        groups.flatMap((group) => group.items).map((exercise, index) => [
          exercise.id, index + 1,
        ]),
      ),
    };
  }, [exercises, isEditing, isHistoryReadOnly, selectedRoutine?.raw?.exerciseOrderMode]);

  const trackingExercise = useMemo(
    () => exercises.find((ex) => ex.id === trackingExerciseId) || null,
    [exercises, trackingExerciseId],
  );
  const trackingExerciseHistoryId =
    trackingExercise?.exerciseId || trackingExercise?.id || "";
  const trackingExerciseHistoryName = trackingExercise?.name || "";
  const activeExercise = useMemo(
    () => exercises.find((ex) => ex.id === activeExerciseId) || null,
    [exercises, activeExerciseId],
  );
  const activeExerciseDuration = activeExerciseId
    ? timingSummary.exerciseDurations.get(activeExerciseId) || 0
    : 0;

  useEffect(() => {
    if (isEditing || isHistoryReadOnly) return undefined;
    if (!sessionComplete) {
      completionAnnouncedRef.current = false;
      resumedAfterCompletionRef.current = false;
      setCompletionPageOpen(false);
      if (completionFocusTimerRef.current) {
        window.clearTimeout(completionFocusTimerRef.current);
        completionFocusTimerRef.current = null;
      }
      return undefined;
    }
    if (completionAnnouncedRef.current) return undefined;
    completionAnnouncedRef.current = true;
    if (!resumedAfterCompletionRef.current) {
      setCompletionPageOpen(true);
    }
    completionFocusTimerRef.current = window.setTimeout(
      () => {
        completionFocusTimerRef.current = null;
        const panel = document.querySelector("[data-training-completion]");
        if (!panel) return;
        const toolbar = document.querySelector(
          window.matchMedia("(min-width: 768px)").matches
            ? "[data-training-session-bar]"
            : "[data-training-header]",
        );
        const toolbarBottom = toolbar?.getBoundingClientRect().bottom || 0;
        const targetTop =
          panel.getBoundingClientRect().top +
          window.scrollY -
          toolbarBottom -
          14;
        window.scrollTo({
          top: Math.max(0, targetTop),
          behavior: reduceMotion ? "auto" : "smooth",
        });
      },
      reduceMotion ? 100 : 720,
    );

    return () => {
      if (completionFocusTimerRef.current) {
        window.clearTimeout(completionFocusTimerRef.current);
        completionFocusTimerRef.current = null;
      }
    };
  }, [isEditing, isHistoryReadOnly, reduceMotion, sessionComplete]);

  useEffect(() => {
    if (
      !showTracking ||
      (!trackingExerciseHistoryId && !trackingExerciseHistoryName)
    ) {
      setGeneralHistoryTrainings([]);
      setGeneralHistoryError("");
      return;
    }

    let cancelled = false;
    setLoadingGeneralHistory(true);
    setGeneralHistoryError("");
    api
      .getExerciseHistory({
        athleteId: dataOwnerId,
        exerciseId: trackingExerciseHistoryId,
        exerciseName: trackingExerciseHistoryName,
      })
      .then((resp) => {
        if (cancelled) return;
        const list = Array.isArray(resp) ? resp : resp?.items || [];
        setGeneralHistoryTrainings(list);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error?.status === 401) return;
        console.warn("No se pudo cargar el seguimiento general", error);
        setGeneralHistoryTrainings([]);
        setGeneralHistoryError(
          error.message || "No se pudo cargar el seguimiento general.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingGeneralHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    dataOwnerId,
    generalHistoryReloadKey,
    showTracking,
    trackingExerciseHistoryId,
    trackingExerciseHistoryName,
  ]);

  const extraExerciseOptions = useMemo(() => {
    const routineExtras = selectedRoutine?.raw?.exercises || [];
    const extras = routineExtras.filter((ex) => ex.isExtra);
    if (!extras.length) return [];
    return buildExercisesForRoutineRef.current(
      { exercises: extras },
      null,
      historyBest,
      historyBestBySet,
      historyRecentBySet,
      historySeriesTypeMap,
      true,
    );
  }, [
    selectedRoutine,
    historyBest,
    historyBestBySet,
    historyRecentBySet,
    historySeriesTypeMap,
  ]);
  const selectedOptionalExercises = optionalExerciseSelection
    ? extraExerciseOptions.filter(
        (option) => optionalExerciseSelection.has(option.id) &&
          !exercises.some((exercise) => exercise.id === option.id),
      )
    : [];

  const missingRoutineExercises = useMemo(() => {
    const routineExercises = selectedRoutine?.raw?.exercises || [];
    const missingSlots = getMissingRoutineSlots(routineExercises, exercises);
    if (!missingSlots.length) return [];
    const missingIds = new Set(missingSlots.map((slot) => slot.exerciseId));
    const removedIds = new Set(removedExerciseIds);
    return buildExercisesForRoutineRef
      .current(
        selectedRoutine.raw,
        null,
        historyBest,
        historyBestBySet,
        historyRecentBySet,
        historySeriesTypeMap,
      )
      .filter(
        (exercise) =>
          missingIds.has(exercise.id) &&
          !isRemovedRoutineExercise(exercise, removedIds),
      );
  }, [
    selectedRoutine,
    exercises,
    removedExerciseIds,
    historyBest,
    historyBestBySet,
    historyRecentBySet,
    historySeriesTypeMap,
  ]);

  const routineHistoryForTracking = useMemo(
    () =>
      collectExerciseTrackingRoutineTrainings({
        routineId: selectedRoutineId,
        routineName: selectedRoutine?.name || "",
        progressScopeId: selectedProgressScopeId,
        planId: selectedHistoryPlanId,
        slotId: selectedHistoryPlanSlotId,
        sources: [historyTrainings, generalHistoryTrainings],
      }),
    [
      generalHistoryTrainings,
      historyTrainings,
      selectedRoutine?.name,
      selectedRoutineId,
      selectedProgressScopeId,
      selectedHistoryPlanId,
      selectedHistoryPlanSlotId,
    ],
  );

  const planHistoryForTracking = useMemo(
    () =>
      collectExerciseTrackingPlanTrainings({
        planId: selectedHistoryPlanId,
        planIds: selectedHistoryPlanIds,
        routineIds: selectedHistoryPlanRoutineIds,
        sources: [planHistoryTrainings, generalHistoryTrainings],
      }),
    [
      generalHistoryTrainings,
      planHistoryTrainings,
      selectedHistoryPlanId,
      selectedHistoryPlanIds,
      selectedHistoryPlanRoutineIds,
    ],
  );

  const availableHistoryMovementModes = useMemo(() => {
    const history = [
      ...routineHistoryForTracking,
      ...planHistoryForTracking,
      ...generalHistoryTrainings,
    ];
    return ["bilateral", "unilateral"].filter(
      (movementMode) =>
        buildExerciseTrackingRows(trackingExercise, history, {
          compatibleOnly: false,
          movementMode,
        }).length > 0,
    );
  }, [
    trackingExercise,
    routineHistoryForTracking,
    planHistoryForTracking,
    generalHistoryTrainings,
  ]);
  const effectiveHistoryMovementMode = availableHistoryMovementModes.includes(
    historyMovementMode,
  )
    ? historyMovementMode
    : availableHistoryMovementModes[0] ||
      normalizeMovementMode(trackingExercise?.movementMode);

  const generalTrackingRows = useMemo(
    () =>
      buildExerciseTrackingRows(trackingExercise, generalHistoryTrainings, {
        compatibleOnly: false,
        movementMode: effectiveHistoryMovementMode,
      }),
    [trackingExercise, generalHistoryTrainings, effectiveHistoryMovementMode],
  );

  const trackingRows = useMemo(
    () =>
      buildExerciseTrackingRows(trackingExercise, routineHistoryForTracking, {
        compatibleOnly: false,
        movementMode: effectiveHistoryMovementMode,
      }),
    [routineHistoryForTracking, trackingExercise, effectiveHistoryMovementMode],
  );

  const planTrackingRows = useMemo(
    () =>
      buildExerciseTrackingRows(trackingExercise, planHistoryForTracking, {
        compatibleOnly: false,
        movementMode: effectiveHistoryMovementMode,
      }),
    [planHistoryForTracking, trackingExercise, effectiveHistoryMovementMode],
  );

  const handleViewExerciseTracking = useCallback(
    (exercise) => {
      setTrackingExerciseId(exercise.id);
      setHistoryMovementMode(normalizeMovementMode(exercise.movementMode));
      setHistoryViewScope(
        getInitialExerciseTrackingScope(
          exercise,
          routineHistoryForTracking,
          planHistoryForTracking,
        ),
      );
      setShowTracking(true);
    },
    [planHistoryForTracking, routineHistoryForTracking],
  );

  const visibleTrackingRows =
    historyViewScope === "plan"
      ? planTrackingRows
      : historyViewScope === "general"
        ? generalTrackingRows
        : trackingRows;

  const trackingSetCount = useMemo(() => {
    if (!visibleTrackingRows.length) return 0;
    return visibleTrackingRows.reduce(
      (acc, row) => Math.max(acc, row.sets.length),
      0,
    );
  }, [visibleTrackingRows]);
  const bestTrackingEntryKeysBySet = useMemo(
    () => getExerciseTrackingBestEntryKeysBySet(visibleTrackingRows),
    [visibleTrackingRows],
  );
  const restProgressPct = restDurationSeconds
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((restDurationSeconds - restRemainingSeconds) /
              restDurationSeconds) *
              100,
          ),
        ),
      )
    : 0;
  const restTimerDone = restTimerStarted && restRemainingSeconds <= 0;
  const nextRestDestination = restTimerDone && autoFlowTarget
    ? findAutoFlowDestination(exercises, autoFlowTarget.exerciseId)
    : null;
  const restActionLabel = getAutoFlowActionLabel(nextRestDestination, exercises);
  const restTimerLabel = formatMinuteDuration(restRemainingSeconds);
  const draftSyncLabel = getTrainingDraftSyncLabel(draftSyncStatus);
  const draftSyncTone =
    draftSyncStatus === "error" || draftSyncStatus === "conflict"
      ? "text-[color:var(--danger)]"
      : "text-[color:var(--text-muted)]";
  const showAutoRestCountdown = Boolean(
    isAdmin &&
    autoFlowEnabled &&
    autoFlowTarget &&
    !restTimerDone &&
    restTimerOpen &&
    !restTimerMinimized &&
    restTimerStarted,
  );
  const showAutoRestComplete = Boolean(
    isAdmin &&
    autoFlowEnabled &&
    autoFlowPrompt &&
    nextRestDestination &&
    restTimerOpen &&
    !restTimerMinimized,
  );

  const scheduleConfirmation = pendingScheduleChange ? (
    <TrainingScheduleConfirmation
      actualDate={pendingScheduleChange.actualDate}
      advancesCycle={
        ["sequential_cycle", "flexible_guided"].includes(pendingScheduleChange.scheduleMode) &&
        getTrainingLoadMetrics({ exercises }).completedSets > 0
      }
      confirmLabel="Guardar"
      returnFocus={() => completionSaveButton.current}
      onCancel={() => setPendingScheduleChange(null)}
      onConfirm={() => {
        const scheduleOverride = {
          ...pendingScheduleChange,
          acknowledged: true,
          acknowledgedAt: new Date().toISOString(),
        };
        setSelectedPlanContext((current) => ({ ...current, scheduleOverride }));
        setPendingScheduleChange(null);
        confirmFinishTraining({ scheduleOverride });
      }}
    />
  ) : null;

  const replacementConfirmation = pendingReplacement ? (
    <Modal
      title="¿Reemplazar sesión?"
      size="small"
      portal
      onClose={() => setPendingReplacement(null)}
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => setPendingReplacement(null)}
          >
            Volver
          </Button>
          <Button
            onClick={() => {
              replacementTrainingRef.current = pendingReplacement;
              setPendingReplacement(null);
              confirmFinishTraining();
            }}
          >
            Reemplazar
          </Button>
        </>
      }
    >
      <p className="text-sm text-[color:var(--text-muted)]">
        Ya hay un registro de esta rutina en la fecha elegida. Si lo reemplazas,
        se guardarán las series de esta sesión.
      </p>
    </Modal>
  ) : null;

  const hiddenEntriesConfirmation = hiddenEntriesWarning ? (
    <Modal
      title="Entradas fuera del formato"
      size="small"
      portal
      onClose={() => setHiddenEntriesWarning(null)}
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => {
              const { exerciseId } = hiddenEntriesWarning;
              setHiddenEntriesWarning(null);
              if (completionPageOpen) handleDismissCompletionPage();
              setExpandedExerciseId(exerciseId);
              focusExerciseBelowToolbar(exerciseId, { delay: 180 });
            }}
          >
            Revisar
          </Button>
          <Button
            onClick={() => {
              const { key, scheduleOverride } = hiddenEntriesWarning;
              approvedHiddenEntriesRef.current = key;
              setHiddenEntriesWarning(null);
              confirmFinishTraining({ scheduleOverride });
            }}
          >
            Guardar sin ellas
          </Button>
        </>
      }
    >
      <p className="text-sm text-[color:var(--text-muted)]">
        {hiddenEntriesWarning.count === 1
          ? "Hay una entrada registrada que quedará fuera de la sesión."
          : `Hay ${hiddenEntriesWarning.count} entradas registradas que quedarán fuera de la sesión.`}{" "}
        Vuelve al formato anterior del ejercicio para recuperarlas.
      </p>
    </Modal>
  ) : null;

  if (completionPageOpen && !isHistoryReadOnly) {
    return (
      <>
        <TrainingCompletePage
          routineName={selectorRoutine?.name || "Entrenamiento"}
          heroImage={getTrainingCompletionHeroImage(selectorRoutine)}
          completedExercises={completedExercises}
          totalExercises={exercises.length}
          completedSets={doneSets}
          totalSets={totalSets}
          progressPercent={progressPct}
          isComplete={sessionComplete}
          isSaved={Boolean(pendingPhotoTraining)}
          saveError={trainingSaveError}
          saveButtonRef={completionSaveButton}
          durationLabel={formatDuration(durationSeconds)}
          calorieEstimate={calorieEstimate}
          photoPreview={trainingPhotoPreview}
          photoError={trainingPhotoError}
          photoProcessing={trainingPhotoProcessing}
          onPhotoChange={handleTrainingPhotoChange}
          onClearPhoto={clearTrainingPhoto}
          isFinalizing={isFinalizing}
          finishLabel={
            pendingPhotoTraining
              ? trainingPhotoFile
                ? "Reintentar foto"
                : "Ver resumen"
              : undefined
          }
          onFinish={confirmFinishTraining}
          onDismiss={
            pendingPhotoTraining ? undefined : handleDismissCompletionPage
          }
          onSkipPhoto={
            pendingPhotoTraining && trainingPhotoFile
              ? () =>
                  completeFinalization(
                    pendingPhotoTraining.id,
                    pendingPhotoTraining.warnings,
                  )
              : undefined
          }
        />
        {scheduleConfirmation}
        {replacementConfirmation}
        {hiddenEntriesConfirmation}
      </>
    );
  }

  const closeSessionOptions = () => {
    setSessionMenuOpen(false);
    setDesktopSessionMenuOpen(false);
  };
  const trainingOptions = {
    routineName: selectedRoutine?.name,
    enabled: autoFlowEnabled,
    durationSeconds: autoRestDurationSeconds,
    onToggle: handleAutoFlowToggle,
    onDurationChange: handleAutoFlowDurationChange,
    onClose: closeSessionOptions,
    onEditRoutine: isAdmin ? () => {
      closeSessionOptions();
      handleEditRoutineFromTraining();
    } : undefined,
    onCancel: showCancelButton || isEditing ? handleCancel : undefined,
    isEditing,
  };

  const seriesRemovalToggle = !isHistoryReadOnly && (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Borrar series"
      aria-pressed={showSeriesRemoval}
      title={showSeriesRemoval ? "Ocultar botones de borrado" : "Mostrar botones de borrado"}
      onClick={() => setShowSeriesRemoval((visible) => !visible)}
      className={showSeriesRemoval
        ? "rounded-xl bg-[color:var(--surface-subtle)] text-[color:var(--danger)]"
        : "rounded-xl text-[color:var(--text-muted)]"}
    >
      <Trash2 size={17} aria-hidden="true" />
    </Button>
  );

  return (
    <main className="training-shell relative min-h-0 w-full max-w-full overflow-x-clip bg-[color:var(--bg)] text-[color:var(--text)]">
      {scheduleConfirmation}
      {replacementConfirmation}
      {hiddenEntriesConfirmation}
      {pendingMovementChange && (
        <TrainingMovementConfirmation
          exerciseName={pendingMovementChange.exerciseName}
          movementMode={pendingMovementChange.nextMode}
          onCancel={() => setPendingMovementChange(null)}
          onConfirm={confirmMovementModeChange}
          returnFocus={() => movementChangeTriggerRef.current}
        />
      )}
      {recoverDraftConfirmation && (
        <Modal
          title="¿Recuperar copia de la cuenta?"
          size="small"
          portal
          onClose={() => setRecoverDraftConfirmation(false)}
          footer={
            <>
              <Button variant="outline" onClick={() => setRecoverDraftConfirmation(false)}>
                Volver
              </Button>
              <Button onClick={recoverAccountDraft}>Recuperar copia</Button>
            </>
          }
        >
          <p className="text-sm text-[color:var(--text-muted)]">
            La copia de tu cuenta reemplazará el borrador de este dispositivo.
          </p>
        </Modal>
      )}
      {reloadHistoryConfirmation && (
        <Modal
          title="¿Cargar versión guardada?"
          size="small"
          portal
          onClose={() => setReloadHistoryConfirmation(false)}
          footer={
            <>
              <Button variant="outline" onClick={() => setReloadHistoryConfirmation(false)}>
                Volver
              </Button>
              <Button onClick={() => {
                setReloadHistoryConfirmation(false);
                loadTrainingById(editingId, { preserveOnFailure: true });
              }}>
                Cargar versión
              </Button>
            </>
          }
        >
          <p className="text-sm text-[color:var(--text-muted)]">
            Al cargar la versión guardada se descartarán los cambios que aún tienes en pantalla.
          </p>
        </Modal>
      )}
      <div
        className={`relative mx-auto w-full max-w-full min-w-0 overflow-x-clip space-y-4 ${
          !setupStarted && !isEditing
            ? "md:max-w-5xl xl:max-w-6xl 2xl:max-w-[1280px]"
            : "md:max-w-5xl md:px-4 lg:max-w-7xl 2xl:max-w-[1500px]"
        } ${
          showMobileTrainingBar
            ? sessionComplete
              ? "pt-[7.75rem] md:pt-4"
              : "pt-[3.75rem] md:pt-4"
            : !setupStarted && !isEditing
              ? "pt-0"
              : "pt-4"
        } ${!setupStarted && !isEditing ? "pb-0" : "pb-28"}`}
      >
        {setupStarted && draftSyncStatus === "conflict" && !isEditing && (
          <div className="mx-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-3 md:mx-0">
            <p role="status" className="text-sm text-[color:var(--text)]">
              Tu sesión está guardada en este dispositivo. La copia de tu cuenta cambió.
            </p>
            <Button variant="outline" onClick={() => setRecoverDraftConfirmation(true)}>
              Recuperar copia de la cuenta
            </Button>
          </div>
        )}
        {isEditing && historyWriteConflict && (
          <div className="mx-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-[color:var(--border)] bg-[color:var(--surface)] px-4 py-3 md:mx-0">
            <p role="alert" className="text-sm text-[color:var(--text)]">
              Esta sesión cambió en otro dispositivo. Tus cambios siguen en pantalla.
            </p>
            <Button variant="outline" onClick={() => setReloadHistoryConfirmation(true)}>
              Cargar versión guardada
            </Button>
          </div>
        )}
        {showMobileTrainingBar && (
          <div
            data-training-header
            className="training-session-toolbar fixed left-0 right-0 top-0 z-40 border-b border-[color:var(--border)] bg-[color:var(--bg)]/96 px-3 py-2 backdrop-blur md:hidden"
          >
            <div className="mx-auto flex max-w-md items-center gap-1.5">
              {isHistoryReadOnly ? (
                <button
                  type="button"
                  onClick={handleExitHistoryView}
                  className="grid h-10 w-10 shrink-0 place-items-center text-[color:var(--text)]"
                  aria-label="Volver al historial"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              ) : (
                <>
                  <MobileMenuButton />
                  <button
                    type="button"
                    onClick={() => setSessionMenuOpen(true)}
                    className="overflow-menu-trigger !h-11 !w-11"
                    aria-label="Opciones del entrenamiento"
                    aria-expanded={sessionMenuOpen}
                    aria-haspopup="dialog"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </button>
                </>
              )}
              <div className="min-w-0 flex-1" aria-hidden="true" />
              {isEditing && !isHistoryReadOnly ? (
                <label
                  className="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                  title={`Cambiar fecha: ${formatLongDate(sessionDate)}`}
                  aria-label={`Cambiar fecha de la sesión. Fecha actual: ${formatLongDate(sessionDate)}`}
                >
                  <CalendarDays className="h-4 w-4" />
                  <input
                    type="date"
                    value={sessionDate}
                    max={getLocalISODate()}
                    onChange={(event) =>
                      handleHistoryDateChange(event.target.value)
                    }
                    className="absolute inset-0 cursor-pointer opacity-0"
                    aria-label="Seleccionar nueva fecha de la sesión"
                  />
                </label>
              ) : null}
              {isHistoryReadOnly ? (
                <div className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--card)] px-2.5 font-mono text-sm font-black text-[color:var(--text)] dark:rounded-[3px]">
                  <Timer className="h-4 w-4 text-[color:var(--text-muted)]" />
                  {formatDuration(durationSeconds)}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={isRunning ? handlePause : handleStart}
                  className="training-session-toolbar__timer inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] px-3 font-mono text-sm font-black text-[color:var(--text)]"
                  aria-label={`${isRunning ? "Pausar" : "Reanudar"} entrenamiento, ${formatDuration(durationSeconds)}`}
                  title={draftSyncLabel}
                >
                  <span
                    className={`training-session-toolbar__sync-dot ${
                      draftSyncStatus === "error" || draftSyncStatus === "conflict"
                        ? "is-error"
                        : draftSyncStatus === "offline"
                          ? "is-offline"
                          : draftSyncStatus === "saving"
                            ? "is-saving"
                            : "is-saved"
                    }`}
                    aria-hidden="true"
                  />
                  {formatDuration(durationSeconds)}
                  <span className="sr-only" aria-live="polite">
                    {draftSyncLabel}
                  </span>
                </button>
              )}
              {!isHistoryReadOnly && !sessionComplete ? (
                <button
                  type="button"
                  onClick={handleOpenRestTimer}
                  className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[color:var(--border)] ${
                    restTimerRunning
                      ? "bg-[#181918] text-white dark:bg-[#e2ff00] dark:text-black"
                      : "bg-[color:var(--card)] text-[color:var(--text)]"
                  }`}
                  aria-label="Abrir temporizador de descanso"
                >
                  <Hourglass className="h-4 w-4" />
                  {restTimerStarted ? (
                    <span className="absolute -right-1.5 -top-1.5 rounded-full bg-[#181918] px-1.5 py-0.5 text-[11px] font-black leading-none text-white dark:bg-[#e2ff00] dark:text-black">
                      {restTimerLabel}
                    </span>
                  ) : null}
                </button>
              ) : null}
              {isHistoryReadOnly ? (
                <button
                  type="button"
                  onClick={handleEnableHistoryEdit}
                  className="theme-accent-solid inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-black uppercase dark:rounded-[3px]"
                >
                  <Pencil className="h-4 w-4" />
                  Editar rutina
                </button>
              ) : showFinishButton ? (
                <motion.button
                  type="button"
                  onClick={handleFinish}
                  disabled={!exercises.length || isFinalizing || historyWriteConflict}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#181918] px-0 text-xs font-black uppercase text-white disabled:opacity-60 min-[400px]:flex min-[400px]:w-auto min-[400px]:gap-1.5 min-[400px]:px-3 dark:bg-[#e2ff00] dark:text-black ${
                    sessionComplete
                      ? "shadow-[0_0_0_4px_rgba(24,25,24,0.14)] dark:shadow-[0_0_0_4px_rgba(226,255,0,0.12)]"
                      : ""
                  }`}
                  initial={false}
                  animate={
                    sessionComplete && !reduceMotion
                      ? { scale: [1, 1.12, 1] }
                      : { scale: 1 }
                  }
                  transition={{ duration: 0.65, delay: 0.18 }}
                  aria-label={
                    isFinalizing
                      ? "Guardando entrenamiento"
                      : isEditing ? "Guardar cambios" : "Finalizar entrenamiento"
                  }
                >
                  {isFinalizing ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Flag className="h-4 w-4" />
                  )}
                  <span className="hidden min-[400px]:inline">
                    {isFinalizing ? "Guardando" : isEditing ? "Guardar" : "Finalizar"}
                  </span>
                </motion.button>
              ) : null}
            </div>
            <AnimatePresence initial={false}>
              {sessionComplete ? (
                <motion.div
                  data-training-complete-summary
                  initial={
                    reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: reduceMotion ? 0 : 0.3 }}
                  className="mx-auto mt-2 grid max-w-md grid-cols-[minmax(0,1fr)_auto_auto] items-center border-t border-[#181918]/25 pt-2 dark:border-[#e2ff00]/25"
                >
                  <div className="min-w-0 pr-3">
                    <p className="font-condensed text-[9px] font-black uppercase text-[#181918] dark:text-[#e2ff00]">
                      Rutina activa
                    </p>
                    <p className="truncate font-condensed text-[15px] font-black uppercase leading-none">
                      {selectorRoutine?.name || "Rutina completada"}
                    </p>
                  </div>
                  <div className="border-l border-[color:var(--border)] px-3 text-center">
                    <p className="font-condensed text-[9px] font-black uppercase text-[color:var(--text-muted)]">
                      Ejercicios listos
                    </p>
                    <p className="font-condensed text-base font-black leading-none text-[#181918] dark:text-[#e2ff00]">
                      {completedExercises}/{exercises.length}
                    </p>
                  </div>
                  <div className="border-l border-[color:var(--border)] pl-3 text-center">
                    <p className="font-condensed text-[9px] font-black uppercase text-[color:var(--text-muted)]">
                      Total series
                    </p>
                    <p className="font-condensed text-base font-black leading-none">
                      {totalSets}
                    </p>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        )}

        {sessionMenuOpen && showMobileTrainingBar ? (
          <TrainingSessionOptions {...trainingOptions} presentation="sheet" />
        ) : null}

        <div className="app-page-header hidden items-start justify-between md:flex">
          <h1 className="app-page-title min-w-0">
            {isHistoryReadOnly
              ? "Entrenamiento registrado"
              : "Registrar entrenamiento"}
          </h1>
          <div className="flex items-center gap-2">
            {!setupStarted && !isEditing ? (
              <DevTrainingDateControl
                value={sessionDate}
                onChange={handleDevTrainingDateChange}
              />
            ) : null}
            {isHistoryReadOnly ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExitHistoryView}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Historial
                </Button>
                <Button
                  size="sm"
                  className="theme-accent-solid"
                  onClick={handleEnableHistoryEdit}
                >
                  <Pencil className="h-4 w-4" />
                  Editar rutina
                </Button>
              </>
            ) : isEditing ? (
              <Button variant="outline" size="sm" onClick={handleExitEdit}>
                Salir de edición
              </Button>
            ) : null}
          </div>
        </div>

        {!setupStarted && !isEditing ? (
          <section
            className={`training-setup-page mx-auto flex min-h-[calc(100dvh-96px)] w-full max-w-md flex-col px-[6px] pb-28 md:min-h-0 md:max-w-4xl md:px-0 md:pb-0 ${
              branchReady &&
              import.meta.env.VITE_SHOW_LEGACY_ROUTINE_PICKER !== "true"
                ? "training-setup-page--static"
                : ""
            }`}
          >
            <MobilePageHeader
              title="Entrenar"
              className="training-setup-page__header"
              actions={
                <>
                  <DevTrainingDateControl
                    value={sessionDate}
                    onChange={handleDevTrainingDateChange}
                  />
                  <button
                    type="button"
                    onClick={() => onNavigate("perfil")}
                    className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[color:var(--border)] bg-[color:var(--card)]"
                    aria-label="Abrir perfil"
                  >
                    <ProfileAvatar
                      avatarId={profile?.avatarId || authUser?.profile?.avatarId}
                      gender={profile?.gender || authUser?.profile?.gender}
                      photoId={
                        profile?.avatarPhotoId ||
                        authUser?.profile?.avatarPhotoId
                      }
                      name={profile?.name || authUser?.name}
                      className="h-full w-full"
                      fallbackClassName="bg-[#ead8dd] text-sm font-semibold text-[#4a2430]"
                    />
                  </button>
                </>
              }
            />

            <div className="training-setup-page__content space-y-8">
              {requiresBranchSelection ? (
                <div className="space-y-4">
                  <SetupStep
                    number={1}
                    title="Seleccionar sucursal"
                    subtitle="¿Dónde vas a entrenar hoy?"
                    active={!branchConfirmed}
                    done={branchConfirmed}
                  />

                  <div className="space-y-3">
                    {branchConfirmed ? (
                      <BranchCard
                        branch={selectedBranch}
                        selected
                        compact
                        onClick={handleReopenBranchSelection}
                      />
                    ) : (
                      branchOptions.map((branch) => (
                        <BranchCard
                          key={branch}
                          branch={branch}
                          selected={false}
                          onClick={() => handleBranchChange(branch)}
                        />
                      ))
                    )}
                  </div>
                </div>
              ) : null}

              {branchReady ? (
                <div className="training-setup-page__planner-fullbleed">
                  <ActivePlanWorkoutPlanner
                    plan={activeTrainingPlan}
                    allowStandalone={allowStandaloneRoutines}
                    suggestedRoutines={suggestedRoutines}
                    onPreviewRoutine={setRoutineToPreview}
                    completedPlan={latestCompletedTrainingPlan}
                    continuationPlan={continuationPlan}
                    scheduledPlan={scheduledTrainingPlan}
                    routines={allRoutineOptions}
                    trainings={trainings}
                    loading={
                      trainingPlanLoading || routinesLoading || !trainingsSynced
                    }
                    error={trainingPlanError || routinesError || trainingsError}
                    selectedWeek={selectedPlanWeek}
                    currentDate={sessionDate}
                    onRetry={() => {
                      loadActiveTrainingPlan({ force: true });
                      reloadTrainings();
                      reloadRoutines?.();
                    }}
                    onOpenPlans={() => {
                      window.sessionStorage.setItem(TRAINING_PLAN_LIST_INTENT_KEY, "1");
                      onNavigate?.("rutinas");
                    }}
                    quickPlanDrafts={listQuickPlanDrafts(getQuickPlanDraftKey(authUser))}
                    onCreateQuickPlan={(draftKey = "1") => {
                      window.sessionStorage.setItem(QUICK_PLAN_INTENT_KEY, draftKey);
                      onNavigate?.("rutinas");
                    }}
                    onExtendPlan={
                      latestCompletedTrainingPlan?.coachId ||
                      (authUser?.role === "Cliente" &&
                        authUser?.trainingMode === "coach_managed")
                        ? undefined
                        : handleExtendCompletedPlan
                    }
                    onStart={handleStartPlanRoutine}
                    onAdvance={handleAdvancePlanCycle}
                    advancing={advancingPlanCycle}
                    preparingRoutineId={pendingPlanRoutineId}
                    getRoutineExercises={getPreviewExercises}
                    weightKg={profile?.weight}
                    restTimingEnabled={autoFlowEnabled}
                    restDurationSeconds={autoRestDurationSeconds}
                    onRestTimingToggle={handleAutoFlowToggle}
                    onRestDurationChange={handleAutoFlowDurationChange}
                  />
                </div>
              ) : null}

              {branchReady &&
              import.meta.env.VITE_SHOW_LEGACY_ROUTINE_PICKER === "true" ? (
                <div className="space-y-5 bg-[#f5f5f5] p-4 text-[#1a1a1a] shadow-sm dark:bg-black dark:text-white md:border md:border-[#d8d8d8] md:dark:border-[#252525]">
                  <div className="relative grid grid-cols-3 gap-2 pb-2">
                    <div className="absolute left-[16.66%] right-[16.66%] top-3.5 h-1 bg-[#e2e2e5] dark:bg-[#252525]" />
                    {(requiresBranchSelection
                      ? [
                          { number: 1, label: "Sucursal", state: "done" },
                          { number: 2, label: "Rutina", state: "active" },
                          { number: 3, label: "Inicio", state: "next" },
                        ]
                      : [
                          { number: 1, label: "Rutina", state: "active" },
                          { number: 2, label: "Revisión", state: "next" },
                          { number: 3, label: "Inicio", state: "next" },
                        ]
                    ).map((step) => (
                      <div
                        key={step.number}
                        className="relative z-10 flex flex-col items-center"
                      >
                        <span
                          className={`font-condensed grid h-8 w-8 place-items-center rounded-full border text-sm font-bold ${
                            step.state === "active"
                              ? "border-[#181918] bg-[#181918] text-white dark:border-[#e2ff00] dark:bg-[#e2ff00] dark:text-black"
                              : step.state === "done"
                                ? "border-[#1a1a1a] bg-[#1a1a1a] text-white dark:border-white dark:bg-white dark:text-black"
                                : "border-[#555752] bg-[#f5f5f5] text-[#1a1a1a] dark:border-white dark:bg-black dark:text-white"
                          }`}
                        >
                          {step.state === "done" ? (
                            <Check className="h-4 w-4 stroke-[3]" />
                          ) : (
                            step.number
                          )}
                        </span>
                        <span className="font-condensed mt-2 text-xs font-bold uppercase text-[#472d28] dark:text-white">
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h2 className="font-condensed text-3xl font-bold uppercase leading-none text-[#1a1a1a] dark:text-white">
                      Selecciona tu rutina
                    </h2>
                    <p className="mt-2 text-sm font-medium text-[#6d6462] dark:text-[#a8a8a8]">
                      Elige el entrenamiento que realizarás hoy.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {routinesLoading ? (
                      <div
                        className="border border-[color:var(--accent)] bg-[color:var(--accent)] p-5 text-sm font-bold text-[color:var(--accent-contrast)]"
                        role="status"
                      >
                        Cargando rutinas...
                      </div>
                    ) : routinesError ? (
                      <div className="space-y-3 border border-red-300 bg-red-50 p-5 text-sm font-semibold text-red-800 dark:border-red-500/35 dark:bg-red-500/10 dark:text-red-200">
                        <p>No se pudieron cargar tus rutinas.</p>
                        <button
                          type="button"
                          className="h-10 border border-current px-4 font-bold uppercase"
                          onClick={() => reloadRoutines?.()}
                        >
                          Reintentar
                        </button>
                      </div>
                    ) : routineOptions.length ? (
                      <>
                        <div className="grid gap-3">
                          {visibleRoutineOptions.map((routine) => (
                            <RoutineSetupCard
                              key={routine.id}
                              routine={routine}
                              selected={routine.id === selectedRoutineId}
                              onClick={() => handleSelectRoutine(routine.id)}
                            />
                          ))}
                        </div>
                        {routineOptions.length > 3 ? (
                          <button
                            type="button"
                            className="font-condensed h-11 w-full border border-[#8e8e93] bg-transparent text-sm font-bold uppercase tracking-[0.08em] text-[#1a1a1a] hover:border-[#181918] hover:text-[#101110] dark:border-[#4a4a4a] dark:text-white dark:hover:border-[#e2ff00] dark:hover:text-[#e2ff00]"
                            onClick={() =>
                              setShowAllRoutineOptions((current) => !current)
                            }
                          >
                            {showAllRoutineOptions
                              ? "Mostrar menos"
                              : `Ver ${routineOptions.length - visibleRoutineOptions.length} rutinas más`}
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <div className="border border-dashed border-[#8e8e93] bg-[#fbfaff] p-5 text-sm font-semibold text-[#6d6462] dark:border-[#4a4a4a] dark:bg-[#1b1b1b] dark:text-[#a8a8a8]">
                        <p>
                          {locationDisabled
                            ? "No hay rutinas disponibles."
                            : `No hay rutinas disponibles para ${getBranchTitle(effectiveBranch)}.`}
                        </p>
                        {!locationDisabled && allRoutineOptions.length ? (
                          <p className="mt-2 text-[13px] font-medium">
                            Tienes {allRoutineOptions.length} rutina(s)
                            asignadas a otra sucursal.
                          </p>
                        ) : null}
                      </div>
                    )}
                    {loadingTraining ? (
                      <div className="border border-[color:var(--accent)] bg-[color:var(--accent)] p-4 text-sm font-bold text-[color:var(--accent-contrast)]">
                        Preparando rutina e historial...
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="hidden fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 mt-auto border-t border-[#1a1a1a] bg-[#f5f5f5]/95 px-3 py-3 backdrop-blur dark:border-[#252525] dark:bg-[#121212]/95 md:static md:mt-4 md:border md:border-[#d8d8d8] md:dark:border-[#252525]">
              <div className="mx-auto w-full max-w-md md:max-w-none">
                <Button
                  className="font-condensed h-12 w-full rounded-none border-0 !bg-[#181918] text-xl font-bold uppercase tracking-[0.04em] text-white shadow-none hover:!bg-[#2b2d2a] focus-visible:ring-[#181918] disabled:!bg-[#d6d4d4] disabled:text-[#8e8e93] dark:!bg-[#e2ff00] dark:text-black dark:hover:!bg-[#cbe600] dark:focus-visible:ring-[#e2ff00] dark:disabled:!bg-[#343434] dark:disabled:text-[#777]"
                  disabled={
                    !branchReady ||
                    !selectedRoutineId ||
                    loadingTraining ||
                    Boolean(pendingSameDayTraining)
                  }
                  onClick={handleStartSetupSession}
                >
                  {loadingTraining
                    ? "Cargando rutina"
                    : pendingSameDayTraining
                      ? "Elige cómo continuar"
                      : "Iniciar entrenamiento"}
                  <ArrowRight className="h-4 w-4 stroke-[3]" />
                </Button>
                <RestTimingControl
                  className="mt-3"
                  enabled={autoFlowEnabled}
                  durationSeconds={autoRestDurationSeconds}
                  onToggle={handleAutoFlowToggle}
                  onDurationChange={handleAutoFlowDurationChange}
                />
              </div>
            </div>
          </section>
        ) : null}

        {setupStarted || isEditing ? (
          <div
            data-training-session-bar
            className="hidden md:sticky md:top-2 md:z-20 md:block"
          >
            <Card
              className={`overflow-visible border bg-[color:var(--card)]/95 p-0 backdrop-blur transition-[border-color,box-shadow] ${
                sessionComplete
                  ? "border-[#181918]/60 shadow-[0_12px_32px_rgba(24,25,24,0.14)] dark:border-[#e2ff00]/55 dark:shadow-[0_12px_34px_rgba(226,255,0,0.09)]"
                  : "border-[color:var(--border)] shadow-lg"
              }`}
            >
              <div className="flex min-h-[76px] items-center gap-5 px-5 py-3">
                <div className="grid min-w-[360px] flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-5">
                  <div className="min-w-0">
                    {sessionComplete ? (
                      <div className="flex items-center gap-3">
                        <motion.span
                          aria-hidden="true"
                          initial={reduceMotion ? false : { scale: 0.6 }}
                          animate={{ scale: 1 }}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#181918] text-white dark:bg-[#e2ff00] dark:text-black"
                        >
                          <Check className="h-5 w-5 stroke-[3]" />
                        </motion.span>
                        <div className="min-w-0">
                          <p className="font-condensed text-[10px] font-black uppercase text-[#181918] dark:text-[#e2ff00]">
                            Series completas
                          </p>
                          <div className="mt-0.5 flex min-w-0 items-center gap-2">
                            <p className="truncate font-condensed text-xl font-black uppercase leading-none">
                              {selectorRoutine?.name || "Entrenamiento"}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="font-condensed text-[10px] font-black uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
                          Rutina activa
                        </p>
                        <p className="mt-1 truncate font-condensed text-xl font-black uppercase leading-none text-[#181918] dark:text-[#e2ff00]">
                          {selectorRoutine?.name || "Rutina seleccionada"}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="min-w-[180px] border-l border-[color:var(--border)] pl-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-muted)]">
                      Duración
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-2xl leading-none text-[color:var(--text)]">
                        {formatDuration(durationSeconds)}
                      </span>
                      <Badge
                        variant={
                          isHistoryReadOnly
                            ? "completed"
                            : isRunning
                              ? "active"
                              : "paused"
                        }
                      >
                        {isHistoryReadOnly
                          ? "Registrado"
                          : isRunning
                            ? "En curso"
                            : "Pausado"}
                      </Badge>
                    </div>
                    {activeExercise ? (
                      <p className="mt-1 max-w-[220px] truncate text-[11px] text-[color:var(--text-muted)]">
                        Actual: {activeExercise.name} ·{" "}
                        {formatDuration(activeExerciseDuration)}
                      </p>
                    ) : null}
                  </div>
                </div>
                {!isHistoryReadOnly ? (
                  <div className="flex shrink-0 items-center gap-2">
                    {!sessionComplete ? (
                      <>
                        <Button
                          type="button"
                          variant={restTimerRunning ? "accentSolid" : "outline"}
                          className="h-10 min-w-[112px] rounded-md px-3"
                          onClick={handleOpenRestTimer}
                        >
                          <Hourglass className="h-4 w-4" />
                          <span>
                            {restTimerStarted ? restTimerLabel : "Descanso"}
                          </span>
                        </Button>
                        <Button
                          variant="outline"
                          className="h-10 min-w-[116px] rounded-md px-4"
                          onClick={isRunning ? handlePause : handleStart}
                        >
                          {isRunning ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                          <span>{isRunning ? "Pausar" : "Reanudar"}</span>
                        </Button>
                      </>
                    ) : null}
                    {showFinishButton ? (
                      <motion.div
                        initial={false}
                        animate={
                          sessionComplete && !reduceMotion
                            ? { scale: [1, 1.035, 1] }
                            : { scale: 1 }
                        }
                        transition={{ duration: 0.7, delay: 0.2 }}
                      >
                        <Button
                          className={`h-10 rounded-md px-4 ${
                            sessionComplete ? "min-w-[190px]" : "min-w-[126px]"
                          }`}
                          onClick={handleFinish}
                          disabled={!exercises.length || isFinalizing || historyWriteConflict}
                        >
                          {isFinalizing ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <Flag className="h-4 w-4" />
                          )}
                          <span>
                            {isFinalizing
                              ? "Guardando"
                              : isEditing ? "Guardar cambios" : sessionComplete
                                ? "Finalizar entrenamiento"
                                : "Finalizar"}
                          </span>
                        </Button>
                      </motion.div>
                    ) : null}
                    <div className="relative" ref={desktopSessionMenuRef}>
                      <Button
                        type="button"
                        variant="outline"
                        className="overflow-menu-trigger !h-10 !w-10 !p-0"
                        onClick={() =>
                          setDesktopSessionMenuOpen((current) => !current)
                        }
                        aria-expanded={desktopSessionMenuOpen}
                        aria-haspopup="dialog"
                        aria-label="Opciones del entrenamiento"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                      {desktopSessionMenuOpen ? (
                        <TrainingSessionOptions {...trainingOptions} />
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="flex min-h-11 items-center justify-between gap-4 border-t border-[color:var(--border)] bg-[color:var(--bg)]/55 px-5 py-2 text-xs text-[color:var(--text-muted)]">
                <button
                  type="button"
                  onClick={() => {
                    if (sessionLocked) return;
                    if (datePickerRef.current?.showPicker) {
                      datePickerRef.current.showPicker();
                    } else if (datePickerRef.current) {
                      datePickerRef.current.focus();
                      datePickerRef.current.click();
                    }
                  }}
                  disabled={sessionLocked || isHistoryReadOnly}
                  className="relative inline-flex shrink-0 items-center gap-2 font-semibold text-[color:var(--text)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CalendarDays className="h-4 w-4 text-[color:var(--text-muted)]" />
                  {formatLongDate(sessionDate)}
                  <input
                    ref={datePickerRef}
                    type="date"
                    value={sessionDate}
                    disabled={sessionLocked || isHistoryReadOnly}
                    max={isEditing ? getLocalISODate() : undefined}
                    onChange={(e) =>
                      isEditing
                        ? handleHistoryDateChange(e.target.value)
                        : setSessionDate(
                            e.target.value
                              ? e.target.value.slice(0, 10)
                              : getLocalISODate(),
                          )
                    }
                    className="absolute inset-0 cursor-pointer opacity-0"
                    aria-label="Seleccionar fecha"
                  />
                </button>
                {!isHistoryReadOnly && !isEditing ? (
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${draftSyncTone}`}
                    aria-live="polite"
                  >
                    {draftSyncLabel}
                  </span>
                ) : null}
                <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
                  <strong className="shrink-0 text-sm text-[color:var(--text)]">
                    {doneSets}/{totalSets} series
                  </strong>
                  <div
                    className="h-1.5 min-w-20 max-w-56 flex-1 overflow-hidden rounded-full bg-[color:var(--border)]"
                    role="progressbar"
                    aria-label="Progreso de series"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={progressPct}
                  >
                    <span
                      className="block h-full rounded-full bg-[#181918] transition-[width] duration-300 dark:bg-[#e2ff00]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 font-bold tabular-nums text-[#181918] dark:text-[#e2ff00]">
                    {progressPct}%
                  </span>
                  <span className="shrink-0 border-l border-[color:var(--border)] pl-3 font-semibold text-[color:var(--text)]">
                    {completedExercises}/{formatExerciseCount(exercises.length)}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        ) : null}

        {(setupStarted || isEditing) && selectedRoutineId && (
          <section className="training-active-overview space-y-3 md:hidden">
            <article
              data-training-overview
              className={`relative isolate min-h-[152px] overflow-hidden rounded-[1.5rem] border shadow-[0_16px_36px_rgba(18,18,18,0.18)] ${
                sessionComplete
                  ? "border-[#181918]/70 dark:border-[#e2ff00]/60"
                  : "border-white/15"
              }`}
            >
              <div className="training-active-overview__visual">
                <motion.img
                  key={getTrainingCompletionHeroImage(selectorRoutine)}
                  src={getTrainingCompletionHeroImage(selectorRoutine)}
                  alt=""
                  initial={
                    reduceMotion ? false : { scale: 1.06, opacity: 0.82 }
                  }
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.75,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
                <div className="training-active-overview__shade absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-black/25" />
                <div className="training-active-overview__fade absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
              </div>

              <motion.div
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.45,
                  delay: reduceMotion ? 0 : 0.12,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="training-active-overview__content flex min-h-[152px] flex-col justify-between p-4 text-white"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="training-active-overview__status inline-flex rounded-full border border-white/20 bg-black/25 px-2.5 py-1 font-condensed text-[11px] font-black uppercase tracking-[0.12em] text-white/90 backdrop-blur-sm">
                      {isHistoryReadOnly
                        ? "Sesión registrada"
                        : sessionComplete
                          ? "Series completas"
                          : "Rutina activa"}
                    </span>
                  </div>
                  <strong className="training-active-overview__percent font-condensed text-2xl font-black tabular-nums drop-shadow-sm">
                    {progressPct}%
                  </strong>
                </div>

                <div>
                  <h2 className="training-active-overview__title truncate font-condensed text-[1.875rem] font-semibold uppercase leading-none tracking-[-0.025em] drop-shadow-sm">
                    {selectorRoutine?.name || "Rutina seleccionada"}
                  </h2>
                  <div className="training-active-overview__stats mt-3 flex items-center justify-between gap-3 text-xs font-semibold text-white/80">
                    <span>
                      {doneSets} de {totalSets} series
                    </span>
                    <span>
                      {completedExercises} de {exercises.length} ejercicios
                    </span>
                  </div>
                  <div
                    className="training-active-overview__progress mt-2 h-1.5 overflow-hidden rounded-full bg-white/25"
                    role="progressbar"
                    aria-label="Progreso de series"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={progressPct}
                  >
                    <motion.span
                      className="block h-full rounded-full bg-white"
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${progressPct}%` }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.65,
                        delay: reduceMotion ? 0 : 0.2,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                    />
                  </div>
                </div>
              </motion.div>
            </article>
          </section>
        )}

        <div
          className={`min-w-0 max-w-full gap-4 ${
            !sessionLocked || isEditing
              ? "md:grid-cols-[360px_minmax(0,1fr)]"
              : "md:grid-cols-1"
          } ${setupStarted || isEditing ? "grid" : "hidden"}`}
        >
          {!sessionLocked || isEditing ? (
            <div className="hidden min-w-0 max-w-full space-y-4 md:block">
              <Card className="space-y-4 border border-[color:var(--border)] bg-[color:var(--card)]/85 p-4 shadow-sm backdrop-blur">
                {requiresBranchSelection ? (
                  <div className="space-y-2">
                    <p className="text-[11px] uppercase text-[color:var(--text-muted)] font-semibold">
                      Sucursal
                    </p>
                    <select
                      value={selectedBranch}
                      onChange={(e) => handleBranchChange(e.target.value)}
                      disabled={sessionLocked || isHistoryReadOnly}
                      className="w-full rounded-full border border-[color:var(--border)] bg-[color:var(--bg)] px-3 py-2 text-sm text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[#181918]/30 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-[#e2ff00]/30"
                    >
                      {branchOptions.map((b) => (
                        <option
                          key={b}
                          value={b}
                          className="bg-[color:var(--card)] text-[color:var(--text)]"
                        >
                          {getBranchTitle(b)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <p className="text-[11px] uppercase text-[color:var(--text-muted)] font-semibold">
                    Rutina seleccionada
                  </p>
                  <RoutineSelector
                    routine={
                      selectorRoutine || {
                        id: "sin-rutina",
                        name: routinesLoading
                          ? "Cargando..."
                          : "Selecciona una rutina",
                        location: selectedBranch || DEFAULT_BRANCH,
                        exerciseCount: 0,
                        lastDate: "--",
                      }
                    }
                    routines={routineOptions}
                    onSelect={handleSelectRoutine}
                    disabled={sessionLocked || isHistoryReadOnly}
                    showLocation={requiresBranchSelection}
                  />
                </div>
              </Card>
            </div>
          ) : null}

          <section className="min-w-0 max-w-full space-y-3">
            {selectedRoutineId ? (
              <>
                <div className="min-w-0 max-w-full space-y-4">
                  {!isHistoryReadOnly ? (
                    <ExerciseOrderPanel
                      exercises={exercises}
                      active={isOrderingExercises}
                      onReorder={(nextOrder) =>
                        setExercises(applyExerciseOrder(nextOrder))
                      }
                      onMove={handleMoveExercise}
                    />
                  ) : null}

                  <div
                    className={`training-exercise-groups min-w-0 max-w-full space-y-3 ${
                      isOrderingExercises ? "hidden" : "md:hidden"
                    }`}
                  >
                    {groupedExercises.map(({ key, muscle, items }, groupIndex) => (
                      <div
                        key={key}
                        className="training-exercise-group min-w-0 max-w-full space-y-3"
                      >
                        <div className="training-exercise-group__header flex flex-wrap items-center justify-between gap-2 px-1">
                          <div>
                            <p className="training-exercise-group-title text-xl font-semibold text-[color:var(--text)]">
                              {muscle}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="training-exercise-group-count text-sm font-medium uppercase">
                              {formatExerciseCount(items.length)}
                            </span>
                            {groupIndex === 0 && seriesRemovalToggle}
                          </div>
                        </div>
                        {items.map((ex) => {
                          const movementConfig = getRoutineMovementConfig(
                            selectedRoutine?.raw?.exercises || [],
                            ex,
                          );
                          const storedHistory = storedExerciseHistoryById.get(
                            String(ex.exerciseId || ex.id || ""),
                          );
                          return (
                            <ExerciseCard
                              key={ex.id}
                              executionPosition={exercisePositions.get(ex.id)}
                              readOnly={isHistoryReadOnly}
                              showSeriesRemoval={showSeriesRemoval}
                              open={expandedExerciseId === ex.id}
                              onToggleOpen={() => handleToggleExercise(ex.id)}
                              exercise={{
                                ...ex,
                                durationSeconds:
                                  timingSummary.exerciseDurations.get(ex.id) ||
                                  0,
                                isActive: activeExerciseId === ex.id,
                                supportsUnilateral:
                                  movementConfig.supportsUnilateral,
                                movementMode:
                                  ex.movementMode ||
                                  movementConfig.movementMode,
                                hasStoredHistory: Boolean(storedHistory),
                                storedHistoryLastDate:
                                  storedHistory?.lastDate || "",
                              }}
                              onAddSet={() => handleAddSet(ex.id)}
                              onUpdateEntry={(setId, entryId, field, value) =>
                                handleUpdateEntry(
                                  ex.id,
                                  setId,
                                  entryId,
                                  field,
                                  value,
                                )
                              }
                              onToggleEntry={(setId, entryId) =>
                                handleToggleEntry(ex.id, setId, entryId)
                              }
                              onRemoveSet={(setId) =>
                                handleRemoveSet(ex.id, setId)
                              }
                              onRemoveExercise={() =>
                                handleRemoveExercise(ex.id)
                              }
                              onSeriesTypeChange={(value) =>
                                handleSeriesTypeChange(ex.id, value)
                              }
                              onMovementModeChange={(value) =>
                                handleMovementModeChange(ex.id, value)
                              }
                              onSetupNoteChange={(value) =>
                                handleSetupNoteChange(ex.id, value)
                              }
                              onSwapVariant={(direction) =>
                                handleSwapVariant(ex.id, direction)
                              }
                              onActivate={() =>
                                handleStartExerciseNow(ex.id, { silent: true })
                              }
                              onViewTracking={() =>
                                handleViewExerciseTracking(ex)
                              }
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <div
                    className={`min-w-0 max-w-full space-y-4 ${
                      isOrderingExercises ? "hidden" : "hidden md:block"
                    }`}
                  >
                    {groupedExercises.map(({ key, muscle, items }, groupIndex) => (
                      <div key={key} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <div>
                            <p className="training-exercise-group-title text-xl font-semibold text-[color:var(--text)]">
                              {muscle}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="training-exercise-group-count text-sm font-medium uppercase">
                              {formatExerciseCount(items.length)}
                            </span>
                            {groupIndex === 0 && seriesRemovalToggle}
                          </div>
                        </div>
                        {items.map((ex) => {
                          const movementConfig = getRoutineMovementConfig(
                            selectedRoutine?.raw?.exercises || [],
                            ex,
                          );
                          const storedHistory = storedExerciseHistoryById.get(
                            String(ex.exerciseId || ex.id || ""),
                          );
                          return (
                            <ExerciseCard
                              key={ex.id}
                              executionPosition={exercisePositions.get(ex.id)}
                              readOnly={isHistoryReadOnly}
                              showSeriesRemoval={showSeriesRemoval}
                              open={expandedExerciseId === ex.id}
                              onToggleOpen={() => handleToggleExercise(ex.id)}
                              exercise={{
                                ...ex,
                                durationSeconds:
                                  timingSummary.exerciseDurations.get(ex.id) ||
                                  0,
                                isActive: activeExerciseId === ex.id,
                                supportsUnilateral:
                                  movementConfig.supportsUnilateral,
                                movementMode:
                                  ex.movementMode ||
                                  movementConfig.movementMode,
                                hasStoredHistory: Boolean(storedHistory),
                                storedHistoryLastDate:
                                  storedHistory?.lastDate || "",
                              }}
                              onAddSet={() => handleAddSet(ex.id)}
                              onUpdateEntry={(setId, entryId, field, value) =>
                                handleUpdateEntry(
                                  ex.id,
                                  setId,
                                  entryId,
                                  field,
                                  value,
                                )
                              }
                              onToggleEntry={(setId, entryId) =>
                                handleToggleEntry(ex.id, setId, entryId)
                              }
                              onRemoveSet={(setId) =>
                                handleRemoveSet(ex.id, setId)
                              }
                              onRemoveExercise={() =>
                                handleRemoveExercise(ex.id)
                              }
                              onSeriesTypeChange={(value) =>
                                handleSeriesTypeChange(ex.id, value)
                              }
                              onMovementModeChange={(value) =>
                                handleMovementModeChange(ex.id, value)
                              }
                              onSetupNoteChange={(value) =>
                                handleSetupNoteChange(ex.id, value)
                              }
                              onSwapVariant={(direction) =>
                                handleSwapVariant(ex.id, direction)
                              }
                              onActivate={() =>
                                handleStartExerciseNow(ex.id, { silent: true })
                              }
                              onViewTracking={() =>
                                handleViewExerciseTracking(ex)
                              }
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {!isHistoryReadOnly && missingRoutineExercises.length > 0 && (
                    <section className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--card)] px-4 py-4">
                      <h3 className="text-sm font-semibold text-[color:var(--text)]">
                        Ejercicios pendientes de tu rutina
                      </h3>
                      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                        Están planificados, pero faltan en esta sesión.
                      </p>
                      <div className="mt-3 divide-y divide-[color:var(--detail-row-divider)]">
                        {missingRoutineExercises.map((exercise) => (
                          <div
                            key={`missing-${exercise.id}`}
                            className="flex min-h-14 items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[color:var(--text)]">
                                {exercise.name}
                              </p>
                              <p className="text-xs text-[color:var(--text-muted)]">
                                {exercise.muscle || "Sin grupo"}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleRestoreRoutineExercise(exercise)
                              }
                              aria-label={`Reponer ${exercise.name}`}
                            >
                              Reponer
                            </Button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {!isHistoryReadOnly && extraExerciseOptions.length > 0 && (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setOptionalExerciseSelection(new Set())}
                      className="training-extra-options training-extra-options__header w-full overflow-hidden rounded-[1.25rem]"
                    >
                        <span className="training-extra-options__copy">
                          <strong>Ejercicios opcionales</strong>
                          <span
                            className="training-extra-options__expand"
                            aria-hidden="true"
                          >
                            <ChevronRight size={16} />
                          </span>
                        </span>
                        <span
                          className="training-extra-options__reference"
                          aria-hidden="true"
                        >
                          <img
                            src={optionalExercisesEquipment}
                            alt=""
                            width={720}
                            height={480}
                            loading="eager"
                          />
                        </span>
                      </button>
                  )}

                  {!isHistoryReadOnly ? (
                    <motion.div whileTap={{ scale: 0.97 }}>
                      <Button
                        variant="outline"
                        className="w-full rounded-2xl border-dashed border-[color:var(--border)] text-[color:var(--text)] py-3"
                        onClick={handleAddExercise}
                        data-add-training-exercise
                      >
                        + Añadir otro ejercicio
                      </Button>
                    </motion.div>
                  ) : null}
                </div>
              </>
            ) : (
              <Card className="p-6 text-center text-sm text-[color:var(--text-muted)]">
                {requiresBranchSelection
                  ? "Selecciona primero la sucursal y la rutina para cargar los ejercicios."
                  : "Selecciona una rutina para cargar los ejercicios."}
              </Card>
            )}
          </section>
        </div>
      </div>

      {routineToPreview && (
        <RoutineDetails
          routine={routineToPreview}
          exercises={getPreviewExercises(routineToPreview)}
          onClose={() => {
            if (!creatingSuggestedRoutineRef.current) setRoutineToPreview(null);
          }}
          onStart={startPreviewedRoutine}
          starting={creatingSuggestedRoutine}
        />
      )}

      {optionalExerciseSelection && !isHistoryReadOnly && (
        <Modal
          title="Ejercicios opcionales"
          subtitle="Selecciona los ejercicios que quieras agregar a esta sesión."
          size="small"
          portal
          overlayClassName="!place-items-end !justify-items-center !p-0 sm:!px-4"
          dialogClassName="!max-h-[85dvh] !rounded-t-modal !rounded-b-none"
          onClose={() => setOptionalExerciseSelection(null)}
          contentClassName="!py-2"
          footer={
            <>
              <Button variant="ghost" onClick={() => setOptionalExerciseSelection(null)}>
                Cancelar
              </Button>
              <Button
                disabled={!selectedOptionalExercises.length}
                onClick={() => handleAddExtraExercises(selectedOptionalExercises)}
              >
                {selectedOptionalExercises.length
                  ? `Agregar (${selectedOptionalExercises.length})`
                  : "Agregar"}
              </Button>
            </>
          }
        >
          <ul className="training-optional-list">
            {extraExerciseOptions.map((exercise) => {
              const added = exercises.some((item) => item.id === exercise.id);
              const selected = added || optionalExerciseSelection.has(exercise.id);
              return (
                <li key={exercise.id}>
                  <label className="training-optional-row" data-selected={selected}>
                    <ExerciseThumbnail
                      src={getExerciseImageUrl(exercise, { width: 384, height: 288, crop: "limit", gravity: null })}
                      fallback={<Dumbbell size={26} aria-hidden="true" />}
                      className="training-optional-row__media"
                    />
                    <span className="training-optional-row__copy">
                      <strong>{exercise.name}</strong>
                      <span>
                        {added ? "Ya agregado" : `${exercise.muscle || "Sin grupo"} · ${exercise.sets?.length || 0} series`}
                      </span>
                    </span>
                    <span className="training-optional-row__selection" aria-hidden="true">
                      {selected && <Check size={15} strokeWidth={2.5} />}
                    </span>
                    <input
                      type="checkbox"
                      aria-label={exercise.name}
                      checked={selected}
                      disabled={added}
                      className="training-optional-row__input"
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setOptionalExerciseSelection((current) => {
                          const next = new Set(current);
                          if (checked) next.add(exercise.id);
                          else next.delete(exercise.id);
                          return next;
                        });
                      }}
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        </Modal>
      )}

      {showExercisePicker && createPortal(
        <ModalSurface
          title="Agregar ejercicio"
          onClose={() => setShowExercisePicker(false)}
          overlayClassName="training-shell fixed inset-0 z-[80] flex justify-center bg-[color:var(--bg)]"
        >
          <div className="flex h-dvh w-full max-w-2xl flex-col overflow-hidden bg-[color:var(--bg)] pt-[env(safe-area-inset-top)]">
            <header className="grid h-16 shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center border-b border-[color:var(--border)] px-3">
              <button
                type="button"
                onClick={() => setShowExercisePicker(false)}
                className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-[color:var(--card)]"
                aria-label="Volver"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <h2 className="truncate text-center text-base font-medium">Agregar ejercicio</h2>
            </header>

            <div className="shrink-0 px-4 pb-3 pt-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  autoComplete="off"
                  value={exerciseSearch}
                  onChange={(event) => setExerciseSearch(event.target.value)}
                  placeholder="Buscar por nombre o músculo"
                  aria-label="Buscar ejercicios"
                  className="theme-accent-focus h-12 w-full rounded-2xl border-0 bg-[color:var(--card)] pl-11 pr-4 text-sm text-[color:var(--text)] outline-none placeholder:text-[color:var(--text-muted)]"
                />
              </div>
              {muscleGroupOptions.length > 1 && (
                <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Grupos musculares">
                  {["", ...muscleGroupOptions].map((muscle) => {
                    const active = !exerciseSearch.trim() && muscle === selectedMuscleGroup;
                    return (
                      <button
                        key={muscle}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedMuscleGroup(muscle);
                          setExerciseSearch("");
                        }}
                        className={`h-9 shrink-0 rounded-full px-3 text-xs font-medium transition ${
                          active ? "theme-accent-solid" : "bg-[color:var(--card)] text-[color:var(--text-muted)]"
                        }`}
                      >
                        {muscle || "Todos los grupos"}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
              {filteredLibraryExercises.length ? (
                <div className="divide-y divide-[color:var(--border)] overflow-hidden rounded-2xl bg-[color:var(--card)]">
                  {filteredLibraryExercises.map((exercise) => (
                    <ExercisePickerOption
                      key={exercise.id}
                      option={exercise}
                      selected={selectedLibraryExerciseIds.includes(exercise.id)}
                      onToggle={toggleLibraryExercise}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[color:var(--card)] p-5 text-center text-sm text-[color:var(--text-muted)]">
                  <p>{libraryExerciseOptions.length ? "No encontramos ejercicios con esta búsqueda." : "No hay ejercicios disponibles para agregar."}</p>
                  {(exerciseSearch || selectedMuscleGroup) && (
                    <button
                      type="button"
                      className="theme-accent-text mt-3 text-sm font-semibold"
                      onClick={() => {
                        setExerciseSearch("");
                        setSelectedMuscleGroup("");
                      }}
                    >
                      Ver todos los ejercicios
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                className="theme-accent-text mt-2 min-h-11 px-2 text-sm font-medium"
                onClick={() => {
                  addCustomExercise();
                  setShowExercisePicker(false);
                }}
              >
                Agregar ejercicio personalizado
              </button>
            </div>

            <footer className="shrink-0 border-t border-[color:var(--border)] bg-[color:var(--card)] px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
              <Button
                className="h-12 w-full rounded-2xl text-sm"
                disabled={!selectedLibraryExerciseIds.length}
                onClick={handleAddSelectedLibraryExercises}
              >
                {selectedLibraryExerciseIds.length
                  ? `Añadir ${selectedLibraryExerciseIds.length} ejercicio${selectedLibraryExerciseIds.length === 1 ? "" : "s"}`
                  : "Selecciona ejercicios"}
              </Button>
            </footer>
          </div>
        </ModalSurface>,
        document.body,
      )}

      {showTracking && trackingExercise && (
        <Modal
          title="Historial"
          mobilePage
          portal
          overlayClassName="training-shell"
          dialogClassName="sm:max-w-4xl"
          contentClassName="max-sm:px-4 max-sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-6"
          onClose={() => {
            setShowTracking(false);
            setTrackingExerciseId("");
          }}
        >
          <div className="mx-auto max-w-3xl space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-[color:var(--surface-subtle)] p-3 sm:gap-4 sm:p-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[color:var(--bg)] sm:h-16 sm:w-16">
                <ExerciseThumbnail
                  src={getExerciseImageUrl(trackingExercise, {
                    width: 240,
                    height: 240,
                  })}
                  alt=""
                  fallback={(trackingExercise.name || "?")
                    .charAt(0)
                    .toUpperCase()}
                  className="h-full w-full text-sm font-black"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold leading-snug tracking-[-0.01em] text-[color:var(--text)] [overflow-wrap:anywhere] sm:text-lg">
                  {trackingExercise.name}
                </p>
                <p className="mt-1 text-xs leading-snug text-[color:var(--text-muted)] [overflow-wrap:anywhere]">
                  <span className="capitalize">
                    {trackingExercise.seriesType || "serie"}
                    {` · ${effectiveHistoryMovementMode}`}
                    {trackingExercise.equipment?.length
                      ? ` · ${trackingExercise.equipment.join(", ")}`
                      : ""}
                  </span>
                  {" · "}
                  <span className="whitespace-nowrap tabular-nums">
                    {historyViewScope === "general" && loadingGeneralHistory
                      ? "…"
                      : `${visibleTrackingRows.length} ${
                          visibleTrackingRows.length === 1 ? "sesión" : "sesiones"
                        }`}
                  </span>
                </p>
              </div>
            </div>

            {availableHistoryMovementModes.length > 1 && (
              <div
                className="flex gap-1 rounded-2xl bg-[color:var(--segmented-surface)] p-1"
                role="group"
                aria-label="Modalidad del historial"
              >
                {availableHistoryMovementModes.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={effectiveHistoryMovementMode === mode}
                    onClick={() => setHistoryMovementMode(mode)}
                    className={`min-h-11 flex-1 rounded-xl px-3 text-sm font-semibold transition-colors ${
                      effectiveHistoryMovementMode === mode
                        ? "bg-[color:var(--card)] text-[color:var(--text)] shadow-sm"
                        : "text-[color:var(--text-muted)]"
                    }`}
                  >
                    {mode === "unilateral" ? "Unilateral" : "Bilateral"}
                  </button>
                ))}
              </div>
            )}

            <div
              className="grid grid-cols-3 gap-1 rounded-2xl bg-[color:var(--segmented-surface)] p-1"
              role="tablist"
              aria-label="Categoría del historial"
            >
              {[
                ["routine", "Rutina"],
                ["plan", "Plan"],
                ["general", "Todo"],
              ].map(([scope, label]) => (
                <button
                  key={scope}
                  type="button"
                  role="tab"
                  aria-selected={historyViewScope === scope}
                  disabled={scope === "plan" && !selectedHistoryPlanId}
                  onClick={() => setHistoryViewScope(scope)}
                  className={`relative min-h-10 rounded-xl px-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    historyViewScope === scope
                      ? "text-[color:var(--text)]"
                      : "text-[color:var(--text-muted)]"
                  }`}
                >
                  {historyViewScope === scope ? (
                    <motion.span
                      layoutId="history-scope-selection"
                      className="absolute inset-0 rounded-xl bg-[color:var(--card)] shadow-sm"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  ) : null}
                  <span className="relative z-10">{label}</span>
                </button>
              ))}
            </div>

            {historyViewScope === "general" && loadingGeneralHistory ? (
              <div
                role="status"
                className="flex min-h-28 items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:var(--border)] text-sm font-semibold text-[color:var(--text-muted)]"
              >
                <LoaderCircle className="h-5 w-5 animate-spin" />
                Cargando todas las series del ejercicio...
              </div>
            ) : historyViewScope === "general" && generalHistoryError ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300">
                <p className="font-semibold">{generalHistoryError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() =>
                    setGeneralHistoryReloadKey((current) => current + 1)
                  }
                >
                  Reintentar
                </Button>
              </div>
            ) : visibleTrackingRows.length ? (
              <div className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-sm">
                <p className="border-b border-[color:var(--border)] px-3 py-2 text-xs text-[color:var(--text-muted)]">
                  <strong className="font-semibold text-[color:var(--text)]">
                    {trackingSetCount} {trackingSetCount === 1 ? "serie" : "series"}
                  </strong>
                  {" · "}
                  {visibleTrackingRows.every((row) => row.weightConfig.isCardio)
                    ? "Se resaltan las mejores marcas por repeticiones."
                    : visibleTrackingRows.every((row) => row.weightConfig.weightBasis === "assistance")
                    ? "Se resalta la menor asistencia. A igual asistencia, cuentan las repeticiones."
                    : "Se resaltan las mejores marcas por carga y repeticiones."}
                </p>
                <div
                  className="max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-offset-[-2px]"
                  role="region"
                  aria-label="Series por fecha"
                  tabIndex={0}
                >
                  <table className="w-full border-separate border-spacing-0 text-sm">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-[0.18em] text-[color:var(--text-muted)]">
                        <th scope="col" className="sticky left-0 z-20 w-24 min-w-24 border-b border-r border-[color:var(--border)] bg-[color:var(--bg)] px-3 py-2.5 sm:w-32">
                          Fecha
                        </th>
                        {Array.from({ length: trackingSetCount || 0 }).map(
                          (_, idx) => (
                            <th
                              key={`set-head-${idx}`}
                              scope="col"
                              className="min-w-20 whitespace-nowrap border-b border-[color:var(--border)] bg-[color:var(--bg)] px-2 py-2.5 text-center sm:px-3 sm:text-left"
                            >
                              Serie {idx + 1}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTrackingRows.map((row, rowIdx) => {
                        const showWeightBasis = ["per_side", "per_implement", "assistance", "additional"].includes(row.weightConfig.weightBasis);
                        return (
                          <motion.tr
                            key={row.id || `${row.date}-${rowIdx}`}
                            initial={
                              reduceMotion ? false : { opacity: 0, y: 6 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: reduceMotion ? 0 : 0.2,
                              delay: reduceMotion
                                ? 0
                                : Math.min(rowIdx * 0.025, 0.14),
                            }}
                            className="group"
                          >
                            <td className="sticky left-0 z-10 border-r border-b border-[color:var(--border)] bg-[color:var(--card)] px-3 py-3 transition-colors group-hover:bg-[color:var(--surface-subtle)]">
                              <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[color:var(--text)] sm:text-sm">
                                {row.date ? formatShort(row.date) : "--"}
                              </div>
                              {showWeightBasis && (
                                <div className="mt-0.5 text-[10px] leading-tight text-[color:var(--text-muted)] sm:text-xs">
                                  {getWeightBasisLabel(row.weightConfig)}
                                </div>
                              )}
                              {getExerciseTrackingRoutineLabel(
                                row,
                                historyViewScope,
                              ) ? (
                                <div
                                  className="mt-0.5 max-w-24 text-xs leading-tight text-[color:var(--text-muted)] [overflow-wrap:anywhere]"
                                  title={getExerciseTrackingRoutineLabel(
                                    row,
                                    historyViewScope,
                                  )}
                                >
                                  {getExerciseTrackingRoutineLabel(
                                    row,
                                    historyViewScope,
                                  )}
                                </div>
                              ) : null}
                              {!locationDisabled ? (
                                <div className="mt-0.5 hidden text-[11px] text-[color:var(--text-muted)] sm:block">
                                  {row.branch
                                    ? formatBranchLabel(row.branch)
                                    : "Sin sucursal"}
                                </div>
                              ) : null}
                            </td>
                            {Array.from({ length: trackingSetCount || 0 }).map(
                              (_, idx) => {
                                const entries = row.sets[idx] || [];
                                if (!entries.length) {
                                  return (
                                    <td
                                      key={`set-cell-${rowIdx}-${idx}`}
                                      className="border-b border-[color:var(--border)] px-1 py-3 text-center text-[color:var(--text-muted)] transition-colors group-hover:bg-[color:var(--surface-subtle)] sm:px-3 sm:text-left"
                                    >
                                      --
                                    </td>
                                  );
                                }
                                return (
                                  <td
                                    key={`set-cell-${rowIdx}-${idx}`}
                                    className="border-b border-[color:var(--border)] px-1 py-3 text-center transition-colors group-hover:bg-[color:var(--surface-subtle)] sm:px-3 sm:text-left"
                                  >
                                    <div className="flex flex-col items-center gap-1 sm:items-start">
                                      {entries.map((entry, entryIdx) => {
                                        const isBestWeight =
                                          bestTrackingEntryKeysBySet[idx] ===
                                          getExerciseTrackingEntryKey(
                                            row,
                                            idx,
                                            entryIdx,
                                          );
                                        return (
                                          <span
                                            key={`entry-${rowIdx}-${idx}-${entryIdx}`}
                                            title={isBestWeight ? "Mejor marca" : undefined}
                                            className={`relative inline-block whitespace-nowrap px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                                              isBestWeight
                                                ? "rounded-md border border-[#181918] bg-[#181918]/5 font-bold text-[color:var(--text)] shadow-sm dark:border-[#f5f1e8] dark:bg-white/5"
                                                : "text-[color:var(--text)]"
                                            }`}
                                          >
                                            {entries.length > 1 || (row.partialSets[idx] && entry.order > 1)
                                              ? `E${entry.order || entryIdx + 1}: `
                                              : ""}
                                            {formatEntryValue(entry)}
                                            {isBestWeight && <span className="sr-only"> · Mejor marca</span>}
                                          </span>
                                        );
                                      })}
                                      {row.partialSets[idx] && (
                                        <span className="text-[10px] leading-tight text-[color:var(--text-muted)]">Parcial</span>
                                      )}
                                    </div>
                                  </td>
                                );
                              },
                            )}
                          </motion.tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[color:var(--border)] p-4 text-sm text-[color:var(--text-muted)]">
                Aún no hay registros en modalidad {effectiveHistoryMovementMode} en este historial.
              </div>
            )}
          </div>
        </Modal>
      )}

      {bodyweightConfirmation ? (
        <Modal
          title="¿Entrenaste con tu peso corporal?"
          subtitle={bodyweightConfirmation.exerciseName}
          size="small"
          portal
          onClose={() => setBodyweightConfirmation(null)}
          footer={
            <div className="grid w-full grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 rounded-xl font-semibold"
                onClick={() => setBodyweightConfirmation(null)}
              >
                Corregir peso
              </Button>
              <Button
                type="button"
                className="h-12 rounded-xl !bg-[#181918] font-semibold text-white hover:!bg-[#2b2d2a] dark:!bg-white dark:text-black dark:hover:!bg-white/90"
                onClick={() => {
                  const pending = bodyweightConfirmation;
                  setBodyweightConfirmation(null);
                  handleToggleEntry(
                    pending.exerciseId,
                    pending.setId,
                    pending.entryId,
                    { bodyweightConfirmed: true },
                  );
                }}
              >
                Sí, peso corporal
              </Button>
            </div>
          }
        >
          <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-subtle)] p-4">
            <p className="text-sm font-semibold leading-6 text-[color:var(--text)]">
              El valor 0 se guardará como una serie realizada sin carga
              adicional, no como un peso olvidado.
            </p>
            {Number(profile?.weight) > 0 ? (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Tu peso actual registrado es de{" "}
                <strong className="text-[color:var(--text)]">
                  {Number(profile.weight).toLocaleString("es-BO", {
                    maximumFractionDigits: 2,
                  })}{" "}
                  kg
                </strong>
                .
              </p>
            ) : (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                Si agregaste lastre, vuelve y escribe únicamente esa carga.
              </p>
            )}
          </div>
        </Modal>
      ) : null}

      {pendingSameDayTraining ? (
        <Modal
          title="Rutina ya registrada hoy"
          portal
          overlayClassName="training-shell"
          subtitle={`${formatLongDate(sessionDate)} · ${pendingSameDayTraining.routine?.name || selectedRoutine?.name || "Entrenamiento"}`}
          onClose={handleCloseSameDayWarning}
          footer={
            <div className="grid w-full gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 gap-2 rounded-lg border-[#181918]/40 font-black uppercase text-[#101110] hover:bg-[color:var(--accent)] hover:text-[color:var(--accent-contrast)] dark:rounded-[4px] dark:border-[#e2ff00]/40 dark:text-[#e2ff00]"
                onClick={() => handleSameDayTrainingChoice(false)}
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar datos
              </Button>
              <Button
                type="button"
                className="h-12 gap-2 rounded-lg !bg-[#181918] font-black uppercase text-white hover:!bg-[#2b2d2a] dark:rounded-[4px] dark:!bg-[#e2ff00] dark:text-black dark:hover:!bg-[#cbe600]"
                onClick={() => handleSameDayTrainingChoice(true)}
              >
                <Play className="h-4 w-4" />
                Continuar sesion
              </Button>
            </div>
          }
        >
          <div className="flex gap-3 border-l-2 border-[color:var(--accent)] bg-[color:var(--accent)] p-4 text-[color:var(--accent-contrast)]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-current bg-transparent text-current">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black uppercase">
                Encontramos una sesion de hoy
              </p>
              <p className="mt-1 text-sm font-semibold leading-5 text-current/80">
                Continuar recupera las series, pesos y tiempo registrados.
                Reiniciar comienza vacio y reemplazara esta sesion cuando
                finalices el entrenamiento.
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs font-semibold text-[color:var(--text-muted)]">
            Cierra esta ventana para volver y elegir otra rutina.
          </p>
        </Modal>
      ) : null}

      <OperationLoader
        active={loadingTraining && Boolean(selectedRoutineId)}
        delayMs={450}
        title="Preparando entrenamiento"
        description="Cargando rutina, historial de pesos y configuracion de la sesion."
      />

      <OperationLoader
        active={isFinalizing}
        delayMs={0}
        title="Finalizando entrenamiento"
        description="Guardando series, tiempos y progreso en tu historial."
      />

      <TrainingOverlayPresence>
        {finishWarningOpen ? (
          <ModalSurface
            onClose={() => setFinishWarningOpen(false)}
            overlayClassName="training-shell fixed inset-0 z-[80] flex items-end bg-black/55 backdrop-blur-sm md:items-center md:justify-center md:p-4"
          >
            <motion.section
              aria-labelledby="early-finish-title"
              initial={reduceMotion ? false : { y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="relative max-h-[calc(100dvh-1rem)] w-full overflow-y-auto overscroll-contain rounded-t-[2rem] border border-[color:var(--border)] bg-[color:var(--card)] pb-[calc(1rem+env(safe-area-inset-bottom))] text-[color:var(--text)] shadow-2xl md:max-w-lg md:rounded-[2rem] md:pb-0"
            >
              <div className="px-5 pb-5 pt-5 md:px-6 md:pb-6">
                <h2
                  id="early-finish-title"
                  className="text-xl font-black leading-tight tracking-[-0.02em]"
                >
                  {finishWarningExercises.length === 1
                    ? "Falta un ejercicio"
                    : `Faltan ${finishWarningExercises.length} ejercicios`}
                </h2>
                <p className="mt-1.5 text-sm text-[color:var(--text-muted)]">
                  Puedes volver y completar lo pendiente antes de finalizar.
                </p>

                <div className="mt-4 space-y-2 [@media(min-height:32rem)]:max-h-56 [@media(min-height:32rem)]:overflow-y-auto">
                  {finishWarningExercises.map((exercise) => {
                    const pendingSets = (exercise.sets || []).filter(
                      (set) => !isSetDone(set),
                    ).length;
                    const exerciseImage = getExerciseImageUrl(exercise, {
                      width: 180,
                      height: 180,
                    });
                    return (
                      <button
                        type="button"
                        key={exercise.id}
                        onClick={() =>
                          handleReturnToPendingExercise(exercise.id)
                        }
                        className="group flex w-full items-center gap-3 rounded-2xl bg-[color:var(--surface-subtle)] p-2 text-left transition hover:bg-[color:var(--surface)] focus:outline-none focus:ring-2 focus:ring-[color:var(--focus-ring)]"
                        aria-label={`Volver a ${exercise.name}`}
                      >
                        <ExerciseThumbnail
                          src={exerciseImage}
                          alt=""
                          fallback={(exercise.name || "?")
                            .charAt(0)
                            .toUpperCase()}
                          className="h-16 w-16 rounded-xl text-lg font-black"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold [overflow-wrap:anywhere] text-[color:var(--text)]">
                            {exercise.name}
                          </span>
                          <span className="mt-1 block text-xs font-medium text-[color:var(--text-muted)]">
                            {pendingSets}{" "}
                            {pendingSets === 1 ? "serie" : "series"} pendiente
                            {pendingSets === 1 ? "" : "s"}
                          </span>
                        </span>
                        <ArrowRight className="mr-1 h-4 w-4 shrink-0 text-[color:var(--text-muted)] transition group-hover:translate-x-0.5" />
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 grid gap-2">
                  <Button
                    type="button"
                    className="h-12 rounded-2xl !bg-[#181918] font-semibold text-white hover:!bg-[#2b2d2a] dark:!bg-[#e2ff00] dark:text-black dark:hover:!bg-[#cbe600]"
                    onClick={() => handleReturnToPendingExercise()}
                  >
                    Continuar entrenamiento
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 rounded-xl text-[color:var(--text-muted)]"
                    onClick={handleConfirmEarlyFinish}
                  >
                    Finalizar de todos modos
                  </Button>
                </div>
              </div>
            </motion.section>
          </ModalSurface>
        ) : null}
      </TrainingOverlayPresence>

      {cancelConfirmOpen && (
        <TrainingRemovalConfirmation
          title={isEditing ? "¿Descartar cambios?" : "¿Descartar entrenamiento?"}
          description={isEditing ? "Se perderán los cambios no guardados." : "Se perderán los datos registrados en esta sesión."}
          confirmLabel={isEditing ? "Descartar cambios" : "Descartar entrenamiento"}
          cancelLabel={isEditing ? "Seguir editando" : "Seguir entrenando"}
          onCancel={() => setCancelConfirmOpen(false)}
          onConfirm={performCancel}
          returnFocus={() => [...document.querySelectorAll('button[aria-label="Opciones del entrenamiento"]')]
            .find((button) => button.getClientRects().length > 0)}
        />
      )}

      <TrainingOverlayPresence>
        {showAutoRestCountdown ? (
          <AutoRestCountdownModal
            timeLabel={restTimerLabel}
            progressPct={restProgressPct}
            reduceMotion={Boolean(reduceMotion)}
            onExit={() => setRestTimerMinimized(true)}
          />
        ) : null}
      </TrainingOverlayPresence>

      <TrainingOverlayPresence>
        {showAutoRestComplete ? (
          <AutoRestCompleteModal
            reduceMotion={Boolean(reduceMotion)}
            actionLabel={restActionLabel}
            onContinue={() => handleConfirmAutoFlowAdvance(nextRestDestination)}
          />
        ) : null}
      </TrainingOverlayPresence>

      {restTimerOpen &&
        !restTimerMinimized &&
        !showAutoRestCountdown &&
        !showAutoRestComplete &&
        createPortal(
            <ModalSurface
              onClose={() => setRestTimerMinimized(true)}
              dismissOnOutside
              overlayClassName="training-shell fixed inset-0 z-[80] flex items-end justify-center bg-black/35 text-[color:var(--text)] backdrop-blur-sm md:items-center md:p-6"
            >
              <motion.section
                aria-labelledby="rest-timer-title"
                initial={
                  reduceMotion ? false : { y: 80, scale: 0.98, opacity: 0 }
                }
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{
                  type: reduceMotion ? "tween" : "spring",
                  stiffness: 300,
                  damping: 30,
                }}
                className="training-rest-panel relative max-h-[calc(100dvh-1rem)] w-full overflow-y-auto overscroll-contain rounded-t-[2rem] border border-[color:var(--border)] bg-[color:var(--card)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl md:max-w-md md:rounded-[2rem] md:p-6"
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[color:var(--border)] md:hidden" />
                <div className="flex items-center justify-between">
                  <h2
                    id="rest-timer-title"
                    className="text-lg font-bold tracking-[-0.02em]"
                  >
                    {restTimerDone ? "Descanso terminado" : "Temporizador"}
                  </h2>
                  <div className="flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-10 w-10 rounded-full bg-[color:var(--surface-subtle)]"
                      onClick={() => setRestTimerMinimized(true)}
                      aria-label="Minimizar temporizador"
                    >
                      <Minimize2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-10 w-10 rounded-full"
                      onClick={handleCloseRestTimer}
                      aria-label="Cerrar temporizador"
                    >
                      <X className="h-5 w-5" />
                    </Button>
                  </div>
                </div>

                <div className="training-rest-panel__body mx-auto mt-6 w-full max-w-sm">
                  <motion.div
                    className="training-rest-panel__clock relative isolate flex min-h-52 items-center justify-center overflow-hidden rounded-[2rem] border border-[color:var(--border)] bg-[color:var(--bg)] px-4 py-9 shadow-[0_18px_50px_rgba(24,25,24,0.10)] dark:shadow-[0_18px_55px_rgba(0,0,0,0.35)]"
                    animate={
                      restTimerDone && !reduceMotion
                        ? { scale: [1, 1.025, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.45, ease: "easeOut" }}
                  >
                    <motion.div
                      aria-hidden="true"
                      className="absolute left-1/2 top-1/2 -z-10 h-36 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#181918]/10 blur-3xl dark:bg-[#e2ff00]/10"
                      animate={
                        restTimerRunning && !reduceMotion
                          ? {
                              scale: [0.9, 1.35, 0.9],
                              opacity: [0.28, 0.7, 0.28],
                            }
                          : { scale: 1, opacity: restTimerDone ? 0.8 : 0.35 }
                      }
                      transition={
                        restTimerRunning && !reduceMotion
                          ? {
                              duration: 2.4,
                              ease: "easeInOut",
                              repeat: Infinity,
                            }
                          : { duration: 0.3 }
                      }
                    />
                    <div className="relative flex items-center justify-center overflow-hidden">
                      <AnimatedMinuteTimer
                        seconds={restRemainingSeconds}
                        running={restTimerRunning}
                        reduceMotion={Boolean(reduceMotion)}
                        className={`font-mono text-[clamp(4.5rem,21vw,6.75rem)] font-medium tracking-[-0.08em] ${
                          restTimerDone
                            ? "text-[#181918] dark:text-[#e2ff00]"
                            : "text-[color:var(--text)]"
                        }`}
                      />
                    </div>
                    <div
                      className="absolute inset-x-8 bottom-5 h-1 overflow-hidden rounded-full bg-[color:var(--border)]"
                      role="progressbar"
                      aria-label="Progreso del descanso"
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-valuenow={restProgressPct}
                    >
                      <motion.div
                        className="h-full origin-left rounded-full bg-[#181918] dark:bg-[#e2ff00]"
                        animate={{ width: `${restProgressPct}%` }}
                        transition={{
                          duration: reduceMotion ? 0 : 0.35,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                      />
                    </div>
                  </motion.div>

                  <div className="training-rest-panel__controls mt-5 space-y-3">
                    <div className="grid grid-cols-4 gap-1 rounded-2xl bg-[color:var(--surface-subtle)] p-1">
                      {[1, 2, 3, 5].map((minutes) => (
                        <button
                          type="button"
                          key={minutes}
                          className={`relative h-10 rounded-xl text-sm font-semibold transition-colors ${
                            restMinutesInput === minutes
                              ? "text-[color:var(--text)]"
                              : "text-[color:var(--text-muted)]"
                          }`}
                          onClick={() => handleStartRestTimer(minutes)}
                        >
                          {restMinutesInput === minutes ? (
                            <motion.span
                              layoutId="rest-duration-selection"
                              className="absolute inset-0 rounded-xl bg-[color:var(--card)] shadow-sm"
                              transition={{
                                type: "spring",
                                stiffness: 420,
                                damping: 34,
                              }}
                            />
                          ) : null}
                          <span className="relative z-10">
                            {minutes}
                            <span className="ml-0.5 text-[10px]">min</span>
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex h-14 items-center justify-between rounded-2xl border border-[color:var(--border)] px-4">
                      <span className="text-sm font-medium text-[color:var(--text-muted)]">
                        Duración
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setRestMinutesInput((current) =>
                              Math.max(1, Number(current) - 1),
                            )
                          }
                          className="grid h-8 w-8 place-items-center rounded-full bg-[color:var(--surface-subtle)] text-lg text-[color:var(--text)]"
                          aria-label="Reducir un minuto"
                        >
                          −
                        </button>
                        <label className="flex items-baseline gap-1">
                          <span className="sr-only">
                            Minutos personalizados
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="30"
                            value={restMinutesInput}
                            onChange={(event) =>
                              setRestMinutesInput(
                                Math.min(
                                  30,
                                  Math.max(1, Number(event.target.value) || 1),
                                ),
                              )
                            }
                            className="w-9 bg-transparent text-center text-lg font-bold tabular-nums text-[color:var(--text)] outline-none"
                          />
                          <span className="text-xs font-semibold text-[color:var(--text-muted)]">
                            min
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setRestMinutesInput((current) =>
                              Math.min(30, Number(current) + 1),
                            )
                          }
                          className="grid h-8 w-8 place-items-center rounded-full bg-[color:var(--surface-subtle)] text-lg text-[color:var(--text)]"
                          aria-label="Aumentar un minuto"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {nextRestDestination ? (
                      <Button
                        className="min-h-12 h-auto w-full whitespace-normal rounded-2xl bg-[#181918] py-2 text-white hover:bg-[#2b2d2a] dark:bg-[#e2ff00] dark:text-black dark:hover:bg-[#cbe600]"
                        onClick={() => handleConfirmAutoFlowAdvance(nextRestDestination)}
                      >
                        <Play className="h-4 w-4" />
                        {restActionLabel}
                      </Button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          className={`h-12 rounded-2xl ${
                            restTimerRunning
                              ? "bg-[#1a1a1a] text-white hover:bg-[#333] dark:bg-[#353535]"
                              : "bg-[#181918] text-white hover:bg-[#2b2d2a] dark:bg-[#e2ff00] dark:text-black dark:hover:bg-[#cbe600]"
                          }`}
                          onClick={handleToggleRestTimer}
                        >
                          {restTimerRunning ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                          <span>
                            {restTimerRunning
                              ? "Pausar"
                              : restTimerDone
                                ? "Volver a iniciar"
                                : restTimerStarted ? "Continuar" : "Iniciar"}
                          </span>
                        </Button>
                        <Button
                          variant="outline"
                          className="h-12 rounded-2xl"
                          onClick={handleResetRestTimer}
                        >
                          Reiniciar
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.section>
            </ModalSurface>,
          document.body,
        )}
    </main>
  );
}
