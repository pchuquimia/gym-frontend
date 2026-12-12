import { getLocalPlanDate } from "./quickPlan";

export const planStartsInFuture = (startDate, now = new Date()) => {
  if (!startDate) return false;
  return new Date(startDate).getTime() > Date.parse(getLocalPlanDate(now));
};

export const getPlanExtensionPreview = (
  plan,
  additionalWeeks,
  now = new Date(),
) => {
  const weeks = Number(additionalWeeks);
  if (!plan?.endDate || !Number.isInteger(weeks) || weeks < 1 || weeks > 52)
    return null;
  const end = new Date(plan.endDate);
  const start = new Date(plan.startDate);
  const today = new Date(getLocalPlanDate(now));
  [end, start, today].forEach((date) => date.setUTCHours(0, 0, 0, 0));
  if (
    ![end, start, today].every((date) => Number.isFinite(date.getTime())) ||
    end < start
  )
    return null;
  const endDate = new Date(
    Math.max(end.getTime(), today.getTime() - 86400000) + weeks * 7 * 86400000,
  );
  return {
    endDate,
    durationWeeks: Math.ceil(((endDate - start) / 86400000 + 1) / 7),
  };
};

export const getCurrentPlanWeek = (plan, dateValue) => {
  if (!plan?.startDate) return 0;
  const start = new Date(plan.startDate);
  start.setUTCHours(0, 0, 0, 0);
  const selectedDate = new Date(`${dateValue.slice(0, 10)}T00:00:00.000Z`);
  return Math.min(
    Math.max(0, Number(plan.durationWeeks || 1) - 1),
    Math.max(0, Math.floor((selectedDate - start) / (7 * 86400000))),
  );
};
export const getTrainingPlanDayDate = (plan, weekIndex, dayOffset) => {
  const date = new Date(plan.startDate);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + weekIndex * 7 + dayOffset);
  return date;
};

export const getFixedSlotDate = (plan, weekIndex, day, fallbackIndex) => {
  const dayIndex = Number(day.dayIndex);
  if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > 7) {
    return getTrainingPlanDayDate(plan, weekIndex, fallbackIndex);
  }
  const date = getTrainingPlanDayDate(plan, weekIndex, 0);
  const mondayBasedDay = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() + (dayIndex - 1 - mondayBasedDay + 7) % 7);
  return date;
};

export const matchesFixedTrainingSlot = (
  training,
  { planId, day, plannedDate, weekStart, weekEnd },
) => {
  const trainingPlanId = String(training.trainingPlanId || "");
  const slotId = String(training.trainingPlanSlotId || "");
  const actualDate = String(training.date || "").slice(0, 10);
  const sameRoutine =
    Boolean(day.routineId) && String(training.routineId) === String(day.routineId);

  if (trainingPlanId && trainingPlanId !== String(planId)) return false;
  if (!slotId) return sameRoutine && actualDate === plannedDate;
  if (slotId !== String(day.slotId || "") || (!trainingPlanId && !sameRoutine)) {
    return false;
  }

  const scheduledDate = training.scheduleOverride?.acknowledged
    ? String(training.scheduleOverride.scheduledDate || "").slice(0, 10)
    : "";
  const occurrenceDate = scheduledDate || actualDate;
  return occurrenceDate >= weekStart && occurrenceDate <= weekEnd;
};

const planStartDateFormat = new Intl.DateTimeFormat("es-BO", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

export const formatPlanStartDate = (value) => {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? "la fecha indicada" : planStartDateFormat.format(date);
};
