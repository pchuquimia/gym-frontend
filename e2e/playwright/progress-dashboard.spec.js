import { expect, test } from "@playwright/test";

const user = {
  id: "progress-admin",
  _id: "progress-admin",
  name: "Admin de prueba",
  role: "Admin",
  isActive: true,
  profile: { language: "es" },
};
const slots = [1, 3, 5].map((dayIndex) => ({
  slotId: `slot-${dayIndex}`,
  dayIndex,
  type: "training",
  routineId: "push",
}));
const plans = [
  {
    _id: "current",
    name: "Fuerza · bloque 02",
    status: "active",
    scheduleMode: "fixed",
    startDate: "2026-08-24",
    endDate: "2026-10-18",
    weeklySchedule: slots,
  },
  {
    _id: "previous",
    name: "Base · bloque 01",
    status: "completed",
    scheduleMode: "fixed",
    startDate: "2026-07-01",
    endDate: "2026-08-23",
    weeklySchedule: slots,
  },
];
const exercises = (weight) => [
  {
    exerciseId: "press",
    exerciseName: "Press de banca con barra",
    loadType: "external",
    weightBasis: "total",
    primaryMuscleGroup: "Pecho",
    sets: Array.from({ length: 4 }, () => ({
      weightKg: weight,
      reps: 8,
      done: true,
    })),
  },
  {
    exerciseId: "row",
    exerciseName: "Remo con mancuerna",
    loadType: "external",
    weightBasis: "per_implement",
    implementCount: 2,
    primaryMuscleGroup: "Espalda",
    sets: Array.from({ length: 4 }, () => ({
      weightKg: 20,
      reps: 12,
      done: true,
    })),
  },
  {
    exerciseId: "curl",
    exerciseName: "Curl en polea",
    loadType: "machine",
    primaryMuscleGroup: "Bíceps",
    sets: Array.from({ length: 3 }, () => ({
      weightKg: 15,
      reps: 12,
      done: true,
    })),
  },
];
const trainings = [];
for (let index = 0; index < 78; index++) {
  const d = new Date(Date.UTC(2026, 6, 1 + index, 12));
  if (![1, 3, 5].includes(d.getUTCDay()) || index === 61) continue;
  const date = d.toISOString().slice(0, 10);
  trainings.push({
    _id: `training-${index}`,
    date,
    routineId: "push",
    routineName: "Torso · fuerza",
    progressScopeId: "torso",
    trainingPlanId: date >= "2026-08-24" ? "current" : "previous",
    trainingPlanSlotId: `slot-${d.getUTCDay()}`,
    durationSeconds: 3600 + index * 10,
    exercises: exercises(40 + Math.floor(index / 14) * 2.5),
  });
}
const routines = [
  {
    _id: "push",
    name: "Torso · fuerza",
    exercises: [
      { exerciseId: "press", sets: 4 },
      { exerciseId: "row", sets: 4 },
      { exerciseId: "curl", sets: 3 },
    ],
  },
];

async function openProgress(
  page,
  { theme = "light", empty = false, error = "", loading = false } = {},
) {
  let plansFailed = error === "plans";
  let historyFailed = error === "trainings";
  let finishLoading;
  const historyReady = loading
    ? new Promise((resolve) => {
        finishLoading = resolve;
      })
    : Promise.resolve();
  await page.clock.setFixedTime(new Date("2026-09-16T16:00:00Z"));
  await page.addInitScript(
    ({ theme, user }) => {
      localStorage.setItem("active_page", "progreso");
      localStorage.setItem("theme", theme);
      localStorage.setItem("gym_auth_token", "e2e-only-token");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
    },
    { theme, user },
  );
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (path === "/api/auth/me") return json({ user });
    if (path === "/api/auth/dev-admin") return json({ error: "disabled" }, 401);
    if (path === "/api/trainings") {
      if (url.searchParams.get("meta") === "true") {
        await historyReady;
        if (historyFailed) return json({ error: "temporary" }, 500);
        return json({ items: empty ? [] : trainings, hasMore: false });
      }
      return json(empty ? [] : trainings);
    }
    if (path === "/api/plans")
      return plansFailed
        ? json({ error: "temporary" }, 500)
        : json(empty ? [] : plans);
    if (path === "/api/routines") return json(empty ? [] : routines);
    if (path === "/api/preferences")
      return json({
        goals: {},
        branch: "sopocachi",
        locationMode: "single",
        allowedBranches: ["sopocachi"],
      });
    if (path.includes("profile")) return json(user.profile);
    if (path === "/api/sessions" || path === "/api/photos") return json([]);
    if (path.includes("exercises")) return json({ items: [], total: 0 });
    return json({});
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Analíticas", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  return {
    recoverPlans: () => {
      plansFailed = false;
    },
    recoverHistory: () => {
      historyFailed = false;
    },
    finishLoading,
  };
}

const weeklyChart = (page) =>
  page.getByRole("img", { name: /^Sesiones por semana(?:\.|$)/ });

test("Progreso y planes comparte tipografía y márgenes con Inicio", async ({ page }, info) => {
  await openProgress(page);
  const measure = (heading) =>
    heading.evaluate((element) => {
      const { x, y } = element.getBoundingClientRect();
      const text = getComputedStyle(element);
      const header = getComputedStyle(element.closest(".app-page-header"));
      return {
        x: Math.round(x),
        y: Math.round(y),
        font: text.fontFamily,
        size: text.fontSize,
        weight: text.fontWeight,
        lineHeight: text.lineHeight,
        marginBefore: header.paddingBlockStart,
        marginAfter: header.paddingBlockEnd,
      };
    });

  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/");
    const title = page.getByRole("heading", { name: "Analíticas", exact: true });
    await expect(title).toBeVisible();
    const progress = await measure(title);
    const exerciseAccess = page.getByRole("button", { name: "Analítica por ejercicio", exact: true });
    await expect(exerciseAccess).toBeVisible();
    await expect(exerciseAccess).toHaveAccessibleDescription(/historial de peso, repeticiones y series/);
    await expect(page.getByText("TU PROGRESO", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Una vista simple/)).toHaveCount(0);
    const filters = await page.locator(".progress-controls").boundingBox();
    const accessBounds = await exerciseAccess.boundingBox();
    expect(Math.round(accessBounds.x)).toBe(progress.x);
    expect(accessBounds.y + accessBounds.height).toBeLessThan(filters.y);
    expect(Math.round(filters.x)).toBe(progress.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 320 || width === 1440) {
      await page.screenshot({
        path: info.outputPath(`progreso-alineado-${width}.png`),
        animations: "disabled",
      });
    }
    await page.getByRole("navigation").getByRole("button", { name: "Inicio", exact: true })
      .filter({ visible: true }).click();
    const dashboardTitle = page.getByRole("heading", { name: "Tu día", exact: true });
    await expect(dashboardTitle).toBeVisible();
    expect(progress).toEqual(await measure(dashboardTitle));
  }

  await page.goto("/");
  await page.getByRole("button", { name: "Analítica por ejercicio", exact: true }).click();
  await expect(page.locator('[data-page-view="ejercicio_analitica"]')).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  test(`progress ${theme}: charts, filters, plan selection and session details`, async ({
    page,
  }, testInfo) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openProgress(page, { theme });
    await expect(weeklyChart(page).locator("svg")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Lo más importante" }),
    ).toBeVisible();
    const summary = page.locator(".progress-summary-card--sessions");
    const comparisonColors = await summary.evaluate((card) => ({
      card: getComputedStyle(card).backgroundColor,
      bars: [...card.querySelectorAll(".progress-comparison-bars i")].map(
        (bar) => getComputedStyle(bar).backgroundColor,
      ),
    }));
    expect(comparisonColors.bars).toHaveLength(2);
    expect(comparisonColors.bars).not.toContain(comparisonColors.card);
    await page.screenshot({
      path: testInfo.outputPath(`progress-${theme}-overview.png`),
    });

    const plan = page.getByRole("combobox", {
      name: "Planificación",
      exact: true,
    });
    await expect(page.getByText("Cumplimiento", { exact: true })).toHaveCount(0);
    await plan.selectOption("current");
    await expect(plan).toHaveValue("current");
    await expect(page.getByText("Cumplimiento", { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Lo más importante" })
        .getByText("10 días con entrenamiento"),
    ).toBeVisible();
    await plan.selectOption("");

    await page.getByRole("button", { name: "7D", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "7D", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^Filtros/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Grupo muscular").selectOption("Pecho");
    await page.keyboard.press("Escape");
    await expect(page.locator(".progress-date-context")).not.toContainText("Vista filtrada");
    await page.getByRole("button", { name: "Filtros", exact: true }).click();
    await expect(dialog.getByLabel("Grupo muscular")).toHaveValue("");
    await dialog.getByLabel("Grupo muscular").selectOption("Pecho");
    await dialog.getByRole("button", { name: "Ver resultados" }).click();
    await expect(
      page.getByRole("button", { name: "Filtros (1)", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".progress-date-context")).toContainText(
      "Vista filtrada",
    );

    await page
      .getByRole("button", { name: "Restablecer", exact: true })
      .click();
    const strength = page.getByRole("region", {
      name: "Tu fuerza por ejercicio",
    });
    await strength
      .getByRole("combobox", { name: "Ejercicio", exact: true })
      .selectOption("press");
    await expect(
      strength.getByRole("combobox", { name: "Ejercicio", exact: true }),
    ).toHaveValue("press");
    await expect(strength.locator("svg").first()).toBeVisible();

    await page.locator(".progress-workout-list button").first().click();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("heading", { name: "Press de banca con barra" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`progress-${theme}-full.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Todo", exact: true }).click();
    await expect(summary.locator(".progress-comparison-bars")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("progress has honest empty states", async ({ page }) => {
  await openProgress(page, { empty: true });
  await expect(
    page.getByRole("heading", {
      name: "No hay entrenamientos en este período",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Registrar entrenamiento", exact: true }),
  ).toBeVisible();
  await expect(weeklyChart(page)).toHaveCount(0);
});

test("progress isolates plan errors and can retry without losing training charts", async ({
  page,
}) => {
  const backend = await openProgress(page, { error: "plans" });
  const retry = page.getByRole("button", { name: "Reintentar planes" });
  await expect(retry).toBeVisible();
  await expect(weeklyChart(page).locator("svg")).toBeVisible();
  backend.recoverPlans();
  await retry.click();
  await expect(retry).not.toBeVisible();
  await expect(
    page
      .getByRole("combobox", { name: "Planificación", exact: true })
      .getByRole("option", { name: "Fuerza · bloque 02" }),
  ).toHaveCount(1);
});

test("progress does not show partial history and can recover", async ({
  page,
}) => {
  const backend = await openProgress(page, { error: "trainings" });
  const alert = page.getByRole("alert");
  await expect(
    alert.getByRole("heading", { name: "No pudimos cargar tus analíticas" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Lo más importante" }),
  ).toHaveCount(0);
  await expect(weeklyChart(page)).toHaveCount(0);
  backend.recoverHistory();
  await alert.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(weeklyChart(page).locator("svg")).toBeVisible();
});

test("progress loading and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const backend = await openProgress(page, { loading: true });
  await expect(
    page.getByRole("status", { name: "Cargando resumen" }),
  ).toBeVisible();
  backend.finishLoading();
  await expect(weeklyChart(page).locator("svg")).toBeVisible();
});
