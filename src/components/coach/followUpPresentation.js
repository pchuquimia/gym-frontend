export const MEASURES = [
  ["waist", "Cintura"],
  ["chest", "Pecho"],
  ["hips", "Cadera"],
  ["arm", "Brazo"],
  ["thigh", "Muslo"],
  ["calf", "Pantorrilla"],
];
export const VIEWS = {
  front: "Frontal",
  side: "Lateral",
  back: "Posterior",
  other: "Otra",
};

export const READY = {
  ready: "Listo para entrenar",
  adjust: "Conviene ajustar",
  recover: "Requiere recuperación",
};
export const followUpReadinessLabel = (record) => READY[record.readinessState];
export const followUpMeasurementHighlight = (record) => {
  const measure = MEASURES.find(([key]) => record.values?.[key] != null);
  return measure
    ? `${measure[1]} · ${number(record.values[measure[0]], " cm")}`
    : "";
};

const typeLabels = {
  checkIns: ["check-in", "check-ins"],
  weights: ["pesaje", "pesajes"],
  measurements: ["registro de medidas", "registros de medidas"],
  photos: ["foto compartida", "fotos compartidas"],
  assessments: ["evaluación", "evaluaciones"],
};
export const followUpCountLabel = (type, count) =>
  `${count} ${typeLabels[type][count === 1 ? 0 : 1]}`;
export const followUpAssessmentPlan = (record, plans = []) =>
  record.planName ||
  plans.find((plan) => String(plan._id || plan.id) === String(record.planId))
    ?.name;
export const followUpPhotoView = (record) => VIEWS[record.view] || "Otra vista";

export const number = (value, unit = "") =>
  value == null || value === "" || !Number.isFinite(Number(value))
    ? "—"
    : `${Number(value).toLocaleString("es-BO", { maximumFractionDigits: 2 })}${unit}`;
