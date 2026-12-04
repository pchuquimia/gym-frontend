import { describe, expect, it } from "vitest";
import {
  getTrainingDraftSyncLabel,
  isCancelledTrainingSnapshot,
  parseTrainingSnapshot,
  selectLatestTrainingSnapshot,
  selectTrainingDraftForOwner,
} from "./trainingDraft";

const snapshot = (lastUpdate, routine = "routine-1") => ({
  selectedRoutineId: routine,
  trainingRequestId: `training-${routine}`,
  lastUpdate,
});

describe("trainingDraft", () => {
  it("elige el borrador mas reciente entre el navegador y el servidor", () => {
    expect(
      selectLatestTrainingSnapshot(snapshot(100), snapshot(200, "routine-2")),
    ).toMatchObject({ selectedRoutineId: "routine-2" });
    expect(
      selectLatestTrainingSnapshot(snapshot(300), snapshot(200, "routine-2")),
    ).toMatchObject({ selectedRoutineId: "routine-1" });
  });

  it("ignora snapshots malformados", () => {
    expect(parseTrainingSnapshot("{malformed")).toBeNull();
    expect(selectLatestTrainingSnapshot(null, snapshot(100))).toMatchObject({
      selectedRoutineId: "routine-1",
    });
  });

  it("recupera el borrador del atleta actual aunque haya una copia local más reciente de otro atleta", () => {
    const context = {
      user: { id: "coach", role: "Entrenador" },
      athlete: { id: "athlete-1" },
      ownerId: "athlete-1",
    };
    const local = {
      ...snapshot(200, "another-routine"),
      hasStarted: true,
      ownerId: "athlete-2",
      startedById: "coach",
    };
    const remote = {
      ...snapshot(100),
      setupStarted: true,
      ownerId: "athlete-1",
      startedById: "coach",
    };
    expect(selectTrainingDraftForOwner(local, remote, context)).toEqual(remote);
    expect(
      selectTrainingDraftForOwner(
        local,
        { ...remote, startedById: "other-coach" },
        context,
      ),
    ).toBeNull();
  });

  it("bloquea solo el borrador cancelado del mismo usuario y solicitud", () => {
    const cancelled = {
      ...snapshot(100),
      ownerId: "athlete-1",
    };
    expect(
      isCancelledTrainingSnapshot(snapshot(200), cancelled, "athlete-1"),
    ).toBe(true);
    expect(
      isCancelledTrainingSnapshot(snapshot(200), cancelled, "athlete-2"),
    ).toBe(false);
    expect(
      isCancelledTrainingSnapshot(
        { ...snapshot(200), trainingRequestId: "new-training" },
        cancelled,
        "athlete-1",
      ),
    ).toBe(false);
  });

  it("presenta estados breves y comprensibles", () => {
    expect(getTrainingDraftSyncLabel("saving")).toBe("Guardando…");
    expect(getTrainingDraftSyncLabel("saved")).toBe("Guardado");
    expect(getTrainingDraftSyncLabel("offline")).toBe("Sin conexión");
    expect(getTrainingDraftSyncLabel("error")).toBe("Pendiente de sincronizar");
  });
});
