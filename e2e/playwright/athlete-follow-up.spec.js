import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/La_Paz" });
const today = "2026-10-29";
const checkIn = {
  id: "check_in",
  type: "check_in",
  title: "Check-in de bienestar",
  subtitle: "Sueño, energía y molestias",
  required: true,
  completed: false,
};
const photos = {
  id: "photos",
  type: "photos",
  title: "Fotos de progreso",
  subtitle: "1 vista pendiente",
  required: false,
  completed: false,
  views: ["front"],
};

async function openDashboard(page, missions, initialPage = "dashboard") {
  await page.clock.install({ time: new Date(`${today}T16:00:00Z`) });
  const user = {
    id: "athlete",
    name: "Atleta",
    role: "Cliente",
    isActive: true,
    trainingMode: "coach_managed",
    assignedTrainerId: "coach",
    onboarding: { status: "complete" },
    coachIntake: {
      status: "submitted",
      coachId: "coach",
      submittedAt: `${today}T12:00:00Z`,
    },
    profile: { weight: 70, gender: "female", avatarId: "gym-18" },
    entitlements: [],
    subscription: { plan: "free", effectivePlan: "free", status: "active" },
  };
  const snapshot = {
    ownerId: user.id,
    activePlan: {
      _id: "plan",
      name: "Plan del coach",
      status: "active",
      startDate: "2026-10-01",
      endDate: "2026-12-31",
      durationWeeks: 12,
      scheduleMode: "fixed",
      weeklySchedule: [{ dayIndex: 4, type: "rest" }],
    },
    planning: { status: "active" },
    followUp: { missions },
    profile: { profile: user.profile },
    routines: [],
    preference: {
      goals: {},
      branch: "sopocachi",
      allowedBranches: ["sopocachi"],
    },
    trainings: { summaries: [], details: [] },
    dailyMetrics: [],
  };
  await page.addInitScript(({ user, initialPage }) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("active_page", initialPage);
    localStorage.setItem("gym_auth_token", "test-only");
    localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
    sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
  }, { user, initialPage });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    let body = [];
    if (path === "/api/auth/me") body = { user };
    else if (path.startsWith("/api/dashboard/bootstrap")) body = snapshot;
    else if (path === "/api/auth/profile") {
      if (route.request().method() === "PATCH") {
        user.profile = { ...user.profile, ...route.request().postDataJSON() };
        snapshot.profile.profile = user.profile;
      }
      body = { profile: user.profile, security: {}, capabilities: {} };
    } else if (path === "/api/preferences") body = snapshot.preference;
    else if (path === "/api/coach/relationship")
      body = { coach: { id: "coach", name: "Coach" } };
    else if (path === "/api/notifications")
      body = { notifications: [], unread: 0 };
    else if (path === "/api/messages") body = { conversations: [] };
    else if (path === "/api/nutrition/day")
      body = { plan: null, meals: [], totals: {} };
    else if (path === "/api/check-ins/latest") body = { checkIn: null };
    else if (path === "/api/check-ins" && route.request().method() === "POST") {
      const saved = {
        ...route.request().postDataJSON(),
        athleteId: user.id,
        readinessScore: 75,
        readinessState: "ready",
      };
      snapshot.followUp.missions = snapshot.followUp.missions.map((mission) =>
        mission.type === "check_in"
          ? { ...mission, completed: true, subtitle: "Registrado hoy" }
          : mission,
      );
      body = { checkIn: saved, recommendation: "Registro completado" };
    } else if (path === "/api/measurements")
      body = { measurements: snapshot.measurementRecords || [] };
    else if (path === "/api/photos/summary")
      body = { total: 0, available: 0, missing: 0 };
    else if (path === "/api/photos")
      body = { items: [], total: 0, page: 1, limit: 12 };
    else if (path === "/api/exercises") body = { items: [], total: 0 };
    else if (path === "/api/weigh-ins" && initialPage === "pesajes")
      return route.fallback();
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await page.goto("/");
  return snapshot;
}

for (const [pageId, title] of [["medidas", "Medidas corporales"], ["pesajes", "Pesajes"]]) {
  test(`${title} usa encabezado de detalle sin menú ni selector de tema`, async ({ page }) => {
    let entry = { _id: "weigh-1", dateKey: "2026-10-28", weightKg: 70, note: "En ayunas" };
    let saved;
    await page.route("**/api/weigh-ins**", (route) => {
      if (route.request().method() !== "GET") {
        saved = route.request().postDataJSON();
        entry = { ...entry, ...saved };
        return route.fulfill({ json: entry });
      }
      return route.fulfill({ json: { entries: [entry], summary: { latest: entry, total: 1 } } });
    });
    await openDashboard(page, [], pageId);
    const shell = page.locator(`[data-active-page="${pageId}"]`);
    await expect(shell.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(shell.getByRole("button", { name: "Volver", exact: true })).toBeVisible();
    await expect(shell.getByRole("button", { name: "Abrir menu principal" })).toHaveCount(0);
    await expect(shell.getByRole("button", { name: /Activar modo/ }).filter({ visible: true })).toHaveCount(0);
    await expect(shell.locator(".mobile-bottom-nav")).toHaveCount(0);
    if (pageId === "pesajes") {
      await shell.getByRole("button", { name: /Editar pesaje del/ }).click();
      const dialog = page.getByRole("dialog", { name: "Editar pesaje" });
      await expect(dialog.getByLabel("Fecha del pesaje")).toHaveValue(entry.dateKey);
      await expect(dialog.getByLabel("Nota opcional")).toHaveValue(entry.note);
      await dialog.getByLabel("Peso actual en kilogramos").fill("71,5");
      await dialog.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(dialog).toHaveCount(0);
      expect(saved).toMatchObject({ dateKey: "2026-10-28", weightKg: 71.5, note: "En ayunas" });
      await expect(shell.getByRole("heading", { name: "Historial reciente" })).toBeVisible();
    }
  });
}

test("el menú móvil contiene el foco y lo devuelve al cerrar", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium");
  await openDashboard(page, [checkIn]);
  const more = page.getByRole("button", { name: "Más", exact: true });
  await more.focus();
  await page.keyboard.press("Enter");

  const menu = page.getByRole("dialog", { name: "Menu principal" });
  await expect(
    menu.getByRole("button", { name: "Cerrar menu principal" }),
  ).toBeFocused();
  await expect.poll(async () => {
    const { y, height } = await menu.boundingBox();
    return Math.round(y + height);
  }).toBe(page.viewportSize().height);
  const bounds = await menu.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    await menu.screenshot({ path: testInfo.outputPath(`menu-mas-${theme}.png`), animations: "disabled" });
  }
  await expect(more).toHaveCount(0);
  await menu.getByRole("button", { name: "Cerrar sesión" }).focus();
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(menu.getByRole("button", { name: "Cerrar sesión" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("el seguimiento refleja solo las tareas del coach y se actualiza al cambiar la asignación", async ({
  page,
}, testInfo) => {
  const snapshot = await openDashboard(page, [checkIn, photos]);
  const dashboard = page.getByRole("region", { name: "Tu plan del día" });
  const tracking = dashboard.getByRole("region", {
    name: "Bienestar y progreso",
  });
  await expect(tracking.getByRole("button")).toHaveCount(2);
  await expect(
    tracking.getByText("Opcional", { exact: true }),
  ).toBeVisible();
  await expect(
    dashboard.getByRole("button", { name: /Peso|Medidas/ }),
  ).toHaveCount(0);
  await tracking.screenshot({
    path: testInfo.outputPath("coach-assigned-follow-up.png"),
    animations: "disabled",
  });
  snapshot.followUp.missions = [
    {
      id: "measurements",
      type: "measurements",
      title: "Medidas corporales",
      subtitle: "Actualizar medidas",
      required: true,
      completed: false,
      fields: ["waist", "arm"],
      dueToday: false,
      nextDueDate: "2026-11-05",
    },
  ];
  await page.clock.fastForward(30_000);
  await expect(tracking).toHaveCount(0);
  snapshot.followUp.missions[0].dueToday = true;
  await page.clock.fastForward(30_000);
  await expect(tracking.getByRole("button")).toHaveCount(1);
  await expect(
    tracking.getByRole("button", { name: /Medidas corporales/ }),
  ).toBeVisible();
  await expect(
    tracking.locator('img[src="/images/daily-measurements-card.webp"]'),
  ).toBeVisible();
  await expect(
    dashboard.getByRole("button", {
      name: /Check-in de bienestar|Fotos de progreso|Peso/,
    }),
  ).toHaveCount(0);
  await tracking.getByRole("button", { name: /Medidas corporales/ }).click();
  await expect(page.getByRole("spinbutton", { name: /Cintura/ })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: /Brazo/ })).toBeVisible();
  await expect(
    page.getByRole("spinbutton", { name: /Pecho|Cadera|Muslo|Pantorrilla/ }),
  ).toHaveCount(0);
});

test("muestra registros pendientes y completados y oculta los de otra fecha", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile")) {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await openDashboard(page, [
    checkIn,
    {
      id: "weight",
      type: "weight",
      title: "Peso de seguimiento",
      subtitle: "70 kg registrados",
      required: true,
      completed: true,
    },
    { ...photos, dueToday: false, nextDueDate: "2026-11-05" },
  ]);
  const tracking = page.getByRole("region", { name: "Bienestar y progreso" });
  const pending = tracking.getByRole("button", {
    name: /Pendiente: Check-in de bienestar/,
  });
  const completed = tracking.getByRole("button", {
    name: /Completado: Peso de seguimiento/,
  });
  await expect(tracking.getByRole("button", { name: /Fotos de progreso/ })).toHaveCount(0);
  await expect(
    pending.getByText("Responder check-in", { exact: true }),
  ).toBeVisible();
  await expect(
    completed.getByText("70 kg registrados", { exact: true }),
  ).toBeVisible();
  await expect(completed).toHaveAccessibleName(/Editar peso/);
  await expect(tracking.getByRole("status")).toHaveText(
    "1 registro guardado hoy",
  );
  await expect(completed.getByText("Completado", { exact: true })).toBeVisible();
  await expect(pending.getByText("Completado", { exact: true })).toHaveCount(0);
  await expect(completed).toHaveClass(/daily-tracking-row is-completed/);
  await expect(pending).toHaveClass(/daily-tracking-row is-pending/);
  await expect(completed.locator(".daily-tracking-row__check")).toBeVisible();
  await expect(pending.locator(".daily-tracking-row__check")).toHaveCount(0);
  for (const row of [pending, completed]) {
    const photo = row.locator(".daily-tracking-row__photo img");
    await expect(photo).toBeVisible();
    const photoBounds = await photo.boundingBox();
    const dimensions = await row.boundingBox();
    expect(photoBounds.width).toBeGreaterThan(100);
    expect(photoBounds.width).toBeLessThan(dimensions.width * 0.45);
    expect(photoBounds.height).toBeCloseTo(dimensions.height - 2);
  }
  for (const card of [pending, completed]) {
    const photo = card.locator("img");
    await expect(photo).toBeVisible();
    await expect
      .poll(() =>
        photo.evaluate(
          (element) => element.complete && element.naturalWidth > 0,
        ),
      )
      .toBe(true);
  }
  const reminder = page.getByRole("button", { name: "1 registro pendiente hoy" });
  await expect(reminder).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await reminder.screenshot({
      path: testInfo.outputPath(`tracking-reminder-${theme}.png`),
      animations: "disabled",
    });
    await tracking.screenshot({
      path: testInfo.outputPath(`tracking-states-${theme}.png`),
      animations: "disabled",
    });
    for (const card of [pending, completed]) {
      const dimensions = await card.boundingBox();
      expect(dimensions.width).toBeGreaterThan(120);
      expect(dimensions.width).toBeGreaterThan(dimensions.height * 2);
      expect(dimensions.height).toBeLessThanOrEqual(132);
      const overflows = await card.evaluate(
        (element) => element.scrollWidth > element.clientWidth + 1,
      );
      expect(overflows).toBe(false);
    }
  }
});

for (const completed of [false, true]) {
  test(`la acción de fotos ${completed ? "abre la galería" : "abre la carga directamente"}`, async ({
    page,
  }) => {
    await openDashboard(page, [{ ...photos, completed }]);
    await page
      .getByRole("region", { name: "Bienestar y progreso" })
      .getByRole("button", { name: completed ? /Ver fotos/ : /Subir fotos/ })
      .click();
    if (completed) {
      await expect(
        page.getByRole("heading", { name: "Fotos de progreso", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("dialog", { name: "Añadir foto" }),
      ).toHaveCount(0);
    } else {
      await expect(
        page.getByRole("dialog", { name: "Añadir foto" }),
      ).toBeVisible();
    }
  });
}

test("editar medidas recupera los valores guardados y conserva los campos pedidos por el coach", async ({
  page,
}) => {
  const snapshot = await openDashboard(page, [
    {
      id: "measurements",
      type: "measurements",
      title: "Medidas corporales",
      subtitle: "Registradas hoy",
      completed: true,
      required: true,
      fields: ["waist", "arm"],
    },
  ]);
  snapshot.measurementRecords = [
    {
      dateKey: today,
      values: { waist: 80, arm: 32, chest: 95 },
      notes: "Registro del atleta",
    },
  ];
  await page
    .getByRole("region", { name: "Bienestar y progreso" })
    .getByRole("button", { name: /Editar medidas/ })
    .click();
  await expect(page.getByRole("spinbutton", { name: /Cintura/ })).toHaveValue(
    "80",
  );
  await expect(page.getByRole("spinbutton", { name: /Brazo/ })).toHaveValue(
    "32",
  );
  await expect(page.getByRole("spinbutton", { name: /Pecho/ })).toHaveCount(0);
});

test("el dashboard conserva las tareas del coach y oculta los registros opcionales", async ({ page }) => {
  await openDashboard(page, [checkIn]);
  const dashboard = page.getByRole("region", { name: "Tu plan del día" });
  await expect(dashboard.getByRole("button", { name: /Check-in de bienestar/ })).toBeVisible();
  await expect(dashboard.getByRole("region", { name: "Registros opcionales" })).toHaveCount(0);
  await expect(dashboard.getByRole("button", { name: /Hidratación/ })).toHaveCount(0);
});

test("un atleta gratuito puede abrir el check-in que le asignó su coach", async ({
  page,
}) => {
  await openDashboard(page, [checkIn]);
  await page
    .getByRole("region", { name: "Bienestar y progreso" })
    .getByRole("button", { name: /Check-in de bienestar/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "¿Cómo te sientes hoy?", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Esta funcionalidad requiere un plan premium", {
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Guardar estado de hoy", exact: true })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Bienestar y progreso" })
      .getByRole("button", { name: /Completado: Check-in de bienestar/ }),
  ).toBeVisible();
});

test("el peso completado desaparece a medianoche y vuelve en su próxima fecha", async ({ page }) => {
  const weight = {
    id: "weight",
    type: "weight",
    title: "Peso de seguimiento",
    required: true,
    completed: true,
    dueToday: true,
  };
  const snapshot = await openDashboard(page, [weight]);
  const card = page.getByRole("button", { name: /Peso de seguimiento/ });
  await expect(card).toHaveAccessibleName(/Completado/);

  const advanceToNextDay = async () => {
    const { delay, date } = await page.evaluate(() => {
      const now = new Date();
      const next = new Date();
      next.setHours(24, 0, 0, 0);
      return {
        delay: next.getTime() - now.getTime() + 1000,
        date: new Date(next.getTime() - next.getTimezoneOffset() * 60_000).toISOString().slice(0, 10),
      };
    });
    const request = page.waitForRequest((entry) => {
      const url = new URL(entry.url());
      return url.pathname === "/api/dashboard/bootstrap/core" && url.searchParams.get("today") === date;
    });
    await page.clock.fastForward(delay);
    await request;
  };

  snapshot.followUp.missions = [{ ...weight, completed: false, dueToday: false }];
  await advanceToNextDay();
  await expect(card).toHaveCount(0);
  snapshot.followUp.missions = [{ ...weight, completed: false, dueToday: true }];
  await advanceToNextDay();
  await expect(card).toHaveAccessibleName(/Pendiente/);
});
