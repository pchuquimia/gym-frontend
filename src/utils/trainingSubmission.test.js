import { describe, expect, test } from "vitest";
import {
  getBodyweightCompletionIssue,
  getDuplicateTraining,
  getTrainingSaveErrorMessage,
  hasRecordedTrainingData,
  usesBodyweightLoad,
  isTrainingScheduleConfirmationRequired,
  serializeTrainingSets,
} from "./trainingSubmission";

describe("training submission", () => {
  test("reconoce la confirmación de fecha normalizada por el cliente HTTP y la respuesta original", () => {
    expect(
      isTrainingScheduleConfirmationRequired({
        status: 409,
        code: "TRAINING_SCHEDULE_CONFIRMATION_REQUIRED",
      }),
    ).toBe(true);
    expect(
      isTrainingScheduleConfirmationRequired({
        response: {
          status: 409,
          data: { code: "TRAINING_SCHEDULE_CONFIRMATION_REQUIRED" },
        },
      }),
    ).toBe(true);
    expect(
      isTrainingScheduleConfirmationRequired({
        status: 409,
        message: "Confirma que deseas entrenar un dia distinto al planificado",
      }),
    ).toBe(true);
    expect(
      isTrainingScheduleConfirmationRequired({
        status: 409,
        message: "Ya existe un entrenamiento",
      }),
    ).toBe(false);
    expect(
      isTrainingScheduleConfirmationRequired(new Error("Network Error")),
    ).toBe(false);
  });
  test("distingue una plantilla vacia de una serie registrada", () => {
    expect(
      hasRecordedTrainingData([
        { sets: [{ entries: [{ kg: "", reps: "", done: false }] }] },
      ]),
    ).toBe(false);
    expect(
      hasRecordedTrainingData([
        { sets: [{ entries: [{ kg: "0", reps: "12", done: false }] }] },
      ]),
    ).toBe(false);
    expect(
      hasRecordedTrainingData([
        { sets: [{ entries: [{ kg: "0", reps: "12", userEdited: true }] }] },
      ]),
    ).toBe(true);
  });

  test("conserva series parciales, pesos decimales y registros sin entradas", () => {
    const sets = serializeTrainingSets(
      [
        { weightKg: 0, reps: 12, entries: [], done: true, seriesType: "serie" },
        {
          entries: [
            { kg: "17,5", reps: "8", done: true },
            { kg: "10", reps: "", userEdited: true },
            { kg: "20", reps: "10", done: false },
          ],
        },
      ],
      "triserie",
    );
    expect(sets[0]).toMatchObject({ weightKg: 0, reps: 12, done: true });
    expect(sets[1]).toMatchObject({
      done: false,
      entries: [
        { weightKg: 17.5, reps: 8, done: true },
        { weightKg: 10, reps: null, done: false },
        { weightKg: null, reps: null, done: false },
      ],
    });
  });

  test("obtiene el registro exacto únicamente si el servidor permite reemplazarlo", () => {
    const details = {
      existingTrainingId: "old-session",
      updatedAt: "2026-10-29T16:00:00.000Z",
    };
    expect(
      getDuplicateTraining({ code: "DUPLICATE_TRAINING", details }),
    ).toEqual({
      id: details.existingTrainingId,
      updatedAt: details.updatedAt,
    });
    expect(
      getDuplicateTraining({
        code: "DUPLICATE_TRAINING",
        details: { ...details, canReplace: false },
      }),
    ).toBeNull();
  });

  test("reconoce fondos y dominadas como ejercicios de peso corporal", () => {
    expect(usesBodyweightLoad({ name: "Fondos para pecho" })).toBe(true);
    expect(usesBodyweightLoad({ name: "Dominadas pronas" })).toBe(true);
    expect(usesBodyweightLoad({ weightBasis: "additional" })).toBe(true);
    expect(usesBodyweightLoad({ name: "Press de banca" })).toBe(false);
  });

  test("distingue peso vacio de cero confirmado en peso corporal", () => {
    const exercise = { name: "Fondos para pecho", weightBasis: "additional" };
    expect(getBodyweightCompletionIssue(exercise, { kg: "", reps: "10" })).toBe(
      "missing_weight",
    );
    expect(
      getBodyweightCompletionIssue(exercise, { kg: "0", reps: "10" }),
    ).toBe("confirm_bodyweight");
    expect(
      getBodyweightCompletionIssue(exercise, { kg: "15", reps: "10" }),
    ).toBeNull();
  });

  test("exige repeticiones al completar una serie de peso corporal", () => {
    expect(
      getBodyweightCompletionIssue(
        { loadType: "bodyweight" },
        { kg: "0", reps: "" },
      ),
    ).toBe("missing_reps");
  });

  test("muestra el mensaje util enviado por la API", () => {
    expect(
      getTrainingSaveErrorMessage({
        response: { data: { error: "La fecha no es valida" } },
      }),
    ).toBe("La fecha no es valida");
  });

  test("conserva el mensaje normalizado por el cliente HTTP", () => {
    expect(
      getTrainingSaveErrorMessage(
        new Error("Ya existe un entrenamiento para esta rutina"),
      ),
    ).toBe("Ya existe un entrenamiento para esta rutina");
  });

  test("explica que el autoguardado conserva el avance ante una falla de red", () => {
    expect(getTrainingSaveErrorMessage({ code: "ERR_NETWORK" })).toContain(
      "sigue guardado",
    );
  });
});
