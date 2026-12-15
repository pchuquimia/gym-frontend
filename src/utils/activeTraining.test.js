import { beforeEach, describe, expect, it } from "vitest";
import {
  clearActiveTrainingSnapshot,
  clearCompletedLocalDraft,
  readActiveTrainingSnapshot,
} from "./activeTraining";

describe("limpieza de entrenamientos activos", () => {
  beforeEach(() => localStorage.clear());

  it("ignora la respuesta de cierre cuando ya hay otra sesion", () => {
    const previous = { ownerId: "user", trainingRequestId: "old" };
    const current = { ...previous, trainingRequestId: "new" };
    localStorage.setItem("active_training_snapshot", JSON.stringify(current));
    expect(clearCompletedLocalDraft(previous, { completedRequestId: "old" }, "user")).toBe(false);
    expect(readActiveTrainingSnapshot()).toEqual(current);
  });

  it("borra la copia actual, la antigua y el respaldo del usuario", () => {
    const snapshot = JSON.stringify({
      selectedRoutineId: "routine-1",
      hasStarted: true,
    });
    localStorage.setItem("active_training_snapshot", snapshot);
    localStorage.setItem("active_training", snapshot);
    localStorage.setItem("active_training_snapshot:user-1", snapshot);
    localStorage.setItem("active_training_snapshot:user-2", snapshot);

    clearActiveTrainingSnapshot("user-1");

    expect(readActiveTrainingSnapshot()).toBeNull();
    expect(localStorage.getItem("active_training_snapshot:user-1")).toBeNull();
    expect(localStorage.getItem("active_training_snapshot:user-2")).toBe(
      snapshot,
    );
  });
});
