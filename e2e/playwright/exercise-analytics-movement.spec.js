import { expect, test } from "@playwright/test";

const user = {
  id: "analytics-athlete",
  name: "Atleta de analítica",
  role: "Admin",
  isActive: true,
  profile: { language: "es" },
};
const machineExercise = {
  _id: "leg-extension",
  name: "Extensión de cuádriceps",
  primaryMuscleGroup: "Cuádriceps",
  loadType: "machine",
  supportsUnilateral: true,
  weightConfig: { basis: "machine" },
};
const records = [
  { date: "2026-11-10", weightKg: 40, reps: 10 },
  { date: "2026-11-20", movementMode: "bilateral", weightKg: 80, reps: 8 },
  { date: "2026-11-26", movementMode: "unilateral", weightKg: 25, reps: 12 },
];

async function openAnalytics(page, { mode, fallback = false, fromSummary = false, assisted = false } = {}) {
  const exercise = assisted ? {
    ...machineExercise, _id: "assisted-pull-up", name: "Dominada asistida",
    primaryMuscleGroup: "Espalda", loadType: "assisted", weightConfig: { basis: "assistance" },
  } : machineExercise;
  const catalog = fromSummary ? [exercise, {
    _id: "press", name: "Press de banca", primaryMuscleGroup: "Pecho", loadType: "external",
  }] : [exercise];
  await page.clock.setFixedTime(new Date("2026-12-02T16:00:00Z"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const selectedRecords = records.filter(
    (record) => !mode || (record.movementMode || "bilateral") === mode,
  );
  const trainings = selectedRecords.map((record, index) => ({
    _id: `training-${index}`,
    date: record.date,
    routineId: fromSummary && index < selectedRecords.length - 1 ? "another-plan-routine" : "legs",
    routineName: "Piernas",
    exercises: [{
      exerciseId: exercise._id,
      exerciseName: exercise.name,
      muscleGroup: "Cuádriceps",
      movementMode: record.movementMode,
      weightBasis: exercise.weightConfig.basis,
      loadType: exercise.loadType,
      sets: assisted ? [
        { order: 1, weightKg: 40, reps: 6, done: true },
        { order: 2, weightKg: 20, reps: 12, done: true },
        { order: 3, weightKg: 10, reps: 18, done: false },
      ] : [{ order: 1, weightKg: record.weightKg, reps: record.reps, done: true }],
    }],
  }));
  const legacySessions = fallback ? [{
    _id: "legacy-unilateral",
    exerciseId: exercise._id,
    date: "2026-11-28",
    movementMode: "unilateral",
    weightBasis: "machine",
    loadType: "machine",
    sets: [{ weightKg: 30, reps: 10, done: true }],
  }] : [];
  await page.addInitScript(({ user, exerciseId, fromSummary }) => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
    localStorage.setItem("gym_auth_token", "test-only");
    localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
    localStorage.setItem("active_page", fromSummary ? "resumen_sesion" : "ejercicio_analitica");
    if (fromSummary) {
      sessionStorage.setItem("exercise_analytics_view", JSON.stringify({ scope: "muscle", selectedMuscle: "Pecho", query: "banca" }));
    }
    localStorage.setItem("last_exercise_id", exerciseId);
  }, { user, exerciseId: fromSummary ? "press" : exercise._id, fromSummary });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body, status = 200) => route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
    if (path === "/api/auth/me") return json({ user });
    if (path === "/api/auth/profile") return json({ profile: user.profile });
    if (path === "/api/auth/csrf") return json({ csrfToken: "test-only" });
    if (path === "/api/exercises") return json({ items: catalog, total: catalog.length });
    if (path === "/api/exercises/catalog/version") return json({ version: "analytics-test-v1" });
    if (path === "/api/exercises/catalog/system") return json({ items: catalog });
    if (path === "/api/exercises/catalog/custom") return json({ items: [] });
    if (path === "/api/trainings/exercise-counts") {
      return json({ exercises: [{
        exerciseId: exercise._id,
        trainingCount: trainings.length,
        legacyCount: legacySessions.length,
      }] });
    }
    if (path === "/api/trainings/exercise-history") {
      return fallback
        ? json({ error: "Sin conexión al historial completo" }, 503)
        : json({ items: trainings, count: trainings.length });
    }
    if (path === "/api/trainings") return json(trainings);
    if (path === "/api/sessions") return json(legacySessions);
    if (path === "/api/preferences") return json({ locationMode: "disabled" });
    if (path.startsWith("/api/dashboard/bootstrap")) {
      return json({ trainings: { summaries: trainings, details: trainings } });
    }
    return json([]);
  });
  await page.goto("/");
  if (fromSummary) {
    const summary = page.locator('[data-page-view="resumen_sesion"]');
    await expect(summary.getByText("Todavía no hay suficientes sesiones equivalentes para una comparación estable.")).toBeVisible();
    await summary.getByRole("button", { name: /Ver analítica/ }).click();
  }
  await expect(page.locator(".exercise-analytics-page")).toBeVisible();
  return page.locator(".exercise-analytics-page");
}

test("Ver analítica abre el ejercicio y modalidad de la sesión pese al filtro previo", async ({ page }) => {
  const analytics = await openAnalytics(page, { fromSummary: true });
  await expect(analytics.getByRole("button", { name: "Por ejercicio", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(analytics.getByRole("button", { name: /Extensión de cuádriceps/ }).first()).toContainText("Unilateral");
  await expect(analytics.getByRole("button", { name: "Unilateral", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(analytics.locator(".analytics-chart-reading")).toContainText("25 kg × 12");
});

test("la serie con más reps indica las repeticiones completadas y su asistencia", async ({ page }) => {
  const analytics = await openAnalytics(page, { assisted: true, mode: "unilateral" });
  await expect(analytics.getByText("Serie con más reps", { exact: true })).toBeVisible();
  await expect(analytics.getByText("12 reps · 20 kg de asistencia", { exact: true })).toBeVisible();
  await expect(analytics.getByText("18 reps · 10 kg de asistencia", { exact: true })).toHaveCount(0);
});

test("separa métricas, gráficos y series según la modalidad elegida", async ({
  page,
}, testInfo) => {
  const analytics = await openAnalytics(page);
  const modes = analytics.getByRole("group", { name: "Modalidad de la analítica" });
  const metrics = analytics.locator(".analytics-summary-grid");
  const reading = analytics.locator(".analytics-chart-reading");
  await expect(modes.getByRole("button", { name: "Bilateral", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(metrics.locator("article").nth(0)).toContainText("101,3 kg");
  await expect(metrics.locator("article").nth(2)).toContainText("101,3 kg");
  await expect(reading).toContainText("80 kg × 8");
  await expect(analytics.getByText("2 en total", { exact: true })).toBeVisible();
  await modes.getByRole("button", { name: "Unilateral", exact: true }).click();
  await expect(metrics.locator("article").nth(0)).toContainText("35 kg");
  await expect(metrics.locator("article").nth(1)).toContainText("Requiere 2 sesiones");
  await expect(metrics.locator("article").nth(2)).toContainText("35 kg");
  await expect(reading).toContainText("25 kg × 12");
  await expect(reading).not.toContainText("80 kg");
  await expect(analytics.getByText("1 en total", { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("analitica-unilateral.png"),
    animations: "disabled",
    fullPage: true,
  });
  await analytics.getByRole("button", { name: "Carga", exact: true }).click();
  await expect(reading).toContainText("12 repeticiones");
  await expect(reading).not.toContainText("8 repeticiones");
  await analytics.getByRole("button", { name: "Series", exact: true }).click();
  const series = analytics.getByRole("heading", { name: "Series por sesión" }).locator("..").locator("..");
  await expect(series).toContainText("25 × 12");
  await expect(series).not.toContainText("80 × 8");
  await modes.getByRole("button", { name: "Bilateral", exact: true }).click();
  await expect(series).toContainText("80 × 8");
  await expect(series).toContainText("40 × 10");
  await expect(series).not.toContainText("25 × 12");
  await expect(metrics.locator("article").nth(0)).toContainText("101,3 kg");
});

for (const mode of ["bilateral", "unilateral"]) {
  test(`muestra directamente la modalidad ${mode} cuando es la única registrada`, async ({ page }) => {
    const analytics = await openAnalytics(page, { mode });
    const metrics = analytics.locator(".analytics-summary-grid");
    await expect(metrics.locator("article").nth(0)).toContainText(
      mode === "unilateral" ? "35 kg" : "101,3 kg",
    );
    await expect(analytics.getByRole("group", { name: "Modalidad de la analítica" })).toHaveCount(0);
    await expect(analytics.getByRole("button", { name: /Extensión de cuádriceps/ }).first()).toContainText(
      mode === "unilateral" ? "· Unilateral" : "· Bilateral",
    );
  });
}

test("separa también los datos locales y las sesiones heredadas cuando falla el historial remoto", async ({
  page,
}) => {
  const analytics = await openAnalytics(page, { fallback: true });
  const modes = analytics.getByRole("group", { name: "Modalidad de la analítica" });
  const metrics = analytics.locator(".analytics-summary-grid");
  await expect(metrics.locator("article").nth(0)).toContainText("101,3 kg");
  await modes.getByRole("button", { name: "Unilateral", exact: true }).click();
  await expect(metrics.locator("article").nth(0)).toContainText("40 kg");
  await expect(metrics.locator("article").nth(2)).toContainText("40 kg");
  await expect(analytics.getByText("2 en total", { exact: true })).toBeVisible();
  await expect(analytics.locator(".analytics-chart-reading")).toContainText("30 kg × 10");
});
