import { describe, expect, it } from "vitest";
import {
  getCurrentPlanWeek,
  getFixedSlotDate,
  getPlanExtensionPreview,
  matchesFixedTrainingSlot,
  planStartsInFuture,
} from "./trainingPlanDates";

describe("planStartsInFuture", () => {
  const now = new Date("2026-08-13T23:30:00-04:00");

  it("usa la fecha de Bolivia aunque en UTC ya sea el día siguiente", () => {
    expect(planStartsInFuture("2026-08-13T00:00:00.000Z", now)).toBe(false);
    expect(planStartsInFuture("2026-08-14T00:00:00.000Z", now)).toBe(true);
  });

  it("detecta una planificación programada para un día posterior", () => {
    expect(planStartsInFuture("2026-08-15T00:00:00.000Z", now)).toBe(true);
  });
});

describe("matchesFixedTrainingSlot", () => {
  const week = {
    planId: "plan",
    weekStart: "2026-12-01",
    weekEnd: "2026-12-07",
  };
  const day = { routineId: "lower", slotId: "thursday", dayIndex: 4 };
  const plannedDate = getFixedSlotDate(
    { startDate: week.weekStart },
    0,
    day,
    0,
  ).toISOString().slice(0, 10);
  const slot = { ...week, day, plannedDate };

  it("cuenta una rutina repetida solo el día que corresponde", () => {
    expect(plannedDate).toBe("2026-12-03");
    const legacy = { routineId: "lower", date: "2026-12-03" };
    expect(matchesFixedTrainingSlot(legacy, slot)).toBe(true);
    expect(matchesFixedTrainingSlot({ ...legacy, date: "2026-12-07" }, slot)).toBe(false);
    expect(matchesFixedTrainingSlot({ ...legacy, trainingPlanSlotId: "monday" }, slot)).toBe(false);
    expect(matchesFixedTrainingSlot({ ...legacy, trainingPlanId: "other" }, slot)).toBe(false);
  });

  it("usa la fecha programada al mover una sesión fuera de su semana", () => {
    const moved = {
      routineId: "lower",
      trainingPlanId: "plan",
      trainingPlanSlotId: "thursday",
      date: "2026-12-08",
      scheduleOverride: { acknowledged: true, scheduledDate: plannedDate },
    };
    expect(matchesFixedTrainingSlot(moved, slot)).toBe(true);
    expect(matchesFixedTrainingSlot(moved, {
      ...slot, weekStart: "2026-12-08", weekEnd: "2026-12-14",
    })).toBe(false);
  });
});

describe("getCurrentPlanWeek", () => {
  const plan = { startDate: "2026-08-24", durationWeeks: 4 };

  it("selecciona la semana del dia actual desde el primer render", () => {
    expect(getCurrentPlanWeek(plan, "2026-09-09")).toBe(2);
  });

  it("limita la semana a los extremos del plan", () => {
    expect(getCurrentPlanWeek(plan, "2026-08-20")).toBe(0);
    expect(getCurrentPlanWeek(plan, "2026-10-01")).toBe(3);
  });
});

describe("getPlanExtensionPreview", () => {
  it("conserva el comienzo y amplía la fecha de fin", () => {
    expect(
      getPlanExtensionPreview(
        { startDate: "2026-08-10", endDate: "2026-10-25" },
        4,
        new Date("2026-10-20T12:00:00-04:00"),
      ),
    ).toEqual({ endDate: new Date("2026-11-22"), durationWeeks: 15 });
  });
  it("extiende desde hoy cuando el plan ya venció y no inventa fechas con una duración inválida", () => {
    expect(
      getPlanExtensionPreview(
        { startDate: "2026-08-10", endDate: "2026-10-11" },
        1,
        new Date("2026-10-20T12:00:00-04:00"),
      ),
    ).toEqual({ endDate: new Date("2026-10-26"), durationWeeks: 12 });
    expect(getPlanExtensionPreview({}, 4)).toBeNull();
    expect(getPlanExtensionPreview({ endDate: "2026-10-25" }, 1.5)).toBeNull();
  });
});
