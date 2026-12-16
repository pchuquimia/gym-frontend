import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/La_Paz" });
const today = "2026-10-29";
async function openPending(page) {
  await page.getByRole("button", { name: /registros? pendientes? hoy/ }).click();
  return page.getByRole("dialog", { name: "Pendientes de hoy" });
}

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

async function openDashboard(page, missions, initialPage = "dashboard", role = "Cliente", trainings = []) {
  await page.clock.install({ time: new Date(`${today}T16:00:00Z`) });
  const user = {
    id: "athlete",
    name: "Atleta",
    role,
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
    else if (path === "/api/trainings") body = { items: trainings };
    else if (path === "/api/weigh-ins" || path === "/api/assessments/final")
      return route.fallback();
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await page.goto("/");
  return snapshot;
}

for (const [id, title] of [
  ["admin_sesiones", "Historial de sesiones"],
  ["editor_historial", "Editor de ejercicios"],
  ["coach_admin", "Coaches y atletas"],
  ["evaluacion_final", "Evaluación final"],
]) {
  test(`${title} conserva su encabezado y deja el tema en la navegación`, async ({ page }, info) => {
    if (id === "admin_sesiones" && info.project.name.includes("mobile")) {
      await page.setViewportSize({ width: 320, height: 800 });
    }
    await openDashboard(page, [], id, "Admin");
    const content = page.locator(".mobile-app-content");
    await expect(
      content.getByRole("heading", { name: title, exact: true, level: 1 }),
    ).toBeVisible();
    await expect(content.getByRole("button", { name: "Abrir menu principal" })).toHaveCount(0);
    await expect(content.getByRole("button", { name: /Activar modo/ })).toHaveCount(0);
    if (id === "admin_sesiones") {
      const create = content.getByRole("button", { name: "Nueva sesión" });
      const search = content.getByRole("textbox", { name: "Buscar sesión por rutina o fecha" });
      const filter = content.getByRole("button", { name: "Opciones de filtro" });
      await expect(create).toHaveText("Nueva sesión");
      await expect(search).toHaveAttribute("placeholder", "Buscar sesión");
      await expect(content.getByText("Historial", { exact: true })).toHaveCount(0);
      await expect(create).toBeInViewport({ ratio: 1 });
      await expect(search).toBeInViewport({ ratio: 1 });
      const corners = await filter.evaluate((element) => getComputedStyle(element).borderRadius);
      await page.evaluate(() => document.documentElement.classList.toggle("dark"));
      await expect(filter).toHaveCSS("border-radius", corners);
    }
    if (id === "admin_sesiones" && info.project.name.includes("mobile")) {
      await page.getByRole("button", { name: "Más", exact: true }).click();
      const menu = page.getByRole("dialog", { name: "Menu principal" });
      await expect(menu.getByRole("button", { name: /Activar modo/ })).toBeVisible();
    }
  });
}

test("el administrador crea y reinicia su cuenta de prueba desde el panel", async ({ page }, info) => {
  if (info.project.name.includes("mobile")) await page.setViewportSize({ width: 360, height: 800 });
  await openDashboard(page, [], "coach_admin", "Admin");
  const created = { id: "test-athlete", email: "prueba-inicial@rirfit.invalid" };
  const replaced = { id: "fresh-athlete", email: "prueba-reiniciada@rirfit.invalid" };
  let resetCalls = 0;
  await page.route("**/api/users/test-account", (route) => route.fulfill({ json: route.request().method() === "GET"
    ? { account: null }
    : { account: created, password: "Example-password" } }));
  await page.route("**/api/users/test-account/reset", (route) => {
    resetCalls += 1;
    expect(route.request().postDataJSON()).toEqual({ accountId: created.id });
    return route.fulfill({ json: { account: replaced, password: "New-example-password" } });
  });
  await page.getByRole("button", { name: "Cuenta de prueba", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Cuenta de prueba" });
  await dialog.getByRole("button", { name: "Crear cuenta de prueba" }).click();
  await expect(dialog.getByLabel("Correo de acceso")).toHaveValue(created.email);
  await expect(dialog.getByLabel("Contraseña generada")).toHaveAttribute("type", "password");
  await dialog.getByRole("button", { name: "Reiniciar cuenta" }).click();
  await expect(dialog.getByRole("heading", { name: "¿Reiniciar la cuenta de prueba?" })).toBeVisible();
  await dialog.getByRole("button", { name: "Volver" }).click();
  expect(resetCalls).toBe(0);
  await dialog.getByRole("button", { name: "Reiniciar cuenta" }).click();
  await dialog.getByRole("button", { name: "Reiniciar cuenta" }).click();
  await expect(dialog.getByLabel("Correo de acceso")).toHaveValue(replaced.email);
  expect(resetCalls).toBe(1);
  await dialog.screenshot({ path: info.outputPath("cuenta-de-prueba.png"), animations: "disabled" });
});

test("el enlace de la cuenta de prueba abre el inicio de sesión manual", async ({ page }) => {
  let automaticLogins = 0;
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 401, json: { code: "AUTH_SESSION_MISSING" } }));
  await page.route("**/api/auth/demo/status", (route) => route.fulfill({ json: { enabled: false, roles: [] } }));
  await page.route("**/api/auth/dev-admin", (route) => {
    automaticLogins += 1;
    return route.fulfill({ status: 403, json: { error: "Acceso automático" } });
  });
  await page.goto("/?signin=manual");
  await expect(page.getByRole("textbox", { name: "Correo electrónico" })).toBeVisible();
  expect(automaticLogins).toBe(0);
});

test("Biblioteca muestra un estado vacío y su etiqueta cabe en la barra móvil", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openDashboard(page, [], "library", "Admin");
  const empty = page.getByRole("heading", { name: "No hay grupos musculares disponibles" });
  await expect(empty).toBeVisible();
  const navLabel = page.getByRole("navigation").getByText("Biblioteca", { exact: true });
  expect(await navLabel.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
  const request = page.waitForRequest((request) => new URL(request.url()).pathname.endsWith("/facets"));
  await page.getByRole("button", { name: "Actualizar catálogo" }).click();
  await request;
});

test("Imágenes y Fotos usan el mismo encabezado de detalle que Resumen diario", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  await openDashboard(page, [], "dashboard", "Admin");
  const nav = page.getByRole("navigation");
  const measure = (title) =>
    title.evaluate((element) => {
      const { x, y } = element.getBoundingClientRect();
      return { x, y, size: getComputedStyle(element).fontSize };
    });
  await nav.getByRole("button", { name: /^Resumen de sesi[oó]n$/i }).click();
  const referenceTitle = page.getByRole("heading", { name: "Resumen diario", level: 1 });
  await expect(referenceTitle).toBeVisible();
  const reference = await measure(referenceTitle);
  for (const [label, title] of [
    ["Biblioteca de Fotos", "Fotos de progreso"],
    ["Imágenes de ejercicios", "Imágenes de ejercicios"],
  ]) {
    await nav.getByRole("button", { name: label, exact: true }).click();
    const heading = page.getByRole("heading", { name: title, level: 1, exact: true });
    await expect(heading).toBeVisible();
    expect(await measure(heading)).toEqual(reference);
    const header = page.locator("header").filter({ has: heading });
    await header.getByRole("button", { name: "Volver", exact: true }).click();
    await expect(referenceTitle).toBeVisible();
  }
});

test("Pesajes abre desde el menú y muestra la tendencia y el historial", async ({ page }, info) => {
  const entries = [
    { _id: "weigh-2", dateKey: today, weightKg: 71.5 },
    { _id: "weigh-1", dateKey: "2026-10-28", weightKg: 70 },
  ];
  await page.route("**/api/weigh-ins**", (route) =>
    route.fulfill({ json: { entries, summary: { latest: entries[0], total: 2 } } }),
  );
  await openDashboard(page, [
    checkIn,
    {
      id: "weight",
      type: "weight",
      title: "Peso de seguimiento",
      subtitle: "71,5 kg registrados",
      required: true,
      completed: true,
    },
  ]);
  if (info.project.name.includes("mobile")) {
    await page.getByRole("button", { name: "Más", exact: true }).click();
    await page.getByRole("dialog", { name: "Menu principal" })
      .getByRole("button", { name: "Pesajes", exact: true }).click();
  } else {
    await page.getByRole("navigation").getByRole("button", { name: "Mis pesajes", exact: true }).click();
  }
  const pesajes = page.locator('[data-page-view="pesajes"]');
  await expect(pesajes.getByRole("heading", { name: "Pesajes", exact: true })).toBeVisible();
  await expect(pesajes.getByRole("heading", { name: "Historial reciente" })).toBeVisible();
  await expect(pesajes.getByRole("button", { name: /Editar pesaje del/ })).toHaveCount(2);
  await expect(pesajes.locator("svg").filter({ hasText: "kg" })).toBeVisible();
  await pesajes.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tu día", exact: true })).toBeVisible();

  await page.getByRole("button", { name: /Completado: Peso de seguimiento/ }).click();
  const editor = page.getByRole("dialog", { name: "Registrar peso" });
  await editor.getByRole("button", { name: "Ver historial de pesajes" }).click();
  await expect(page).toHaveURL(/\/pesajes$/);
  await expect(pesajes.getByRole("heading", { name: "Pesajes", exact: true })).toBeVisible();
  await page.reload();
  await expect(pesajes.getByRole("heading", { name: "Pesajes", exact: true })).toBeVisible();
  await expect(pesajes.getByRole("button", { name: /Editar pesaje del/ })).toHaveCount(2);
});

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
      await expect.poll(() => saved).toMatchObject({
        dateKey: "2026-10-28",
        weightKg: 71.5,
        note: "En ayunas",
      });
      await expect(page.getByRole("dialog")).toHaveCount(0);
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
    const { x, width } = await menu.boundingBox();
    return Math.round(x + width);
  }).toBe(page.viewportSize().width);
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

  await more.tap();
  const handle = menu.locator(".more-handle");
  await expect(handle).toBeInViewport();
  await handle.hover();
  const grip = await handle.boundingBox();
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 132, grip.y + grip.height / 2, { steps: 10 });
  await page.mouse.up();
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
  await expect(tracking.getByRole("button")).toHaveCount(1);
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
  await expect(tracking).toHaveCount(0);
  const dialog = await openPending(page);
  await expect(dialog.locator('img[src="/images/daily-measurements-card.webp"]')).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Check-in de bienestar|Fotos de progreso|Peso/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: /Medidas corporales/ }).click();
  await expect(page.getByRole("spinbutton", { name: /Cintura/ })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: /Brazo/ })).toBeVisible();
  await expect(
    page.getByRole("spinbutton", { name: /Pecho|Cadera|Muslo|Pantorrilla/ }),
  ).toHaveCount(0);
});

test("Pendientes agrupa las tareas del día y deja las gráficas sin banners", async ({page},info)=>{
  await openDashboard(page,[checkIn,{...photos,required:true},{id:"weight",type:"weight",title:"Peso de seguimiento",required:true},{id:"measurements",type:"measurements",title:"Medidas corporales",required:true}]);
  const reminder=page.getByRole("button",{name:"4 registros pendientes hoy"});
  await expect(reminder.locator("img")).toHaveCount(3);
  await expect(page.locator(".daily-workout")).toContainText("Hoy toca descansar");
  await expect(page.locator(".workout-series-card, .daily-plan-overview")).toHaveCount(2);
  await expect(page.locator(".workout-series-card .daily-banner, .daily-plan-overview .daily-banner")).toHaveCount(0);
  await page.evaluate(()=>document.documentElement.classList.add("dark"));
  await page.screenshot({path:info.outputPath("rest.png"),scale:"css",animations:"disabled"});
  const dialog = await openPending(page);
  await expect(dialog.locator(".daily-banner")).toHaveCount(4);
  await expect.poll(()=>dialog.locator(".daily-banner img").evaluateAll(images=>new Set(images.filter(img=>img.naturalWidth>0).map(img=>img.src)).size)).toBe(4);
  await page.screenshot({path:info.outputPath("tasks.png"),scale:"css",animations:"disabled"});
  await dialog.getByRole("button",{name:"Volver"}).click();
  await expect(reminder).toBeFocused();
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
  await expect(tracking.getByRole("button", { name: /Pendiente:/ })).toHaveCount(0);
  const completed = tracking.getByRole("button", {
    name: /Completado: Peso de seguimiento/,
  });
  await expect(tracking.getByRole("button", { name: /Fotos de progreso/ })).toHaveCount(0);
  await expect(
    completed.getByText("70 kg registrados", { exact: true }),
  ).toBeVisible();
  await expect(completed).toHaveAccessibleName(/Editar peso/);
  await expect(tracking.getByRole("status")).toHaveText(
    "1 registro guardado hoy",
  );
  await expect(completed.getByText("Completado", { exact: true })).toBeVisible();
  await expect(completed).toHaveClass(/daily-tracking-row is-completed/);
  await expect(completed.locator(".daily-tracking-row__check")).toBeVisible();
  const reminder = page.getByRole("button", { name: "1 registro pendiente hoy" });
  await expect(reminder).toBeInViewport({ ratio: 1 });
  if (testInfo.project.name.includes("mobile")) {
    const nav = await page.locator(".mobile-bottom-nav").boundingBox();
    const notice = await reminder.boundingBox();
    expect(notice.y + notice.height).toBeLessThan(nav.y);
  }
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      const mobile = testInfo.project.name.includes("mobile");
      if (mobile) await page.locator(".mobile-bottom-nav button").last().click();
      await page.getByRole("button", { name: "Activar modo oscuro" }).first().click();
      if (mobile) await page.getByRole("button", { name: "Cerrar menu principal" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    }
    await page.screenshot({ path: testInfo.outputPath(`tracking-reminder-${theme}.png`), scale: "css" });
    const dialog = await openPending(page);
    const pending = dialog.getByRole("button", { name: /Pendiente: Check-in de bienestar/ });
    await expect(pending.getByText("Responder", {exact:true})).toBeVisible();
    await expect(pending).toHaveAccessibleName(/Responder check-in/);
    await page.screenshot({path:testInfo.outputPath(`pending-${theme}.png`),scale:"css"});
    await expect(dialog.getByRole("button", { name: /Peso|Fotos/ })).toHaveCount(0);
    await expect(pending).toHaveClass(/daily-tracking-row is-pending/);
    await expect(pending.locator(".daily-tracking-row__check")).toHaveCount(0);
    await expect(pending.locator("img")).toBeVisible();
    await dialog.getByRole("button", { name: "Volver" }).click();
    const bounds = await completed.boundingBox();
    const photo = await completed.locator("img").boundingBox();
    expect(photo.width).toBeGreaterThan(60);
    expect(photo.width).toBeLessThan(bounds.width * 0.32);
    expect(photo.height).toBeCloseTo(photo.width);
    await expect(completed.getByText("Editar", {exact:true})).toBeVisible();
    expect(bounds.width).toBeGreaterThan(bounds.height * 2);
    expect(bounds.height).toBeLessThanOrEqual(132);
    expect(await completed.evaluate(el => el.scrollWidth > el.clientWidth + 1)).toBe(false);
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

test("la galería agrupa las fotos, permite recorrerlas y filtrar por vista", async ({ page }, info) => {
  await openDashboard(page, [{ ...photos, completed: true }]);
  const items = [
    { _id: "recent", date: today, type: "home", view: "front", label: "Octubre", contentUrl: "/api/photos/recent/content" },
    { _id: "earlier", date: "2026-09-29", type: "home", view: "side", label: "Septiembre", contentUrl: "/api/photos/earlier/content" },
    { _id: "oldest", date: "2026-08-29", type: "home", view: "front", label: "Agosto", contentUrl: "/api/photos/oldest/content" },
  ];
  await page.route(/\/api\/photos\?/, (route) => {
    const view = new URL(route.request().url()).searchParams.get("view");
    const filtered = view ? items.filter((photo) => photo.view === view) : items;
    return route.fulfill({ json: { items: filtered, total: filtered.length, page: 1, limit: 12 } });
  });
  await page.route("**/api/photos/*/content?**", (route) =>
    route.fulfill({ path: "public/images/daily-progress-photos-card.webp", contentType: "image/webp" }),
  );
  await page.getByRole("region", { name: "Bienestar y progreso" })
    .getByRole("button", { name: /Ver fotos/ }).click();
  await expect(page.getByRole("heading", { name: /octubre de 2026/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /septiembre de 2026/i })).toBeVisible();
  await expect(page.getByAltText("Octubre", { exact: true })).toHaveAttribute("src", /^data:image/);
  await page.screenshot({ path: info.outputPath("galeria.png"), animations: "disabled" });
  await page.getByRole("button", { name: /Abrir foto: Octubre/ }).click();
  const viewer = page.getByRole("dialog");
  await viewer.getByRole("button", { name: "Foto siguiente" }).click();
  await expect(viewer.getByRole("heading", { name: "Septiembre" })).toBeVisible();
  await viewer.getByRole("button", { name: "Comparar", exact: true }).click();
  await expect(page.getByRole("button", { name: /Seleccionar foto: Octubre/ })).toBeDisabled();
  await page.getByRole("combobox", { name: "Vista", exact: true }).selectOption("front");
  await expect(page.getByRole("button", { name: /Seleccionar foto: Octubre/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Seleccionar foto: Septiembre/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Seleccionar foto: Octubre/ }).click();
  await page.getByRole("button", { name: /Seleccionar foto: Agosto/ }).click();
  const comparison = page.getByRole("dialog", { name: "Antes y después" });
  await expect(comparison.getByRole("heading", { name: "Antes y después" })).toBeInViewport();
  await expect(comparison.getByRole("slider", { name: /Deslizar comparación/ })).toBeInViewport();
  await comparison.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(page.getByRole("button", { name: /Seleccionar foto: Octubre/ })).toHaveAttribute("aria-pressed", "true");
});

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
  await expect(dashboard.getByRole("button", { name: /Check-in de bienestar/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "1 registro pendiente hoy" })).toBeVisible();
  await expect(dashboard.getByRole("region", { name: "Registros opcionales" })).toHaveCount(0);
  await expect(dashboard.getByRole("button", { name: /Hidratación/ })).toHaveCount(0);
});

test("un atleta gratuito puede abrir el check-in que le asignó su coach", async ({
  page,
}) => {
  await openDashboard(page, [checkIn]);
  await (await openPending(page))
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
  await openPending(page);
  await expect(card).toHaveAccessibleName(/Pendiente/);
});

test("Pesajes mantiene los valores dentro de sus tarjetas y grafica el tiempo real entre registros", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  const entries = [
    { _id: "first", dateKey: "2026-10-01", weightKg: 98.5 },
    { _id: "previous", dateKey: "2026-10-28", weightKg: 99.25 },
    { _id: "latest", dateKey: today, weightKg: 104.45 },
  ];
  await page.route("**/api/weigh-ins**", (route) =>
    route.fulfill({
      json: {
        entries,
        summary: { latest: entries[2], changeKg: 5.2, streak: 2, total: 3, completedToday: true },
      },
    }),
  );
  await openDashboard(page, [], "pesajes");

  const actual = page.getByRole("article").filter({ hasText: "Actual" });
  await expect(actual).toContainText("104.45");
  const card = await actual.boundingBox();
  const unit = await actual.getByText("kg", { exact: true }).boundingBox();
  expect(unit.x + unit.width).toBeLessThanOrEqual(card.x + card.width);
  expect(await actual.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
    await actual.evaluate((el) => el.clientWidth),
  );
  expect(await actual.evaluate((article) => {
    const text = [...article.querySelector("p:last-child").childNodes]
      .find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.includes("104.45"));
    const range = document.createRange();
    range.selectNodeContents(text);
    return range.getClientRects().length;
  })).toBe(1);

  const points = page.locator("svg").filter({ hasText: "kg" }).locator("circle");
  await expect(points).toHaveCount(3);
  await expect.poll(async () => {
    const x = await points.evaluateAll((nodes) => nodes
      .map((node) => node.getBoundingClientRect().x)
      .sort((first, second) => first - second));
    return (x[1] - x[0]) / (x[2] - x[1]);
  }).toBeGreaterThan(20);
});

test("Evaluación final recupera el plan desde el servidor y admite responder con el teclado", async ({ page }) => {
  const missions = [{
    id: "final_evaluation",
    type: "final_evaluation",
    title: "Evaluación final del plan",
    planId: "plan",
    planName: "Primer bloque",
    required: true,
    completed: false,
  }, {
    id: "final_evaluation_next",
    type: "final_evaluation",
    title: "Evaluación final del plan",
    planId: "next-plan",
    planName: "Segundo bloque",
    required: true,
    completed: false,
  }];
  await page.route("**/api/assessments/final", async (route) => {
    missions[1].completed = true;
    await route.fulfill({ json: { ok: true } });
  });
  await openDashboard(page, missions, "evaluacion_final");
  await page.getByLabel("Planificación por evaluar").selectOption("next-plan");
  await expect(page.getByRole("heading", { name: "Segundo bloque" })).toBeVisible();
  const firstScore = page.getByRole("radio", { name: "1", exact: true });
  await firstScore.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "2", exact: true })).toBeChecked();
  await page.getByText("Sí", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "Sí", exact: true })).toBeChecked();

  const saved = page.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname === "/api/assessments/final",
  );
  await page.getByRole("button", { name: "Enviar evaluación" }).click();
  expect((await saved).postDataJSON()).toMatchObject({
    planId: "next-plan",
    answers: { progress: 2, goalReached: "yes" },
  });
  await expect(page.getByRole("heading", { name: "Tu día" })).toBeVisible();
});

test("Evaluación final sin plan pendiente muestra una salida antes de pedir respuestas", async ({ page }) => {
  await openDashboard(page, [], "evaluacion_final");
  await expect(page.getByRole("heading", { name: "No hay una evaluación pendiente" })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("button", { name: "Volver al inicio" }).click();
  await expect(page.getByRole("heading", { name: "Tu día" })).toBeVisible();
});

test("la evaluación enviada se puede volver a consultar aunque el próximo plan aún no esté activo", async ({ page }, info) => {
  const missions = [{
    id: "assessment-previous", type: "final_evaluation", title: "Evaluación final del plan",
    planId: "previous", planName: "Bloque de fuerza", required: true, completed: false,
  }];
  let receipt;
  await page.route("**/api/assessments/final", async (route) => {
    receipt = route.request().postDataJSON();
    missions[0].completed = true;
    await route.fulfill({ json: { ok: true } });
  });
  const snapshot = await openDashboard(page, missions);
  await page.route("**/api/assessments", (route) => route.fulfill({ json: { assessments: [receipt] } }));
  snapshot.activePlan = null;
  snapshot.planning = { status: "awaiting_plan" };
  await page.reload();
  const pending = await openPending(page);
  await pending.getByRole("button", { name: /Evaluación final del plan.*Responder evaluación/ }).click();
  await page.getByText("4", { exact: true }).click();
  await page.getByText("Sí", { exact: true }).click();
  await page.getByRole("button", { name: "Enviar evaluación" }).click();
  await expect(page.getByRole("heading", { name: "En espera de tu próximo plan" })).toBeVisible();
  const reopen = page.getByRole("button", { name: /Evaluación final del plan.*Ver mis respuestas/ });
  await expect(reopen).toBeVisible();
  await page.screenshot({ path: info.outputPath("evaluacion-enviada-en-inicio.png"), animations: "disabled" });
  await reopen.click();
  await expect(page.getByRole("heading", { name: "Bloque de fuerza" })).toBeVisible();
  await expect(page.getByText("4/5", { exact: true })).toBeVisible();
});

test("después de la evaluación inicial el atleta ve el estado y puede ir a su conversación", async ({ page }, info) => {
  if (info.project.name.includes("mobile")) await page.setViewportSize({ width: 320, height: 700 });
  const snapshot = await openDashboard(page, []);
  snapshot.activePlan = null;
  snapshot.planning = { status: "awaiting_plan" };
  await page.route("**/api/messages", (route) => route.fulfill({ json: {
    conversations: [{ peer: { id: "coach", name: "Coach" }, unread: 0 }],
  } }));
  await page.route("**/api/messages/coach", (route) => route.fulfill({ json: { messages: [] } }));
  await page.reload();
  const card = page.getByRole("region", { name: "Estado de tu plan" });
  await expect(card.getByRole("heading", { name: "Tu coach está preparando tu plan" })).toBeVisible();
  await expect(card.getByText("Evaluación enviada")).toBeVisible();
  await expect.poll(() => card.locator("img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  const messages = page.getByRole("button", { name: /Mensaje a tu coach/ });
  await expect(messages).toBeInViewport();
  expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("despues-de-la-evaluacion.png"), animations: "disabled" });
  await messages.click();
  await expect(page.getByRole("heading", { name: "Mensajes", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /Escribe/ })).toBeVisible();
});

test("Hidratación mantiene visible cada cantidad al recorrer el selector con Tab", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await openDashboard(page, [], "hidratacion");
  await page.getByRole("button", { name: "Editar", exact: true }).focus();
  const rail = await page.locator(".hydration-tracker__amounts").boundingBox();
  for (const amount of [250, 350, 500, 750, 1000]) {
    const option = page.getByRole("button", { name: `${amount} ml`, exact: true });
    await page.keyboard.press("Tab");
    await expect(option).toBeFocused();
    const button = await option.boundingBox();
    expect(button.x).toBeGreaterThanOrEqual(rail.x);
    expect(button.x + button.width).toBeLessThanOrEqual(rail.x + rail.width);
  }
  await expect(page.getByRole("button", { name: "500 ml", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
});

test("Historial de sesiones deja legibles el nombre largo y los rótulos de métricas", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  const routineName = "Espalda, bíceps y deltoides posteriores";
  await openDashboard(page, [], "admin_sesiones", "Cliente", [{
    _id: "recorded-session",
    date: "2026-10-28",
    routineName,
    durationSeconds: 3720,
    branch: "sopocachi",
    volumeBreakdown: { completedSets: 12, recordedSets: 12 },
  }]);
  const card = page.getByRole("article", { name: `Abrir rutina de ${routineName}` });
  const title = card.getByRole("heading", { name: routineName });
  await expect(title).toBeVisible();
  const labels = [title, card.getByText("Series completas"), card.getByText("Carga registrada")];

  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 850 });
    for (const label of labels) {
      await expect.poll(() => label.evaluate((element) =>
        element.scrollWidth - element.clientWidth,
      )).toBeLessThanOrEqual(1);
      await expect(label).not.toHaveCSS("text-overflow", "ellipsis");
    }
  }
  await card.getByRole("button", { name: "Opciones de la sesión" }).click();
  await expect(card.getByRole("menuitem", { name: "Eliminar sesión" })).toBeVisible();
});

for (const role of ["Admin", "Cliente", "Entrenador"]) {
  test("accesos sin scroll en el panel de " + role, async ({ page }, info) => {
    test.skip(info.project.name !== "mobile-chromium");
    await openDashboard(page, [], role === "Entrenador" ? "trainer" : "dashboard", role);
    await page.locator(".mobile-bottom-nav button").last().click();
    const menu = page.getByRole("dialog", { name: "Menu principal" });
    const nav = menu.getByRole("navigation");
    await expect(nav).toBeVisible();
    for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [568, 320]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => nav.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
      await expect(nav.getByRole("button").last()).toBeInViewport({ ratio: 1 });
      if ([320,390,568].includes(width)) await menu.screenshot({ path: info.outputPath(role + width + ".png"), scale: "css" });
    }
  });
}
