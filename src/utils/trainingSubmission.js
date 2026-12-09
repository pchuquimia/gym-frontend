import { classifyExerciseLoad } from "./trainingLoad";
import {
  getEntryReps,
  getEntryWeight,
  getTrainingEntryIssue,
  getTrainingSetEntries,
  hasAllTrainingSetEntries,
  isEntryMarkedDone,
  parseTrainingNumber,
} from "./trainingSetData";

const normalizeText = (value = "") =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export const usesBodyweightLoad = (exercise = {}) => {
  const weightBasis = String(
    exercise?.weightBasis || exercise?.weightConfig?.basis || "",
  );
  const loadType = String(exercise?.loadType || "").toLowerCase();
  const name = normalizeText(exercise?.name || exercise?.exerciseName);
  return (
    weightBasis === "additional" ||
    weightBasis === "assistance" ||
    loadType === "bodyweight" ||
    loadType === "assisted" ||
    /\b(dominada|dominadas|pull[ -]?up|chin[ -]?up|fondos|dips?)\b/.test(name)
  );
};

const requiresWholeReps = (entry) =>
  parseTrainingNumber(entry.savedReps) === null ||
  parseTrainingNumber(getEntryReps(entry)) !== parseTrainingNumber(entry.savedReps);

export const getBodyweightCompletionIssue = (exercise = {}, entry = {}) => {
  if (!usesBodyweightLoad(exercise)) return null;

  const issue = getTrainingEntryIssue(entry, { completed: true });
  return (
    issue ||
    (parseTrainingNumber(getEntryWeight(entry)) === 0
      ? "confirm_bodyweight"
      : null)
  );
};

export const getTrainingCompletionIssue = (exercise, entry) =>
  getTrainingEntryIssue(entry, {
    requiresWeight: classifyExerciseLoad(exercise) !== "cardio",
    completed: true,
    wholeReps: requiresWholeReps(entry),
  }) || getBodyweightCompletionIssue(exercise, entry);

export const getTrainingEntryErrorMessage = (issue, exercise) => {
  if (issue === "missing_weight" && usesBodyweightLoad(exercise)) {
    return "Ingresa la carga o un 0 explícito si no agregaste peso o asistencia.";
  }
  if (issue === "fractional_reps") return "Ingresa un número entero de repeticiones.";
  return issue === "missing_weight" || issue === "invalid_weight"
    ? "Ingresa un peso válido."
    : "Ingresa repeticiones mayores que cero.";
};

export const getTrainingDraftEntryError = (exercises) => {
  for (const exercise of exercises) {
    const requiresWeight = classifyExerciseLoad(exercise) !== "cardio";
    for (const [index, set] of (exercise.sets || []).entries()) {
      for (const entry of getTrainingSetEntries(set)) {
        const completed = isEntryMarkedDone(entry, set);
        if (
          set.entries?.length &&
          !completed &&
          !entry.userEdited &&
          !entry.completedAt
        ) {
          continue;
        }
        const issue = getTrainingEntryIssue(entry, {
          requiresWeight,
          completed,
          wholeReps: requiresWholeReps(entry),
        });
        if (issue) {
          const message = getTrainingEntryErrorMessage(issue, exercise);
          return `${exercise.name || "Ejercicio"} · Serie ${index + 1}. ${message}`;
        }
      }
    }
  }
  return "";
};

export const serializeTrainingSets = (sets, seriesType) =>
  (Array.isArray(sets) ? sets : []).flatMap((set, index) => {
    const setType = set?.seriesType || seriesType;
    const hasEntries = Array.isArray(set?.entries) && set.entries.length > 0;
    const entries = (hasEntries ? set.entries : [set]).map(
      (entry, entryIndex) => {
        const recorded =
          !hasEntries || entry?.done || entry?.userEdited || entry?.completedAt;
        return {
          weightKg: recorded
            ? parseTrainingNumber(getEntryWeight(entry))
            : null,
          reps: recorded ? parseTrainingNumber(getEntryReps(entry)) : null,
          done: isEntryMarkedDone(entry, set),
          order: entryIndex + 1,
          previousText: entry?.previousText,
          completedAt: entry?.completedAt || null,
        };
      },
    );
    if (!entries.some(({ weightKg, reps }) => weightKg !== null || reps > 0)) {
      return [];
    }
    return [
      {
        weightKg: entries[0].weightKg,
        reps: entries[0].reps,
        done:
          hasAllTrainingSetEntries({ seriesType: setType, entries }) &&
          entries.every((entry) => entry.done),
        order: index + 1,
        seriesType: setType,
        entries,
      },
    ];
  });

export const hasRecordedTrainingData = (exercises = []) =>
  (Array.isArray(exercises) ? exercises : []).some(
    (exercise) =>
      serializeTrainingSets(exercise?.sets, exercise?.seriesType).length > 0,
  );

export const getDuplicateTraining = (error) => {
  const response = error?.response?.data;
  if ((error?.code || response?.code) !== "DUPLICATE_TRAINING") return null;
  const details = error?.details || response?.details;
  if (details?.canReplace === false) return null;
  const id = details?.existingTrainingId || response?.existingTrainingId;
  return id ? { id: String(id), updatedAt: details?.updatedAt || null } : null;
};

export const getTrainingSaveErrorMessage = (error) => {
  const serverMessage = error?.response?.data?.error;
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    return serverMessage.trim();
  }
  const normalizedMessage =
    typeof error?.message === "string" ? error.message.trim() : "";
  if (error?.code === "ERR_NETWORK" || normalizedMessage === "Network Error") {
    return "No hay conexion con el servidor. Tu entrenamiento sigue guardado en este dispositivo.";
  }
  if (normalizedMessage && normalizedMessage !== "API error") {
    return normalizedMessage;
  }
  return "No se pudo guardar el entrenamiento. Intenta de nuevo; tu progreso no se perdio.";
};

export const isTrainingScheduleConfirmationRequired = (error) =>
  (error?.status || error?.response?.status) === 409 &&
  ((error?.code || error?.response?.data?.code) ===
    "TRAINING_SCHEDULE_CONFIRMATION_REQUIRED" ||
    /confirma.*dia distinto al planificado/.test(
      normalizeText(error?.response?.data?.error || error?.message),
    ));
