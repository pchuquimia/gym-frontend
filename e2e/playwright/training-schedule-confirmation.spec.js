import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

test.use({ timezoneId: "America/La_Paz" });

async function openRecoveredTraining(
  page,
  testInfo,
  { plannedDay = 1, failOnce = false, failPhoto = false } = {},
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
      { exerciseId: "squat", name: "Sentadilla", sets: 1, reps: "8" },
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
  await page.addInitScript(
    ({ user, snapshot }) => {
      localStorage.clear();
      sessionStorage.clear();
      sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
      localStorage.setItem("active_page", "registrar");
      localStorage.setItem("gym_auth_token", "test-only");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      localStorage.setItem(
        "active_training_snapshot",
        JSON.stringify(snapshot),
      );
    },
    { user, snapshot },
  );
  const attempts = [];
  let failNextSave = failOnce;
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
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
    if (path === "/api/plans") return json([plan]);
    if (path === "/api/preferences")
      return json({ locationMode: "disabled", branch: "sopocachi", goals: {} });
    if (path === "/api/training-drafts/active")
      return json(
        request.method() === "GET" ? { snapshot: null } : { ok: true },
      );
    if (path === "/api/trainings" && request.method() === "POST") {
      const payload = request.postDataJSON();
      attempts.push(payload);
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
    if (path === "/api/trainings/saved-training")
      return json({ ...attempts.at(-1), _id: "saved-training" });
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
  await expect(finish).toBeVisible();
  return { finish, attempts };
}

test("una sesión recuperada conserva las series y la fecha al reintentar el guardado", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openRecoveredTraining(page, testInfo, {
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
    name: "Guardar en otro día",
  });
  await expect(confirmation).toContainText(
    "Lower A está programado para el lunes",
  );
  await expect(confirmation).toContainText("jueves, 29 de octubre");
  await confirmation
    .getByRole("button", { name: "Volver sin guardar" })
    .click();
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
  await confirmation
    .getByRole("button", { name: "Confirmar y guardar entrenamiento" })
    .click();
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
  const { finish, attempts } = await openRecoveredTraining(page, testInfo, {
    plannedDay: 4,
  });

  await finish.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(
    page.getByText("Entrenamiento guardado correctamente."),
  ).toBeVisible();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(attempts).toHaveLength(1);
  expect(attempts[0].scheduleOverride).toBeUndefined();
});

test("puede abrir la sesión guardada si falla la foto opcional", async ({
  page,
}, testInfo) => {
  const { finish, attempts } = await openRecoveredTraining(page, testInfo, {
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
