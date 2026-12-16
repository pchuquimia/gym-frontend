import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

test.use({ timezoneId: "America/La_Paz" });

async function openTraining(
  page,
  testInfo,
  {
    plannedDay = 1,
    failOnce = false,
    failPhoto = false,
    restore = true,
    savedInAgenda = false,
    duplicate = false,
    historical = null,
    staleEdit = false,
    sameDay = null,
    draftConflict = false,
    delayedDraft = false,
    completedCopy = false,
    closedDuringSync = false,
    accountRestMode,
    includeRow = false,
    includeCurl = false,
    optionalExercises = false,
    resumeWithCurlActive = false,
    cancelledDraft = false,
    editingSeries = false,
    movementHistory = false,
    historySlots = false,
    pendingHistory = false,
    routineBest = false,
    referenceHistory = null,
    exerciseConfig = null,
    catalogExercises = null,
    movementChange = false,
    archived = false,
  } = {},
) {
  await page.clock.setFixedTime(new Date("2026-10-29T16:00:00Z"));
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  const user = {
    id: "athlete",
    name: "Atleta de prueba",
    email: "athlete@example.invalid",
    role: "Cliente",
    isActive: true,
    onboarding: { status: "complete" },
    trainingMode: "coach_managed",
    assignedTrainerId: "coach",
    coachIntake: {
      coachId: "coach",
      status: "submitted",
      submittedAt: "2026-10-01T12:00:00Z",
    },
    profile: { weight: 75, height: 175 },
    entitlements: [],
    subscription: { plan: "free", effectivePlan: "free", status: "active" },
  };
  const exercise = {
    id: "squat",
    _id: "squat",
    name: "Sentadilla",
    muscle: "Cuádriceps",
    primaryMuscleGroup: "quadriceps",
    weightBasis: "total",
    sets: [
      {
        id: "set-1",
        entries: [
          {
            id: "entry-1",
            kg: "60",
            reps: "8",
            done: true,
            completedAt: "2026-10-29T15:59:00Z",
          },
        ],
      },
    ],
  };
  const routine = {
    _id: "lower-a",
    name: "Lower A",
    ownerId: user.id,
    trainingPlanId: "plan",
    trainingPlanSlotId: "lower-session",
    exercises: [
      {
        exerciseId: "squat",
        name: "Sentadilla",
        sets: sameDay ? 3 : 1,
        reps: "8",
      },
      ...(sameDay ? [{ exerciseId: "row", name: "Remo", sets: 2 }] : []),
      ...(optionalExercises ? [
        { exerciseId: "extra-row", name: "Remo opcional", sets: 2, reps: "10", isExtra: true, image: "/src/assets/optional-exercises-equipment.webp" },
        { exerciseId: "extra-curl", name: "Curl opcional", sets: 2, reps: "12", isExtra: true },
      ] : []),
    ],
  };
  const plan = {
    _id: "plan",
    name: "Mes 1",
    status: "active",
    scheduleMode: "fixed",
    startDate: "2026-10-26",
    endDate: "2026-11-29",
    weeklySchedule: [
      {
        slotId: "lower-session",
        dayIndex: plannedDay,
        type: "training",
        routineId: "lower-a",
        focus: "Lower A",
      },
    ],
  };
  const snapshot = {
    ownerId: user.id,
    startedById: user.id,
    selectedRoutineId: "lower-a",
    selectedPlanContext: {
      planId: "plan",
      slotId: "lower-session",
      scheduleOverride: null,
    },
    trainingRequestId: "training-test-id",
    sessionDate: "2026-10-29",
    hasStarted: true,
    isRunning: false,
    durationSeconds: 1800,
    lastUpdate: Date.parse("2026-10-29T16:00:00Z"),
    timeEvents: [
      { type: "session_start", at: "2026-10-29T15:30:00Z" },
      { type: "session_pause", at: "2026-10-29T15:59:00Z" },
      ...(failOnce
        ? [{ type: "session_end", at: "2026-10-29T15:59:00Z" }]
        : []),
    ],
    exercises: [exercise],
  };
  if (editingSeries) {
    exercise.weightBasis = "per_side";
    exercise.barWeightKg = 20;
    exercise.sets[0].entries[0] = {
      id: "entry-1",
      previousText: "17.5 kg x 8 | 22 oct",
      kg: "",
      reps: "",
      done: false,
    };
    exercise.sets.push({
      id: "set-2",
      entries: [
        {
          id: "entry-2",
          previousText: "20 kg x 7 | 22 oct",
          kg: "20",
          reps: "7",
          done: false,
        },
      ],
    });
  }
  if (includeRow) {
    routine.exercises.push({ exerciseId: "row", name: "Remo sentado", sets: 1 });
    snapshot.exercises.push({
      id: "row", name: "Remo sentado", muscle: "Espalda", weightBasis: "total",
      sets: [{ id: "row-1", entries: [{ id: "row-entry", kg: "40", reps: "8", done: false }] }],
    });
  }
  if (includeCurl) {
    routine.exercises.push({ exerciseId: "curl", name: "Curl de bíceps", sets: 1 });
    snapshot.exercises.push({
      id: "curl", name: "Curl de bíceps", muscle: "Bíceps", weightBasis: "total",
      sets: [{ id: "curl-1", entries: [{ id: "curl-entry", kg: "10", reps: "8", done: false }] }],
    });
  }
  if (resumeWithCurlActive) {
    snapshot.isRunning = true;
    snapshot.activeExerciseId = "curl";
    snapshot.timeEvents = [
      { type: "session_start", at: "2026-10-29T15:30:00Z" },
      { type: "exercise_selected", exerciseId: "curl", at: "2026-10-29T15:59:00Z" },
    ];
  }
  if (routineBest) {
    exercise.name = "Remo sentado con agarre amplio en polea";
    exercise.muscle = "Espalda";
    exercise.primaryMuscleGroup = "back";
    exercise.prSummary = "40kg x 13 | 12 oct";
    exercise.sets[0].prSummary = exercise.prSummary;
    routine.exercises[0].name = exercise.name;
  }
  if (referenceHistory && editingSeries) {
    Object.assign(routine.exercises[0], {
      weightBasis: "per_side", barWeightKg: 20, muscle: "Cuádriceps",
    });
  }
  if (exerciseConfig) {
    Object.assign(exercise, exerciseConfig);
    Object.assign(routine.exercises[0], exerciseConfig);
  }
  if (historySlots || pendingHistory) {
    exercise.sets.push({
      id: "set-3",
      entries: [{
        id: "entry-3",
        kg: "",
        reps: "",
        done: false,
      }],
    });
  }
  if (pendingHistory) {
    exercise.sets.forEach((set) => {
      set.entries.forEach((entry) => {
        entry.previousText = "Sin referencia";
        entry.kg = "";
        entry.reps = "";
      });
    });
  }
  if (movementChange) {
    exercise.supportsUnilateral = true;
    exercise.movementMode = "bilateral";
    exercise.weightBasis = "per_implement";
    exercise.implementCount = 2;
    exercise.bilateralImplementCount = 2;
    routine.exercises[0].supportsUnilateral = true;
    routine.exercises[0].movementMode = "bilateral";
    exercise.sets.forEach((set) => {
      set.entries.forEach((entry) => {
        entry.kg = "";
        entry.reps = "";
        entry.done = false;
      });
    });
  }
  if (archived) {
    exercise.supportsUnilateral = true;
    exercise.movementMode = "unilateral";
    routine.exercises[0].supportsUnilateral = true;
    exercise.sets.push(
      {
        id: "set-2",
        entries: [
          { id: "entry-2", kg: "65", reps: "", done: false, userEdited: true },
        ],
      },
      {
        id: "set-3",
        entries: [{ id: "entry-3", kg: "", reps: "", done: false }],
      },
    );
  }
  if (draftConflict) {
    snapshot.remoteDraftUpdatedAt = "2026-10-29T15:40:00.000Z";
    snapshot.exercises[0].sets[0].entries[0].done = false;
  }
  if (completedCopy) snapshot.replacementTraining = { id: "saved-training" };
  if (delayedDraft) snapshot.remoteDraftUpdatedAt = "2026-10-29T15:40:00.000Z";
  const accountDraft = draftConflict || delayedDraft || typeof accountRestMode === "boolean"
    ? {
        updatedAt: delayedDraft
          ? snapshot.remoteDraftUpdatedAt
          : "2026-10-29T15:50:00.000Z",
        snapshot: structuredClone(snapshot),
      }
    : null;
  if (typeof accountRestMode === "boolean") accountDraft.snapshot.autoFlowEnabled = accountRestMode;
  if (draftConflict)
    accountDraft.snapshot.exercises[0].sets[0].entries[0].kg = "75";
  if (cancelledDraft) {
    accountDraft.snapshot.trainingRequestId = "cancelled-training";
    snapshot.remoteDraftUpdatedAt = null;
  }
  await page.addInitScript(
    ({ user, snapshot, historicalId, cancelledAccountDraft, deviceRestMode }) => {
      if (location.origin === "null" || sessionStorage.getItem("training-fixture-ready")) return;
      localStorage.clear();
      sessionStorage.clear();
      sessionStorage.setItem("training-fixture-ready", "true");
      sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
      localStorage.setItem("active_page", "registrar");
      if (typeof deviceRestMode === "boolean")
        localStorage.setItem("rest_timing_enabled", String(deviceRestMode));
      else if (snapshot?.exercises[0].sets.length > 1)
        localStorage.setItem("rest_timing_enabled", "false");
      localStorage.setItem("gym_auth_token", "test-only");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      if (historicalId) localStorage.setItem("edit_training_id", historicalId);
      if (cancelledAccountDraft) {
        localStorage.setItem("cancelled_active_training_draft", JSON.stringify(cancelledAccountDraft));
      }
      if (snapshot) {
        localStorage.setItem(
          "active_training_snapshot",
          JSON.stringify(snapshot),
        );
      }
    },
    {
      user,
      snapshot: restore ? snapshot : null,
      deviceRestMode: typeof accountRestMode === "boolean" ? !accountRestMode : undefined,
      historicalId: historical?._id,
      cancelledAccountDraft: cancelledDraft
        ? {
            ...accountDraft.snapshot,
            ownerId: user.id,
            remoteDraftUpdatedAt: accountDraft.updatedAt,
          }
        : null,
    },
  );
  const attempts = [];
  const replacements = [];
  const draftDeletions = [];
  const draftSaves = [];
  let releaseDraftLookup;
  const draftLookupGate = new Promise((resolve) => {
    releaseDraftLookup = resolve;
  });
  const existingVersion = "2026-10-29T14:00:00.000Z";
  let failNextSave = failOnce;
  let currentHistorical = historical;
  let rejectEdit = staleEdit;
  const archivedTraining = {
    _id: "archived-session",
    routineName: "Sesión anterior",
    date: "2026-08-12",
    durationSeconds: 1800,
    volumeBreakdown: { recordedSets: 1, completedSets: 1 },
  };
  let archivedReads = 0;
  let releaseArchivedRequest;
  const firstArchivedRequest = new Promise((resolve) => {
    releaseArchivedRequest = resolve;
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const { pathname: path, searchParams } = new URL(request.url());
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (path === "/api/auth/me") return json({ user });
    if (path === "/api/auth/profile")
      return json({ profile: user.profile, security: {}, capabilities: {} });
    if (path === "/api/auth/csrf") return json({ csrfToken: "test-only" });
    if (path === "/api/routines") return json([routine]);
    if (catalogExercises && path === "/api/exercises/catalog/version") return json({ version: "test" });
    if (catalogExercises && path === "/api/exercises/catalog/system") return json({ items: catalogExercises });
    if (movementHistory && path === "/api/trainings/exercise-counts") {
      return json({ exercises: [{ exerciseId: "squat", trainingCount: 3, lastDate: "2026-10-22" }] });
    }
    if (referenceHistory && request.method() === "GET" && path === "/api/trainings" &&
      searchParams.get("limit") === "45") {
      return json([...attempts.map((body) => ({ ...body, _id: "saved-training" })), ...referenceHistory]);
    }
    if (referenceHistory && request.method() === "GET" && path === "/api/trainings" &&
      searchParams.get("limit") === "200") {
      const start = Number(searchParams.get("cursor") || 0);
      const items = referenceHistory.slice(start, start + 200);
      return json({
        items,
        hasMore: start + 200 < referenceHistory.length,
        nextCursor: start + 200 < referenceHistory.length ? String(start + 200) : null,
      });
    }
    if (referenceHistory && path === "/api/trainings/exercise-history") {
      return json({ items: referenceHistory });
    }
    if (routineBest && (
      path === "/api/trainings/exercise-history" ||
      (path === "/api/trainings" && request.method() === "GET")
    )) {
      const recorded = {
        exerciseId: "squat",
        exerciseName: exercise.name,
        muscleGroup: "Espalda",
        movementMode: "bilateral",
        weightBasis: "per_side",
        barWeightKg: 20,
      };
      const items = [
        {
          _id: "old-mark", date: "2026-10-12", routineId: "lower-a",
          exercises: [{ ...recorded, sets: [{ order: 1, weightKg: 40, reps: 13, done: true }] }],
        },
        {
          _id: "new-mark", date: "2026-10-22",
          routineId: routineBest === "other-routine" ? "other" : "lower-a",
          trainingPlanId: "plan",
          exercises: [
            { exerciseId: "pulldown", exerciseName: "Jalón", muscleGroup: "Espalda", order: 1, sets: [] },
            { ...recorded, order: 2, actualOrder: 2, sets: [
              { order: 1, weightKg: 45, reps: 13, done: true },
              { order: 2, weightKg: 55, reps: 8, done: true },
              { order: 3, weightKg: 25, reps: 12, done: true },
            ] },
          ],
        },
        ...(routineBest === "lower-recent" ? [{
          _id: "lighter-day", date: "2026-10-25", routineId: "lower-a",
          exercises: [{ ...recorded, sets: [{ order: 1, weightKg: 35, reps: 15, done: true }] }],
        }] : []),
      ];
      return json(path.endsWith("/exercise-history") ? { items } : items);
    }
    if (pendingHistory && (
      path === "/api/trainings/exercise-history" ||
      (path === "/api/trainings" && request.method() === "GET")
    )) {
      const recordedExercise = {
        exerciseId: "squat",
        exerciseName: "Sentadilla",
        muscleGroup: "Cuádriceps",
        movementMode: "bilateral",
        weightBasis: "per_side",
        barWeightKg: 20,
        plannedSetCount: 3,
      };
      const items = [
        ...(pendingHistory === "only" ? [] : [{
          _id: "completed-series",
          date: "2026-10-12",
          routineId: "lower-a",
          exercises: [{ ...recordedExercise, sets: [
            { order: 1, weightKg: 30, reps: 8, done: true },
            { order: 2, weightKg: 0, reps: 12, done: true },
            { order: 3, weightKg: 15, reps: 5 },
          ] }],
        }]),
        {
          _id: "pending-series",
          date: "2026-10-22",
          routineId: "lower-a",
          exercises: [{ ...recordedExercise, sets: [
            { order: 1, weightKg: 999, reps: 8, done: false },
            { order: 2, weightKg: 999, done: true },
            { order: 3, seriesType: "biserie", entries: [
              { weightKg: 999, reps: 8, done: true },
              { weightKg: 999, reps: 8, done: false },
            ] },
          ] }, ...(movementChange ? [{
            ...recordedExercise,
            movementMode: "unilateral",
            weightBasis: "per_implement",
            implementCount: 1,
            sets: [{ weightKg: 999, reps: 8, done: false }],
          }] : [])],
        },
      ];
      return json(path.endsWith("/exercise-history") ? { items } : items);
    }
    if (historySlots && (
      path === "/api/trainings/exercise-history" ||
      (path === "/api/trainings" && request.method() === "GET")
    )) {
      const items = [{
        _id: "partial-series",
        date: "2026-10-22",
        routineId: "lower-a",
        routineName: "Lower A",
        exercises: [{
          exerciseId: "squat",
          exerciseName: "Sentadilla",
          muscleGroup: "Cuádriceps",
          movementMode: "bilateral",
          weightBasis: "per_side",
          barWeightKg: 20,
          plannedSetCount: 4,
          sets: [
            { order: 3, weightKg: 80, reps: 6, done: true },
            { order: 1, weightKg: 30, reps: 8, done: true },
          ],
        }],
      }];
      return json(path.endsWith("/exercise-history") ? { items } : items);
    }
    if (movementHistory && path === "/api/trainings/exercise-history") {
      return json({
        items: [
          ["bilateral", 80, 8],
          ["unilateral", 25, 12],
          [undefined, 40, 10],
        ].filter(([mode]) => typeof movementHistory !== "string" ||
          (mode || "bilateral") === movementHistory,
        ).map(([movementMode, weightKg, reps], index) => ({
          _id: `history-${index}`,
          date: `2026-10-${20 + index}`,
          routineId: "lower-a",
          routineName: "Lower A",
          exercises: [{
            exerciseId: "squat",
            movementMode,
            sets: [{ weightKg, reps, done: true }],
          }],
        })),
      });
    }
    if (path === "/api/plans") return json([plan]);
    if (path === "/api/preferences")
      return json({ locationMode: "disabled", branch: "sopocachi", goals: {} });
    if (path === "/api/training-drafts/active") {
      if (cancelledDraft && request.method() === "DELETE") {
        draftDeletions.push(request.url());
        accountDraft.updatedAt = null;
        return json({ ok: true });
      }
      if (closedDuringSync && request.method() === "PUT") {
        return json({ code: "TRAINING_ALREADY_COMPLETED", error: "Ya guardado" }, 409);
      }
      if (completedCopy && request.method() === "GET") {
        const query = new URL(request.url()).searchParams;
        await draftLookupGate;
        return json({
          draft: null,
          completedRequestId: query.get("startedAt") === snapshot.timeEvents[0].at
            ? query.get("localRequestId") : null,
        });
      }
      if (delayedDraft && request.method() === "GET") {
        return draftLookupGate.then(() => json({ draft: accountDraft }));
      }
      if (delayedDraft && request.method() === "PUT") {
        const body = request.postDataJSON();
        draftSaves.push(body);
        if (body.expectedUpdatedAt !== accountDraft.updatedAt) {
          return json({ code: "STALE_TRAINING_DRAFT" }, 409);
        }
        accountDraft.updatedAt = "2026-10-29T16:00:00.000Z";
        accountDraft.snapshot = body.snapshot;
        return json({ draft: { updatedAt: accountDraft.updatedAt } });
      }
      if (request.method() === "DELETE") draftDeletions.push(request.url());
      return json(
        request.method() === "GET" ? { draft: accountDraft } : { ok: true },
      );
    }
    if (
      archived && !savedInAgenda &&
      path === "/api/trainings" &&
      request.method() === "GET" &&
      searchParams.get("limit") === "120"
    ) {
      return json([
        archivedTraining,
        ...attempts.map((body) => ({ ...body, _id: "saved-training" })),
      ]);
    }
    if (archived && path === "/api/trainings/archived-session") {
      archivedReads += 1;
      if (archivedReads === 1) {
        return firstArchivedRequest.then(() =>
          json({ error: "Detalle no disponible" }, 503),
        );
      }
      return json({
        ...archivedTraining,
        exercises: [
          {
            exerciseId: "squat",
            exerciseName: "Sentadilla",
            movementMode: "bilateral",
            supportsUnilateral: true,
            sets: [{ weightKg: 55, reps: 8, done: true }],
          },
        ],
      });
    }
    if (
      path === "/api/trainings" &&
      request.method() === "GET" &&
      sameDay &&
      searchParams.get("from") === "2026-10-29" &&
      searchParams.get("limit") === "1"
    ) {
      return json([sameDay]);
    }
    if (savedInAgenda && path === "/api/trainings" && request.method() === "GET" &&
      searchParams.get("limit") === "120") {
      return json(attempts.map((body) => ({ ...body, _id: "saved-training" })));
    }
    if (path === "/api/trainings" && request.method() === "POST") {
      const payload = request.postDataJSON();
      attempts.push(payload);
      if (duplicate)
        return json(
          {
            error: "Ya existe un entrenamiento para esta rutina",
            code: "DUPLICATE_TRAINING",
            details: {
              existingTrainingId: "saved-training",
              updatedAt: existingVersion,
              canReplace: true,
            },
          },
          409,
        );
      if (plannedDay !== 4 && !payload.scheduleOverride?.acknowledged)
        return json(
          {
            error:
              "Confirma que deseas guardar este entrenamiento en un día distinto al planificado.",
            code: "TRAINING_SCHEDULE_CONFIRMATION_REQUIRED",
            details: {
              selectedDayIndex: plannedDay,
              scheduleMode: "fixed",
              actualDate: "2026-10-29",
            },
          },
          409,
        );
      if (failNextSave) {
        failNextSave = false;
        return json({ error: "Servicio temporalmente no disponible." }, 503);
      }
      return json({ ...payload, _id: "saved-training" }, 201);
    }
    if (path === "/api/photos/upload" && failPhoto)
      return json({ error: "No se pudo subir la foto." }, 503);
    if (path === "/api/trainings/saved-training") {
      if (request.method() === "PUT") {
        const edit = request.postDataJSON();
        replacements.push(edit);
        if (rejectEdit) {
          rejectEdit = false;
          currentHistorical = {
            ...currentHistorical,
            updatedAt: "2026-10-29T16:05:00.000Z",
          };
          return json({ code: "TRAINING_EDIT_CHANGED" }, 409);
        }
        currentHistorical = edit;
      }
      return json({
        ...(currentHistorical || attempts.at(-1)),
        _id: "saved-training",
      });
    }
    if (path === "/api/exercises") return json({ items: [exercise], total: 1 });
    if (path === "/api/exercises/squat") return json(exercise);
    if (path === "/api/notifications")
      return json({ notifications: [], unread: 0 });
    if (path.startsWith("/api/dashboard/bootstrap"))
      return json({
        routines: [routine],
        activePlan: plan,
        trainings: { summaries: [], details: [] },
        preference: { locationMode: "disabled" },
        notifications: [],
        checkIns: [],
      });
    return json([]);
  });
  await page.goto("/");
  const finish = page.locator("[data-training-complete-page]");
  if (restore && !historical && !draftConflict && !editingSeries && !archived)
    await expect(finish).toBeVisible();
  return {
    finish,
    attempts,
    replacements,
    existingVersion,
    draftDeletions,
    draftSaves,
    releaseDraftLookup,
    releaseArchivedRequest,
  };
}

test("selecciona ejercicios opcionales en una lista inferior antes de agregarlos", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, optionalExercises: true });
  const trigger = page.getByRole("button", { name: "Ejercicios opcionales", exact: true });
  const dialog = page.getByRole("dialog", { name: "Ejercicios opcionales", exact: true });
  const rowCard = page.locator('[data-exercise-id="extra-row"]:visible');
  const curlCard = page.locator('[data-exercise-id="extra-curl"]:visible');
  await trigger.click();
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2)).toBeLessThan(3);
  expect(Math.abs(bounds.y + bounds.height - viewport.height)).toBeLessThan(3);
  const rows = dialog.getByRole("listitem");
  await expect(rows).toHaveCount(2);
  const firstRow = await rows.nth(0).boundingBox();
  const secondRow = await rows.nth(1).boundingBox();
  expect(secondRow.y).toBeGreaterThanOrEqual(firstRow.y + firstRow.height);
  const photo = rows.first().locator("img");
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  const photoBounds = await photo.boundingBox();
  expect(photoBounds.width).toBeGreaterThanOrEqual(86);
  expect(photoBounds.height).toBeGreaterThanOrEqual(64);
  await expect(dialog.getByRole("button", { name: "Agregar", exact: true })).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "Remo opcional" }).check();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(rowCard).toHaveCount(0);
  await trigger.click();
  await expect(dialog.getByRole("checkbox", { name: "Remo opcional" })).not.toBeChecked();
  await dialog.getByRole("checkbox", { name: "Remo opcional" }).check();
  await dialog.getByRole("checkbox", { name: "Curl opcional" }).check();
  await dialog.getByRole("button", { name: "Agregar (2)", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rowCard).toHaveCount(1);
  await expect(curlCard).toHaveCount(1);
  await trigger.click();
  await expect(dialog.getByRole("checkbox", { name: "Remo opcional" })).toBeDisabled();
});

test("cambia el tema desde el encabezado de opciones del entrenamiento", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true });
  await page.getByRole("button", { name: "Opciones del entrenamiento", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Opciones del entrenamiento", exact: true });
  const header = panel.locator("header");
  const activateLight = header.getByRole("button", { name: "Activar modo claro", exact: true });
  const activateDark = header.getByRole("button", { name: "Activar modo oscuro", exact: true });
  await expect(header.getByRole("button", { name: /^Activar modo/ }).locator("svg")).toHaveCount(1);
  await expect(panel.getByText("Apariencia", { exact: true })).toHaveCount(0);
  if (await activateLight.isVisible()) await activateLight.click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await activateDark.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await activateLight.click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("opciones del entrenamiento muestran ajustes y acciones claros", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, { editingSeries: true });
  const trigger = page.getByRole("button", { name: "Opciones del entrenamiento", exact: true });
  const timerButton = page.getByRole("button", { name: /^(Abrir temporizador de descanso|Descanso)$/ });
  await timerButton.click();
  const timer = page.getByRole("dialog", { name: "Temporizador" });
  await timer.getByRole("button", { name: /^2\s*min$/ }).click();
  await timer.getByRole("button", { name: "Minimizar temporizador" }).click();
  const countdown = page.getByRole("button", { name: /^(Abrir temporizador de descanso|02:00)$/ });
  await expect(countdown).toContainText("02:00");
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Opciones del entrenamiento", exact: true });
  await expect(panel).toBeVisible();
  const rest = panel.getByRole("button", { name: "Automático", exact: true });
  await expect(panel.getByRole("button", { name: "Manual", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: "Reiniciar cronómetro" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Manual", exact: true }).click();
  await panel.getByRole("button", { name: "Listo, cerrar opciones" }).click();
  await expect(countdown).toContainText("02:00");
  await trigger.click();
  await rest.click();
  await expect(panel.getByText("Se inicia al completar cada serie.", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "3 min", exact: true }).click();
  await expect(panel.getByRole("button", { name: "3 min", exact: true })).toHaveAttribute("aria-pressed", "true");
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(panel.getByRole("button", { name: "Descartar entrenamiento", exact: true })).toBeInViewport();
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(rest).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: "3 min", exact: true })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Descartar entrenamiento", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "¿Descartar entrenamiento?" });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.locator("svg")).toHaveCount(0);
  await confirmation.getByRole("button", { name: "Seguir entrenando", exact: true }).click();
  await expect(page.locator('[data-training-session-bar]:visible, [data-training-header]:visible')).toBeVisible();
  await trigger.click();
  await panel.getByRole("button", { name: "Descartar entrenamiento", exact: true }).click();
  await confirmation.getByRole("button", { name: "Descartar entrenamiento", exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
  await expect(page.getByRole("button", { name: "Ver Lun: Lower A" })).toBeVisible();
});

test("agrega varios ejercicios desde el selector del entrenamiento", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, {
    editingSeries: true,
    catalogExercises: [
      { _id: "row", name: "Remo en polea", muscle: "Espalda" },
      { _id: "curl", name: "Curl de bíceps", muscle: "Bíceps" },
    ],
  });
  const trigger = page.locator("[data-add-training-exercise]");
  const picker = page.getByRole("dialog", { name: "Agregar ejercicio" });
  const search = picker.getByRole("searchbox", { name: "Buscar ejercicios" });
  const row = picker.getByRole("button", { name: /^Remo en polea,/ });
  const curl = picker.getByRole("button", { name: /^Curl de bíceps,/ });
  const workoutRow = page.locator('[data-exercise-id="row"]:visible');
  const workoutCurl = page.locator('[data-exercise-id="curl"]:visible');

  await trigger.click();
  await expect(picker.getByRole("button", { name: "Selecciona ejercicios" })).toBeDisabled();
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Volver" }).click();
  await expect(workoutRow).toHaveCount(0);

  await trigger.click();
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await picker.getByRole("button", { name: "Espalda", exact: true }).click();
  await expect(curl).toHaveCount(0);
  await row.click();
  await search.fill("curl");
  await curl.click();
  await picker.getByRole("button", { name: "Añadir 2 ejercicios" }).click();
  await expect(picker).toHaveCount(0);
  await expect(workoutRow).toHaveCount(1);
  await expect(workoutCurl).toHaveCount(1);

  await trigger.click();
  await expect(row).toHaveCount(0);
  await expect(curl).toHaveCount(0);
  await expect(picker.getByRole("button", { name: "Agregar ejercicio personalizado" })).toBeVisible();
});

test("libera el entrenamiento al salir del temporizador superior", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true });
  const trigger = page.getByRole("button", { name: /^(Abrir temporizador de descanso|Descanso|02:00)$/ });
  const timer = page.getByRole("dialog", { name: "Temporizador", exact: true });
  const options = page.getByRole("button", { name: "Opciones del entrenamiento", exact: true });
  const optionsPanel = page.getByRole("dialog", { name: "Opciones del entrenamiento", exact: true });

  await trigger.click();
  await timer.getByRole("button", { name: /^2\s*min$/ }).click();
  await timer.getByRole("button", { name: "Minimizar temporizador" }).click();
  expect(await timer.count()).toBe(0);
  await expect(trigger).toContainText("02:00");
  await expect(trigger).toBeFocused();
  await options.click();
  await optionsPanel.getByRole("button", { name: "Listo, cerrar opciones" }).click();

  await trigger.click();
  await timer.getByRole("button", { name: "Cerrar temporizador" }).click();
  expect(await timer.count()).toBe(0);
  await expect(trigger).not.toContainText("02:00");

  await trigger.click();
  await expect(timer).toBeVisible();
  await page.keyboard.press("Escape");
  expect(await timer.count()).toBe(0);
  await options.click();
  await expect(optionsPanel).toBeVisible();
});

test("recupera un descanso manual con la sesión pausada y conserva el descanso automático", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, { editingSeries: true });
  const options = page.getByRole("button", { name: "Opciones del entrenamiento", exact: true });
  const panel = page.getByRole("dialog", { name: "Opciones del entrenamiento" });
  await options.click();
  await panel.getByRole("button", { name: "Automático" }).click();
  const threeMinutes = panel.getByRole("button", { name: "3 min" });
  await threeMinutes.click();
  await panel.getByRole("button", { name: "Listo, cerrar opciones" }).click();
  const openTimer = page.getByRole("button", { name: /^(Abrir temporizador de descanso|Descanso|\d{2}:\d{2})$/ });
  const timer = page.getByRole("dialog", { name: "Temporizador" });
  await openTimer.click();
  await timer.getByRole("button", { name: /^1\s*min$/ }).click();
  await timer.getByRole("button", { name: "Minimizar temporizador" }).click();

  await page.goto("about:blank");
  await page.clock.setFixedTime(new Date("2026-10-29T16:00:20Z"));
  await page.goto("/");
  await expect(openTimer).toContainText("00:40");
  await openTimer.click();
  await expect(timer.getByRole("button", { name: "Pausar" })).toBeVisible();

  await page.goto("about:blank");
  await page.clock.setFixedTime(new Date("2026-10-29T16:01:20Z"));
  await page.goto("/");
  await expect(openTimer).toContainText("00:00");
  await page.reload();
  await expect(openTimer).toContainText("00:00");
  await openTimer.click();
  const finished = page.getByRole("dialog", { name: "Descanso terminado" });
  await expect(finished.getByRole("button", { name: "Volver a iniciar" })).toBeVisible();
  await finished.getByRole("button", { name: "Cerrar temporizador" }).click();

  await options.click();
  await expect(threeMinutes).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Listo, cerrar opciones" }).click();
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Completar Sentadilla, serie 2" }).click();
  await expect(timer.getByRole("button", { name: "Pausar" })).toBeVisible();
  await timer.getByRole("button", { name: "Minimizar temporizador" }).click();
  await expect(openTimer).toContainText("03:00");
});

test("recupera el modo manual de la cuenta en un dispositivo con descanso automático", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { restore: false, editingSeries: true, accountRestMode: false });
  await page.getByRole("button", { name: "Opciones del entrenamiento", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Opciones del entrenamiento" });
  await expect(panel.getByRole("button", { name: "Manual" })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Listo, cerrar opciones" }).click();
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Completar Sentadilla, serie 2" }).click();
  await expect(page.getByRole("button", { name: "Marcar Sentadilla, serie 2 como pendiente" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Temporizador" })).toHaveCount(0);
});

test("al reanudar guarda el descanso y anuncia la próxima serie o ejercicio", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { attempts, finish } = await openTraining(page, testInfo, {
    plannedDay: 4, editingSeries: true, restore: false, accountRestMode: true, includeRow: true,
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("textbox", { name: "Peso por lado en kilogramos, Sentadilla, serie 1" }).fill("20");
  await page.getByRole("textbox", { name: "Repeticiones, Sentadilla, serie 1" }).fill("8");
  await page.getByRole("button", { name: "Completar Sentadilla, serie 1" }).click();
  const timer = page.getByRole("dialog", { name: "Temporizador" });
  await expect(timer).toBeVisible();
  const finished = page.getByRole("dialog", { name: "Descanso terminado" });
  await page.clock.setFixedTime(new Date("2026-10-29T16:02:00Z"));
  await finished.getByRole("button", { name: "Empezar serie 2" }).click();

  await page.getByRole("button", { name: "Completar Sentadilla, serie 2" }).click();
  await expect(timer).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-10-29T16:04:00Z"));
  await finished.getByRole("button", { name: "Empezar Remo sentado" }).click();
  await page.getByRole("button", { name: "Completar Remo sentado, serie 1" }).click();
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect.poll(() => attempts.length).toBe(1);
  expect(attempts[0].restSeconds).toBe(240);
  const events = attempts[0].timeEvents;
  const completed = events.filter((event) => event.type === "set_complete" && event.exerciseId === "squat");
  expect(completed).toHaveLength(2);
  expect(events.filter(({ type }) => type === "rest_start")).toMatchObject([
    { exerciseId: "squat", setId: completed[0].setId, restType: "between_sets" },
    { exerciseId: "squat", setId: completed[1].setId, restType: "between_exercises" },
  ]);
});

test("Ver resumen en inicio muestra el resumen diario con las series plegadas", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { restore: false });
  const recorded = makeReferenceTraining("recorded-today", "2026-10-29", 60, {
    routineId: "archived-routine",
    routineName: "Rutina archivada",
  });
  await page.route("**/api/dashboard/bootstrap/activity?**", (route) => route.fulfill({
    json: { routines: [], trainings: { summaries: [recorded], details: [recorded] }, preference: { locationMode: "disabled" } },
  }));
  await page.route("**/api/trainings/recorded-today", (route) => route.fulfill({ json: recorded }));
  await page.evaluate(() => localStorage.setItem("active_page", "dashboard"));
  await page.reload();
  await page.getByRole("button", { name: "Ver resumen", exact: true }).click();
  const summary = page.locator('[data-page-view="resumen_sesion"]');
  await expect(summary.getByRole("heading", { name: "Rutina archivada", exact: true })).toBeVisible();
  await expect(summary.locator(".session-summary-exercise").first()).toBeVisible();
  await expect(summary.locator(".session-summary-exercise[open]")).toHaveCount(0);
  await expect(summary.locator(".session-summary-exercise__detail").first()).toBeHidden();
  if (testInfo.project.name.includes("mobile")) {
    const header = summary.getByRole("heading", { name: "Resumen diario" });
    await summary.locator(".session-summary-hero").evaluate((hero) => {
      window.scrollTo(0, hero.offsetHeight / 2);
    });
    await expect.poll(() => header.evaluate((heading) => {
      const topbar = heading.closest("header");
      const { top, height } = topbar.getBoundingClientRect();
      const y = top + height / 2;
      return {
        pinned: Math.abs(top - parseFloat(getComputedStyle(topbar).top)) < 1,
        coversLeft: document.elementFromPoint(1, y) === topbar,
        coversRight: document.elementFromPoint(window.innerWidth - 2, y) === topbar,
      };
    })).toEqual({ pinned: true, coversLeft: true, coversRight: true });
  }
});

test("consulta la rutina desde su plan y la inicia solo tras confirmar en la ficha", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { plannedDay: 4, restore: false });
  await page.getByRole("button", { name: /^(Plan|Rutinas|Mis rutinas|Rutinas y Planificacion)$/ }).first().click();
  await page.getByRole("button", { name: "Ver planificación", exact: true }).click();
  await page.getByRole("button", { name: "Ver ejercicios de Lower A" }).click();
  const details = page.getByRole("dialog", { name: "Lower A", exact: true });
  await expect(details).toBeVisible();
  await expect(details.locator(".routine-preview__cover img")).toHaveJSProperty("complete", true);
  expect(await page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
  await expect(details.getByRole("heading", { name: "Ejercicios", exact: true })).toBeVisible();
  await expect(details.getByText("Sentadilla", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Iniciar entrenamiento" }).click();
  await expect(details).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("active_training_snapshot") || "null"))).toMatchObject({
    selectedRoutineId: "lower-a",
    selectedPlanContext: { planId: "plan", slotId: "lower-session" },
  });
});

test("confirma el cambio de día desde la agenda con dos acciones", async ({
  page,
}, testInfo) => {
  const { attempts } = await openTraining(page, testInfo, { restore: false });
  await page.getByRole("button", { name: "Ver Lun: Lower A" }).click();
  const start = page.getByRole("button", { name: "Entrenar esta rutina" });
  await start.click();
  const confirmation = page.getByRole("dialog", {
    name: "Cambiar día de entrenamiento",
  });
  await expect(confirmation).toHaveAccessibleDescription(
    /^Se registrará el jueves 29 de octubre\s*\.$/,
  );
  await expect(confirmation.getByRole("button")).toHaveCount(2);
  await expect(
    confirmation.getByRole("button", { name: "Volver" }),
  ).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath("schedule-start-confirmation.png"),
    animations: "disabled",
  });

  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(start).toBeFocused();

  await start.click();
  await confirmation
    .getByRole("button", { name: "Entrenar", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("active_training_snapshot")),
      ),
    )
    .toMatchObject({
      hasStarted: true,
      selectedRoutineId: "lower-a",
      selectedPlanContext: {
        scheduleOverride: { acknowledged: true, scheduledDate: "2026-10-26" },
      },
    });
  expect(attempts).toHaveLength(0);
});

test("una sesión recuperada conserva las series y la fecha al reintentar el guardado", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openTraining(page, testInfo, {
    failOnce: true,
  });
  const save = finish.getByRole("button", {
    name: "Guardar entrenamiento",
    exact: true,
  });
  await expect(finish.getByText("Series completas")).toBeVisible();
  await expect(finish.getByText("Pendiente de guardar")).toBeVisible();
  await expect(save).toBeInViewport();
  expect(attempts).toHaveLength(0);
  await save.click();
  const confirmation = page.getByRole("dialog", {
    name: "Cambiar día de entrenamiento",
  });
  await expect(confirmation).toHaveAccessibleDescription(
    /^Se registrará el jueves 29 de octubre\s*\.$/,
  );
  await expect(confirmation.getByRole("button")).toHaveCount(2);
  await confirmation.getByRole("button", { name: "Volver" }).click();
  await expect(save).toBeFocused();
  expect(attempts).toHaveLength(1);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("active_training_snapshot"))
          .exercises[0].sets[0].entries[0].done,
    ),
  ).toBe(true);
  await save.click();
  await expect(confirmation).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await page.screenshot({
      path: testInfo.outputPath(`schedule-confirmation-${theme}.png`),
      animations: "disabled",
    });
  }
  await confirmation.getByRole("button", { name: "Guardar" }).click();
  await expect(finish.getByRole("alert")).toContainText(
    "Servicio temporalmente no disponible.",
  );
  await expect(finish.getByText("Pendiente de guardar")).toBeVisible();
  const retry = finish.getByRole("button", { name: "Reintentar guardado" });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(
    page.getByText("Entrenamiento guardado correctamente.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(4);
  expect(attempts.map((attempt) => attempt._id)).toEqual(
    Array(4).fill("training-test-id"),
  );
  const saved = attempts.at(-1);
  expect(saved.date).toBe("2026-10-29");
  expect(saved.scheduleOverride).toMatchObject({
    acknowledged: true,
    selectedDayIndex: 1,
    actualDate: "2026-10-29",
    scheduleMode: "fixed",
  });
  expect(saved.exercises[0].sets[0].entries[0]).toMatchObject({
    weightKg: 60,
    reps: 8,
    done: true,
  });
  expect(
    saved.timeEvents.filter(({ type }) => type === "session_end"),
  ).toHaveLength(1);
  expect(saved.exercises).toEqual(attempts[2].exercises);
});

test("guarda una sesión en su día y abre el resumen", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openTraining(page, testInfo, {
    plannedDay: 4,
  });

  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(
    page.getByText("Entrenamiento guardado correctamente."),
  ).toBeVisible();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Resumen de la sesión" }),
  ).toContainText("Entrenamiento completado");
  expect(attempts).toHaveLength(1);
  await expect(page.locator(".session-summary-exercise-toggle strong").first()).toHaveText("Sentadilla");
  expect(attempts[0].scheduleOverride).toBeUndefined();
});

test("una sesión finalizada con series pendientes no vuelve a ofrecer continuar en Entrenar", async ({ page }, testInfo) => {
  const { finish, attempts, draftDeletions } = await openTraining(page, testInfo, {
    plannedDay: 4, archived: true, savedInAgenda: true,
  });
  await page.getByRole("button", { name: /^Finalizar( entrenamiento)?$/ }).first().click();
  const pending = page.getByRole("dialog", { name: "Falta un ejercicio" });
  await expect(pending.getByRole("button", { name: "Volver a Sentadilla" })).toBeVisible();
  await expect(pending.getByText("2 series pendientes")).toBeVisible();
  expect(attempts).toHaveLength(0);
  await pending.getByRole("button", { name: "Finalizar de todos modos" }).click();
  await expect(finish.getByText("Sesión parcial", { exact: true })).toBeVisible();
  await expect(finish.getByRole("heading", { name: "Foto del entrenamiento" })).toBeVisible();
  expect(attempts).toHaveLength(0);
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
  expect(draftDeletions).toHaveLength(1);
  await page.evaluate(() => localStorage.setItem("active_page", "registrar"));
  await page.reload();
  await expect(page.getByRole("status", { name: "Sesión finalizada" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuar sesión" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Iniciar entrenamiento" })).toHaveCount(0);
});

test("el resumen muestra el cambio por ejercicio con las series plegadas", async ({ page }, testInfo) => {
  const referenceHistory = [{
    _id: "previous-session", date: "2026-10-22", routineId: "lower-a",
    exercises: [{
      exerciseId: "squat", weightBasis: "total", movementMode: "bilateral",
      sets: [{ weightKg: 50, reps: 8, done: true }],
    }],
  }];
  const { finish } = await openTraining(page, testInfo, { plannedDay: 4, referenceHistory });
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  const exercise = page.locator(".session-summary-exercise");
  const header = exercise.locator("summary");
  await expect(header.getByText("+20%", { exact: true })).toBeVisible();
  await expect(exercise).not.toHaveAttribute("open", "");
  await header.click();
  await expect(exercise).toHaveAttribute("open", "");
  await header.click();
  await expect(exercise).not.toHaveAttribute("open", "");
  await expect(header.getByText("+20%", { exact: true })).toBeVisible();
  await page.locator(".session-summary-exercises-section").screenshot({
    path: testInfo.outputPath("comparacion-por-ejercicio.png"),
  });
});

test("el resumen de una sesión parcial muestra las series guardadas y carga el detalle antiguo por ID", async ({
  page,
}, testInfo) => {
  const { finish, attempts, releaseArchivedRequest } = await openTraining(
    page,
    testInfo,
    { plannedDay: 4, archived: true },
  );
  await page
    .getByRole("button", { name: /^Finalizar( entrenamiento)?$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Finalizar de todos modos" }).click();
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  const summary = page.locator('[data-page-view="resumen_sesion"]');
  const hero = summary.getByRole("region", { name: "Resumen de la sesión" });
  await expect(hero).toContainText("Sesión parcial guardada");
  await expect(hero.getByText("1 de 3", { exact: true })).toBeVisible();
  expect(attempts[0]).toMatchObject({
    plannedSetCount: 3,
    exercises: [{ plannedSetCount: 3 }],
  });
  const series = summary.locator(".session-summary-series");
  const exerciseHeader = summary.locator("summary").filter({
    hasText: "Sentadilla",
  });
  await expect(exerciseHeader).toContainText("Sentadilla");
  await expect(summary.locator(".session-summary-exercise__detail")).toContainText("Unilateral");
  await expect(series.getByRole("listitem")).toHaveCount(3);
  await expect(series.getByRole("listitem").nth(0)).toContainText(
    /Completa.*60 kg.*8 reps/,
  );
  await expect(series.getByRole("listitem").nth(1)).toContainText(
    /Pendiente.*65 kg.*— reps/,
  );
  await expect(series.getByRole("listitem").nth(2)).toContainText("Sin datos");
  await page.screenshot({
    path: testInfo.outputPath("resumen-parcial.png"),
    animations: "disabled",
    fullPage: true,
  });

  if (testInfo.project.name.includes("mobile")) {
    await hero.getByRole("button", { name: "Cambiar sesión" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Sesión anterior/ })
      .click();
  } else {
    await hero
      .getByRole("combobox", { name: "Cambiar sesión" })
      .selectOption("archived-session");
  }
  await expect(summary.getByRole("status")).toContainText(
    "Cargando el detalle",
  );
  await expect(series).toHaveCount(0);
  releaseArchivedRequest();
  await expect(summary.getByRole("alert")).toContainText(
    "No pudimos cargar el detalle",
  );
  await summary.getByRole("button", { name: "Reintentar" }).click();
  await expect(series.getByText("55 kg")).toBeVisible();
  await expect(summary.locator(".session-summary-exercise__detail")).toContainText("Bilateral");
  await expect(hero).toContainText("Sesión guardada");
  await expect(hero.getByText("1 de 1", { exact: true })).toBeVisible();
});

test("requiere datos válidos al marcar una serie y la reabre si se borran las repeticiones", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openTraining(page, testInfo, {
    plannedDay: 4,
    editingSeries: true,
  });
  await page
    .getByRole("button", { name: "Expandir Sentadilla" })
    .first()
    .click();
  const mark = page.getByRole("button", {
    name: "Completar Sentadilla, serie 1",
  });
  const weight = page.getByRole("textbox", {
    name: "Peso por lado en kilogramos, Sentadilla, serie 1",
  });
  const reps = page.getByRole("textbox", {
    name: "Repeticiones, Sentadilla, serie 1",
  });
  await mark.click();
  await expect(
    page.getByText("Ingresa un peso válido.", { exact: true }),
  ).toBeVisible();
  await expect(weight).toHaveAccessibleDescription(
    "Solo discos de un lado · Barra de 20 kg",
  );
  await weight.fill("22,5");
  await expect(weight).toHaveValue("22.5");
  await reps.fill("8");
  await mark.click();
  await expect(
    page.getByRole("button", {
      name: "Marcar Sentadilla, serie 1 como pendiente",
    }),
  ).toBeVisible();
  const exercise = page
    .locator(".training-exercise-card__sets")
    .filter({ has: weight });
  const measureRow = () =>
    exercise
      .locator(".training-set-entry")
      .first()
      .evaluate((row) => {
        const primary = row
          .querySelector(".training-set-entry__field")
          .getBoundingClientRect();
        const previous = row
          .querySelector(".training-set-entry__previous")
          .getBoundingClientRect();
        const check = row.querySelector("button").getBoundingClientRect();
        return {
          weightWidth: primary.width,
          checkWidth: check.width,
          previousBeforeWeight: previous.right <= primary.left,
        };
      });
  expect(await measureRow()).toMatchObject({
    previousBeforeWeight: true,
    checkWidth: 44,
  });
  await exercise.screenshot({
    path: testInfo.outputPath("registro-series.png"),
    animations: "disabled",
  });
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 320, height: 740 });
    expect((await measureRow()).weightWidth).toBeGreaterThanOrEqual(56);
    for (const field of [weight, reps]) {
      const fontSize = await field.evaluate((input) =>
        parseFloat(getComputedStyle(input).fontSize),
      );
      expect(fontSize).toBeGreaterThanOrEqual(16);
    }
    expect(await weight.evaluate(async (input) => {
      await document.fonts.ready;
      const style = getComputedStyle(input);
      const text = document.createElement("canvas").getContext("2d");
      text.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return text.measureText(input.value).width <= input.clientWidth;
    })).toBe(true);
    const finishButton = page.getByRole("button", {
      name: "Finalizar entrenamiento",
    });
    const finishBounds = await finishButton.boundingBox();
    expect(finishBounds.x + finishBounds.width).toBeLessThanOrEqual(320);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await exercise.screenshot({
      path: testInfo.outputPath("registro-series-320-oscuro.png"),
      animations: "disabled",
    });
    await page.evaluate(() =>
      document.documentElement.classList.remove("dark"),
    );
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await reps.fill("");
  await expect(mark).toBeVisible();
  await page
    .getByRole("button", { name: /^Finalizar( entrenamiento)?$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Finalizar de todos modos" }).click();
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts[0].exercises[0].sets[0]).toMatchObject({
    weightKg: 22.5,
    reps: null,
    done: false,
  });
  expect(
    attempts[0].timeEvents.filter(({ type }) => type === "set_complete"),
  ).toHaveLength(0);
});

const makeReferenceTraining = (_id, date, weightKg, overrides = {}) => ({
  _id, date, routineId: "lower-a", routineName: "Lower A", trainingPlanId: "plan",
  exercises: [{
    exerciseId: "squat", exerciseName: "Sentadilla", muscleGroup: "Cuádriceps",
    weightBasis: "per_side", barWeightKg: 20,
    sets: [{ order: 1, weightKg, reps: 13, done: true }],
  }],
  ...overrides,
});

test("las opciones de cada ejercicio solo aparecen al desplegarlo y permiten editar el ajuste del equipo", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, {
    editingSeries: true, exerciseConfig: { supportsUnilateral: true },
  });
  await page.setViewportSize({ width: 320, height: 740 });
  const exercise = page.locator('[data-exercise-id="squat"]:visible');
  const options = exercise.getByRole("button", { name: "Opciones de Sentadilla" });
  await expect(options).toHaveCount(0);
  await exercise.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await options.click();
  const panel = exercise.locator(".training-exercise-card__settings");
  await expect(panel).toBeVisible();
  const note = panel.getByRole("textbox", { name: "Ajuste de Sentadilla" });
  await expect(note).toHaveCSS("font-size", "16px");
  await note.fill("Asiento 3");
  await options.click();
  await expect(panel).toHaveCount(0);
  await options.click();
  await expect(note).toHaveValue("Asiento 3");
  await exercise.getByRole("button", { name: "Contraer Sentadilla" }).first().click();
  await expect(options).toHaveCount(0);
  await exercise.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await expect(panel).toHaveCount(0);
});

test("el historial conserva el nombre y permite leer cada entrada de una biserie", async ({ page }, testInfo) => {
  const name = "Remo sentado con agarre amplio en polea";
  const training = makeReferenceTraining("biserie", "2026-10-25", 137.5);
  Object.assign(training.exercises[0], {
    exerciseName: name,
    seriesType: "biserie",
    sets: Array.from({ length: 4 }, (_, index) => ({
      order: index + 1,
      entries: [
        { weightKg: 137.5, reps: 12, done: true },
        { weightKg: 107.5, reps: 10, done: true },
      ],
    })),
  });
  await openTraining(page, testInfo, {
    editingSeries: true, exerciseConfig: { name }, referenceHistory: [training],
  });
  const mobile = testInfo.project.name.includes("mobile");
  if (mobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: `Expandir ${name}` }).first().click();
  const opener = page.getByRole("button", { name: `Ver historial de ${name}` });
  await opener.click();
  const history = page.getByRole("dialog", { name: "Historial", exact: true });
  const title = history.getByText(name, { exact: true });
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const series = history.getByRole("region", { name: "Series por fecha" });
  const score = series.getByText("E2: 107.5kg x 10", { exact: true });
  await expect(score).toHaveCount(4);
  for (const entry of await score.all()) {
    const fits = await entry.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const cell = el.closest("td").getBoundingClientRect();
      return text.left >= cell.left && text.right <= cell.right;
    });
    expect(fits).toBe(true);
  }
  const date = series.getByRole("columnheader", { name: "Fecha" });
  const initialLeft = (await date.boundingBox()).x;
  const scroll = await series.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    return el.scrollLeft;
  });
  if (mobile) expect(scroll).toBeGreaterThan(0);
  else expect(scroll).toBe(0);
  expect((await date.boundingBox()).x).toBeCloseTo(initialLeft, 0);
  await expect(series.getByRole("columnheader", { name: "Serie 4" })).toBeInViewport({ ratio: 1 });
  await history.getByRole("button", { name: "Volver" }).click();
  if (!mobile) await expect(opener).toBeFocused();
});

test("las ventanas del registro mantienen sus controles accesibles al girar el dispositivo", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, {
    editingSeries: true,
    catalogExercises: [{ _id: "row", name: "Remo en polea", muscle: "Espalda" }],
  });
  await page.setViewportSize({ width: 667, height: 320 });
  const options = page.getByRole("dialog", { name: "Opciones del entrenamiento" });
  await page.getByRole("button", { name: "Opciones del entrenamiento", exact: true }).click();
  await options.getByRole("button", { name: "Automático" }).click();
  const duration = options.getByRole("button", { name: "3 min" });
  await duration.click();
  await expect(duration).toBeInViewport({ ratio: 1 });
  await options.getByRole("button", { name: "Manual" }).click();
  await options.getByRole("button", { name: "Listo, cerrar opciones" }).click();
  await page.getByRole("button", { name: /^(Abrir temporizador de descanso|Descanso)$/ }).click();
  const timer = page.getByRole("dialog", { name: "Temporizador" });
  const closeTimer = timer.getByRole("button", { name: "Cerrar temporizador" });
  await expect(closeTimer).toBeInViewport({ ratio: 1 });
  await expect(timer.getByRole("button", { name: "Iniciar", exact: true })).toBeInViewport({ ratio: 1 });
  await closeTimer.click();
  await page.getByRole("button", { name: "Ver técnica de Sentadilla" }).click();
  const detail = page.getByRole("dialog", { name: /Sentadilla/i });
  await expect(detail).toBeInViewport({ ratio: 1 });
  await detail.getByRole("button", { name: "Volver" }).click();
  await page.locator("[data-add-training-exercise]").click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicio" });
  await expect(picker.getByText("Remo en polea", { exact: true })).toBeVisible();
  const search = picker.getByRole("searchbox", { name: "Buscar ejercicios" });
  await expect(search).toHaveCSS("font-size", "16px");
  await search.fill("sin coincidencias");
  await expect(picker.getByText("No encontramos ejercicios con esta búsqueda.")).toBeVisible();
  await picker.getByRole("button", { name: "Ver todos los ejercicios" }).click();
  await expect(picker.getByText("Remo en polea", { exact: true })).toBeVisible();
  await expect(picker.getByRole("button", { name: "Volver" })).toBeInViewport({ ratio: 1 });
  await picker.getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("textbox", { name: "Peso por lado en kilogramos, Sentadilla, serie 1" }).fill("30");
  await page.getByRole("textbox", { name: "Repeticiones, Sentadilla, serie 1" }).fill("8");
  await page.getByRole("button", { name: "Completar Sentadilla, serie 1" }).click();
  await page.getByRole("button", { name: /^Finalizar( entrenamiento)?$/ }).first().click();
  const warning = page.getByRole("dialog", { name: "Falta un ejercicio" });
  await expect(warning).toBeInViewport({ ratio: 1 });
  await warning.getByRole("button", { name: "Continuar entrenamiento" }).click();
  await expect(warning).toHaveCount(0);
});

test("el historial compara kilos totales y por lado y deja visible la biserie parcial", async ({ page }, testInfo) => {
  const porLado = makeReferenceTraining("barra", "2026-10-10", 30);
  const total = makeReferenceTraining("total", "2026-10-15", 65);
  total.exercises[0].weightBasis = "total";
  const parcial = makeReferenceTraining("parcial", "2026-10-22", 55);
  parcial.exercises[0].seriesType = "biserie";
  parcial.exercises[0].sets = [{ order: 1, entries: [
    { weightKg: 55, reps: 8, done: true }, { weightKg: 45, reps: 8, done: false },
  ] }];
  await openTraining(page, testInfo, { editingSeries: true, referenceHistory: [parcial, total, porLado] });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Ver historial de Sentadilla" }).click();
  const history = page.getByRole("dialog", { name: "Historial", exact: true });
  for (const scope of ["Rutina", "Plan", "Todo"]) {
    await history.getByRole("tab", { name: scope, exact: true }).click();
    await expect(history.getByTitle("Mejor marca", { exact: true })).toHaveCount(1);
    await expect(history.getByTitle("Mejor marca", { exact: true })).toContainText("30kg x 13");
    await expect(history.getByRole("row").filter({ hasText: "30kg x 13" })).toContainText("Por lado + barra de 20 kg");
    await expect(history.getByRole("row").filter({ hasText: "55kg x 8" })).toContainText("Parcial");
    await expect(history.getByText("65kg x 13", { exact: true })).toBeVisible();
  }
});

test("dominadas asistidas muestran menor asistencia como mejor marca en registro e historial", async ({ page }, testInfo) => {
  const exerciseConfig = { name: "Dominadas asistidas", weightBasis: "assistance", loadType: "assisted" };
  const referenceHistory = [40, 20].map((weightKg, index) => {
    const session = makeReferenceTraining(String(index), index ? "2026-10-12" : "2026-10-22", weightKg);
    Object.assign(session.exercises[0], exerciseConfig, { exerciseName: exerciseConfig.name, sets: [{ weightKg, reps: 8, done: true }] });
    return session;
  });
  await openTraining(page, testInfo, { editingSeries: true, referenceHistory, exerciseConfig });
  await page.getByRole("button", { name: "Expandir Dominadas asistidas" }).first().click();
  const first = page.locator(".training-set-row:visible").first();
  await expect(first.locator(".training-set-row__pr-value")).toHaveText("20 kg × 8");
  await expect(first.locator(".training-set-entry__previous")).toContainText("40 kg × 8");
  await page.getByRole("button", { name: "Ver historial de Dominadas asistidas" }).click();
  const history = page.getByRole("dialog", { name: "Historial", exact: true });
  await expect(history.getByTitle("Mejor marca", { exact: true })).toContainText("20kg x 8");
});

test("recupera una mejor marca situada después de los primeros 200 entrenamientos", async ({ page }, testInfo) => {
  const recent = Array.from({ length: 200 }, (_, index) =>
    makeReferenceTraining(`recent-${index}`, "2026-10-22", 30));
  const pages = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/trainings" && url.searchParams.get("limit") === "200")
      pages.push(url.searchParams.get("cursor"));
  });
  await openTraining(page, testInfo, {
    editingSeries: true,
    referenceHistory: [...recent, makeReferenceTraining("old-best", "2025-01-10", 90)],
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  const first = page.locator(".training-set-row:visible").first();
  await expect(first.locator(".training-set-row__pr-value")).toHaveText("90 kg × 13");
  await expect(first.locator(".training-set-entry__previous")).toContainText("30 kg × 13");
  expect(pages).toContain("200");
});

for (const hasPrior of [true, false]) {
  test(`al editar una sesión pasada ${hasPrior ? "usa solo referencias previas" : "muestra Sin referencia si no hay sesiones previas"}`, async ({ page }, testInfo) => {
    const current = makeReferenceTraining("saved-training", "2026-10-15", 45);
    current.updatedAt = "2026-10-15T16:00:00.000Z";
    current.exercises[0].sets[0].entries = [{
      weightKg: 45, reps: 13, done: true,
      previousText: "80kg x 13 | 22 oct",
      previousWeight: 80, previousReps: 13, previousDate: "2026-10-22",
    }];
    const referenceHistory = [
      makeReferenceTraining("future", "2026-10-22", 80),
      current,
      makeReferenceTraining("same-day", "2026-10-15", 70, { routineId: "other" }),
      ...(hasPrior ? [makeReferenceTraining("prior", "2026-10-10", 40)] : []),
    ];
    await openTraining(page, testInfo, { historical: current, referenceHistory });
    await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
    const first = page.locator(".training-set-row:visible").first();
    await expect(first.locator(".training-set-entry__previous"))
      .toContainText(hasPrior ? "40 kg × 13" : "Sin referencia");
    await expect(page.getByRole("textbox", { name: "Peso por lado en kilogramos, Sentadilla, serie 1", exact: true }))
      .toHaveValue("45");
    await expect(first.locator(".training-set-row__pr-value")).toHaveText("80 kg × 13");
    await page.getByRole("button", { name: "+ Agregar serie", exact: true }).click();
    await expect(first.locator(".training-set-entry__previous"))
      .toContainText(hasPrior ? "40 kg × 13" : "Sin referencia");
  });
}

for (const restore of [true, false]) {
test(`Anterior conserva la referencia del plan ${restore ? "al recuperar" : "al iniciar"} y actualizar la sesión`, async ({ page }, testInfo) => {
  await openTraining(page, testInfo, {
    editingSeries: true,
    plannedDay: 4,
    restore,
    referenceHistory: [
      makeReferenceTraining("plan-ref", "2026-10-22", 55, { routineId: "other", routineName: "Otra rutina" }),
      makeReferenceTraining("routine-ref", "2026-10-12", 40),
    ],
  });
  if (!restore) {
    await page.getByRole("button", { name: "Ver Jue: Lower A" }).click();
    await page.getByRole("button", { name: "Iniciar entrenamiento" }).click();
  } else {
    await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  }
  const first = page.locator(".training-set-row:visible").first();
  await expect(first.locator(".training-set-entry__previous")).toContainText("55 kg × 13");
  await expect(first.locator(".training-set-row__pr-value")).toHaveText("40 kg × 13");
  const weight = page.getByRole("textbox", { name: "Peso por lado en kilogramos, Sentadilla, serie 1", exact: true });
  await weight.fill("25");
  await page.getByRole("button", { name: "+ Agregar serie", exact: true }).click();
  await expect(first.locator(".training-set-entry__previous")).toContainText("55 kg × 13");
  await expect(first.locator(".training-set-row__pr-value")).toHaveText("40 kg × 13");
  await expect(weight).toHaveValue("25");
  await expect(page.getByRole("button", { name: "Ver historial de Sentadilla" })).toContainText("Plan · Otra rutina");
});
}

test("mejor marca de S1 incluye 45 por 13 en la rutina aunque cambie el orden", async ({ page }, testInfo) => {
  const historyFields = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/trainings" && url.searchParams.get("limit") === "200") {
      historyFields.push(url.searchParams.get("fields").split(","));
    }
  });
  await openTraining(page, testInfo, { editingSeries: true, routineBest: true });
  await page.getByRole("button", { name: "Expandir Remo sentado con agarre amplio en polea" }).first().click();
  const rows = page.locator(".training-set-row:visible");
  await expect(rows.first().locator(".training-set-entry__previous")).toContainText("45 kg × 13");
  await expect(rows.first().locator(".training-set-row__pr-value")).toHaveText("45 kg × 13");
  await expect(rows.nth(1).locator(".training-set-row__pr-value")).toHaveText("55 kg × 8");
  await page.getByRole("button", { name: "+ Agregar serie", exact: true }).click();
  await expect(rows.nth(2).locator(".training-set-row__pr-value")).toHaveText("25 kg × 12");
  expect(historyFields.some((fields) => [
    "exercises.sets.order", "exercises.sets.done", "exercises.plannedSetCount", "exercises.loadType",
  ].every((field) => fields.includes(field)))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mejor-marca-rutina-45x13.png"), animations: "disabled" });
});

test("mejor marca conserva el máximo aunque Anterior sea una sesión más ligera", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, routineBest: "lower-recent" });
  await page.getByRole("button", { name: "Expandir Remo sentado con agarre amplio en polea" }).first().click();
  const first = page.locator(".training-set-row:visible").first();
  await expect(first.locator(".training-set-entry__previous")).toContainText("35 kg × 15");
  await expect(first.locator(".training-set-row__pr-value")).toHaveText("45 kg × 13");
});

test("mejor marca de la rutina no incorpora el máximo de otra rutina del plan", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, routineBest: "other-routine" });
  await page.getByRole("button", { name: "Expandir Remo sentado con agarre amplio en polea" }).first().click();
  await expect(page.locator(".training-set-row:visible").first().locator(".training-set-row__pr-value"))
    .toHaveText("40 kg × 13");
});

test("Anterior y mejor marca excluyen series pendientes e incompletas", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, pendingHistory: true });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  const rows = page.locator(".training-set-row:visible");
  await expect(rows).toHaveCount(3);
  for (const [index, reference] of ["30 kg × 8", "0 kg × 12", "15 kg × 5"].entries()) {
    await expect(rows.nth(index).locator(".training-set-entry__previous")).toContainText(reference);
  }
  await expect(rows.locator(".training-set-row__pr-value").first()).toContainText("30");
  await expect(rows.filter({ hasText: "999" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("referencias-completadas.png"), animations: "disabled" });
});

test("no presenta referencias ni marcas cuando solo hay series pendientes", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, pendingHistory: "only" });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  const rows = page.locator(".training-set-row:visible");
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) {
    await expect(row.locator(".training-set-entry__previous")).toContainText("Sin referencia");
  }
  await expect(rows.locator(".training-set-row__pr-value")).toHaveCount(0);
  await expect(rows.filter({ hasText: "999" })).toHaveCount(0);
});

test("al cambiar la ejecución no precarga series pendientes de esa modalidad", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, {
    editingSeries: true,
    pendingHistory: true,
    movementChange: true,
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Opciones de Sentadilla" }).click();
  const unilateral = page.getByRole("group", { name: "Ejecución", exact: true })
    .getByRole("button", { name: "Unilateral", exact: true });
  await unilateral.click();
  await expect(unilateral).toHaveAttribute("aria-pressed", "true");
  const weight = page.getByRole("textbox", {
    name: "Peso por implemento en kilogramos, Sentadilla, serie 1",
  });
  await expect(weight).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Repeticiones, Sentadilla, serie 1", exact: true }))
    .toHaveValue("");
  const rows = page.locator(".training-set-row:visible");
  await expect(rows.first().locator(".training-set-entry__previous")).toContainText("Sin referencia");
  await expect(rows.filter({ hasText: "999" })).toHaveCount(0);
});

test("el historial y las referencias mantienen las series en sus columnas originales", async ({
  page,
}, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, historySlots: true });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  const third = page.locator(".training-set-row").filter({
    has: page.getByRole("textbox", {
      name: "Peso por lado en kilogramos, Sentadilla, serie 3",
    }),
  });
  await expect(third.locator(".training-set-entry__previous")).toContainText("80 kg × 6");
  await page.getByRole("button", { name: "Ver historial de Sentadilla" }).click();
  const history = page.getByRole("dialog", { name: "Historial", exact: true });
  const table = history.getByRole("table");
  for (const scope of ["Todo", "Rutina", "Plan"]) {
    await history.getByRole("tab", { name: scope, exact: true }).click();
    await expect(table.getByRole("columnheader")).toHaveCount(5);
    const cells = table.locator("tbody tr").first().getByRole("cell");
    await expect(cells).toHaveCount(5);
    await expect(cells.nth(1)).toContainText("30kg");
    await expect(cells.nth(2)).toHaveText("--");
    await expect(cells.nth(3)).toContainText("80kg");
    await expect(cells.nth(4)).toHaveText("--");
  }
  await page.screenshot({
    path: testInfo.outputPath("historial-series-originales.png"),
    animations: "disabled",
  });
});

test("protege las series antes de cambiar entre ejecución bilateral y unilateral", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, {
    editingSeries: true,
    movementChange: true,
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Opciones de Sentadilla" }).click();
  const execution = page.getByRole("group", { name: "Ejecución", exact: true });
  const unilateral = execution.getByRole("button", { name: "Unilateral", exact: true });
  const bilateral = execution.getByRole("button", { name: "Bilateral", exact: true });
  const weight = page.getByRole("textbox", {
    name: "Peso por implemento en kilogramos, Sentadilla, serie 1",
  });
  const reps = page.getByRole("textbox", {
    name: "Repeticiones, Sentadilla, serie 1",
  });
  const readDraft = () => page.evaluate(() => JSON.parse(
    localStorage.getItem("active_training_snapshot"),
  ));
  const readExercise = async () => (await readDraft()).exercises[0];
  await bilateral.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await weight.fill("0");
  await expect.poll(async () => (await readExercise()).sets[0].entries[0].kg).toBe("0");
  const before = await readExercise();
  await unilateral.click();
  const confirmation = page.getByRole("dialog", { name: "¿Cambiar a unilateral?" });
  await expect(confirmation).toContainText("Se reiniciarán sus series");
  await expect(confirmation.getByRole("button", { name: "Cancelar" })).toBeFocused();
  expect(await readExercise()).toEqual(before);
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  await expect(unilateral).toBeFocused();
  await expect(weight).toHaveValue("0");
  expect(await readExercise()).toEqual(before);
  await unilateral.click();
  await page.keyboard.press("Escape");
  await expect(weight).toHaveValue("0");
  expect(await readExercise()).toEqual(before);

  await weight.fill("20");
  await reps.fill("8");
  await page.getByRole("button", { name: "Completar Sentadilla, serie 1", exact: true }).click();
  await expect.poll(async () => (await readExercise()).sets[0].entries[0].done).toBe(true);
  expect((await readDraft()).timeEvents.some((event) => event.type === "set_complete")).toBe(true);
  await unilateral.click();
  await page.screenshot({
    path: testInfo.outputPath("confirmar-cambio-modalidad.png"),
    animations: "disabled",
  });
  await confirmation.getByRole("button", { name: "Cambiar y reiniciar" }).click();
  await expect(unilateral).toHaveAttribute("aria-pressed", "true");
  await expect(weight).toHaveValue("");
  await expect(reps).toHaveValue("");
  await expect.poll(async () => (await readExercise()).implementCount).toBe(1);
  expect((await readExercise()).sets.every((set) =>
    set.entries.every((entry) => !entry.done && !entry.completedAt),
  )).toBe(true);
  expect((await readDraft()).timeEvents.some((event) => event.type === "set_complete")).toBe(false);

  await weight.fill("10");
  await bilateral.click();
  const reverse = page.getByRole("dialog", { name: "¿Cambiar a bilateral?" });
  await reverse.getByRole("button", { name: "Cancelar" }).click();
  await expect(weight).toHaveValue("10");
  await expect(unilateral).toHaveAttribute("aria-pressed", "true");
  await bilateral.click();
  await reverse.getByRole("button", { name: "Cambiar y reiniciar" }).click();
  await expect(bilateral).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await readExercise()).implementCount).toBe(2);
  await expect(weight).toHaveValue("");
  await unilateral.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(unilateral).toHaveAttribute("aria-pressed", "true");
});

for (const movementMode of ["bilateral", "unilateral"]) {
  test(`oculta el selector cuando el historial solo tiene modalidad ${movementMode}`, async ({
    page,
  }, testInfo) => {
    await openTraining(page, testInfo, {
      editingSeries: true,
      movementHistory: movementMode,
    });
    await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
    await page.getByRole("button", { name: "Ver historial de Sentadilla" }).click();
    const history = page.getByRole("dialog", { name: "Historial", exact: true });
    await expect(history.getByRole("table")).toBeVisible();
    await expect(history.getByRole("group", { name: "Modalidad del historial" })).toHaveCount(0);
    await expect(history.getByRole("button", { name: "Bilateral", exact: true })).toHaveCount(0);
    await expect(history.getByRole("button", { name: "Unilateral", exact: true })).toHaveCount(0);
    await expect(history).toContainText(`serie · ${movementMode}`);
    await expect(history.getByRole("table")).toContainText(movementMode === "unilateral" ? "25" : "80");
    await page.screenshot({
      path: testInfo.outputPath(`historial-solo-${movementMode}.png`),
      animations: "disabled",
    });
  });
}

test("consulta el historial unilateral y bilateral por separado", async ({
  page,
}, testInfo) => {
  await openTraining(page, testInfo, {
    editingSeries: true,
    movementHistory: true,
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Ver historial de Sentadilla" }).click();
  const history = page.getByRole("dialog", { name: "Historial", exact: true });
  const mode = history.getByRole("group", { name: "Modalidad del historial" });
  const bilateral = mode.getByRole("button", { name: "Bilateral", exact: true });
  const unilateral = mode.getByRole("button", { name: "Unilateral", exact: true });
  await expect(bilateral).toHaveAttribute("aria-pressed", "true");
  await expect(history.getByRole("table")).toContainText("80");
  await expect(history.getByRole("table")).toContainText("40");
  await expect(history.getByRole("table")).not.toContainText("25 kg");
  await unilateral.click();
  await expect(unilateral).toHaveAttribute("aria-pressed", "true");
  await expect(history.getByRole("table")).toContainText("25");
  await expect(history.getByRole("table")).not.toContainText("80");
  await expect(history.getByRole("table")).not.toContainText("40");
  await page.screenshot({
    path: testInfo.outputPath("historial-unilateral.png"),
    animations: "disabled",
  });
  for (const name of ["Rutina", "Plan", "Todo"]) {
    await history.getByRole("tab", { name, exact: true }).click();
    await expect(history.getByRole("table")).toContainText("25");
    await expect(history.getByRole("table")).not.toContainText("80");
  }
  await bilateral.click();
  await expect(history.getByRole("table")).toContainText("80");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Expandir Sentadilla" }).or(
    page.getByRole("button", { name: "Contraer Sentadilla" }),
  ).first()).toBeVisible();
  const draft = await page.evaluate(() => JSON.parse(
    localStorage.getItem("active_training_snapshot"),
  ));
  expect(draft.exercises[0].movementMode).toBe("bilateral");
});

test("quita series y ejercicios según los datos ingresados y puede deshacer", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTraining(page, testInfo, { plannedDay: 4, editingSeries: true });
  const controls = page.getByRole("group", { name: "Controles de Sentadilla" });
  const options = page.getByRole("button", { name: "Opciones de Sentadilla" });
  const removeSet = (index) =>
    page.getByRole("button", { name: `Quitar serie ${index} de Sentadilla` });
  const weight = (index) =>
    page.getByRole("textbox", {
      name: `Peso por lado en kilogramos, Sentadilla, serie ${index}`,
    });
  const undo = page.getByRole("button", { name: "Deshacer" });

  await controls.getByRole("button", { name: "Expandir Sentadilla" }).click();
  const removalToggle = page.getByRole("button", { name: "Borrar series", exact: true });
  await expect(removeSet(1)).toHaveCount(0);
  await removalToggle.click();
  await expect(removalToggle).toHaveAttribute("aria-pressed", "true");
  await expect(removeSet(1)).toBeVisible();
  await removalToggle.click();
  await expect(removeSet(1)).toHaveCount(0);
  await expect(removalToggle).toHaveAttribute("aria-pressed", "false");
  await removalToggle.click();
  const removeBounds = await removeSet(1).boundingBox();
  const row = page.locator(".training-set-entry").filter({ has: removeSet(1) });
  const checkBounds = await row.getByRole("button", { name: "Completar Sentadilla, serie 1" }).boundingBox();
  expect(removeBounds.x).toBeGreaterThanOrEqual(checkBounds.x + checkBounds.width);
  await page.screenshot({
    path: testInfo.outputPath("borrado-directo-series.png"),
    animations: "disabled",
  });
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 320, height: 740 });
    const bounds = await removeSet(1).boundingBox();
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await expect.poll(async () => (await row.locator(".training-set-entry__field").first().boundingBox()).width).toBeGreaterThanOrEqual(56);
    await page.locator(".training-exercise-card__sets")
      .filter({ has: removeSet(1) })
      .screenshot({
        path: testInfo.outputPath("borrado-series-320.png"),
        animations: "disabled",
      });
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await expect(weight(2)).toHaveValue("20");
  await removeSet(2).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(weight(2)).toHaveCount(0);
  await weight(1).fill("0");
  await expect(page.locator("[data-sonner-toast]")).toContainText("Serie quitada");
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(weight(1)).toHaveValue("0");
  await expect(weight(2)).toHaveValue("20");

  await removeSet(1).click();
  const setDialog = page.getByRole("dialog", { name: "¿Eliminar serie 1?" });
  await expect(setDialog).toContainText("0 kg por lado");
  await expect(setDialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath("confirmacion-serie.png"),
    animations: "disabled",
  });
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await expect(setDialog).toBeVisible();
    const bounds = await setDialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await page.screenshot({
      path: testInfo.outputPath("confirmacion-serie-320-oscuro.png"),
      animations: "disabled",
    });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await page.keyboard.press("Escape");
  await expect(removeSet(1)).toBeFocused();
  await expect(weight(1)).toHaveValue("0");
  await removeSet(1).click();
  await setDialog.getByRole("button", { name: "Eliminar" }).click();
  await expect(weight(1)).toHaveValue("20");
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(weight(1)).toHaveValue("0");
  await expect(weight(2)).toHaveValue("20");

  await options.click();
  await page.getByRole("button", { name: "Quitar de la sesión" }).click();
  const exerciseDialog = page.getByRole("dialog", {
    name: "¿Quitar Sentadilla de esta sesión?",
  });
  await expect(exerciseDialog).toContainText("Se eliminará 1 serie con datos.");
  await page.screenshot({
    path: testInfo.outputPath("confirmacion-ejercicio.png"),
    animations: "disabled",
  });
  await exerciseDialog.getByRole("button", { name: "Quitar ejercicio" }).click();
  await expect(options).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reponer Sentadilla" })).toHaveCount(0);
  await expect(page.locator("[data-sonner-toast]")).toContainText("Ejercicio quitado de la sesión");
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(weight(1)).toHaveValue("0");
  await expect(weight(2)).toHaveValue("20");

  await removeSet(1).click();
  await setDialog.getByRole("button", { name: "Eliminar" }).click();
  await removeSet(1).click();
  await expect(weight(1)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ Agregar serie", exact: true })).toBeVisible();
  await options.click();
  await page.getByRole("button", { name: "Quitar de la sesión" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(options).toHaveCount(0);
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ Agregar serie", exact: true })).toBeVisible();
});

test("editar una sesión mixta conserva las entradas y las series individuales", async ({ page }, testInfo) => {
  const sets = [
    { order: 1, seriesType: "serie", entries: [{ weightKg: 60, reps: 8, done: true }] },
    { order: 2, seriesType: "biserie", entries: [
      { weightKg: 50, reps: 8, done: true }, { weightKg: 35, reps: 12, done: true },
    ] },
  ];
  const saved = makeReferenceTraining("saved-training", "2026-10-15", 60);
  Object.assign(saved.exercises[0], { seriesType: "serie", plannedSetCount: 2, sets });
  const { replacements } = await openTraining(page, testInfo, { historical: saved });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  const second = page.getByRole("textbox", { name: "Repeticiones, Sentadilla, serie 2, entrada 2" });
  await expect(second).toHaveValue("12");
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).first().click();
  await expect.poll(() => replacements.length).toBe(1);
  expect(replacements[0].exercises[0].sets).toMatchObject(sets);
});

test("al volver a Bi o Tri recupera las entradas mientras se edita", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Opciones de Sentadilla" }).first().click();
  const format = page.getByRole("group", { name: "Formato" });
  const select = (name) => format.getByRole("button", { name, exact: true }).click();
  const reps = (n) => page.getByRole("textbox", { name: `Repeticiones, Sentadilla, serie 1, entrada ${n}`, exact: true });
  await select("Triserie");
  await reps(2).fill("12");
  await reps(3).fill("9");
  await select("Normal");
  await expect(reps(2)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem("active_training_snapshot"));
    return snapshot?.exercises[0]?.sets[0]?.hiddenEntries?.map((entry) => entry.reps);
  })).toEqual(["12", "9"]);
  await page.reload();
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Opciones de Sentadilla" }).first().click();
  await select("Biserie");
  await expect(reps(2)).toHaveValue("12");
  await reps(2).fill("13");
  await expect(reps(3)).toHaveCount(0);
  await select("Triserie");
  await expect(reps(2)).toHaveValue("13");
  await expect(reps(3)).toHaveValue("9");
});

test("avisa antes de guardar sin entradas ocultas y exige repeticiones enteras", async ({ page }, testInfo) => {
  const { attempts, finish } = await openTraining(page, testInfo, {
    plannedDay: 4, editingSeries: true,
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Opciones de Sentadilla" }).first().click();
  const format = page.getByRole("group", { name: "Formato" });
  await format.getByRole("button", { name: "Triserie", exact: true }).click();
  await page.getByRole("textbox", { name: /kilogramos, Sentadilla, serie 1, entrada 1$/ }).fill("22.5");
  const reps = (name) => page.getByRole("textbox", { name, exact: true });
  await reps("Repeticiones, Sentadilla, serie 1, entrada 1").fill("8,5");
  await reps("Repeticiones, Sentadilla, serie 1, entrada 2").fill("12");
  await format.getByRole("button", { name: "Normal", exact: true }).click();
  const complete = page.getByRole("button", { name: "Completar Sentadilla, serie 1" });
  await complete.click();
  await expect(page.getByText(/Ingresa un número entero de repeticiones/).first()).toBeVisible();
  await expect(complete).toBeVisible();
  await reps("Repeticiones, Sentadilla, serie 1").fill("8");
  await complete.click();
  const save = async () => {
    await page.getByRole("button", { name: /^Finalizar( entrenamiento)?$/ }).first().click();
    await page.getByRole("button", { name: "Finalizar de todos modos" }).click();
    await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  };
  await save();
  const warning = page.getByRole("dialog", { name: "Entradas fuera del formato" });
  await expect(warning).toBeVisible();
  expect(attempts).toHaveLength(0);
  await warning.getByRole("button", { name: "Revisar" }).click();
  await expect(reps("Repeticiones, Sentadilla, serie 1")).toHaveValue("8");
  await save();
  await warning.getByRole("button", { name: "Guardar sin ellas" }).click();
  await expect.poll(() => attempts.length).toBe(1);
  expect(attempts[0].exercises[0].sets[0].entries).toMatchObject([
    { weightKg: 22.5, reps: 8, done: true },
  ]);
});

test("volver a cero en una serie completada requiere confirmación", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, {
    editingSeries: true,
    exerciseConfig: { name: "Dominadas", weightBasis: "additional", loadType: "bodyweight" },
  });
  await page.getByRole("button", { name: "Expandir Dominadas" }).first().click();
  const weight = page.getByRole("textbox", { name: /kilogramos, Dominadas, serie 1$/i });
  await weight.fill("5");
  await page.getByRole("textbox", { name: "Repeticiones, Dominadas, serie 1" }).fill("10");
  const complete = page.getByRole("button", { name: "Completar Dominadas, serie 1" });
  await complete.click();
  const pending = page.getByRole("button", { name: "Marcar Dominadas, serie 1 como pendiente" });
  await expect(pending).toBeVisible();
  await weight.fill("0");
  await complete.click();
  const confirmation = page.getByRole("dialog", { name: "¿Entrenaste con tu peso corporal?" });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Sí, peso corporal" }).click();
  await expect(pending).toBeVisible();
});

test("el resumen cuenta la serie agregada a una sesión parcial", async ({ page }, testInfo) => {
  let saved = makeReferenceTraining("saved-training", "2026-10-15", 60);
  saved.plannedSetCount = 3;
  saved.exercises[0].plannedSetCount = 3;
  await openTraining(page, testInfo, { historical: saved });
  await page.route("**/api/trainings/saved-training", (route) => {
    if (route.request().method() === "PUT") saved = { ...saved, ...route.request().postDataJSON() };
    return route.fulfill({ json: saved });
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "+ Agregar serie", exact: true }).click();
  await page.getByRole("textbox", { name: /kilogramos, Sentadilla, serie 4$/ }).fill("65");
  await page.getByRole("textbox", { name: "Repeticiones, Sentadilla, serie 4" }).fill("8");
  await page.getByRole("button", { name: "Completar Sentadilla, serie 4" }).click();
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).first().click();
  const summary = page.locator('[data-page-view="resumen_sesion"]');
  await expect(summary.getByText("2 de 4", { exact: true })).toBeVisible();
  await expect(summary.locator(".session-summary-series").getByRole("listitem")).toHaveCount(4);
  expect(saved.plannedSetCount).toBe(4);
  expect(saved.exercises[0].plannedSetCount).toBe(4);
});

test("cardio sin peso muestra la marca por repeticiones en el registro y el historial", async ({ page }, testInfo) => {
  const exerciseConfig = { name: "Bicicleta", loadType: "cardio", weightBasis: "total" };
  const referenceHistory = [15, 20].map((reps, idx) => {
    const record = makeReferenceTraining(String(idx), `2026-10-${12 + idx}`, null);
    Object.assign(record.exercises[0], exerciseConfig, { exerciseName: "Bicicleta", sets: [{ reps, done: true }] });
    return record;
  });
  await openTraining(page, testInfo, { editingSeries: true, referenceHistory, exerciseConfig });
  await page.getByRole("button", { name: "Expandir Bicicleta" }).first().click();
  const row = page.locator(".training-set-row:visible").first();
  await expect(row.locator(".training-set-row__pr-value")).toHaveText("20 repeticiones");
  await expect(row.locator(".training-set-entry__previous")).toContainText("20 repeticiones");
  await page.getByRole("button", { name: "Ver historial de Bicicleta" }).click();
  const dialog = page.getByRole("dialog", { name: "Historial", exact: true });
  for (const scope of ["Rutina", "Plan", "Todo"]) {
    await dialog.getByRole("tab", { name: scope, exact: true }).click();
    await expect(dialog.getByTitle("Mejor marca", { exact: true })).toContainText("20 repeticiones");
    await expect(dialog.getByRole("table")).not.toContainText("--kg");
  }
});

test("al quitar una serie del historial actualiza el total al guardar", async ({
  page,
}, testInfo) => {
  const { replacements } = await openTraining(page, testInfo, {
    historical: {
      _id: "saved-training",
      date: "2026-10-28",
      routineId: "lower-a",
      routineName: "Lower A",
      durationSeconds: 1200,
      updatedAt: "2026-10-28T15:25:00.000Z",
      plannedSetCount: 3,
      exercises: [
        {
          exerciseId: "squat",
          exerciseName: "Sentadilla",
          plannedSetCount: 3,
          sets: [
            { weightKg: 60, reps: 8, done: true, order: 1 },
            { weightKg: 65, reps: 6, done: true, order: 3 },
          ],
        },
      ],
    },
  });
  await page.getByRole("button", { name: "Expandir Sentadilla" }).first().click();
  await page.getByRole("button", { name: "Borrar series", exact: true }).click();
  await page.getByRole("button", { name: "Quitar serie 2 de Sentadilla" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Opciones del entrenamiento", exact: true }).click();
  await page.getByRole("button", { name: "Descartar cambios", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "¿Descartar cambios?" });
  await confirmation.getByRole("button", { name: "Seguir editando" }).click();
  await expect(confirmation).toHaveCount(0);
  expect(replacements).toHaveLength(0);
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).first().click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(replacements[0]).toMatchObject({
    plannedSetCount: 2,
    exercises: [
      {
        plannedSetCount: 2,
        sets: [
          { weightKg: 60, reps: 8, order: 1 },
          { weightKg: 65, reps: 6, order: 2 },
        ],
      },
    ],
  });
});

test("un conflicto de registro conserva la sesión y solo reemplaza al confirmar", async ({
  page,
}, testInfo) => {
  const { finish, attempts, replacements, existingVersion } =
    await openTraining(page, testInfo, {
      plannedDay: 4,
      duplicate: true,
    });
  const save = finish.getByRole("button", { name: "Guardar entrenamiento" });
  const confirmation = page.getByRole("dialog", {
    name: "¿Reemplazar sesión?",
  });
  await save.click();
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Volver" }).click();
  await expect(confirmation).toBeHidden();
  await expect(finish.getByText("Pendiente de guardar")).toBeVisible();
  expect(replacements).toHaveLength(0);
  await save.click();
  await confirmation.getByRole("button", { name: "Reemplazar" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(replacements).toHaveLength(1);
  expect(replacements[0].replacement).toEqual({
    requestId: "training-test-id",
    expectedUpdatedAt: existingVersion,
  });
  expect(replacements[0].exercises).toEqual(attempts[0].exercises);
});

test("editar el historial conserva series parciales y no elimina otro borrador", async ({
  page,
}, testInfo) => {
  const { replacements, draftDeletions } = await openTraining(page, testInfo, {
    historical: {
      _id: "saved-training",
      date: "2026-10-28",
      routineId: "lower-a",
      routineName: "Lower A",
      durationSeconds: 1200,
      updatedAt: "2026-10-28T15:25:00.000Z",
      timeEvents: [
        { type: "session_start", at: "2026-10-28T15:00:00.000Z" },
        { type: "session_end", at: "2026-10-28T15:20:00.000Z" },
      ],
      exercises: [
        {
          exerciseId: "squat",
          exerciseName: "Sentadilla",
          sets: [
            { weightKg: 60, reps: 8, done: true, entries: [] },
            { entries: [{ weightKg: 65, reps: null, done: false }] },
          ],
        },
      ],
    },
    staleEdit: true,
  });
  const save = page
    .getByRole("button", { name: "Guardar cambios", exact: true })
    .first();
  await save.click();
  await expect(page.getByRole("alert")).toContainText(
    "Tus cambios siguen en pantalla",
  );
  await page.getByRole("button", { name: "Cargar versión guardada" }).click();
  const reload = page.getByRole("dialog", {
    name: "¿Cargar versión guardada?",
  });
  await reload.getByRole("button", { name: "Volver" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Tus cambios siguen en pantalla",
  );
  await page.getByRole("button", { name: "Cargar versión guardada" }).click();
  await reload
    .getByRole("button", { name: "Cargar versión", exact: true })
    .click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await save.click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(replacements).toHaveLength(2);
  expect(replacements[1]).toMatchObject({
    date: "2026-10-28",
    durationSeconds: 1200,
    edit: { expectedUpdatedAt: "2026-10-29T16:05:00.000Z" },
  });
  expect(replacements[1].exercises[0].sets).toMatchObject([
    { weightKg: 60, reps: 8, done: true },
    { weightKg: 65, reps: null, done: false },
  ]);
  expect(draftDeletions).toHaveLength(0);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("active_training_snapshot"))
          ?.trainingRequestId,
    ),
  ).toBe("training-test-id");
});

test("una rutina guardada solo permite ver el resumen o volver", async ({
  page,
}, testInfo) => {
  await openTraining(page, testInfo, {
    restore: false,
    plannedDay: 4,
    sameDay: {
      _id: "same-day-training",
      date: "2026-10-29",
      routineId: "lower-a",
      durationSeconds: 1200,
      exercises: [
        {
          exerciseId: "squat",
          exerciseName: "Sentadilla",
          sets: [{ order: 2, weightKg: 60, reps: 8, done: true, entries: [] }],
        },
      ],
    },
  });
  await page.getByRole("button", { name: "Ver Jue: Lower A" }).click();
  await page.getByRole("button", { name: "Iniciar entrenamiento" }).click();
  const choice = page.getByRole("dialog", { name: "Rutina ya registrada hoy" });
  await expect(choice.getByRole("button", { name: /Continuar|Reiniciar/ })).toHaveCount(0);
  await choice.getByRole("button", { name: "Ver resumen" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-page-view="registrar"]')).toBeVisible();
  await expect(page.locator("[data-training-complete-page]")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
});

for (const cancelledDraft of [false, true]) {
  test(cancelledDraft
    ? "descarta un borrador cancelado antes de sincronizar el nuevo entrenamiento"
    : "espera la versión de la cuenta antes de sincronizar un entrenamiento iniciado con red lenta", async ({
    page,
  }, testInfo) => {
    const { draftSaves, draftDeletions, releaseDraftLookup } = await openTraining(page, testInfo, {
      editingSeries: true,
      delayedDraft: true,
      cancelledDraft,
    });
    await expect(page.getByRole("button", { name: "Expandir Sentadilla" }).first()).toBeVisible();
    // The initial lookup exceeds both the local fallback and autosave debounce.
    await page.waitForTimeout(2200);
    expect(draftSaves).toHaveLength(0);
    expect(await page.evaluate(() =>
      JSON.parse(localStorage.getItem("active_training_snapshot"))?.remoteDraftUpdatedAt,
    )).toBe(cancelledDraft ? null : "2026-10-29T15:40:00.000Z");
    releaseDraftLookup();
    await expect.poll(() => draftSaves.length).toBeGreaterThan(0);
    expect(draftSaves[0].expectedUpdatedAt).toBe(cancelledDraft ? null : "2026-10-29T15:40:00.000Z");
    if (cancelledDraft) expect(draftDeletions).toHaveLength(1);
    await expect(page.getByRole("button", { name: "Recuperar copia de la cuenta" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem("active_training_snapshot"))?.remoteDraftUpdatedAt,
    )).toBe("2026-10-29T16:00:00.000Z");
  });

}

test("la recuperación de un borrador de la cuenta conserva la copia local hasta confirmar", async ({
  page,
}, testInfo) => {
  await openTraining(page, testInfo, { draftConflict: true });
  const localWeight = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("active_training_snapshot"))
          ?.exercises[0].sets[0].entries[0].kg,
    );
  const recover = page.getByRole("button", {
    name: "Recuperar copia de la cuenta",
  });
  const confirmation = page.getByRole("dialog", {
    name: "¿Recuperar copia de la cuenta?",
  });
  await recover.click();
  await confirmation.getByRole("button", { name: "Volver" }).click();
  expect(await localWeight()).toBe("60");
  await recover.click();
  await confirmation
    .getByRole("button", { name: "Recuperar copia", exact: true })
    .click();
  await expect.poll(localWeight).toBe("75");
  await expect(recover).toHaveCount(0);
});

test("guardar una copia local divergente conserva sus datos y reutiliza el identificador al reintentar", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openTraining(page, testInfo, {
    draftConflict: true,
    plannedDay: 4,
    failOnce: true,
  });
  await expect(
    page.getByRole("button", { name: "Recuperar copia de la cuenta" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Finalizar( entrenamiento)?$/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Finalizar de todos modos" }).click();
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await finish.getByRole("button", { name: "Reintentar guardado" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[0]._id).not.toBe("training-test-id");
  expect(attempts[1]._id).toBe(attempts[0]._id);
  expect(attempts[1].exercises[0].sets[0].entries[0]).toMatchObject({
    weightKg: 60,
  });
});

test("puede abrir la sesión guardada si falla la foto opcional", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openTraining(page, testInfo, {
    plannedDay: 4,
    failPhoto: true,
  });
  await finish
    .getByLabel("Elegir foto desde la galería")
    .setInputFiles(
      fileURLToPath(
        new URL("../../public/images/workout-hero-model.webp", import.meta.url),
      ),
    );
  await expect(
    finish.getByRole("img", { name: "Vista previa de la foto final" }),
  ).toBeVisible();
  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();

  await expect(
    finish.getByRole("heading", { name: "Entrenamiento guardado" }),
  ).toBeVisible();
  await expect(finish.getByRole("alert")).toContainText(
    "La foto no pudo subirse",
  );
  await expect(
    finish.getByRole("button", { name: "Reintentar foto" }),
  ).toBeEnabled();
  await finish.getByRole("button", { name: "Reintentar foto" }).click();
  await expect(finish.getByRole("alert")).toContainText(
    "La foto todavía no pudo subirse",
  );
  expect(attempts).toHaveLength(1);
  expect(
    await page.evaluate(() => localStorage.getItem("active_training_snapshot")),
  ).toBeNull();
  await finish.getByRole("button", { name: "Continuar sin foto" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(1);
});

for (const resumeWithCurlActive of [false, true]) {
  test(`las miniaturas muestran el orden real al empezar por el tercer ejercicio (${resumeWithCurlActive ? "reanudado" : "nuevo"})`, async ({ page }, testInfo) => {
    await openTraining(page, testInfo, { includeRow: true, includeCurl: true, editingSeries: true, resumeWithCurlActive });
    const cards = page.locator(".training-exercise-card:visible");
    await expect(cards.nth(2)).toHaveAttribute("data-exercise-id", "curl");
    await expect(cards.nth(2).getByTitle("Posición 3")).toBeVisible();
    await page.getByRole("button", { name: "Expandir Curl de bíceps", exact: true }).first().click();
    await expect(cards.first()).toHaveAttribute("data-exercise-id", "curl");
    await expect(cards.first().getByTitle("Posición 1")).toBeVisible();
    await expect(cards.nth(1)).toHaveAttribute("data-exercise-id", "squat");
    await expect(cards.nth(2)).toHaveAttribute("data-exercise-id", "row");
    await page.getByRole("button", { name: "Expandir Remo sentado", exact: true }).first().click();
    await expect(cards.nth(1)).toHaveAttribute("data-exercise-id", "row");
    await expect(cards.nth(1).getByTitle("Posición 2")).toBeVisible();
    await page.reload();
    await expect(cards.first()).toHaveAttribute("data-exercise-id", "curl");
    await expect(cards.nth(1)).toHaveAttribute("data-exercise-id", "row");
  });
}

test("descarta una copia local ya finalizada al responder la cuenta", async ({ page }, testInfo) => {
  const { releaseDraftLookup, attempts } = await openTraining(page, testInfo, {
    editingSeries: true, completedCopy: true,
  });
  const exercise = page.getByRole("button", { name: "Expandir Sentadilla" }).first();
  await expect(exercise).toBeVisible();
  releaseDraftLookup();
  await expect(exercise).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
  expect(attempts).toHaveLength(0);
});

test("un autoguardado tardio no reactiva la copia parcial de otra pestaña", async ({ page }, testInfo) => {
  await openTraining(page, testInfo, { editingSeries: true, closedDuringSync: true });
  const exercise = page.getByRole("button", { name: "Expandir Sentadilla" }).first();
  await expect(exercise).toBeVisible();
  await expect(exercise).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
});
