import { getQuickPlanAssignments } from "../utils/quickPlan";

const idOf = (item) => String(item?.id || item?._id || "");
const alreadyStarted = (plan) => ["active", "scheduled"].includes(plan?.status);
const hasAssignment = (slot, routineId) =>
  Boolean(slot?.routineId) &&
  [slot.routineId, slot.sourceRoutineId].some((id) => String(id) === routineId);
const dateKey = (value) => String(value || "").slice(0, 10);

const unavailableDraft = () => Object.assign(
  new Error("El plan de la cuenta ya no es editable. Puedes crear otro con esta semana."),
  { draftUnavailable: true },
);

export const createQuickTrainingPlan = async ({
  client,
  routines,
  routine,
  routineIds,
  selectedDays,
  overrides = {},
  durationWeeks,
  startDate,
  name,
  goal = "General",
  level = "beginner",
  notes = "",
  existingDraft = null,
  requestId,
}) => {
  let draftPlan = existingDraft;
  try {
    if (existingDraft) {
      const plans = await client.getTrainingPlans();
      draftPlan = plans.find((plan) => idOf(plan) === idOf(existingDraft));
      if (alreadyStarted(draftPlan)) return draftPlan;
      if (draftPlan?.status !== "draft") throw unavailableDraft();
    }

    const selected = routines || (routine ? [routine] : []);
    const ids = routineIds || selected.map(idOf);
    if (
      !ids.length ||
      ids.some((id) => !id) ||
      !selectedDays?.length ||
      selectedDays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
    ) {
      throw new Error("Selecciona rutinas y al menos un día válido.");
    }
    const parsedDate = new Date(`${startDate}T00:00:00Z`);
    if (
      !Number.isInteger(durationWeeks) ||
      durationWeeks < 1 ||
      durationWeeks > 52 ||
      Number.isNaN(parsedDate.getTime()) ||
      dateKey(parsedDate.toISOString()) !== startDate
    ) {
      throw new Error("Revisa la fecha de inicio y la duración del plan.");
    }
    if (notes.trim().length > 1000) {
      throw new Error("Las notas admiten hasta 1.000 caracteres.");
    }

    const schedule = getQuickPlanAssignments(ids, selectedDays, overrides);
    const trainingDays = schedule.filter((day) => day.type === "training");
    const sources = new Map(selected.map((item) => [idOf(item), item]));
    const slotFor = (plan, slotId) =>
      plan?.weeklySchedule?.find((slot) => slot.slotId === slotId);
    if (trainingDays.some((day) =>
      !sources.has(day.routineId) && !hasAssignment(slotFor(draftPlan, day.slotId), day.routineId),
    )) {
      throw new Error("Reemplaza las rutinas que ya no están disponibles.");
    }

    const payload = {
      name: (name?.trim() || `Plan de ${selected.map((item) => item.name).join(" + ")}`).slice(0, 100),
      goal,
      level,
      notes: notes.trim(),
      durationWeeks,
      startDate,
      scheduleMode: "fixed",
      weeklySchedule: schedule.map(({ dayIndex, slotId, type }) => ({
        dayIndex, slotId, type, focus: "",
      })),
    };
    if (!draftPlan) {
      draftPlan = await client.createTrainingPlan({
        ...payload,
        ...(requestId ? { requestId } : {}),
      });
    }
    if (alreadyStarted(draftPlan)) return draftPlan;
    if (draftPlan.status !== "draft") throw unavailableDraft();

    const planId = idOf(draftPlan);
    const resetRoutineSlots = trainingDays.filter((day) => {
      const slot = slotFor(draftPlan, day.slotId);
      return slot?.routineId && !hasAssignment(slot, day.routineId);
    }).map((day) => day.slotId);
    const metadataChanged =
      dateKey(draftPlan.startDate) !== startDate ||
      draftPlan.durationWeeks !== durationWeeks ||
      draftPlan.name !== payload.name ||
      draftPlan.goal !== goal ||
      draftPlan.level !== level ||
      (draftPlan.notes || "") !== payload.notes;
    const calendarChanged = schedule.some((day) => slotFor(draftPlan, day.slotId)?.type !== day.type);
    if (metadataChanged || calendarChanged || resetRoutineSlots.length) {
      draftPlan = await client.updateTrainingPlan(planId, {
        ...payload,
        resetRoutineSlots,
        expectedUpdatedAt: draftPlan.updatedAt,
      });
    }

    let planCopies;
    for (const day of trainingDays) {
      const savedDay = slotFor(draftPlan, day.slotId);
      if (savedDay?.type !== "training") {
        throw new Error("El calendario guardado no coincide. Abre el borrador para revisarlo.");
      }
      if (hasAssignment(savedDay, day.routineId)) continue;

      const source = sources.get(day.routineId);
      if (!source) throw new Error("Reemplaza la rutina que ya no está disponible.");
      if (!source.trainingPlanId || String(source.trainingPlanId) === planId) {
        draftPlan = await client.assignRoutineToPlanSlot(planId, day.slotId, day.routineId);
        continue;
      }

      // Copies have an id per slot and source, so changing an assignment can
      // leave older copies archived while a lost response can reuse its copy.
      const legacyId = `plan_${planId}_${day.slotId}`;
      const copyId = `${legacyId}_${day.routineId}`;
      if (!planCopies && (existingDraft || requestId)) {
        planCopies = await client.getRoutines({ includeArchived: true });
      }
      const recovered = planCopies?.find((item) =>
        String(item.trainingPlanId) === planId &&
        (idOf(item) === copyId ||
          (idOf(item) === legacyId && String(item.sourceRoutineId) === day.routineId)),
      );
      if (recovered) {
        draftPlan = await client.assignRoutineToPlanSlot(planId, day.slotId, idOf(recovered));
        continue;
      }

      const copy = await client.createRoutine({
        id: copyId,
        name: source.name,
        description: source.description,
        exercises: source.exercises,
        branch: source.branch,
        exerciseOrderMode: source.exerciseOrderMode,
        sourceRoutineId: day.routineId,
        progressMode: "inherit",
        trainingPlanId: planId,
        trainingPlanSlotId: day.slotId,
      });
      draftPlan = {
        ...draftPlan,
        weeklySchedule: draftPlan.weeklySchedule.map((slot) =>
          slot.slotId === day.slotId
            ? { ...slot, routineId: idOf(copy), sourceRoutineId: day.routineId }
            : slot,
        ),
      };
    }

    if (draftPlan.weeklySchedule.some((day) => day.type === "training" && !day.routineId)) {
      throw new Error("Faltan rutinas por asignar. Reintenta para completar el borrador.");
    }
    return await client.updateTrainingPlanStatus(planId, "active");
  } catch (error) {
    if (draftPlan && !error.draftUnavailable) error.draftPlan = draftPlan;
    throw error;
  }
};
