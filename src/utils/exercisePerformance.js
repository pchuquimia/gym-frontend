import {
  classifyExerciseLoad,
  getCompletedTrainingEntries,
} from "./trainingLoad";
import { estimate1RM } from "./trainingMetrics";

const selectHighest = (entries, metric) =>
  entries.reduce((best, entry) => {
    const value = metric(entry);
    if (!best || value > best.metric) return { ...entry, metric: value };
    if (value === best.metric && entry.reps > best.reps) {
      return { ...entry, metric: value };
    }
    return best;
  }, null);

export const summarizeExercisePerformance = (exercise = {}) => {
  const entries = getCompletedTrainingEntries(exercise);
  if (!entries.length) return null;
  const loadType = classifyExerciseLoad(exercise);

  const setsCount = new Set(entries.map((entry) => entry.setIndex)).size;
  const repsTotal = entries.reduce((sum, entry) => sum + entry.reps, 0);
  const volume = entries.reduce((sum, entry) => sum + entry.volumeKg, 0);
  const base = { loadType, setsCount, repsTotal, volume };

  if (loadType === "bodyweight" || loadType === "cardio") {
    const top = selectHighest(entries, (entry) => entry.reps);
    return {
      ...base,
      metricType: "repetitions",
      metric: top.metric,
      comparisonKey: `${loadType}:repetitions`,
      topSet: { weightKg: top.weight, reps: top.reps },
      assistanceKg: null,
      oneRMTop: 0,
    };
  }

  if (loadType === "assisted") {
    const assistanceKg = Math.min(...entries.map((entry) => entry.weight));
    const comparable = entries.filter((entry) => entry.weight === assistanceKg);
    const top = selectHighest(comparable, (entry) => entry.reps);
    return {
      ...base,
      metricType: "assistedRepetitions",
      metric: top.metric,
      comparisonKey: `assisted:${assistanceKg}:repetitions`,
      topSet: { weightKg: top.weight, reps: top.reps },
      assistanceKg,
      oneRMTop: 0,
    };
  }

  const top = selectHighest(entries, (entry) =>
    estimate1RM(entry.weight, entry.reps),
  );
  return {
    ...base,
    metricType: "strength",
    metric: top.metric,
    comparisonKey: `${loadType}:estimated-strength`,
    topSet: { weightKg: top.weight, reps: top.reps },
    assistanceKg: null,
    oneRMTop: top.metric,
  };
};

export const compareExercisePerformances = (current, previous) => {
  if (
    !current ||
    !previous ||
    current.comparisonKey !== previous.comparisonKey ||
    !Number(previous.metric)
  ) {
    return null;
  }
  return (
    ((Number(current.metric) - Number(previous.metric)) / previous.metric) * 100
  );
};

export const formatExercisePerformanceValue = (performance = {}) => {
  if (performance.metricType === "repetitions") {
    return `${performance.topSet?.reps || 0} reps`;
  }
  if (performance.metricType === "assistedRepetitions") {
    return `${performance.topSet?.reps || 0} reps · ${performance.assistanceKg || 0} kg de asistencia`;
  }
  const weight = Number(performance.topSet?.weightKg || 0);
  const reps = Number(performance.topSet?.reps || 0);
  return `${Number.isInteger(weight) ? weight : weight.toFixed(1)} kg × ${reps}`;
};
