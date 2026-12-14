export const ROUTINE_LEVEL_LABELS = {
  beginner: "Principiante",
  intermediate: "Intermedio",
  advanced: "Avanzado",
};

export const ROUTINE_TYPES = [
  {
    id: "push",
    label: "Empuje",
    image: "/images/routine-push.webp",
    description: "Pecho, hombros y tríceps",
    muscles: ["Pecho", "Hombros", "Triceps"],
    suggestedName: "Pecho · Hombro · Triceps",
  },
  {
    id: "pull",
    label: "Tracción",
    image: "/images/routine-pull.webp",
    description: "Espalda y bíceps",
    muscles: ["Espalda", "Biceps"],
    suggestedName: "Espalda · Biceps",
  },
  {
    id: "legs",
    label: "Piernas",
    image: "/images/routine-lower-a.webp",
    description: "Cuádriceps, femorales y glúteos",
    muscles: ["Cuadriceps", "Femoral", "Gluteos"],
    suggestedName: "Pierna completa",
  },
  {
    id: "upper",
    label: "Tren superior",
    image: "/images/routine-upper.webp",
    description: "Torso completo",
    muscles: ["Pecho", "Espalda", "Hombros", "Biceps", "Triceps"],
    suggestedName: "Tren superior",
  },
  {
    id: "lower",
    label: "Piernas con pantorrillas",
    image: "/images/workout-hero-model.webp",
    description: "Cuádriceps, femorales, glúteos y pantorrillas",
    muscles: ["Cuadriceps", "Femoral", "Gluteos", "Pantorrillas"],
    suggestedName: "Tren inferior",
  },
  {
    id: "full_body",
    label: "Cuerpo completo",
    image: "/images/dashboard-workout-completed-color.jpg",
    description: "Un poco de cada grupo muscular",
    muscles: ["Pecho", "Espalda", "Cuadriceps", "Femoral", "Hombros"],
    suggestedName: "Full body",
  },
  {
    id: "core",
    label: "Abdomen",
    image: "/images/daily-recovery-card.webp",
    description: "Trabajo de la zona media",
    muscles: ["Abdominales", "Oblicuos", "Core"],
    suggestedName: "Abdomen",
  },
  {
    id: "custom",
    label: "Elegir músculos",
    image: "/images/routine-upper.webp",
    description: "Selecciona uno o varios grupos",
    muscles: [],
    suggestedName: "Rutina personalizada",
  },
];

const normalize = (value = "") => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function getRoutineType(routine, muscles, types = ROUTINE_TYPES) {
  const explicit = types.find(({ id }) => id !== "custom" && id === (routine.routineType || routine.templateGroup));
  if (explicit) return explicit;

  const name = normalize(routine.name);
  const groups = normalize(muscles.join(" "));
  const upper = /pecho|espalda|hombro|biceps|triceps|dorsal|antebrazo/.test(groups);
  const lower = /pierna|cuadriceps|femoral|isquio|glute|pantorrilla|aductor/.test(groups);
  const push = /pecho|triceps|hombro/.test(groups);
  const pull = /espalda|dorsal|biceps/.test(groups);
  let typeId;
  if (/full[ _-]?body|cuerpo completo/.test(name)) typeId = "full_body";
  else if (/\b(push|empuje)\b/.test(name)) typeId = "push";
  else if (/\b(pull|traccion)\b/.test(name)) typeId = "pull";
  else if (/\b(upper|torso)\b|tren superior/.test(name)) typeId = "upper";
  else if (/\blower\b|tren inferior/.test(name)) typeId = /\ba\b/.test(name) ? "legs" : "lower";
  else if (/\b(legs|piernas?)\b/.test(name)) typeId = "legs";
  else if (upper && lower) typeId = "full_body";
  else if (lower) typeId = "legs";
  else if (push && !pull) typeId = "push";
  else if (pull && !push) typeId = "pull";
  else if (upper) typeId = "upper";
  return types.find(({ id }) => id === typeId);
}
