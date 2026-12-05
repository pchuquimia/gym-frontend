import { describe, expect, it } from "vitest";
import {
  compareExercise,
  getRoutineSetReference,
  formatExerciseProgress,
  summarizeSession,
} from "./sessionAnalytics";
import { buildExerciseAnalyticsPoints } from "./exerciseAnalyticsData";
import {
  getCompletedTrainingEntries,
  getTrainingLoadMetrics,
} from "./trainingLoad";

describe("promedio por rutina", () => {
  const session = (routineId, routineName, date, sets) => ({
    routineId, routineName, date, exercises: [{ setsCount: sets }],
  });
  const current = session("a", "Lower A", "2026-12-03", 6);

  it("reconoce el mismo ID tras un cambio de nombre y descarta homónimos y nombres ambiguos", () => {
    expect(getRoutineSetReference(current, [
      session("a", "Piernas", "2026-11-29", 4),
      session("b", "Lower A", "2026-11-30", 20),
      session(null, "Lower A", "2026-12-01", 12),
      session("a", "Lower A", "2026-12-04", 30),
    ])).toEqual({ count: 1, sets: 4, setsDelta: 50 });
  });

  it("incluye un registro antiguo con nombre inequívoco", () => {
    expect(getRoutineSetReference(current, [
      session(null, " LOWER   A ", "2026-11-30", 3),
      session(null, "", "2026-12-01", 18),
    ])).toEqual({ count: 1, sets: 3, setsDelta: 100 });
  });
});

describe("summarizeSession", () => {
  it("aplica el mismo conteo y volumen al resumen, carga de sesión y analítica", () => {
    const exercise = {
      exerciseId: "press-barra",
      weightBasis: "per_side",
      barWeightKg: 20,
      loadType: "external",
      sets: [
        {
          order: 1,
          seriesType: "biserie",
          entries: [{ weightKg: 10, reps: 8, done: true }, { weightKg: 12 }],
        },
        {
          order: 2,
          seriesType: "biserie",
          entries: [
            { weightKg: 0, reps: 8, done: true },
            { weightKg: 5, reps: 4, done: true },
          ],
        },
        { order: 3, entries: [{ weightKg: null, reps: 8, done: true }] },
      ],
    };
    const training = { exercises: [exercise] };
    const entries = getCompletedTrainingEntries(exercise);
    expect(entries.map(({ setOrder, weight }) => [setOrder, weight])).toEqual([
      [2, 20],
      [2, 30],
    ]);
    expect(getTrainingLoadMetrics(training)).toMatchObject({
      recordedSets: 3,
      completedSets: 1,
      recordedKg: 280,
    });
    expect(summarizeSession(training).exercises[0]).toMatchObject({
      setsCount: 1,
      volume: 280,
    });
    const workouts = ["2026-08-24", "2026-08-27"].map((date) => ({
      date,
      exerciseId: exercise.exerciseId,
      sets: entries,
    }));
    expect(
      buildExerciseAnalyticsPoints({
        workouts,
        exerciseId: exercise.exerciseId,
      })[0],
    ).toMatchObject({ setsCount: 2, volume: 560 });
  });

  it("conserva el lastre y las series de cardio en los totales del resumen", () => {
    const summary = summarizeSession({
      exercises: [
        {
          loadType: "bodyweight",
          weightBasis: "additional",
          sets: [{ weightKg: 20, reps: 8, done: true }],
        },
        { loadType: "cardio", sets: [{ reps: 10, done: true }] },
      ],
    });
    expect(summary.exercises).toMatchObject([
      { setsCount: 1, volume: 160 },
      { setsCount: 1, repsTotal: 10, volume: 0 },
    ]);
  });
  it("usa la carga efectiva para volumen y 1RM", () => {
    const summary = summarizeSession({
      exercises: [
        {
          exerciseId: "press-barra",
          exerciseName: "Press con barra",
          muscleGroup: "pecho",
          weightBasis: "per_side",
          barWeightKg: 20,
          sets: [{ entries: [{ weightKg: 10, reps: 10 }] }],
        },
      ],
    });

    expect(summary.exercises[0].topSet.weightKg).toBe(40);
    expect(summary.exercises[0].volume).toBe(400);
    expect(summary.exercises[0].oneRMTop).toBeCloseTo(53.33, 2);
  });

  it("presenta mejoras, caídas y ejercicios sin referencia", () => {
    expect(formatExerciseProgress({ delta: 12.6 })).toEqual({
      label: "+13%",
      detail: "Mejoró",
      direction: "up",
    });
    expect(formatExerciseProgress({ delta: -7.8 })).toEqual({
      label: "-8%",
      detail: "Bajó",
      direction: "down",
    });
    expect(formatExerciseProgress({ delta: 0.4 })).toEqual({
      label: "0%",
      detail: "Estable",
      direction: "neutral",
    });
    expect(formatExerciseProgress(null)).toEqual({
      label: "--",
      detail: "Sin referencia",
      direction: "neutral",
    });
  });

  it("compara con la sesión compatible anterior e ignora series no completadas", () => {
    const exercise = (date, sets, movementMode = "unilateral") =>
      summarizeSession({
        date,
        exercises: [
          {
            exerciseId: "lateral-polea",
            exerciseName: "Un brazo elevación lateral con polea",
            muscleGroup: "hombros",
            movementMode,
            weightBasis: "machine",
            sets,
          },
        ],
      });

    const current = exercise("2026-08-31", [
      { weightKg: 7.5, reps: 14, done: true },
    ]);
    const comparison = compareExercise(
      current,
      [
        exercise("2026-06-24", [{ weightKg: 32.5, reps: 12, done: true }]),
        exercise("2026-08-21", [
          { weightKg: 32.5, reps: 12, done: false },
          { weightKg: 7.5, reps: 10, done: true },
        ]),
        exercise(
          "2026-08-28",
          [{ weightKg: 50, reps: 10, done: true }],
          "bilateral",
        ),
      ],
      "lateral-polea",
    );

    expect(comparison.ref.date).toBe("2026-08-21");
    expect(comparison.ref.oneRMTop).toBeCloseTo(10, 2);
    expect(comparison.today.oneRMTop).toBeCloseTo(11, 2);
    expect(comparison.delta).toBeCloseTo(10, 2);
    expect(formatExerciseProgress(comparison)).toMatchObject({
      label: "+10%",
      detail: "Mejoró",
      direction: "up",
    });
  });

  it("compara cada fila con su propia modalidad cuando se repite el ejercicio", () => {
    const session = (date, bilateral, unilateral) => summarizeSession({
      date,
      exercises: [bilateral, unilateral].map((weightKg, i) => ({
        exerciseId: "remo",
        movementMode: i ? "unilateral" : "bilateral",
        weightBasis: "total",
        sets: [{ weightKg, reps: 8, done: true }],
      })),
    });
    const current = session("2026-10-29", 60, 20);
    const previous = session("2026-10-22", 50, 25);
    expect(formatExerciseProgress(compareExercise(current, [previous], "remo", 0)).label).toBe("+20%");
    expect(formatExerciseProgress(compareExercise(current, [previous], "remo", 1)).label).toBe("-20%");
  });

  it("mide peso corporal por repeticiones aunque registre cero kg", () => {
    const session = (date, reps) =>
      summarizeSession({
        date,
        exercises: [
          {
            exerciseId: "pull-ups",
            exerciseName: "Dominadas",
            muscleGroup: "espalda",
            loadType: "bodyweight",
            sets: [{ weightKg: 0, reps, done: true }],
          },
        ],
      });
    const previous = session("2026-08-21", 8);
    const current = session("2026-08-28", 10);
    const comparison = compareExercise(current, [previous], "pull-ups");

    expect(current.exercises[0]).toMatchObject({
      metricType: "repetitions",
      metric: 10,
      setsCount: 1,
      oneRMTop: 0,
    });
    expect(comparison.delta).toBe(25);
  });

  it("solo compara ejercicios asistidos con la misma asistencia", () => {
    const session = (date, assistanceKg, reps) =>
      summarizeSession({
        date,
        exercises: [
          {
            exerciseId: "assisted-pull-up",
            exerciseName: "Dominada asistida",
            muscleGroup: "espalda",
            loadType: "assisted",
            sets: [{ weightKg: assistanceKg, reps, done: true }],
          },
        ],
      });
    const current = session("2026-08-28", 20, 10);
    const comparison = compareExercise(
      current,
      [session("2026-08-21", 30, 12), session("2026-08-14", 20, 8)],
      "assisted-pull-up",
    );

    expect(comparison.ref.date).toBe("2026-08-14");
    expect(comparison.ref.assistanceKg).toBe(20);
    expect(comparison.delta).toBe(25);
  });
});
