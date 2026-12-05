import { expect, test } from "@playwright/test";

const routineName = "Cuádriceps · Isquiotibiales · Glúteos";
const user = {
  id: "independent-athlete",
  name: "Atleta",
  role: "Cliente",
  trainingMode: "independent",
  onboarding: { status: "completed" },
  isActive: true,
};

async function openPlanner(
  page,
  { failAssignment = false, empty = false, completedHistory = false } = {},
) {
  const formerPlan = {
    _id: "former-plan",
    name: "Mes 1",
    athleteId: user.id,
    coachId: "former-coach",
    status: "paused",
    startDate: "2026-10-29",
    endDate: "2027-01-27",
    durationWeeks: 13,
    scheduleMode: "sequential_cycle",
    weeklySchedule: [
      { slotId: "training", type: "training", dayIndex: 1, routineId: "lower" },
      { slotId: "rest", type: "rest", dayIndex: 2 },
    ],
  };
  const completedPlan = {
    ...formerPlan,
    _id: "completed-plan",
    name: "Fuerza · Bloque inicial",
    status: "completed",
  };
  let plan;
  let creates = 0;
  await page.clock.setFixedTime(new Date("2026-12-05T16:00:00Z"));
  await page.addInitScript(
    ({ user, empty, failAssignment }) => {
      localStorage.setItem("gym_auth_token", "test-only-token");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      localStorage.setItem("active_page", empty ? "rutinas" : "dashboard");
      localStorage.setItem("theme", failAssignment ? "dark" : "light");
      sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
    },
    { user, empty, failAssignment },
  );
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const json = (data, status = 200) => route.fulfill({ json: data, status });

    if (path === "/api/auth/me") return json({ user });
    if (path === "/api/plans") {
      if (method === "GET")
        return json(
          [
            plan,
            !empty && formerPlan,
            completedHistory && completedPlan,
          ].filter(Boolean),
        );
      creates += 1;
      plan = {
        ...request.postDataJSON(),
        _id: "personal-plan",
        athleteId: user.id,
        status: "draft",
      };
      return json(plan, 201);
    }
    if (path.startsWith("/api/plans/personal-plan/slots/")) {
      if (failAssignment) {
        failAssignment = false;
        return json({ error: "Error temporal al asignar." }, 503);
      }
      const slotId = path.split("/").at(-2);
      plan.weeklySchedule = plan.weeklySchedule.map((day) =>
        day.slotId === slotId
          ? { ...day, routineId: request.postDataJSON().routineId }
          : day,
      );
      return json(plan);
    }
    if (path === "/api/plans/personal-plan/status") {
      plan.status = plan.startDate > "2026-12-05" ? "scheduled" : "active";
      return json(plan);
    }
    if (path === "/api/routines") {
      return json(
        empty
          ? []
          : [
              {
                _id: "lower",
                name: routineName,
                exercises: [
                  { exerciseId: "squat", exerciseName: "Sentadilla", sets: 3 },
                ],
              },
            ],
      );
    }
    if (path === "/api/trainings") return json({ items: [], hasMore: false });
    if (path.includes("/exercises")) return json({ items: [], total: 0 });
    if (path.includes("profile")) return json({ profile: {} });
    if (path === "/api/preferences") {
      return json({
        goals: {},
        branch: "sopocachi",
        allowedBranches: ["sopocachi"],
      });
    }
    return json([]);
  });
  await page.goto("/");
  if (!empty) {
    await page
      .getByRole("navigation")
      .getByRole("button", {
        name: /^(Entrenar|Registrar Entrenamiento)$/,
      })
      .filter({ visible: true })
      .click();
  }
  return { plan: () => plan, creates: () => creates };
}

test("Entrenar abre el organizador con historial y permite retomar el borrador", async ({
  page,
}, info) => {
  if (info.project.name.includes("mobile"))
    await page.setViewportSize({ width: 320, height: 640 });
  const { plan } = await openPlanner(page);
  const trigger = page.getByRole("button", {
    name: /Organiza tus entrenamientos/,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  await expect(dialog.getByText("Empieza hoy · 4 semanas")).toBeInViewport();
  await expect(
    dialog.getByRole("button", { name: "Activar plan" }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Domingo: Añadir rutina" }),
  ).toBeInViewport();
  await dialog.getByRole("button", { name: "Lunes: Añadir rutina" }).click();
  const picker = dialog.getByRole("region", { name: "Rutina para el lunes" });
  await picker
    .getByRole("searchbox", { name: "Buscar rutina" })
    .fill("isquiotibiales");
  await expect(picker.getByRole("button", { name: "Descanso" })).toHaveCount(0);
  await picker.getByRole("button", { name: routineName, exact: true }).click();
  const monday = dialog.getByRole("button", { name: `Lunes: ${routineName}` });
  await expect(monday).toBeFocused();
  await page.screenshot({ path: info.outputPath("organiza-tu-semana.png") });
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport();
  await trigger.click();
  await expect(monday).toBeVisible();
  await dialog.getByRole("button", { name: "Activar plan" }).click();
  const success = page.getByRole("dialog", { name: "Planificación lista" });
  await expect(success.getByText(/Plan activo/)).toBeVisible();
  expect(plan().status).toBe("active");
  const viewPlan = success.getByRole("button", { name: "Ver mi plan" });
  await expect(viewPlan).toBeInViewport();
  await viewPlan.click();
  await expect(
    page.getByRole("heading", { name: plan().name, exact: true }).first(),
  ).toBeVisible();
});

test("programar muestra el error junto al reintento y recupera el mismo plan", async ({
  page,
}, info) => {
  if (info.project.name.includes("mobile"))
    await page.setViewportSize({ width: 320, height: 640 });
  const { plan, creates } = await openPlanner(page, { failAssignment: true });
  await page
    .getByRole("button", { name: /Organiza tus entrenamientos/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  await dialog.getByRole("button", { name: "Lunes: Añadir rutina" }).click();
  await dialog.getByRole("button", { name: routineName, exact: true }).click();
  await dialog.getByText("Empieza hoy · 4 semanas").click();
  await dialog.getByLabel("Fecha de inicio").fill("2026-12-09");
  await dialog.getByRole("button", { name: "Programar plan" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Error temporal al asignar.",
  );
  await expect(dialog.getByRole("alert")).toBeInViewport();
  await dialog.getByRole("button", { name: "Reintentar" }).click();
  const success = page.getByRole("dialog", { name: "Planificación lista" });
  await expect(success.getByText(/Plan programado/)).toBeVisible();
  await expect(
    success.getByRole("button", { name: "Ver mi plan" }),
  ).toBeInViewport();
  expect(plan().status).toBe("scheduled");
  expect(creates()).toBe(1);
  await page.screenshot({ path: info.outputPath("plan-programado.png") });
});

test("sin rutinas la acción disponible es crear una", async ({ page }) => {
  await openPlanner(page, { empty: true });
  await page
    .getByRole("button", { name: "Crear primera planificación", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  await expect(
    dialog.getByRole("button", { name: "Crear una rutina" }),
  ).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Tu semana" })).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: "Activar plan" }),
  ).toHaveCount(0);
});

test("el organizador conserva el diseño móvil hasta el ancho de escritorio", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 680 });
  await openPlanner(page);
  const trigger = page.getByRole("button", {
    name: /Organiza tus entrenamientos/,
  });
  await expect(trigger).toBeVisible();

  let allowPlanRefresh;
  const refresh = new Promise((resolve) => {
    allowPlanRefresh = resolve;
  });
  await page.route("**/api/plans", async (route) => {
    await refresh;
    await route.fallback();
  });

  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  try {
    await trigger.click();
    await expect(dialog.getByText("Preparando tu semana")).toBeVisible();
  } finally {
    allowPlanRefresh();
  }
  await expect(
    dialog.getByRole("button", { name: "Lunes: Añadir rutina" }),
  ).toBeVisible();
  for (const width of [320, 640, 768, 1023]) {
    await page.setViewportSize({ width, height: 680 });
    await expect
      .poll(() => dialog.boundingBox())
      .toMatchObject({ x: 0, y: 0, width, height: 680 });
    const fonts = await dialog
      .locator(".modal-page-header h3, .quick-plan__day-name")
      .evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).fontFamily),
      );
    expect(fonts.every((font) => /^"?Inter Tight/.test(font))).toBe(true);
    await expect(dialog.getByRole("button", { name: "Volver" })).toBeInViewport(
      { ratio: 1 },
    );
    await expect(
      dialog.getByRole("button", { name: "Activar plan" }),
    ).toBeInViewport({ ratio: 1 });
    expect(
      await dialog
        .locator(".quick-plan__body")
        .evaluate((body) => body.scrollWidth <= body.clientWidth),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 820 });
  await expect
    .poll(async () => (await dialog.boundingBox()).width)
    .toBeLessThan(1280);
});

test("Ver planificaciones abre una vista propia y el calendario no cubre el aviso", async ({
  page,
}, info) => {
  if (info.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 320, height: 680 });
  }
  await openPlanner(page, { completedHistory: true });
  const plansLink = page.getByRole("button", {
    name: "Ver planificaciones",
    exact: true,
  });
  await plansLink.click();
  const title = page.getByRole("heading", {
    name: "Tus planificaciones",
    exact: true,
  });
  await expect(title).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole("tablist", { name: "Gestionar rutinas y planificaciones" }),
  ).toHaveCount(0);
  const plan = page.getByRole("button", { name: /^Mes 1/ });
  await expect(plan).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("tus-planificaciones.png") });
  await plan.click();
  await expect(
    page.getByRole("heading", { name: "Mes 1", exact: true }),
  ).toBeVisible();
  const notice = page.getByText(
    "Planificación asignada por un coach. Solo lectura.",
  );
  const schedule = page.locator(".plan-schedule");
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 744 });
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      width === 768,
    );
    const noticeBounds = await notice.boundingBox();
    const calendarBounds = await schedule.boundingBox();
    expect(noticeBounds.y + noticeBounds.height).toBeLessThanOrEqual(
      calendarBounds.y,
    );
    await expect(
      page.getByText("Ciclo de entrenamiento", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    const rowsFit = await schedule
      .locator(".plan-schedule__day")
      .evaluateAll((rows) => {
        const list = rows[0].parentElement.getBoundingClientRect();
        return rows.every(
          (row) => row.getBoundingClientRect().right <= list.right + 0.5,
        );
      });
    expect(rowsFit).toBe(true);
    const family = await notice.evaluate(
      (element) => getComputedStyle(element).fontFamily,
    );
    expect(family).toMatch(/^"?Inter Tight/);
    if (width === 320)
      await page.screenshot({
        path: info.outputPath("mes-1-solo-lectura.png"),
      });
  }
  await page.getByRole("button", { name: "Volver a planificaciones" }).click();
  await expect(plan).toBeVisible();
  await page.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(plansLink).toBeVisible();
});
