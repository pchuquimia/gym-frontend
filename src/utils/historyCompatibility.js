import { getEffectiveWeightKg, inferWeightConfig, normalizeWeightBasis } from "./weightConfig";
import { restoreRecordedSetSlots } from "./trainingExerciseRows";
import { classifyExerciseLoad, isCompletedSet } from "./trainingLoad";
import {
  getEntryReps,
  getEntryWeight,
  getTrainingSetEntries,
  parseTrainingNumber,
} from "./trainingSetData";

export const getCompletedHistorySetEntries = (set, exercise = {}) =>
  set &&
  isCompletedSet(set, exercise)
    ? getTrainingSetEntries(set)
    : [];

export const getHistoryWeightConfig = (exercise = {}) => {
  const config = inferWeightConfig(exercise);
  const loadType = classifyExerciseLoad(exercise);
  if (loadType === "cardio") return { ...config, isCardio: true };
  if (config.weightBasis !== "assistance" && loadType === "assisted") {
    return { weightBasis: "assistance", barWeightKg: 0, implementCount: 1 };
  }
  return config;
};

export const getHistoryCompatibilitySignature = (exercise = {}) => {
  const movementMode =
    exercise.movementMode === "unilateral" ? "unilateral" : "bilateral";
  const inferredWeightConfig = getHistoryWeightConfig(exercise);
  const weightBasis = normalizeWeightBasis(
    inferredWeightConfig.weightBasis,
    "total",
  );
  const barWeightKg =
    weightBasis === "per_side"
      ? Math.max(0, Number(inferredWeightConfig.barWeightKg || 0))
      : 0;
  const implementCount =
    weightBasis === "per_implement"
      ? Math.min(
          4,
          Math.max(1, Number(inferredWeightConfig.implementCount || 1)),
        )
      : 1;
  return [movementMode, weightBasis, barWeightKg, implementCount].join(":");
};

export const appendHistoryCompatibility = (key, exercise = {}) =>
  `${key}::config-${getHistoryCompatibilitySignature(exercise)}`;

const normalizeExerciseKey = (value = "") =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const getCompatibleExerciseHistoryKeys = (exercise = {}) => {
  const mode =
    exercise.movementMode === "unilateral" ? "unilateral" : "bilateral";
  return Array.from(
    new Set(
      [
        exercise.exerciseId || exercise.id || "",
        normalizeExerciseKey(exercise.exerciseName || exercise.name || ""),
      ]
        .filter(Boolean)
        .map((key) =>
          appendHistoryCompatibility(`${key}::${mode}`, exercise),
        ),
    ),
  );
};

const getTimestamp = (value) => {
  if (!value) return 0;
  const normalized = String(value).length <= 10 ? `${value}T00:00:00` : value;
  const timestamp = Date.parse(normalized);
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const getHistoryLiftValues = (entry, config) => {
  const weight = parseTrainingNumber(getEntryWeight(entry));
  const effectiveKg = getEffectiveWeightKg(weight, config);
  return {
    weight,
    reps: parseTrainingNumber(getEntryReps(entry)),
    comparisonWeight: config.isCardio ? 0 : config.weightBasis === "assistance" ? -effectiveKg : effectiveKg,
  };
};

export const isBetterHistoryLift = (candidate, current) =>
  !current ||
  candidate.comparisonWeight > current.comparisonWeight ||
  (candidate.comparisonWeight === current.comparisonWeight && candidate.reps > current.reps) ||
  (candidate.comparisonWeight === current.comparisonWeight &&
    candidate.reps === current.reps && candidate.ts < current.ts);

export const getBestCompatibleReference = (
  setsByIndex = [],
  { routineId = "", progressScopeId = "" } = {},
) => {
  const scopeKey = progressScopeId
    ? `progress:${progressScopeId}`
    : routineId ? `routine:${routineId}` : "";
  return setsByIndex.flatMap((entries) => entries || []).reduce((best, slot) => {
    const candidate = scopeKey ? slot?.bestByScope?.get(scopeKey) : slot?.best;
    return candidate && isBetterHistoryLift(candidate, best) ? candidate : best;
  }, null);
};

export const computeCompatibleRecentBySet = (
  trainings = [],
  { cutoffDate = null, beforeDate = null, excludeTrainingId = "", branch = "" } = {},
) => {
  const map = new Map();
  const cutoffTimestamp = cutoffDate ? getTimestamp(cutoffDate) : null;
  const uniqueTrainings = new Map();
  trainings.forEach((training) => {
    const identity = String(
      training?._id ||
        `${training?.date || training?.createdAt || ""}:${training?.routineId || ""}:${training?.trainingPlanSlotId || ""}`,
    );
    uniqueTrainings.set(identity, training);
  });
  uniqueTrainings.forEach((training) => {
    if (
      branch &&
      String(training.branch || "").toLowerCase() !==
        String(branch).toLowerCase()
    ) {
      return;
    }
    const date = training.date || training.createdAt;
    const timestamp = getTimestamp(date);
    if (cutoffTimestamp && timestamp > cutoffTimestamp) return;
    const isPrevious = isPreviousHistoryTraining(training, { beforeDate, excludeTrainingId });
    (training.exercises || []).forEach((exercise) => {
      const config = getHistoryWeightConfig(exercise);
      getCompatibleExerciseHistoryKeys(exercise).forEach((key) => {
        const setsByIndex = map.get(key) || [];
        restoreRecordedSetSlots(
          exercise.sets || [],
          Number(exercise.plannedSetCount) || 0,
        ).forEach((set, setIndex) => {
          if (!set) return;
          const entries = getCompletedHistorySetEntries(set, exercise);
          if (!entries.length) return;
          if (!setsByIndex[setIndex]) setsByIndex[setIndex] = [];
          entries.forEach((entry, entryIndex) => {
            const record = {
              ...getHistoryLiftValues(entry, config),
              date,
              ts: timestamp,
              branch: training.branch || "",
              routineId: training.routineId || "",
              routineName: training.routineName || "",
              trainingPlanId: training.trainingPlanId || "",
              progressScopeId: training.progressScopeId || "",
            };
            const slot = setsByIndex[setIndex][entryIndex] || {
              latest: null,
              previous: null,
              best: null,
              bestByScope: new Map(),
            };
            if (isBetterHistoryLift(record, slot.best)) slot.best = record;
            const scopes = [
              record.routineId && `routine:${record.routineId}`,
              record.progressScopeId && `progress:${record.progressScopeId}`,
            ].filter(Boolean);
            scopes.forEach((scope) => {
              if (isBetterHistoryLift(record, slot.bestByScope.get(scope))) {
                slot.bestByScope.set(scope, record);
              }
            });
            if (isPrevious && (!slot.latest || timestamp > slot.latest.ts)) {
              slot.previous = slot.latest;
              slot.latest = record;
            } else if (isPrevious && (!slot.previous || timestamp > slot.previous.ts)) {
              slot.previous = record;
            }
            setsByIndex[setIndex][entryIndex] = slot;
          });
        });
        map.set(key, setsByIndex);
      });
    });
  });
  return map;
};

export const isPreviousHistoryTraining = (
  training,
  { beforeDate = null, excludeTrainingId = "" } = {},
) => {
  if (excludeTrainingId && String(training._id || training.id || "") === String(excludeTrainingId)) return false;
  if (!beforeDate) return true;
  const day = String(training.date || training.createdAt || "").slice(0, 10);
  return Boolean(day) && day < String(beforeDate).slice(0, 10);
};

export const getLatestCompatibleReference = (setsByIndex = []) =>
  setsByIndex
    .flatMap((entries) => entries || [])
    .map((slot) => slot?.latest)
    .filter(Boolean)
    .sort((left, right) => right.ts - left.ts)[0] || null;
