import { describe, expect, it } from "vitest";
import {
  calculateTimingSummary,
  createTimeEvent,
  estimateSetWorkSeconds,
  removeLatestSetCompletion,
  normalizeAutoRestDuration,
  restoreRestTimer,
  resolveSetWorkEstimate,
} from "./trainingTiming";

const BASE = Date.parse("2026-08-28T10:00:00.000Z");

const timeAt = (seconds) => new Date(BASE + seconds * 1000).toISOString();

describe("trainingTiming", () => {
  it.each([0, 24])("conserva %i segundos guardados sin reanudar un descanso detenido", (remaining) => {
    expect(restoreRestTimer({
      restTimerStarted: true, restTimerRunning: false,
      restDurationSeconds: 60, restRemainingSeconds: remaining, restDeadlineMs: null,
    }, BASE)).toMatchObject({ running: false, remainingSeconds: remaining });
  });

  it("conserva una duración automática válida de borradores antiguos y admite descansos manuales personalizados", () => {
    expect(normalizeAutoRestDuration(240)).toBe(240);
    expect(normalizeAutoRestDuration(60)).toBe(120);
    expect(restoreRestTimer({ restDurationSeconds: 60 }, BASE).durationSeconds).toBe(60);
  });

  it("estima el trabajo de una serie usando sus repeticiones", () => {
    expect(estimateSetWorkSeconds({ entries: [{ reps: 10 }] })).toBe(40);
    expect(estimateSetWorkSeconds({ entries: [{ reps: "" }] })).toBe(45);
    expect(
      estimateSetWorkSeconds({ entries: [{ reps: 10 }, { reps: 10 }] }),
    ).toBe(88);
  });

  it("separa preparación, trabajo estimado y descanso", () => {
    const events = [
      createTimeEvent("session_start", null, BASE),
      createTimeEvent("exercise_selected", "press", BASE),
      createTimeEvent("set_complete", "press", BASE + 300_000, {
        setId: "set-1",
        source: "estimated",
        workSeconds: 40,
      }),
      createTimeEvent("rest_start", "press", BASE + 300_000, {
        setId: "set-1",
        restType: "between_sets",
      }),
      createTimeEvent("rest_end", "press", BASE + 420_000),
      createTimeEvent("session_end", null, BASE + 420_000),
    ];

    expect(calculateTimingSummary(events)).toMatchObject({
      durationSeconds: 420,
      workSeconds: 40,
      restSeconds: 120,
      preparationSeconds: 260,
      hasSetCompletionEvents: true,
    });
  });

  it("usa una medición real cuando la siguiente serie fue iniciada", () => {
    const events = [
      createTimeEvent("set_start", "press", BASE, {
        setId: "set-2",
        source: "manual",
      }),
    ];
    expect(
      resolveSetWorkEstimate({
        events,
        exerciseId: "press",
        setId: "set-2",
        set: { entries: [{ reps: 10 }] },
        completedAtMs: BASE + 52_000,
      }),
    ).toEqual({ workSeconds: 52, source: "measured" });
  });

  it("conserva el cálculo anterior para sesiones sin eventos de serie", () => {
    const events = [
      createTimeEvent("session_start", null, BASE),
      createTimeEvent("exercise_start", "legacy", BASE),
      createTimeEvent("rest_start", "legacy", BASE + 60_000),
      createTimeEvent("rest_end", "legacy", BASE + 90_000),
      createTimeEvent("session_end", null, BASE + 120_000),
    ];
    expect(calculateTimingSummary(events)).toMatchObject({
      durationSeconds: 120,
      workSeconds: 90,
      restSeconds: 30,
      preparationSeconds: null,
      hasSetCompletionEvents: false,
    });
  });

  it("deja de atribuir tiempo cuando el ejercicio se completa", () => {
    const events = [
      createTimeEvent("session_start", null, BASE),
      createTimeEvent("exercise_selected", "press", BASE),
      createTimeEvent("set_complete", "press", BASE + 60_000, {
        setId: "set-1",
        workSeconds: 40,
      }),
      createTimeEvent("exercise_selected", null, BASE + 60_000),
      createTimeEvent("session_end", null, BASE + 180_000),
    ];

    const summary = calculateTimingSummary(events);
    expect(summary.durationSeconds).toBe(180);
    expect(summary.exerciseDurations.get("press")).toBe(60);
    expect(summary.activeExerciseId).toBe("");
  });

  it("elimina la última medición al reabrir una serie", () => {
    const events = [
      createTimeEvent("set_complete", "press", BASE, {
        setId: "set-1",
        workSeconds: 40,
      }),
      createTimeEvent("set_complete", "press", BASE + 60_000, {
        setId: "set-1",
        workSeconds: 45,
      }),
    ];
    const next = removeLatestSetCompletion(events, "press", "set-1");
    expect(next).toHaveLength(1);
    expect(next[0].workSeconds).toBe(40);
  });

  it("limita el trabajo al tiempo disponible en la sesión y en cada ejercicio", () => {
    const events = [
      { type: "session_start", at: timeAt(0) },
      { type: "exercise_selected", exerciseId: "press", at: timeAt(0) },
      { type: "set_complete", exerciseId: "press", workSeconds: 40, at: timeAt(10) },
      { type: "rest_start", at: timeAt(10) },
      { type: "rest_end", at: timeAt(60) },
      { type: "session_end", at: timeAt(60) },
    ];
    const summary = calculateTimingSummary(events);
    const expected = { durationSeconds: 60, workSeconds: 10, restSeconds: 50, preparationSeconds: 0 };
    expect(summary).toMatchObject(expected);
    expect(summary.exerciseDurationsPayload).toEqual([{ exerciseId: "press", ...expected }]);
  });

  it("limita los ejercicios sin intervalos propios al tiempo disponible sin asignar", () => {
    const summary = calculateTimingSummary([
      { type: "session_start", at: timeAt(0) },
      { type: "set_complete", exerciseId: "press", workSeconds: 40, at: timeAt(5) },
      { type: "set_complete", exerciseId: "remo", workSeconds: 40, at: timeAt(10) },
      { type: "rest_start", at: timeAt(10) },
      { type: "session_end", at: timeAt(60) },
    ]);
    expect(summary.workSeconds).toBe(10);
    expect(summary.exerciseDurationsPayload.reduce((sum, exercise) => sum + exercise.workSeconds, 0)).toBe(10);
  });

  it.each([[120, 30], [101, 11], [99, 10]])(
    "mide la serie hasta el segundo %i descontando las pausas",
    (end, workSeconds) => {
      const events = [
        createTimeEvent("set_start", "press", BASE, { setId: "s2" }),
        createTimeEvent("session_pause", null, BASE + 10_000),
        createTimeEvent("session_resume", null, BASE + 100_000),
      ];
      expect(resolveSetWorkEstimate({
        events, exerciseId: "press", setId: "s2", completedAtMs: BASE + end * 1000,
      })).toEqual({ workSeconds, source: "measured" });
    },
  );

});
