export const steps = [
  { field: "sex", label: "Sexo", title: "¿Cuál es tu sexo?" },
  { field: "goal", label: "Objetivo principal", title: "¿Cuál es tu objetivo principal?" },
  { field: "experienceLevel", label: "Experiencia", title: "¿Cuánta experiencia tienes entrenando?" },
  { field: "weeklyFrequency", label: "Días por semana", title: "¿Cuántos días puedes entrenar por semana?" },
  { field: "preferredSessionMinutes", label: "Duración por sesión", title: "¿Cuánto quieres que dure cada entrenamiento?" },
  { field: "musclePriorities", title: "¿Qué zonas quieres priorizar?" },
  { field: "bodyBuild", title: "¿Cuál es tu complexión?" },
  { field: "height", title: "¿Cuál es tu altura?" },
  { field: "weight", title: "¿Cuánto pesas actualmente?" },
  { field: "targetWeight", title: "¿Cuál es tu peso objetivo?" },
  { field: "birthDate", title: "¿Cuál es tu fecha de nacimiento?" },
  { field: "dailyLifestyle", label: "Estilo de vida", title: "¿Tu día a día es sedentario?" },
  { field: "activityLevel", label: "Actividad actual", title: "¿Cuánto entrenas actualmente?" },
  { field: "name", title: "¿Cómo te llamas?" },
  { summary: true, title: "Resumen de tu condición física" },
];
export const athleteProfileFields = steps.filter(({ field }) => field).map(({ field }) => field);
