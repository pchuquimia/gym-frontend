import { describe, expect, it } from "vitest";
import {
  collapseRepeatedTrainingRows,
  getMissingRoutineSlots,
  restoreRecordedSetSlots,
} from "./trainingExerciseRows";

describe("collapseRepeatedTrainingRows", () => {
  const row = (done, reps = 11) => ({
    exerciseId: "remo-1313",
    plannedOrder: 5,
    sets: [{ entries: [{ weightKg: 60, reps, done }] }],
  });

  it("keeps the completed copy of an otherwise identical saved row", () => {
    const incomplete = row(false);
    const complete = row(true);
    expect(collapseRepeatedTrainingRows([incomplete, complete])).toEqual([
      complete,
    ]);
    expect(collapseRepeatedTrainingRows([complete, incomplete])).toEqual([
      complete,
    ]);
  });

  it("preserves distinct attempts and two completed rows", () => {
    const complete = row(true);
    expect(
      collapseRepeatedTrainingRows([row(false, 12), complete]),
    ).toHaveLength(2);
    expect(collapseRepeatedTrainingRows([complete, row(true)])).toHaveLength(2);
  });
});

it("restaura huecos y conserva incluso las series fuera del plan o sin orden", () => {
  const second = { order: 2, weightKg: 65 };
  const fifth = { order: 5, weightKg: 70 };
  const legacy = { weightKg: 60 };
  expect(restoreRecordedSetSlots([second, fifth, legacy], 3)).toEqual([
    legacy,
    second,
    null,
    null,
    fifth,
  ]);
});

it("respeta los números de serie superiores a 100 dentro del límite del plan", () => {
  const recorded = { order: 101, weightKg: 60 };
  const slots = restoreRecordedSetSlots([recorded], 101);
  expect(slots).toHaveLength(101);
  expect(slots[0]).toBeNull();
  expect(slots[100]).toBe(recorded);
});

describe("getMissingRoutineSlots", () => {
  it("recognizes alternatives and returns missing planned exercises", () => {
    const slots = [
      { exerciseId: "remo-base", alternatives: [{ exerciseId: "remo-1313" }] },
      { exerciseId: "curl-0317" },
      { exerciseId: "optional", isExtra: true },
    ];
    expect(getMissingRoutineSlots(slots, [{ id: "remo-1313" }])).toEqual([
      slots[1],
    ]);
  });
});
