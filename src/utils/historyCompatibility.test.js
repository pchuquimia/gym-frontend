import { describe, expect, it } from "vitest";
import {
  appendHistoryCompatibility,
  computeCompatibleRecentBySet,
  getCompatibleExerciseHistoryKeys,
  getHistoryCompatibilitySignature,
  getCompletedHistorySetEntries,
  getBestCompatibleReference,
} from "./historyCompatibility";

describe("historyCompatibility", () => {
  it("elige la menor asistencia, desempata por repeticiones y conserva la sesión anterior real", () => {
    const exercise = { exerciseId: "dominadas", loadType: "assisted", weightBasis: "machine" };
    const trainings = [
      ["2026-08-09", 20, 6],
      ["2026-08-10", 20, 8],
      ["2026-08-11", 20, 8],
      ["2026-08-12", 40, 8],
    ].map(([date, weightKg, reps]) => ({
      date, routineId: "tiron", exercises: [{ ...exercise, sets: [{ weightKg, reps }] }],
    }));
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    const slots = computeCompatibleRecentBySet(trainings).get(key);
    expect(getBestCompatibleReference(slots, { routineId: "tiron" }))
      .toMatchObject({ date: "2026-08-10", weight: 20, reps: 8 });
    expect(slots[0][0].latest).toMatchObject({ date: "2026-08-12", weight: 40 });
  });

  it("Anterior excluye la propia sesión, el mismo día y las posteriores sin perder el récord", () => {
    const exercise = { exerciseId: "row", weightBasis: "total" };
    const trainings = [
      ["prior", "2026-08-10", 40],
      ["second-prior", "2026-08-09", 35],
      ["current", "2026-08-12", 45],
      ["same-day", "2026-08-12T19:00:00Z", 50],
      ["future", "2026-08-20", 60],
    ].map(([_id, date, weightKg]) => ({
      _id, date, routineId: "a", exercises: [{ ...exercise, sets: [{ weightKg, reps: 13, done: true }] }],
    }));
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    const slots = computeCompatibleRecentBySet(trainings, {
      beforeDate: "2026-08-12", excludeTrainingId: "current",
    }).get(key);
    expect(slots[0][0].latest).toMatchObject({ weight: 40 });
    expect(slots[0][0].previous).toMatchObject({ weight: 35 });
    expect(getBestCompatibleReference(slots, { routineId: "a" })).toMatchObject({ weight: 60 });
    const noPrior = computeCompatibleRecentBySet(trainings.slice(2), { beforeDate: "2026-08-12" }).get(key);
    expect(noPrior[0][0].latest).toBeNull();
    expect(noPrior[0][0].previous).toBeNull();
  });

  it("calcula la mejor marca de cada serie en toda la rutina aunque cambie la secuencia", () => {
    const exercise = { exerciseId: "row", weightBasis: "total", movementMode: "bilateral" };
    const trainings = [
      ["old", "2026-08-10", "a", 40, 13],
      ["improved", "2026-08-12", "a", 45, 13],
      ["latest", "2026-08-13", "a", 35, 15],
      ["other-routine", "2026-08-14", "b", 80, 13],
    ].map(([id, date, routineId, weightKg, reps]) => ({
      _id: id, date, routineId, progressScopeId: routineId === "a" ? "shared-a" : "shared-b",
      exercises: [{ ...exercise, actualOrder: id === "improved" ? 3 : 1, sets: [
        { order: 1, weightKg, reps, done: true },
        { order: 3, weightKg: 100, reps: 5, done: true },
      ] }],
    }));
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    const slots = computeCompatibleRecentBySet(trainings).get(key);
    expect(slots[0][0].latest).toMatchObject({ weight: 80, routineId: "b" });
    expect(getBestCompatibleReference([slots[0]], { routineId: "a" }))
      .toMatchObject({ weight: 45, reps: 13, date: "2026-08-12" });
    expect(getBestCompatibleReference([slots[1]], { routineId: "a" })).toBeNull();
    expect(getBestCompatibleReference([slots[2]], { routineId: "a" }))
      .toMatchObject({ weight: 100, reps: 5 });
    expect(getBestCompatibleReference([slots[0]], { routineId: "copy-a", progressScopeId: "shared-a" }))
      .toMatchObject({ weight: 45 });
  });

  it("la mejor marca respeta configuración, modalidad, completado y repeticiones", () => {
    const exercise = { exerciseId: "row", weightBasis: "total", movementMode: "bilateral" };
    const trainings = [
      { ...exercise, sets: [{ weightKg: 45, reps: 12, done: true }] },
      { ...exercise, sets: [{ weightKg: 45, reps: 13, done: true }] },
      { ...exercise, sets: [{ weightKg: 999, reps: 13, done: false }] },
      { ...exercise, movementMode: "unilateral", sets: [{ weightKg: 100, reps: 13, done: true }] },
      { ...exercise, weightBasis: "per_side", barWeightKg: 20, sets: [{ weightKg: 100, reps: 13, done: true }] },
    ].map((record, index) => ({ _id: `${index}`, date: `2026-08-${10 + index}`, routineId: "a", exercises: [record] }));
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    const slots = computeCompatibleRecentBySet(trainings).get(key);
    expect(getBestCompatibleReference(slots, { routineId: "a" })).toMatchObject({ weight: 45, reps: 13 });
    expect(getBestCompatibleReference(slots, { routineId: "unknown" })).toBeNull();
  });

  it("omite series pendientes al elegir la última y penúltima referencia", () => {
    const exercise = { exerciseId: "press", weightBasis: "total" };
    const history = computeCompatibleRecentBySet([
      ["2026-08-10", { weightKg: 40, reps: 10, done: true }],
      ["2026-08-12", { weightKg: 45, reps: 8, done: true }],
      ["2026-08-13", { weightKg: 999, reps: 8, done: false }],
    ].map(([date, set]) => ({ date, exercises: [{ ...exercise, sets: [set] }] })));
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    expect(history.get(key)[0][0]).toMatchObject({
      latest: { weight: 45, reps: 8, date: "2026-08-12" },
      previous: { weight: 40, reps: 10, date: "2026-08-10" },
    });
  });

  it.each([
    { weightKg: 40, reps: 8, done: false },
    { weightKg: 40, done: true },
    { reps: 8, done: true },
    { weightKg: 40, reps: 0, done: true },
    { weightKg: -1, reps: 8, done: true },
    { weightKg: Infinity, reps: 8, done: true },
    { weightKg: 40, reps: "inválido", done: true },
  ])("no crea referencias con datos incompletos o pendientes %j", (set) => {
    const exercise = { exerciseId: "press", weightBasis: "total", sets: [set] };
    const history = computeCompatibleRecentBySet([{ date: "2026-08-12", exercises: [exercise] }]);
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    expect(history.get(key)?.[0]?.[0]?.latest).toBeUndefined();
  });

  it("conserva el peso cero y los registros antiguos válidos sin marca de completado", () => {
    const set = { weightKg: "0", repetitions: "12" };
    expect(getCompletedHistorySetEntries(set)).toEqual([set]);
    const legacy = { weight: "12,5", repetitions: "8" };
    expect(getCompletedHistorySetEntries(legacy)).toEqual([legacy]);
  });

  it("exige completar toda la biserie y conserva el orden de sus entradas", () => {
    const entries = [
      { weightKg: 40, reps: 8, done: true },
      { weightKg: 30, reps: 10, done: false },
    ];
    const exercise = { seriesType: "biserie" };
    expect(getCompletedHistorySetEntries({ entries }, exercise)).toEqual([]);
    expect(getCompletedHistorySetEntries({ entries: [entries[0]] }, exercise)).toEqual([]);
    const completedEntries = entries.map((entry) => ({ ...entry, done: true }));
    expect(getCompletedHistorySetEntries({ entries: completedEntries, done: false }, exercise))
      .toEqual(completedEntries);
  });

  it("acepta referencias de cardio sin exigir peso", () => {
    const set = { reps: 20, done: true };
    expect(getCompletedHistorySetEntries(set, { loadType: "cardio" })).toEqual([set]);
  });

  it("ubica las referencias recientes según el orden guardado de la serie", () => {
    const exercise = {
      exerciseId: "press",
      movementMode: "bilateral",
      weightBasis: "total",
      plannedSetCount: 4,
      sets: [
        { order: 3, weightKg: 80, reps: 6 },
        { order: 1, weightKg: 60, reps: 10 },
      ],
    };
    const history = computeCompatibleRecentBySet([{
      _id: "partial",
      date: "2026-08-12",
      exercises: [exercise],
    }]);
    const [key] = getCompatibleExerciseHistoryKeys(exercise);
    const slots = history.get(key);
    expect(slots[0][0].latest).toMatchObject({ weight: 60, reps: 10 });
    expect(slots[1]).toBeUndefined();
    expect(slots[2][0].latest).toMatchObject({ weight: 80, reps: 6 });
  });

  it("separa registros bilaterales y unilaterales", () => {
    expect(
      getHistoryCompatibilitySignature({
        movementMode: "bilateral",
        weightBasis: "total",
      }),
    ).not.toBe(
      getHistoryCompatibilitySignature({
        movementMode: "unilateral",
        weightBasis: "total",
      }),
    );
  });

  it("incluye la barra y cantidad de implementos cuando modifican la carga", () => {
    expect(
      appendHistoryCompatibility("press::bilateral", {
        weightBasis: "per_side",
        barWeightKg: 20,
      }),
    ).toContain("per_side:20:1");
    expect(
      appendHistoryCompatibility("curl::bilateral", {
        weightBasis: "per_implement",
        implementCount: 2,
      }),
    ).toContain("per_implement:0:2");
  });

  it("interpreta registros heredados con la configuración inferida", () => {
    expect(
      getHistoryCompatibilitySignature({
        exerciseName: "Press de banca",
        weightBasis: "legacy",
      }),
    ).toBe(
      getHistoryCompatibilitySignature({
        exerciseName: "Press de banca",
        weightBasis: "total",
      }),
    );
  });

  it("elige la referencia compatible más reciente y conserva su procedencia", () => {
    const history = computeCompatibleRecentBySet([
      {
        date: "2026-08-10",
        routineId: "routine_a",
        routineName: "Empuje A",
        trainingPlanId: "plan_1",
        exercises: [
          {
            exerciseId: "press",
            movementMode: "bilateral",
            weightBasis: "total",
            sets: [{ weightKg: 80, reps: 8 }],
          },
        ],
      },
      {
        date: "2026-08-12",
        routineId: "routine_b",
        routineName: "Empuje B",
        trainingPlanId: "plan_1",
        exercises: [
          {
            exerciseId: "press",
            movementMode: "bilateral",
            weightBasis: "total",
            sets: [{ weightKg: 82.5, reps: 6 }],
          },
        ],
      },
      {
        date: "2026-08-13",
        routineId: "routine_c",
        routineName: "Unilateral",
        trainingPlanId: "plan_1",
        exercises: [
          {
            exerciseId: "press",
            movementMode: "unilateral",
            weightBasis: "total",
            sets: [{ weightKg: 40, reps: 10 }],
          },
        ],
      },
    ]);
    const [key] = getCompatibleExerciseHistoryKeys({
      exerciseId: "press",
      movementMode: "bilateral",
      weightBasis: "total",
    });

    expect(history.get(key)?.[0]?.[0]?.latest).toMatchObject({
      weight: 82.5,
      reps: 6,
      routineName: "Empuje B",
      trainingPlanId: "plan_1",
    });
  });

  it("no duplica una sesión incluida por rutina y por plan", () => {
    const training = {
      _id: "training_1",
      date: "2026-08-12",
      routineId: "routine_a",
      trainingPlanId: "plan_1",
      exercises: [
        {
          exerciseId: "press",
          movementMode: "bilateral",
          weightBasis: "total",
          sets: [{ weightKg: 80, reps: 8 }],
        },
      ],
    };
    const history = computeCompatibleRecentBySet([training, training]);
    const [key] = getCompatibleExerciseHistoryKeys(training.exercises[0]);

    expect(history.get(key)?.[0]?.[0]?.latest).toMatchObject({ weight: 80 });
    expect(history.get(key)?.[0]?.[0]?.previous).toBeNull();
  });
});
