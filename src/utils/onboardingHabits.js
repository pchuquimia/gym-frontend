export const lifestyleOptions = [
  { id: "sedentary", title: "Sí", summary: "Sedentario" },
  { id: "non_sedentary", title: "No", summary: "No sedentario" },
];

export const activityOptions = [
  { id: "rarely", title: "Casi nunca", summary: "Casi nunca entrena" },
  { id: "1-2", title: "1–2 entrenamientos por semana", summary: "1–2 por semana" },
  { id: "3-4", title: "3–4 entrenamientos por semana", summary: "3–4 por semana" },
  { id: "5-7", title: "5–7 entrenamientos por semana", summary: "5–7 por semana" },
];

export const habitOptions = {
  dailyLifestyle: lifestyleOptions,
  activityLevel: activityOptions,
};

export const findHabitOption = (field, value) =>
  habitOptions[field]?.find((option) => option.id === value);
