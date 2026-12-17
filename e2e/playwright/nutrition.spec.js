import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/La_Paz" });
// Keep the mock API and browser on the same day, including UTC CI runners.
// A fixed midday also prevents a midnight rollover during the test run.
const today = "2026-10-28";
const breakfast = {
  mealId: "95d624ba-78cb-4366-8ab7-7c75131ce573",
  name: "Desayuno",
  time: "08:00",
  notes: "Preparar según las indicaciones del coach.",
  foods: [
    {
      name: "Preparación A",
      quantity: "1 porción",
      calories: 300,
      protein: 20,
      carbs: 40,
      fat: 6,
    },
    {
      name: "Acompañamiento",
      quantity: "1 porción",
      calories: 100,
      protein: 5,
      carbs: 15,
      fat: 3,
    },
  ],
};
const meals = [
  breakfast,
  {
    ...breakfast,
    mealId: "86be88cc-24a0-4311-a042-7ae5ac552572",
    name: "Almuerzo",
    time: "13:00",
  },
  {
    ...breakfast,
    mealId: "a7fb97a3-87cf-4b5e-b9c9-c112d06ca234",
    name: "Cena",
    time: "20:00",
  },
];
const nutritionPlan = {
  _id: "plan-1",
  startsOn: today,
  content: {
    name: "Plan de alimentación del coach",
    notes: "Plan de ejemplo para probar la interfaz.",
    meals,
  },
};
const userFor = (role) => ({
  id: role === "Cliente" ? "athlete" : "coach",
  role,
  name: role === "Cliente" ? "Ana Alumna" : "Diego Coach",
  email: "test@example.invalid",
  isActive: true,
  onboarding: { status: "complete" },
  trainingMode: role === "Cliente" ? "coach_managed" : "independent",
  assignedTrainerId: role === "Cliente" ? "coach" : null,
  coachIntake: { status: "pending", coachId: "coach" },
  profile: {
    language: "es",
    weight: 70,
    height: 170,
    hydrationGoalMl: 2500,
    goal: "mantenimiento",
  },
  subscription: { plan: "free", effectivePlan: "free", status: "active" },
  entitlements: [],
});
async function setup(
  page,
  role,
  initialPage = "nutricion",
  overrides = {},
  initialPlan = null,
  fixtures = {},
) {
  await page.clock.setFixedTime(new Date(`${today}T16:00:00Z`));
  const user = { ...userFor(role), ...overrides };
  const completions = new Map();
  let goals;
  const consumed = new Map();
  const partial = new Map();
  let storedPlan = fixtures.noPlan
    ? null
    : initialPlan ||
      (role === "Cliente" ? structuredClone(nutritionPlan) : null);
  let saved;
  let notifications = fixtures.notifications || [];
  await page.addInitScript(
    ({ user, initialPage }) => {
      localStorage.setItem("active_page", initialPage);
      localStorage.setItem("gym_auth_token", "test-only");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
    },
    { user, initialPage },
  );
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (path === "/api/auth/me") return json({ user });
    if (path === "/api/auth/dev-admin") return json({ error: "disabled" }, 401);
    if (path.startsWith("/api/dashboard/bootstrap/") && fixtures.dashboard)
      return json(fixtures.dashboard);
    if (path === "/api/routines" && fixtures.dashboard)
      return json(fixtures.dashboard.routines);
    if (path === "/api/trainings" && fixtures.planTrainings &&
        url.searchParams.get("includeTrainingPlanId")) {
      return json({
        items: url.searchParams.get("athleteId") === user.id ? fixtures.planTrainings : [],
        hasMore: false,
      });
    }
    if (path === "/api/notifications/read") {
      notifications = notifications.map((item) => ({
        ...item,
        readAt: new Date().toISOString(),
      }));
      return json({ ok: true });
    }
    if (path === "/api/notifications")
      return json({
        notifications,
        unread: notifications.filter((item) => !item.readAt).length,
      });
    if (path === "/api/coach/athletes")
      return json([{ id: "athlete", _id: "athlete", name: "Ana Alumna" }]);
    if (
      path === "/api/nutrition/athletes/athlete/plans" &&
      req.method() === "POST"
    ) {
      saved = req.postDataJSON();
      storedPlan = {
        _id: "assigned-plan",
        startsOn: saved.startsOn,
        content: { name: saved.name, notes: saved.notes, meals: saved.meals },
      };
      return json({ plan: storedPlan }, 201);
    }
    if (path === "/api/nutrition/athletes/athlete")
      return json(
        fixtures.coachNutrition || {
          plans: storedPlan ? [storedPlan] : [],
          daily: { plan: storedPlan, day: null, dateKey: today },
          days: [],
        },
      );
    if (path === "/api/users/coach-application" && req.method() === "POST") {
      const body = req.postDataJSON();
      user.coachApplication = {
        status: "pending",
        experience: body.experience,
        intendedUse: body.intendedUse,
      };
      return json({ user }, 201);
    }
    if (path === "/api/messages") return json({ conversations: [] });
    if (path === "/api/nutrition/foods/5678/portions")
      return json({
        portions: [{ id: "large", label: "huevo grande", gramWeight: 50 }],
      });
    if (/\/api\/nutrition\/foods\/\d+\/portions$/.test(path))
      return json({ portions: [] });
    if (
      path === "/api/nutrition/foods/search" &&
      /huevo/i.test(url.searchParams.get("q"))
    )
      return json({
        foods: [
          {
            foodId: "5678",
            name: "Huevo · Crudo",
            description: "Egg, whole, raw",
            quantity: "100 g",
            calories: 140,
            protein: 12,
            carbs: 1,
            fat: 10,
            nutritionSource: {
              provider: "usda",
              foodId: "5678",
              description: "Egg, whole, raw",
              grams: 100,
              per100g: { calories: 140, protein: 12, carbs: 1, fat: 10 },
            },
          },
        ],
      });
    if (path === "/api/nutrition/foods/search")
      return json({
        foods: [
          {
            foodId: "1234",
            name: "Pechuga de pollo · Crudo, sin piel",
            description: "Chicken breast, raw, skinless",
            preparation: "Crudo",
            quantity: "200 g",
            calories: 240,
            protein: 45,
            carbs: 0,
            fat: 5,
            nutritionSource: {
              provider: "usda",
              foodId: "1234",
              description: "Chicken breast, raw, skinless",
              grams: 200,
              per100g: { calories: 120, protein: 22.5, carbs: 0, fat: 2.5 },
            },
          },
        ],
      });
    if (path === "/api/nutrition/recent") return json({ meals: [] });
    if (path === "/api/nutrition/week") {
      return json({
        days: [...completions.keys()].filter(
          (date) =>
            completions.get(date).length ||
            Object.keys(partial.get(date) || {}).length,
        ),
      });
    }
    if (path === "/api/nutrition/goals") {
      goals = req.postDataJSON().goals;
      return json({ goals });
    }
    if (path === "/api/nutrition/day") {
      const body = req.method() === "PATCH" ? req.postDataJSON() : null;
      const dateKey = body?.dateKey || url.searchParams.get("dateKey") || today;
      const logs = consumed.get(dateKey) || {};
      if (body?.foods) logs[body.mealId] = body.foods;
      if (body && !body.completed && !body.selectedFoodIndexes)
        delete logs[body.mealId];
      consumed.set(dateKey, logs);
      const selectedFoodIndexes = partial.get(dateKey) || {};
      if (body?.selectedFoodIndexes?.length)
        selectedFoodIndexes[body.mealId] = body.selectedFoodIndexes;
      else if (body) delete selectedFoodIndexes[body.mealId];
      partial.set(dateKey, selectedFoodIndexes);
      const done = completions.get(dateKey) || [];
      if (body)
        completions.set(
          dateKey,
          body.completed
            ? [...new Set([...done, body.mealId])]
            : done.filter((id) => id !== body.mealId),
        );
      return json({
        goals,
        plan: storedPlan?.startsOn <= dateKey ? storedPlan : null,
        nextPlanStartsOn:
          dateKey === today && storedPlan?.startsOn > today
            ? storedPlan.startsOn
            : null,
        day: completions.has(dateKey)
          ? {
              completedMealIds: completions.get(dateKey),
              consumed: logs,
              selectedFoodIndexes,
            }
          : null,
        dateKey,
        today,
        canComplete: dateKey <= today,
      });
    }
    if (path === "/api/auth/profile")
      return json({ profile: user.profile, security: {}, capabilities: {} });
    if (path === "/api/preferences")
      return json({
        branch: "sopocachi",
        locationMode: "single",
        allowedBranches: ["sopocachi"],
        goals: {},
      });
    if (path === "/api/exercises") return json({ items: [], total: 0 });
    if (["/api/trainings", "/api/routines", "/api/plans"].includes(path))
      return json([]);
    if (path === "/api/weigh-ins") return json({ entries: [] });
    return json({});
  });
  await page.goto("/");
  return { getSaved: () => saved };
}
const noOverflow = async (page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);

test("un atleta vinculado sin plan de comidas no tiene acceso a Alimentación", async ({
  page,
}) => {
  await setup(page, "Cliente", "nutricion", {}, null, { noPlan: true });
  await expect(page.locator('[data-active-page="dashboard"]')).toBeVisible();
  await expect(page.getByRole("region", { name: "Alimentación" })).toHaveCount(
    0,
  );
  if (page.viewportSize()?.width < 1024) {
    await page.getByRole("button", { name: "Más", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Menu principal" }),
    ).toBeVisible();
  }
  await expect(
    page
      .getByRole("button", { name: /Alimentación/ })
      .filter({ visible: true }),
  ).toHaveCount(0);
});

test("un plan de comidas asignado para mañana se puede consultar sin marcarlo", async ({
  page,
}) => {
  const tomorrow = "2026-10-29";
  await setup(
    page,
    "Cliente",
    "nutricion",
    {},
    { ...nutritionPlan, startsOn: tomorrow },
  );
  await expect(
    page.getByRole("heading", { name: "Mi alimentación" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completar Desayuno" }),
  ).toBeDisabled();
});

test("dashboard del alumno con coach registra alimentos desde el resumen y notificaciones desde la campana", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await setup(page, "Cliente", "dashboard", {}, null, {
    notifications: [
      {
        _id: "notice-1",
        type: "coach_message",
        peerId: "coach",
        title: "Nuevo mensaje de tu coach",
        message: "Revisemos tu entrenamiento de mañana",
        readAt: null,
        createdAt: new Date().toISOString(),
      },
    ],
  });
  const hero = page.getByRole("region", { name: "Tu punto de partida" });
  const mealsCard = page.getByRole("region", { name: "Alimentación" });
  await expect(hero).toBeVisible();
  await expect(mealsCard).toBeVisible();
  await expect(mealsCard.getByRole("progressbar")).toHaveCount(4);
  await expect(mealsCard.getByRole("article")).toHaveCount(0);
  await expect(page.getByText("Últimas novedades")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await hero.boundingBox()).height).toBeLessThanOrEqual(215);
  expect((await mealsCard.boundingBox()).height).toBeLessThanOrEqual(255);
  await expect(mealsCard.getByText("ENERGÍA DE TU PLAN")).toHaveCount(0);
  await expect
    .poll(() => hero.locator("img").evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);
  await mealsCard
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Alimento 1 de Desayuno")).toBeFocused();
  for (const name of ["Texto", "Voz", "Buscar", "Escáner"])
    await expect(
      dialog.getByRole("button", { name, exact: true }),
    ).toBeVisible();
  await dialog.getByLabel("Alimento 1 de Almuerzo").fill("200 g de pollo");
  await dialog
    .getByRole("button", { name: "Revisar alimentos de Almuerzo" })
    .click();
  await dialog
    .getByRole("button", { name: /Pechuga de pollo/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Agregar a Almuerzo" }).click();
  await dialog.getByRole("button", { name: "Registrar almuerzo" }).click();
  await expect(
    mealsCard.getByRole("progressbar", { name: "Calorías" }),
  ).toHaveAttribute("aria-valuenow", "20");
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("managed-dashboard-compact.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({
    path: testInfo.outputPath("managed-dashboard-compact-dark.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Notificaciones, 1 sin leer" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Notificaciones" }),
  ).toBeVisible();
  await expect(
    page.getByText("Revisemos tu entrenamiento de mañana"),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("notification-center.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(mealsCard.getByText("240", { exact: true })).toBeVisible();
});

for (const dayType of ["training", "rest"]) {
  test(`dashboard con plan activo muestra el progreso nutricional en día de ${dayType}`, async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name.includes("mobile")) {
      await page.setViewportSize({ width: 360, height: 800 });
    }
    const routine = {
      _id: "routine-upper",
      name: "Torso A",
      exercises: [],
    };
    await setup(
      page,
      "Cliente",
      "dashboard",
      {
        coachIntake: {
          status: "submitted",
          coachId: "coach",
          submittedAt: `${today}T12:00:00Z`,
        },
      },
      null,
      {
        dashboard: {
          ownerId: "athlete",
          activePlan: {
            _id: "training-plan",
            name: "Plan de fuerza",
            status: "active",
            startDate: today,
            durationWeeks: 8,
            scheduleMode: "fixed",
            weeklySchedule: [
              {
                dayIndex: 3,
                type: dayType,
                routineId: dayType === "training" ? routine._id : null,
              },
            ],
          },
          planning: { status: "active" },
          followUp: { missions: [] },
          routines: [routine],
          profile: { profile: userFor("Cliente").profile },
          preference: { branch: "sopocachi", goals: {} },
          trainings: { summaries: [], details: [] },
          dailyMetrics: [],
        },
      },
    );
    const workout = page.locator(".daily-workout");
    const mealsCard = page.getByRole("region", { name: "Alimentación" });
    await expect(workout).toBeVisible();
    await expect(workout).toContainText(
      dayType === "training" ? "Torso A" : "Hoy toca descansar",
    );
    await expect(mealsCard).toBeVisible();
    await expect(page.getByText("Últimas novedades")).toHaveCount(0);
    const workoutBox = await workout.boundingBox();
    const mealsBox = await mealsCard.boundingBox();
    if (testInfo.project.name.includes("mobile")) {
      expect(workoutBox.height).toBeLessThanOrEqual(245);
      expect(mealsBox.y).toBeLessThan(500);
    } else {
      expect(Math.abs(workoutBox.y - mealsBox.y)).toBeLessThanOrEqual(1);
      expect(mealsBox.x).toBeGreaterThan(workoutBox.x);
    }
    expect(
      await mealsCard.evaluate((meals) =>
        meals.previousElementSibling?.classList.contains("daily-workout"),
      ),
    ).toBe(true);
    await mealsCard.getByRole("button", { name: /Marcar alimentos/ }).click();
    const checklist = page.getByRole("dialog", { name: "Marcar alimentos" });
    const food = checklist.getByRole("button", {
      name: "Registrar Preparación A en Desayuno",
    });
    await food.click();
    await expect(checklist.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
    await expect(food).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({
      path: testInfo.outputPath("checks.png"),
      scale: "css",
      animations: "disabled",
    });
    await food.click();
    await expect(checklist.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    await checklist.getByRole("button", { name: "Listo" }).click();
    await mealsCard.click();
    await page.getByRole("button", { name: "Completar Almuerzo" }).click();
    await expect(
      page.getByRole("button", { name: "Desmarcar Almuerzo" }),
    ).toBeEnabled();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page
      .locator(".nutrition-athlete-page__heading")
      .getByRole("button", { name: "Volver" })
      .click();
    await expect(
      mealsCard.getByRole("progressbar", { name: "Calorías" }),
    ).toHaveAttribute("aria-valuenow", "33");
    await noOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath(`managed-dashboard-${dayType}.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.screenshot({
      path: testInfo.outputPath(`progress-${dayType}.png`),
      scale: "css",
      animations: "disabled",
    });
    await page.screenshot({
      path: testInfo.outputPath(`managed-dashboard-${dayType}-dark.png`),
      fullPage: true,
      animations: "disabled",
    });
  });
}

test("el alumno completa comidas por día y ve el avance en el dashboard", async ({
  page,
}, testInfo) => {
  await setup(page, "Cliente", "dashboard");
  await page
    .getByRole("region", { name: "Alimentación" })
    .getByRole("button", { name: "Abrir mi alimentación" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Mi alimentación", exact: true }),
  ).toBeVisible();
  const content = page.locator(".mobile-app-content");
  await expect(
    content.getByRole("button", { name: "Abrir menu principal", exact: true }),
  ).toBeHidden();
  await expect(
    content.getByRole("button", { name: /Activar modo (claro|oscuro)/ }),
  ).toBeHidden();
  const heading = page.locator(".nutrition-athlete-page__heading");
  await expect(heading.getByRole("button", { name: "Volver" })).toBeVisible();
  await expect(heading.locator("p")).toHaveCount(0);
  await expect(page.locator(".nutrition-athlete-page__back")).toHaveCount(0);
  expect(
    await heading
      .locator("h1")
      .evaluate((element) => getComputedStyle(element).fontFamily),
  ).toContain("Inter Tight");
  await expect(
    page
      .getByRole("article", { name: "Desayuno" })
      .getByRole("listitem")
      .filter({ hasText: "Preparación A" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Completar Desayuno" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("progressbar", { name: "Comidas completadas" }),
  ).toHaveAttribute("aria-valuenow", "1");
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("nutrition-student.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Día siguiente" }).click();
  await expect(
    page.getByRole("button", { name: "Completar Desayuno" }),
  ).toBeDisabled();
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  await page.getByRole("button", { name: "Día anterior" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toBeVisible();
  await heading.getByRole("button", { name: "Volver" }).click();
  const card = page.getByRole("region", { name: "Alimentación" });
  await expect(card).toBeVisible();
  await expect(
    card.getByRole("progressbar", { name: "Calorías" }),
  ).toHaveAttribute("aria-valuenow", "33");
  await expect(card.locator("img")).toHaveAttribute(
    "src",
    "/images/nutrition/lunch.webp",
  );
  await expect(
    card.getByRole("button", { name: "Agregar alimentos a Almuerzo" }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("nutrition-dashboard.png"),
    fullPage: true,
  });
});

test("marcar alimentos acumula sus macros y permite añadir otros sin perder lo anterior", async ({
  page,
}, info) => {
  await setup(page, "Cliente");
  const first = page.getByRole("button", {
    name: "Registrar Preparación A en Desayuno",
  });
  const second = page.getByRole("button", {
    name: "Registrar Acompañamiento en Desayuno",
  });
  const kcal = page.locator(".diet-plan__energy-copy strong");
  await first.click();
  await expect(kcal).toHaveText("300");
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  await page.reload();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(second).toHaveAttribute("aria-pressed", "false");
  await page.screenshot({ path: info.outputPath("partial.png"), scale: "css" });
  await second.click();
  await expect(kcal).toHaveText("400");
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "1",
  );
  await first.click();
  await expect(kcal).toHaveText("100");
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Buscar", exact: true })
    .click();
  await page.getByRole("button", { name: "Creados" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Crear alimento/ }).click();
  await dialog.getByLabel("Nombre del alimento").fill("Manzana");
  await dialog.getByLabel("Cantidad", { exact: true }).fill("1 unidad");
  await dialog.getByText("Editar calorías y macros").click();
  await dialog.getByLabel("Calorías", { exact: true }).fill("75");
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await dialog.getByRole("button", { name: "Registrar desayuno" }).click();
  await expect(kcal).toHaveText("175");
  await expect(first).toHaveAttribute("aria-pressed", "false");
  await first.click();
  await expect(kcal).toHaveText("475");
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(kcal).toHaveText("475");
  await noOverflow(page);
});

test("el diario compacta las metas al bajar y abre Texto en la comida elegida", async ({
  page,
}, info) => {
  const snack = {
    ...breakfast,
    mealId: "snack",
    name: "Media mañana",
    foods: [],
    notes: "",
  };
  const diaryMeals = [
    {
      ...breakfast,
      notes: "",
      foods: [
        {
          name: "Pan de molde",
          quantity: "5 rebanadas (150 g)",
          calories: 357,
          protein: 16,
          carbs: 66,
          fat: 3,
        },
      ],
    },
    snack,
    { ...snack, mealId: "lunch", name: "Almuerzo" },
    { ...snack, mealId: "afternoon", name: "Merienda" },
    meals[2],
    { ...meals[1], name: "Después de entrenar" },
  ];
  await setup(
    page,
    "Cliente",
    "nutricion",
    {},
    { ...nutritionPlan, content: { meals: diaryMeals } },
  );
  await page.getByRole("button", { name: "Completar Desayuno" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.classList.add("dark");
    window.scrollTo(
      0,
      document.querySelector(".diet-plan__meals").getBoundingClientRect().top +
        window.scrollY -
        172,
    );
  });
  const pinned = page.locator(".diary-calendar.is-pinned");
  await expect(pinned.locator(".diary-totals strong").first()).toContainText(
    "357 /",
  );
  await page.screenshot({
    path: info.outputPath("sticky.png"),
    scale: "css",
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Texto" });
  const field = dialog.getByLabel("Alimento 1 de Desayuno");
  await expect(field).toBeFocused();
  await page.screenshot({
    path: info.outputPath("text.png"),
    scale: "css",
    animations: "disabled",
  });
  if (info.project.name.includes("mobile")) {
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", {
        configurable: true,
        value: 532,
      });
      window.visualViewport.dispatchEvent(new Event("resize"));
    });
    await expect(dialog).toHaveAttribute("data-keyboard-open", "true");
    await expect(dialog.locator(".catalog-methods")).toBeVisible();
    expect(
      await dialog
        .locator(".catalog-methods")
        .evaluate((el) => el.getBoundingClientRect().bottom),
    ).toBeLessThan(532);
    await page.screenshot({
      path: info.outputPath("keyboard.png"),
      clip: { x: 0, y: 0, width: page.viewportSize().width, height: 532 },
      scale: "css",
      animations: "disabled",
    });
    await page.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event("resize"));
    });
  }
  await field.fill("Avena - 400 g");
  await field.press("Enter");
  await expect(dialog.getByLabel("Alimento 2 de Desayuno")).toBeFocused();
  await dialog.getByLabel("Alimento 1 de Almuerzo").fill("Pan");
  await dialog.getByRole("button", { name: "Recetas" }).click();
  await expect(page.getByPlaceholder("Buscar en mis comidas")).toBeVisible();
  await page.getByRole("button", { name: "Texto", exact: true }).click();
  await expect(dialog.getByLabel("Alimento 1 de Almuerzo")).toHaveValue("Pan");
  await expect(field).toHaveValue("Avena - 400 g");
  await field.focus();
  await dialog
    .getByRole("button", { name: "Revisar alimentos de Desayuno" })
    .click();
  await expect(page.getByLabel("Buscar alimentos")).toHaveValue(
    "400 g de Avena",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Volver" })
    .click();
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(pinned).toHaveCount(0);
  await noOverflow(page);
});

test("el diario personal muestra los cuatro totales al fijarse la semana aunque no tenga metas", async ({
  page,
}, info) => {
  await setup(
    page,
    "Admin",
    "nutricion",
    {},
    {
      ...nutritionPlan,
      content: {
        meals: [
          ...meals,
          { ...breakfast, mealId: "snack", name: "Merienda" },
        ].map((m) => ({ ...m, foods: [], notes: "" })),
      },
    },
  );
  await expect(
    page.getByRole("button", { name: "Agregar alimentos a Cena" }),
  ).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.classList.add("dark");
    const header = document.querySelector(".diary-calendar");
    window.scrollBy(0, header.getBoundingClientRect().top + 62);
  });
  const header = page.locator(".diary-calendar");
  await expect(header.locator(".diary-totals")).toHaveCSS("opacity", "1");
  await expect(header.locator(".diary-totals strong")).toHaveText([
    "0",
    "0 g",
    "0 g",
    "0 g",
  ]);
  await expect(
    header.locator(".diary-totals .diet-plan__macro-track"),
  ).toHaveCount(4);
  await page.screenshot({
    path: info.outputPath("short.png"),
    scale: "css",
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Agregar alimentos a Almuerzo" })
    .click();
  const dialog = page.getByRole("dialog");
  const lunch = dialog.getByLabel("Alimento 1 de Almuerzo");
  await expect(lunch).toBeFocused();
  await dialog.getByLabel("Alimento 1 de Desayuno").fill("2 huevos");
  await lunch.fill("200 g de pollo");
  await dialog
    .getByRole("button", { name: "Revisar alimentos de Almuerzo" })
    .click();
  await dialog
    .getByRole("button", { name: /Pechuga de pollo/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Agregar a Almuerzo" }).click();
  await dialog.getByRole("button", { name: "Registrar almuerzo" }).click();
  await expect(dialog.getByLabel("Alimento 1 de Desayuno")).toHaveValue(
    "2 huevos",
  );
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(page.getByRole("article", { name: "Almuerzo" })).toContainText(
    "Pechuga de pollo",
  );
  await expect(
    page.getByRole("article", { name: "Desayuno" }),
  ).not.toContainText("Pechuga de pollo");
  await expect(header.locator(".diary-totals strong").first()).toHaveText(
    "240",
  );
});

test("el atleta marca desayuno almuerzo y cena sin abrir cada alimento", async ({
  page,
}, testInfo) => {
  await setup(page, "Cliente");
  for (const name of ["Desayuno", "Almuerzo", "Cena"]) {
    const check = page.getByRole("button", { name: `Completar ${name}` });
    await expect(check).toBeEnabled();
    await check.click();
    await expect(
      page.getByRole("button", { name: `Desmarcar ${name}` }),
    ).toHaveAttribute("aria-pressed", "true");
  }
  await expect(
    page.getByRole("progressbar", { name: "Comidas completadas" }),
  ).toHaveAttribute("aria-valuenow", "3");
  await expect(page.getByText("Todas las comidas completadas")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Desmarcar Cena" }),
  ).toBeEnabled();
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "3",
  );
  await page.getByRole("button", { name: "Desmarcar Almuerzo" }).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "2",
  );
  await expect(
    page.getByRole("button", { name: "Completar Almuerzo" }),
  ).toBeEnabled();
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("daily-meal-checks.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.screenshot({
    path: testInfo.outputPath("daily-meal-checks-dark.png"),
    fullPage: true,
    animations: "disabled",
  });
});

async function addManualFood(page, mealName, foodName, quantity) {
  await page
    .getByRole("button", { name: `Agregar alimento a ${mealName}` })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Crear alimento/ }).click();
  await dialog.getByLabel("Nombre del alimento").fill(foodName);
  await dialog.getByLabel("Cantidad", { exact: true }).fill(quantity);
  await dialog.getByRole("button", { name: `Agregar a ${mealName}` }).click();
  await expect(dialog).toHaveCount(0);
}

test("el coach ve el diario oficial del alumno y conserva su registro al revisar una versión futura", async ({
  page,
}, testInfo) => {
  const activePlan = {
    ...structuredClone(nutritionPlan),
    _id: "active-diet",
  };
  const futurePlan = {
    ...structuredClone(nutritionPlan),
    _id: "next-diet",
    startsOn: "2026-10-29",
    content: {
      ...structuredClone(nutritionPlan.content),
      name: "Próximo plan",
    },
  };
  await setup(page, "Entrenador", "nutricion", {}, futurePlan, {
    coachNutrition: {
      plans: [futurePlan, activePlan],
      daily: {
        plan: { _id: activePlan._id, content: activePlan.content },
        day: { completedMealIds: [breakfast.mealId] },
        dateKey: today,
      },
      days: [
        {
          _id: "record-1",
          dateKey: today,
          completedMealIds: [breakfast.mealId],
          snapshot: activePlan.content,
        },
      ],
    },
  });
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  const diary = page.getByRole("region", { name: "Alimentación del alumno" });
  await expect(diary).toBeVisible();
  await expect(diary).toHaveClass(/diet-plan--journal/);
  await expect(diary.locator(".diary-calendar")).toBeVisible();
  await expect(diary.getByRole("heading", {name:"Almuerzo"})).toBeVisible();
  await expect(diary.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "1",
  );
  await expect(
    diary.getByRole("img", { name: "Completada: Desayuno" }),
  ).toBeVisible();
  await expect(
    diary.getByRole("img", { name: "Pendiente: Almuerzo" }),
  ).toBeVisible();
  await expect(
    diary.getByRole("button", { name: /Completar|Desmarcar/ }),
  ).toHaveCount(0);
  await expect(diary.getByText("1 porción").first()).toBeVisible();
  await noOverflow(page);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await page.screenshot({
      path: testInfo.outputPath(`coach-nutrition-${theme}.png`),
      fullPage: true,
      animations: "disabled",
    });
  }
  await page
    .getByRole("button", { name: "Última versión", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Próximo plan", exact: true }),
  ).toBeVisible();
  await expect(diary.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  await expect(diary.getByText("Desde 29 de octubre")).toBeVisible();
  await diary.getByRole("button", { name: "Día anterior" }).click();
  await expect(diary.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  const dayRequest = page.waitForRequest(request => request.url().includes("/api/nutrition/day?") &&
    new URL(request.url()).searchParams.get("athleteId") === "athlete");
  await diary.getByRole("button", { name: "Día anterior" }).click();
  await dayRequest;
  await expect(diary.getByRole("button", {name:/Agregar alimentos|Registrar /})).toHaveCount(0);
  await page.getByRole("button", { name: "Plan de hoy", exact: true }).click();
  await expect(diary.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "1",
  );
  await page
    .getByRole("button", { name: "Editar y asignar nueva versión" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Plan de comidas", exact: true }),
  ).toBeVisible();
});

test("el coach crea una dieta dividida en comidas con macros opcionales", async ({
  page,
}, testInfo) => {
  const state = await setup(page, "Entrenador");
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  await page.getByRole("button", { name: "Crear dieta" }).click();
  await expect(
    page.getByRole("heading", { name: "Plan de comidas", exact: true }),
  ).toBeVisible();
  for (const name of ["Desayuno", "Almuerzo", "Cena"]) {
    await addManualFood(
      page,
      name,
      `Preparación de ${name.toLowerCase()}`,
      "1 porción indicada",
    );
  }
  expect(state.getSaved()).toBeUndefined();
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("nutrition-editor.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Guardar y asignar dieta" }).click();
  await expect(page.getByRole("status")).toContainText("Dieta asignada");
  expect(state.getSaved().meals).toHaveLength(3);
  expect(state.getSaved().meals[0].foods[0].calories).toBeNull();
  const diary = page.getByRole("region", { name: "Alimentación del alumno" });
  await expect(diary.getByRole("article")).toHaveCount(3);
  await expect(diary.getByRole("article", { name: "Desayuno" })).toContainText(
    "Preparación de desayuno",
  );
});

test("el coach busca por texto varios alimentos sin registrarlos como consumidos", async ({ page }, testInfo) => {
  const state = await setup(page, "Entrenador");
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  await page.getByRole("button", { name: "Crear dieta" }).click();
  await page.getByRole("button", { name: "Agregar alimento a Almuerzo" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Texto" }).click();
  await dialog.getByLabel("Alimento 1 de Almuerzo").fill("5 huevos y 200 g de pollo");
  await page.screenshot({ path: testInfo.outputPath("coach-text.png"), scale: "css" });
  await dialog.getByRole("button", { name: "Revisar alimentos de Almuerzo" }).click();
  await expect(dialog.getByText("1 de 2")).toBeVisible();
  await dialog.getByRole("button", { name: /Huevo.*Crudo/ }).click();
  await expect(dialog.getByLabel("Cantidad", { exact: true })).toHaveValue("5");
  await dialog.getByRole("button", { name: "Agregar a Almuerzo" }).click();
  await expect(dialog.getByText("2 de 2")).toBeVisible();
  await expect(dialog.getByLabel("Buscar macros · Almuerzo")).toHaveValue("200 g de pollo");
  await dialog.getByRole("button", { name: /Pechuga de pollo/ }).click();
  await dialog.getByRole("button", { name: "Agregar a Almuerzo" }).click();
  const lunch = page.getByRole("region", { name: "Almuerzo" });
  await expect(lunch.getByRole("listitem")).toHaveCount(2);
  await expect(lunch).toContainText("200 g");
  expect(state.getSaved()).toBeUndefined();
});

test("escribir 200g de pollo trae los macros y cambiar gramos los recalcula", async ({
  page,
}, testInfo) => {
  const state = await setup(page, "Entrenador");
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  await page.getByRole("button", { name: "Crear dieta" }).click();
  const addBreakfast = page.getByRole("button", {
    name: "Agregar alimento a Desayuno",
  });
  await addBreakfast.click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("textbox", { name: "Buscar macros · Desayuno" }),
  ).toBeFocused();
  await dialog
    .getByLabel("Buscar macros · Desayuno")
    .fill("200g de pechuga de pollo");
  await dialog.getByRole("button", { name: /Pechuga de pollo.*Crudo/ }).click();
  const quantity = dialog.getByLabel("Cantidad", { exact: true });
  await expect(quantity).toHaveValue("200 g");
  await quantity.fill("150 g");
  await expect(dialog.getByText(/Macros calculados para 150 g/)).toBeVisible();
  await expect(dialog.getByLabel("Proteínas", { exact: true })).toHaveValue(
    "33.75",
  );
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("food-macros-automatic.png"),
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await expect(addBreakfast).toBeFocused();
  await page.getByRole("button", { name: /Editar Pechuga de pollo/ }).click();
  await dialog.getByLabel("Cantidad", { exact: true }).fill("100 g");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /Editar Pechuga de pollo/ }),
  ).toContainText("150 g");
  for (const name of ["Almuerzo", "Cena"]) {
    await addManualFood(page, name, "Preparación manual", "1 porción");
  }
  await page.getByRole("button", { name: "Guardar y asignar dieta" }).click();
  await expect(page.getByRole("status")).toContainText("Dieta asignada");
  expect(state.getSaved().meals[0].foods[0]).toMatchObject({
    quantity: "150 g",
    calories: 180,
    protein: 33.75,
    nutritionSource: { grams: 150, foodId: "1234" },
  });
});

test("el coach indica cinco huevos por unidades y conserva la cantidad al asignar", async ({
  page,
}, testInfo) => {
  const state = await setup(page, "Entrenador");
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  await page.getByRole("button", { name: "Crear dieta" }).click();
  await page
    .getByRole("button", { name: "Agregar alimento a Desayuno" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Buscar macros · Desayuno").fill("huevo");
  await dialog.getByRole("button", { name: /Huevo.*Crudo/ }).click();
  await expect(
    dialog.getByRole("option", { name: /huevo grande/ }),
  ).toHaveCount(1);
  await dialog
    .getByLabel("Medida del alimento")
    .selectOption({ label: "Unidad / porción: huevo grande (50 g)" });
  await dialog.getByLabel("Cantidad", { exact: true }).fill("5");
  await expect(dialog.getByLabel("Proteínas", { exact: true })).toHaveValue(
    "30",
  );
  await expect(dialog.getByText(/5 × huevo grande/)).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("five-eggs.png"),
    fullPage: true,
  });
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await page.getByRole("button", { name: /Editar Huevo/ }).click();
  await expect(dialog.getByLabel("Cantidad", { exact: true })).toHaveValue("5");
  await page.keyboard.press("Escape");
  for (const name of ["Almuerzo", "Cena"])
    await addManualFood(page, name, "Preparación manual", "1 porción");
  await page.getByRole("button", { name: "Guardar y asignar dieta" }).click();
  await expect(page.getByRole("status")).toContainText("Dieta asignada");
  expect(state.getSaved().meals[0].foods[0]).toMatchObject({
    quantity: "5 × huevo grande",
    calories: 350,
    protein: 30,
    nutritionSource: { grams: 250, portion: { amount: 5, gramWeight: 50 } },
  });
});

test("el atleta encuentra alimentación y mensajes desde el inicio sin acceso directo", async ({
  page,
}, testInfo) => {
  await setup(page, "Cliente", "dashboard");
  const card = page.getByRole("region", { name: "Alimentación" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Abrir mi alimentación" }).click();
  await expect(
    page.getByRole("heading", { name: "Mi alimentación", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guardar y asignar dieta" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: /Buscar macros/ }),
  ).toHaveCount(0);
  const mobile = (page.viewportSize()?.width || 0) < 1024;
  if (mobile) {
    await page.getByRole("button", { name: "Más", exact: true }).click();
    const menu = page.getByRole("dialog", { name: "Menu principal" });
    await expect(
      menu.getByRole("button", { name: "Alimentación", exact: true }),
    ).toBeVisible();
    await menu.getByRole("button", { name: "Mensajes", exact: true }).click();
  } else {
    await expect(
      page.getByRole("button", { name: "Mi alimentación", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Mensajes con mi coach", exact: true })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Mensajes", exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: testInfo.outputPath("athlete-feature-navigation.png"),
    fullPage: true,
  });
});

test("el atleta independiente puede solicitar acceso de coach desde su perfil", async ({
  page,
}) => {
  await setup(page, "Cliente", "perfil", {
    trainingMode: "independent",
    assignedTrainerId: null,
  });
  await page
    .getByRole("button", { name: "Solicitar acceso como coach" })
    .click();
  await page
    .getByLabel("Tu experiencia como coach")
    .fill("Experiencia de prueba en entrenamiento");
  await page
    .getByLabel("¿Cómo piensas usar Rirfit con tus alumnos?")
    .fill("Planificar rutinas y acompañar a mis alumnos");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(
    page.getByText("Solicitud en revisión", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Alumnos", exact: true }),
  ).toHaveCount(0);
});

test("el plan mantiene el diseño claro y oscuro y conserva los cambios al reordenar comidas", async ({
  page,
}, testInfo) => {
  const plan = structuredClone(nutritionPlan);
  const foods = [
    [
      {
        name: "Avena",
        quantity: "40 g",
        calories: 150,
        protein: 5,
        carbs: 27,
        fat: 3,
      },
      {
        name: "Leche",
        quantity: "200 ml",
        calories: 100,
        protein: 7,
        carbs: 10,
        fat: 3,
      },
    ],
    [
      {
        name: "Pechuga de pollo",
        quantity: "200 g",
        calories: 240,
        protein: 45,
        carbs: 0,
        fat: 5,
      },
      {
        name: "Arroz",
        quantity: "150 g",
        calories: 195,
        protein: 4,
        carbs: 42,
        fat: 1,
      },
    ],
    [
      {
        name: "Salmón",
        quantity: "150 g",
        calories: 300,
        protein: 30,
        carbs: 0,
        fat: 20,
      },
      {
        name: "Ensalada",
        quantity: "1 plato",
        calories: 80,
        protein: 2,
        carbs: 10,
        fat: 4,
      },
    ],
  ];
  plan.content.meals.forEach((meal, index) => {
    meal.foods = foods[index];
  });
  const state = await setup(page, "Entrenador", "nutricion", {}, plan);
  await page.getByLabel("Alumno para alimentación").selectOption("athlete");
  await page
    .getByRole("button", { name: "Editar y asignar nueva versión" })
    .click();
  await expect(page.locator(".nutrition-editor .diet-meal__add")).toHaveCount(3);
  const summary = page.getByRole("region", { name: "Resumen del plan" });
  await expect(summary).toContainText("1065");
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.evaluate(() => document.documentElement.classList.add("dark"));
    await noOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath(`meal-plan-${theme}.png`),
      scale: "css",
      fullPage: true,
      animations: "disabled",
    });
  }
  await page
    .getByRole("button", { name: "Editar Desayuno", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre de la comida").fill("Primera comida");
  await dialog.getByRole("button", { name: "Bajar comida" }).click();
  const mealNames = page.locator(".nutrition-editor .diet-meal h2");
  await expect(mealNames).toHaveText(["Almuerzo", "Primera comida", "Cena"]);
  await page.getByRole("button", { name: "Agregar alimento a Cena" }).click();
  await dialog
    .getByRole("button", { name: "En este plan", exact: true })
    .click();
  await dialog.getByRole("button", { name: /Avena/ }).click();
  await dialog.getByRole("button", { name: "Agregar a Cena" }).click();
  await page.getByRole("button", { name: "Guardar y asignar dieta" }).click();
  await expect(page.getByRole("status")).toContainText("Dieta asignada");
  expect(state.getSaved().meals[1].name).toBe("Primera comida");
  expect(state.getSaved().meals[2].foods).toHaveLength(3);
});

test("dashboard personal de admin conserva su gráfica y diario tras consultar un alumno", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem(
    "coach_athlete_context", JSON.stringify({ id: "athlete", name: "Ana Alumna" }),
  ));
  await setup(page, "Admin", "dashboard", { id: "admin-own" }, nutritionPlan, {
    dashboard: {
      ownerId: "admin-own",
      activePlan: {
        _id: "training-plan", name: "Fuerza personal", status: "active",
        startDate: "2026-10-01", endDate: "2026-11-25", durationWeeks: 8,
        scheduleMode: "fixed",
        weeklySchedule: [{ dayIndex: 3, type: "rest", routineId: null }],
      },
      planning: { status: "active" },
      followUp: { missions: [] },
      routines: [],
      profile: { profile: userFor("Admin").profile },
      preference: { branch: "sopocachi", goals: {} },
      trainings: { summaries: [], details: [] },
      dailyMetrics: [],
    },
    planTrainings: [50, 55].map((weightKg, index) => ({
      _id: "t" + index, date: index ? "2026-10-22" : "2026-10-15",
      trainingPlanId: "training-plan", progressScopeId: "training-plan",
      routineId: "r1",
      exercises: [{
        exerciseId: "press", exerciseName: "Press", muscleGroup: "Pecho",
        loadType: "external", weightBasis: "total",
        sets: [{ weightKg, reps: 10, done: true }],
      }],
    })),
  });
  const graph = page.getByRole("img", { name: "Rendimiento de Fuerza personal" });
  await expect(graph).toBeVisible();
  await expect(page.getByRole("region", { name: "Alimentación" })).toBeVisible();
  await graph.scrollIntoViewIfNeeded();
  await page.screenshot({ scale: "css", path: testInfo.outputPath("admin-graph.png") });
  await page.getByRole("button", { name: "Abrir mi alimentación" }).click();
  await expect(page.getByLabel("Alumno para alimentación")).toHaveValue("");
});

test("Admin registra su desayuno manualmente sin elegir ni modificar a un alumno", async ({
  page,
}) => {
  const state = await setup(
    page,
    "Admin",
    "dashboard",
    {},
    {
      ...nutritionPlan,
      content: {
        ...nutritionPlan.content,
        meals: [{ ...breakfast, foods: [] }],
      },
    },
  );
  const personal = page.getByRole("region", { name: "Alimentación" });
  await expect(personal).toBeVisible();
  await expect(personal.getByRole("progressbar")).toHaveCount(0);
  await expect(personal).toContainText("0 kcal");
  await personal.getByRole("button", { name: "Definir metas" }).click();
  const targets = page.getByRole("dialog", { name: "Mis metas diarias" });
  await targets.getByLabel("Calorías").fill("2000");
  await targets.getByLabel("Proteínas").fill("120");
  await targets.getByRole("button", { name: "Guardar metas" }).click();
  await expect(personal.getByRole("progressbar")).toHaveCount(2);
  await personal.getByRole("button", { name: "Abrir mi alimentación" }).click();
  const student = page.getByLabel("Alumno para alimentación");
  await expect(student).toHaveValue("");
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Buscar", exact: true })
    .click();
  await page.getByRole("button", { name: "Creados" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Crear alimento/ }).click();
  await dialog.getByLabel("Nombre del alimento").fill("Tortilla");
  await dialog.getByLabel("Cantidad", { exact: true }).fill("2 huevos");
  await dialog.getByText("Editar calorías y macros").click();
  await dialog.getByLabel("Calorías", { exact: true }).fill("150");
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await dialog.getByRole("button", { name: "Registrar desayuno" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toBeVisible();
  await expect(page.getByText("Tortilla", { exact: true })).toBeVisible();
  const check = page.getByRole("button", {
    name: "Registrar Tortilla en Desayuno",
  });
  const kcal = page.locator(".diet-plan__energy-copy strong");
  await expect(kcal).toHaveText("150");
  await check.click();
  await expect(kcal).toHaveText("0");
  await page.reload();
  await page.getByRole("button", { name: "Abrir mi alimentación" }).click();
  await expect(check).toHaveAttribute("aria-pressed", "false");
  await check.click();
  await expect(kcal).toHaveText("150");
  await expect(student).toHaveValue("");
  expect(state.getSaved()).toBeUndefined();
});

test("el atleta registra la foto en su desayuno, corrige la porción y recupera el plan al eliminar", async ({
  page,
}, info) => {
  await setup(page, "Cliente");
  await page.route("**/api/nutrition/analyze", (route) =>
    route.fulfill({
      json: {
        foods: [
          {
            name: "Arroz",
            position: { x: 55, y: 40 },
            quantity: "150 g",
            calories: 195,
            protein: 4.5,
            carbs: 42,
            fat: 0.5,
            nutritionSource: {
              provider: "photo",
              grams: 150,
              per100g: { calories: 130, protein: 3, carbs: 28, fat: 0.3 },
            },
          },
        ],
      },
    }),
  );
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  await page.screenshot({
    path: info.outputPath("options.png"),
    scale: "css",
    animations: "disabled",
  });
  await page.getByRole("button", { name: /^Escáner/ }).click();
  const dialog = page.getByRole("dialog");
  const analysis = page.waitForRequest("**/api/nutrition/analyze");
  await dialog
    .locator("input[type=file]")
    .last()
    .setInputFiles("public/images/nutrition/breakfast.webp");
  expect((await analysis).postDataJSON()).toMatchObject({
    mealId: breakfast.mealId,
    dateKey: today,
    image: expect.stringMatching(/^data:image\/jpeg;base64,/),
  });
  await expect(dialog.getByText("195 kcal").first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("scan.png"), scale: "css" });
  await dialog.getByRole("button", { name: "Editar Arroz en la foto" }).click();
  await dialog.getByLabel("Peso (g)", { exact: true }).fill("200");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog.getByText("260 kcal").first()).toBeVisible();
  await dialog.getByRole("button", { name: "Registrar desayuno" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".diet-meal__meta").first()).toContainText("260");
  await page.screenshot({
    path: info.outputPath("registered.png"),
    scale: "css",
  });
  await page.getByRole("button", { name: "Desmarcar Desayuno" }).click();
  await dialog.getByRole("button", { name: "Eliminar registro" }).click();
  await expect(page.locator(".diet-meal__meta").first()).toContainText("400");
});

test("las etiquetas del plato se mantienen separadas y el calendario muestra los días registrados", async ({
  page,
}, info) => {
  await setup(page, "Cliente");
  await page.route("**/api/nutrition/analyze", (route) =>
    route.fulfill({
      json: {
        foods: [
          {
            name: "Pollo",
            position: { x: 35, y: 65 },
            quantity: "150 g",
            calories: 248,
            protein: 46,
            carbs: 0,
            fat: 5,
          },
          {
            name: "Brócoli",
            position: { x: 80, y: 50 },
            quantity: "100 g",
            calories: 35,
            protein: 3,
            carbs: 7,
            fat: 0,
          },
          {
            name: "Arroz",
            position: { x: 38, y: 23 },
            quantity: "150 g",
            calories: 195,
            protein: 4,
            carbs: 42,
            fat: 1,
          },
        ],
      },
    }),
  );
  await page.getByRole("button", { name: "Completar Desayuno" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Desayuno" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Agregar alimentos a Almuerzo" })
    .click();
  await page.getByRole("button", { name: /^Escáner/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Elegir de la galería")
    .setInputFiles("public/images/nutrition/lunch.webp");
  await expect(dialog.getByText("3 alimentos detectados")).toBeVisible();
  await expect(dialog.locator(".plate-tag")).toHaveCount(3);
  const overlaps = await dialog.locator(".plate-tag").evaluateAll((nodes) => {
    const rects = nodes.map((node) => node.getBoundingClientRect());
    return rects.some((a, i) =>
      rects
        .slice(i + 1)
        .some(
          (b) =>
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom,
        ),
    );
  });
  expect(overlaps).toBe(false);
  await page.screenshot({
    path: info.outputPath("plate.png"),
    scale: "css",
    animations: "disabled",
  });
  const save = page.waitForRequest(
    (req) => req.method() === "PATCH" && req.url().endsWith("/nutrition/day"),
  );
  await dialog.getByRole("button", { name: "Registrar almuerzo" }).click();
  expect(
    (await save).postDataJSON().foods.some((f) => f.position || f.inPhoto),
  ).toBe(false);
  await expect(
    page.getByRole("button", { name: "Desmarcar Almuerzo" }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: info.outputPath("diary.png"),
    scale: "css",
    animations: "disabled",
  });
  await page.getByRole("button", { name: /jueves.*29/ }).click();
  await expect(
    page.getByRole("button", { name: /miércoles.*28.*con registros/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hoy", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Almuerzo" }),
  ).toBeVisible();
  await noOverflow(page);
});

test("la cámara se detiene al salir del escáner y al capturar la cena", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(10);
      const paint = () => {
        if (!stream.active) return;
        ctx.fillStyle = "#465747";
        ctx.fillRect(0, 0, 640, 480);
        requestAnimationFrame(paint);
      };
      paint();
      window.testCamera = stream;
      return stream;
    };
  });
  await setup(page, "Cliente");
  await page.route("**/api/nutrition/analyze", (route) =>
    route.fulfill({
      json: {
        foods: [
          {
            name: "Pan",
            quantity: "60 g",
            calories: 160,
            protein: 6,
            carbs: 28,
            fat: 2,
          },
        ],
      },
    }),
  );
  const dialog = page.getByRole("dialog");
  const shoot = dialog.locator("button.meal-shutter");
  async function open() {
    await page
      .getByRole("button", { name: "Agregar alimentos a Cena" })
      .click();
    await page.getByRole("button", { name: /^Escáner/ }).click();
    await expect(shoot).toBeVisible();
  }
  await open();
  await page.screenshot({ path: info.outputPath("camera.png"), scale: "css" });
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect
    .poll(() => page.evaluate(() => window.testCamera.active))
    .toBe(false);
  await dialog.getByRole("button", { name: "Escáner" }).click();
  await shoot.click();
  await expect(
    dialog.getByRole("button", { name: "Registrar cena" }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.testCamera.active))
    .toBe(false);
  await dialog.getByRole("button", { name: "Registrar cena" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar Cena" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Completar Desayuno" }),
  ).toBeVisible();
});

test("si el análisis falla se puede continuar manualmente sin completar la comida", async ({
  page,
}) => {
  await setup(page, "Cliente");
  await page.route("**/api/nutrition/analyze", (route) =>
    route.fulfill({
      status: 422,
      json: { message: "No se reconocieron alimentos." },
    }),
  );
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  await page.getByRole("button", { name: /^Escáner/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .locator("input[type=file]")
    .last()
    .setInputFiles("public/images/nutrition/breakfast.webp");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "Registrar manualmente" }).click();
  await expect(dialog.getByLabel("Buscar alimentos")).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Completar Desayuno",
      includeHidden: true,
    }),
  ).toHaveCount(1);
});

test("el buscador calcula por unidad y respeta el peso indicado", async ({
  page,
}) => {
  await setup(page, "Cliente");
  await page.route("**/api/nutrition/foods/search?*", (route) => {
    const grams = new URL(route.request().url()).searchParams
      .get("q")
      .startsWith("200")
      ? 200
      : 100;
    const per100g = { calories: 240, protein: 10, carbs: 45, fat: 3 };
    const foods = ["Pan blanco", "Pan integral"].map((name, i) => ({
      name,
      quantity: grams + " g",
      calories: grams * 2.4,
      protein: grams * 0.1,
      carbs: grams * 0.45,
      fat: grams * 0.03,
      nutritionSource: {
        provider: "usda",
        foodId: String(100 + i),
        description: name,
        grams,
        per100g,
      },
      suggestedPortion: { label: "rebanada", gramWeight: i ? 36 : 28 },
    }));
    return route.fulfill({ json: { foods } });
  });
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Buscar", exact: true }).click();
  const input = dialog.getByLabel("Buscar alimentos");
  await input.fill("200 g de pan");
  await expect(
    dialog.getByRole("button", { name: /Pan integral/ }),
  ).toContainText("200 g");
  await expect(
    dialog.getByRole("button", { name: /Pan integral/ }),
  ).toContainText("480 kcal");
  await input.fill("Pan");
  const row = dialog.getByRole("button", { name: /Pan blanco/ });
  await expect(row).toContainText("1 rebanada (28 g)");
  await expect(row).toContainText("67 kcal");
  await row.click();
  await dialog.getByLabel("Cantidad", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await expect(dialog.getByText("202 kcal", { exact: true })).toBeVisible();
  const save = page.waitForRequest(
    (req) => req.method() === "PATCH" && req.url().endsWith("/nutrition/day"),
  );
  await dialog.getByRole("button", { name: "Registrar desayuno" }).click();
  expect((await save).postDataJSON().foods[0]).toMatchObject({
    name: "Pan blanco",
    quantity: "3 × rebanada",
    calories: 201.6,
    nutritionSource: { grams: 84, portion: { amount: 3, gramWeight: 28 } },
  });
});

test("el buscador muestra porciones compactas y mantiene el contexto al volver", async ({
  page,
}, info) => {
  await setup(page, "Cliente");
  const food = (name, quantity, calories, i) => ({
    name,
    quantity,
    calories,
    protein: 1,
    carbs: 2,
    fat: 3,
    nutritionSource: {
      provider: "usda",
      foodId: String(1000 + i),
      grams: 100,
      description: name,
      per100g: { calories, protein: 1, carbs: 2, fat: 3 },
    },
  });
  const recent = [
    ["Avena", "400 g", 1516],
    ["Plátano", "1 mediano (130 g)", 116],
    ["Arroz", "200 g", 260],
    ["Carne", "100 g", 215],
    ["Pechuga de pollo", "100 g", 120],
    ["Pan", "3 unidades (180 g)", 493],
    ["Panqueques", "210 g", 489],
    ["Pan de avena", "60 g", 110],
  ].map(([name, quantity, kcal], i) => food(name, quantity, kcal, i));
  await page.route("**/api/nutrition/recent", (r) =>
    r.fulfill({
      json: { meals: [{ name: "Almuerzo", dateKey: today, foods: recent }] },
    }),
  );
  await page.route("**/api/nutrition/foods/search?*", (r) =>
    r.fulfill({
      json: {
        foods: [
          "Pan",
          "Pan francés",
          "Pan blanco",
          "Pan amasado",
          "Pan de molde integral",
          "Pan con semillas",
          "Pan de avena",
        ].map((name, i) => food(name, "100 g", 260 + i, 20 + i)),
      },
    }),
  );
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page
    .getByRole("button", { name: "Agregar alimentos a Desayuno" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /^Avena/ })).toBeVisible();
  await page.screenshot({
    path: info.outputPath("foods.png"),
    scale: "css",
    animations: "disabled",
  });
  await dialog.getByLabel("Buscar alimentos").fill("Pan");
  await expect(dialog.getByText("Pan francés")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("query.png"),
    scale: "css",
    animations: "disabled",
  });
  await dialog.getByText("Pan francés").click();
  await page.screenshot({
    path: info.outputPath("quantity.png"),
    scale: "css",
    animations: "disabled",
  });
  await dialog.getByRole("button", { name: "Favorito", exact: true }).click();
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog.getByLabel("Buscar alimentos")).toHaveValue("Pan");
  await dialog.getByRole("button", { name: "Favoritos" }).click();
  await expect(dialog.getByText("Pan francés")).toBeVisible();
  await dialog.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await dialog.getByRole("button", { name: "Escáner" }).click();
  await dialog.getByRole("button", { name: "Código de barras" }).click();
  await dialog.getByLabel("Número del código").fill("0123456789012");
  await dialog.getByRole("button", { name: "Buscar" }).click();
  await expect(dialog.getByLabel("Buscar alimentos")).toHaveValue(
    "0123456789012",
  );
  await dialog.getByRole("button", { name: "Texto" }).click();
  await dialog.getByLabel("Alimento 1 de Desayuno").fill("Pan");
  await dialog.getByRole("button", { name: /Revisar alimentos/ }).click();
  await dialog.getByText("Pan francés").click();
  await dialog.getByRole("button", { name: "Agregar a Desayuno" }).click();
  await expect(dialog.getByText("Pan francés")).toBeVisible();
  await noOverflow(page);
});
