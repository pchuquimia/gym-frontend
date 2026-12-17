import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/La_Paz" });
const today = "2026-10-29";
const athletes = Array.from({ length: 20 }, (_, index) => ({
  id: `athlete-${index + 1}`,
  name: `Alumno ${String(index + 1).padStart(2, "0")}`,
  email: `athlete${index + 1}@example.invalid`,
  role: "Cliente",
  trainingMode: "coach_managed",
  assignedTrainerId: "coach",
  routineCount: index < 2 ? 0 : 2,
  trainingCount: 12,
  priority: index < 3 ? "high" : "normal",
  alerts:
    index < 3 ? [{ title: "Revisar su planificación", severity: "high" }] : [],
  profile: { goal: "mantenimiento", weight: 70, height: 170 },
  lastTraining: { date: today, routineName: "Torso A" },
  adherence: { percentage: 85 },
}));

async function setup(page, initialPage, fixtures = {}) {
  await page.clock.setFixedTime(new Date(`${today}T16:00:00Z`));
  const user = {
    id: "coach",
    name: "Diego Coach",
    email: "coach@example.invalid",
    role: fixtures.role || "Entrenador",
    isActive: true,
    onboarding: { status: "complete" },
    trainingMode: "independent",
    entitlements: ["coach_portfolio"],
    subscription: {
      plan: "coach_pro",
      effectivePlan: "coach_pro",
      status: "active",
    },
  };
  let notifications = fixtures.notifications || [];
  await page.addInitScript(
    ({ user, initialPage }) => {
      if (sessionStorage.getItem("gym_dev_auto_login_disabled") === "true") return;
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem("active_page", initialPage);
      localStorage.setItem("gym_auth_token", "test-only");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
    },
    { user, initialPage },
  );
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const currentAthletes = fixtures.athletes || athletes;
    let body = {};
    if (path === "/api/auth/me") body = { user };
    else if (path === "/api/coach/portfolio")
      body = {
        athletes: currentAthletes,
        summary: {
          athletes: 20,
          attention: 3,
          sessionsThisWeek: 20,
          adherence: 85,
        },
        alerts: currentAthletes.slice(0, 3).map((athlete) => ({
          athleteId: athlete.id,
          athleteName: athlete.name,
          title: "Revisar su planificación",
          severity: "high",
        })),
      };
    else if (path === "/api/coach/athletes") body = currentAthletes;
    else if (path === "/api/coach/workflow-settings")
      body = fixtures.workflowSettings || { followUp: {} };
    else if (path.endsWith("/overview"))
      body = fixtures.overview || {
        athlete: currentAthletes.find((athlete) =>
          path.includes(`/${athlete.id}/`),
        ),
        plans: [],
        routines: [],
        recentTrainings: [],
        followUpRecords: { checkIns: [] },
      };
    else if (path.includes("/follow-up/")) {
      const type = path.split("/").at(-1);
      const params = new URL(route.request().url()).searchParams;
      const pageNumber = Number(params.get("page") || 1);
      const records = [...(fixtures.overview?.followUpRecords?.[type] || [])]
        .sort((a, b) => (b.dateKey || b.date).localeCompare(a.dateKey || a.date));
      const filtered = records.filter((record) => {
        const date = record.dateKey || record.date;
        return (!params.get("from") || date >= params.get("from")) &&
          (!params.get("to") || date <= params.get("to")) &&
          (!params.get("recordId") || record._id === params.get("recordId"));
      });
      body = { items: filtered.slice((pageNumber - 1) * 6, pageNumber * 6), total: filtered.length, page: pageNumber, limit: 6 };
    }
    else if (path === "/api/trainings" && fixtures.overview)
      body = fixtures.overview.recentTrainings;
    else if (path === "/api/check-ins" && fixtures.overview) {
      const { searchParams } = new URL(route.request().url());
      const from = searchParams.get("from");
      const to = searchParams.get("to");
      body = { checkIns: fixtures.overview.followUpRecords.checkIns.filter(({ dateKey }) =>
        (!from || dateKey >= from) && (!to || dateKey <= to),
      ) };
    }
    else if (path === "/api/coach/notifications/read") {
      notifications = notifications.map((item) => ({
        ...item,
        readAt: item.readAt || new Date().toISOString(),
      }));
      body = { ok: true };
    } else if (
      path === "/api/coach/notifications" ||
      path === "/api/notifications"
    )
      body = {
        notifications,
        unread: notifications.filter((item) => !item.readAt).length,
      };
    else if (path === "/api/messages") body = { conversations: [] };
    else if (path === "/api/auth/profile")
      body = { profile: { name: user.name }, security: {}, capabilities: {} };
    else if (path === "/api/preferences")
      body = { branch: "sopocachi", allowedBranches: ["sopocachi"], goals: {} };
    else if (path === "/api/exercises/catalog/version") body = { version: "test-coach" };
    else if (path === "/api/exercises/catalog/system") body = { items: fixtures.exercises || [] };
    else if (path === "/api/exercises/catalog/custom") body = { items: [] };
    else if (path === "/api/exercises") body = { items: [], total: 0 };
    else if (path === "/api/routines" && route.request().method() === "POST")
      body = { ...route.request().postDataJSON(), kind: "template" };
    else if (path === "/api/coach/plans") body = fixtures.assigned || [];
    else if (path === "/api/plan-templates")
      body = fixtures.planTemplates || [];
    else if (path === "/api/routines" && fixtures.overview)
      body = fixtures.overview.routines;
    else if (path === "/api/plans" && fixtures.overview)
      body = fixtures.overview.plans;
    else if (
      [
        "/api/plans/templates",
        "/api/trainings/routine-counts",
        "/api/routines",
        "/api/trainings",
        "/api/plans",
      ].includes(path)
    )
      body = [];
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await page.goto("/");
}

test("herramientas del coach en una fila sin recortar títulos", async ({ page }, testInfo) => {
  await setup(page, "trainer");
  const shortcuts = page.getByRole("region", { name: "Herramientas del coach" });
  const cards = shortcuts.getByRole("button");
  await expect(cards).toHaveCount(2);
  for (const width of [390, 320, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await shortcuts.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await shortcuts.screenshot({ path: testInfo.outputPath(`cards-${width}.png`), scale: "css" });
    const [first, second] = await Promise.all([cards.first().boundingBox(), cards.last().boundingBox()]);
    expect(first.y).toBe(second.y);
    expect(first.x + first.width).toBeLessThan(second.x);
    for (const card of await cards.all()) {
      expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
});

for (const role of ["Admin", "Entrenador"]) {
  test(`planes del equipo desde inicio coach como ${role}`, async ({ page }, testInfo) => {
    await setup(page, "trainer", {
      role,
      assigned: [{ _id: "assigned", name: "Fuerza del alumno", status: "active",
        startDate: today, durationWeeks: 5, athlete: athletes[0] }],
      overview: { routines: [], plans: [{ _id: "personal", name: "Plan personal", status: "active" }] },
    });
    await page.getByRole("button", { name: /Planificaciones Organiza sus sesiones/ }).click();
    const workspace = page.locator('[data-page-view="coach_plans"]');
    await expect(workspace.getByRole("tab", {name:"Asignados"})).toHaveAttribute("aria-selected","true");
    await expect(workspace).toContainText("Fuerza del alumno");
    await expect(workspace).not.toContainText("Plan personal");
    if (testInfo.project.name.includes("mobile")) {
      await expect(page.locator(".mobile-bottom-nav").getByRole("button", {name:"Planes"})).toHaveAttribute("aria-current", "page");
    }
    await page.screenshot({scale:"css",path:testInfo.outputPath("equipo.png")});
    await page.reload();
    await expect(workspace).toContainText("Fuerza del alumno");
    await workspace.getByText("Fuerza del alumno").click();
    await expect(page.locator('[data-page-view="coach_athletes"]')).toBeVisible();
  });
}

const noOverflow = async (page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);

test("la ficha permite gestionar sus planes, guardar un borrador y resolver avisos en contexto", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  if (mobile) await page.setViewportSize({ width: 360, height: 850 });
  const active = {
    _id: "current-plan", name: "Bloque actual", status: "active", startDate: "2026-10-26", endDate: "2026-11-01", durationWeeks: 1, scheduleMode: "fixed",
    weeklySchedule: Array.from({ length: 7 }, (_, index) => index === 0
      ? { dayIndex: 1, type: "training", routineId: "upper", sourceRoutineId: "upper", focus: "Torso" }
      : { dayIndex: index + 1, type: "rest" }),
  };
  const draft = { ...active, _id: "next-plan", name: "Bloque siguiente", status: "draft" };
  const athlete = {
    ...athletes[0], alerts: [
      { code: "plan_ending", planId: active._id, title: "La planificación finaliza pronto", detail: "3 días restantes" },
      { code: "low_adherence", title: "Adherencia semanal de 0%", detail: "0 de 1 sesiones planificadas" },
      { code: "inactive", title: "Sin sesiones registradas", detail: "Contacta al alumno para revisar su disponibilidad" },
    ],
  };
  const plans = [active, draft];
  await setup(page, "coach_athletes", {
    athletes: [athlete],
    overview: { athlete, plans, routines: [{ _id: "upper", name: "Torso", exercises: [] }], recentTrainings: [], followUpRecords: { checkIns: [] } },
  });
  await page.route(/\/api\/coach\/athletes\/athlete-1\/weekly-report\?/, (route) => route.fulfill({ json: {
    athlete,
    period: { from: "2026-10-23", to: today },
    adherence: { available: true, percentage: 0, completed: 0, target: 1 },
    missedSessions: [{ date: "2026-10-26", focus: "Torso" }],
    current: { sets: 0 }, comparison: {}, recommendation: "Revisa la disponibilidad", alerts: [],
  } }));
  await page.route("**/api/coach/athletes/athlete-1/plans", async (route) => {
    const saved = { ...route.request().postDataJSON(), _id: "saved-draft", status: "draft" };
    plans.push(saved);
    await route.fulfill({ status: 201, json: saved });
  });
  await page.locator(".coach-directory .coach-athlete-row").filter({ visible: true }).first().click();
  const profile = page.locator(".coach-athlete-profile");
  const tab = (name) => profile.getByRole("tab", { name, exact: true });
  const alerts = profile.getByRole("region", { name: "Por revisar" });
  const expandAlerts = async () => {
    const details = alerts.locator("details");
    if (await details.getAttribute("open") === null) await details.locator("summary").click();
  };
  await expect(alerts.getByLabel("3 avisos")).toBeVisible();
  await expect(alerts.getByText("3 días restantes")).toBeHidden();
  expect((await alerts.boundingBox()).height).toBeLessThan(60);
  await expandAlerts();
  await expect(alerts.getByText("3 días restantes")).toBeVisible();
  await alerts.getByRole("button", { name: /finaliza pronto/ }).click();
  await expect(tab("Plan")).toHaveAttribute("aria-selected", "true");
  await expect(profile.getByText(active.name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  if (mobile) {
    const week = profile.locator(".athlete-plan-week");
    await expect(week).toContainText("Semana 1 de 1");
    expect((await week.boundingBox()).height).toBeLessThan(42);
  }
  await profile.getByLabel("Opciones del plan").filter({ visible: true }).click();
  await expect(profile.getByRole("button", { name: "Desactivar planificación" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ scale: "css", path: testInfo.outputPath("acciones-de-plan.png"), animations: "disabled" });
  await profile.getByRole("button", { name: "Finalizar plan" }).click();
  const confirm = page.getByRole("dialog", { name: "Finalizar plan" });
  await expect(confirm).toContainText(active.name);
  await confirm.getByRole("button", { name: "Volver" }).click();
  if (!mobile) await profile.getByLabel("Opciones del plan").filter({ visible: true }).click();
  const edit = page.getByRole("dialog", { name: "Editar planificación" });
  await profile.getByRole("button", { name: "Editar plan", exact: true }).click();
  await expect(edit.locator(".quick-plan__week button")).toHaveCount(7);
  await expect(edit.getByRole("button", { name: "Lunes: Torso" })).toBeVisible();
  await edit.getByRole("button", { name: "Martes: Descanso" }).click();
  await page.getByRole("dialog", { name: "Rutina para el martes" }).getByRole("button", { name: "Torso", exact: true }).click();
  await expect(edit.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  await page.screenshot({ scale: "css", path: testInfo.outputPath("editar-semana.png") });
  await edit.getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Descartar cambios" }).click();

  if (mobile) await profile.getByText("Ver planificaciones", { exact: true }).click();
  else await profile.getByRole("button", { name: "Todas" }).click();
  await profile.getByRole("button", { name: new RegExp(draft.name) }).click();
  await expect(profile.getByText(draft.name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  if (!mobile) await profile.getByRole("button", { name: "Todas" }).click();
  await profile.getByRole("button", { name: mobile ? "Nueva planificación" : "Nueva", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Organiza tu semana" });
  await editor.getByRole("button", { name: /Lunes:/ }).click();
  await page.getByRole("button", { name: "Torso", exact: true }).click();
  await editor.getByRole("button", { name: "Detalles del plan" }).click();
  await page.getByLabel("Nombre del plan").fill("Borrador de diciembre");
  await page.getByRole("button", { name: "Listo" }).click();
  await editor.getByRole("button", { name: "Volver", exact: true }).click();
  const exit = page.getByRole("dialog", { name: "¿Guardar el borrador?" });
  await exit.getByRole("button", { name: "Guardar como borrador" }).click();
  await expect(editor).toHaveCount(0);
  await expect(profile.getByText("Borrador de diciembre", { exact: true }).filter({ visible: true }).first()).toBeVisible();

  await tab("Resumen").click();
  await expandAlerts();
  await alerts.getByRole("button", { name: /Adherencia semanal/ }).click();
  await expect(tab("Seguimiento")).toHaveAttribute("aria-selected", "true");
  await expect(profile.getByRole("region", { name: "Sesiones sin registrar" })).toContainText("Torso");
  await tab("Resumen").click();
  await expandAlerts();
  const conversation = page.waitForRequest((request) => request.url().includes("/api/messages/athlete-1"));
  await alerts.getByRole("button", { name: /Sin sesiones registradas/ }).click();
  await conversation;
});

test("muestra los avatares de mujer y hombre en cuatro perfiles completados", async ({
  page,
}, testInfo) => {
  const assigned = [
    { gender: "female", avatarId: "gym-15" },
    { gender: "female", avatarId: "gym-18" },
    { gender: "male", avatarId: "gym-05" },
    { gender: "male", avatarId: "gym-08" },
  ];
  const roster = athletes.slice(0, 4).map((athlete, index) => ({
    ...athlete,
    profile: { ...athlete.profile, ...assigned[index] },
  }));
  await setup(page, "trainer", { athletes: roster });
  const team = page.locator(".coach-home__roster");
  for (const athlete of roster) {
    const avatar = team.getByRole("img", {
      name: `Avatar deportivo de ${athlete.name}`,
      exact: true,
    });
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute(
      "data-avatar-id",
      athlete.profile.avatarId,
    );
    await expect(avatar).toHaveAttribute(
      "data-avatar-gender",
      athlete.profile.gender,
    );
    const dimensions = await avatar.evaluate(async (element) => {
      const url = getComputedStyle(element).backgroundImage.match(
        /^url\(["']?(.*?)["']?\)$/,
      )?.[1];
      const image = new Image();
      image.src = url;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    });
    expect(dimensions).toEqual([1536, 1024]);
  }
  await team.screenshot({
    path: testInfo.outputPath("coach-assigned-avatars.png"),
    animations: "disabled",
  });
});

for (const initialPage of ["trainer", "coach_athletes"]) {
  test(`sincroniza avatares en ${initialPage} al volver y mientras la vista permanece abierta`, async ({
    page,
  }) => {
    await page.clock.install();
    const fixtures = {
      athletes: athletes.map((athlete, index) =>
        index === 0
          ? {
              ...athlete,
              profile: {
                ...athlete.profile,
                gender: "female",
                avatarId: "gym-02",
              },
            }
          : athlete,
      ),
    };
    await setup(page, initialPage, fixtures);
    await expect(
      page
        .locator('[data-avatar-id="gym-02"]')
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    fixtures.athletes = fixtures.athletes.map((athlete, index) =>
      index === 0
        ? {
            ...athlete,
            profile: { ...athlete.profile, avatarId: "gym-18" },
          }
        : athlete,
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      page
        .locator('[data-avatar-id="gym-18"]')
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(page.locator('[data-avatar-id="gym-02"]')).toHaveCount(0);
    if (initialPage === "coach_athletes") {
      await page
        .locator(".coach-directory .coach-athlete-row")
        .filter({ visible: true })
        .filter({ hasText: "Alumno 01" })
        .click();
      await expect(
        page
          .getByRole("region", { name: "Ficha del alumno" })
          .locator('[data-avatar-id="gym-18"]'),
      ).toBeVisible();
    }
    fixtures.athletes = fixtures.athletes.map((athlete, index) =>
      index === 0
        ? {
            ...athlete,
            profile: { ...athlete.profile, avatarId: "gym-14" },
          }
        : athlete,
    );
    await page.clock.fastForward(30_000);
    const target =
      initialPage === "coach_athletes"
        ? page.getByRole("region", { name: "Ficha del alumno" })
        : page;
    await expect(
      target.locator('[data-avatar-id="gym-14"]').first(),
    ).toBeVisible();
  });
}

test("las notificaciones del coach presentan una lista compacta con filtros y detalle", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  const messages = [
    {
      _id: "checkin",
      type: "critical_check_in",
      title: "Check-in que requiere atención",
      message:
        "Alumno 20 reportó una disponibilidad de 28/100. Revisa su estado antes de comenzar la próxima sesión.",
      athleteId: "athlete-20",
      entityId: "407f1f77bcf86cd799439011",
      createdAt: `${today}T15:40:00Z`,
      readAt: null,
    },
    {
      _id: "intake",
      type: "intake_submitted",
      title: "Evaluación inicial recibida",
      message:
        "Alumno 19 completó su evaluación inicial con toda la información sobre su experiencia y objetivos para preparar su planificación.",
      athleteId: "athlete-19",
      createdAt: `${today}T14:00:00Z`,
      readAt: null,
    },
    {
      _id: "joined",
      type: "athlete_joined",
      title: "Nuevo alumno vinculado",
      message:
        "Alumno 18 aceptó tu invitación y debe completar su evaluación inicial.",
      athleteId: "athlete-18",
      createdAt: "2026-10-28T17:00:00Z",
      readAt: null,
    },
    {
      _id: "final",
      type: "final_assessment_submitted",
      title: "Evaluación final recibida",
      message: "Alumno 17 completó la evaluación de Fuerza y constancia.",
      athleteId: "athlete-17",
      createdAt: "2026-10-28T16:00:00Z",
      readAt: "2026-10-28T17:00:00Z",
    },
    {
      _id: "deleted",
      type: "athlete_account_deleted",
      title: "Cuenta eliminada",
      message:
        "Alumno anterior eliminó su cuenta y ya no está vinculado a tu equipo.",
      athleteId: null,
      createdAt: "2026-10-25T16:00:00Z",
      readAt: "2026-10-25T17:00:00Z",
    },
  ];
  await setup(page, "trainer", {
    notifications: messages,
    overview: {
      athlete: athletes[19], plans: [], routines: [], recentTrainings: [],
      followUpRecords: { checkIns: [{
        _id: messages[0].entityId, dateKey: today, readinessScore: 28,
        readinessState: "recover", notes: "Registro exacto del aviso",
      }] },
    },
  });
  await page
    .getByRole("button", { name: "Notificaciones, 3 sin leer", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Notificaciones",
    exact: true,
  });
  await expect(dialog.locator(".coach-notifications__item")).toHaveCount(5);
  await expect(
    dialog.getByRole("region", { name: "Hoy", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText(messages[1].message, { exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByText("Alumno 20 · 28/100", { exact: true }),
  ).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`coach-notifications-${theme}.png`),
      animations: "disabled",
    });
  }
  await dialog.getByRole("button", { name: "Sin leer 3", exact: true }).click();
  await expect(dialog.locator(".coach-notifications__item")).toHaveCount(3);
  await dialog
    .getByRole("button", { name: "Marcar todas como leídas", exact: true })
    .click();
  await expect(
    dialog.getByText("No tienes avisos sin leer.", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Todas", exact: true }).click();
  await dialog.getByRole("button", { name: /Check-in por revisar/ }).click();
  const detail = page.getByRole("dialog", {
    name: "Detalle del aviso",
    exact: true,
  });
  await expect(
    detail.getByText(messages[0].message, { exact: true }),
  ).toBeVisible();
  await detail.getByRole("button", { name: "Ver check-in", exact: true }).click();
  const checkInHistory = page.getByRole("dialog", { name: "Check-in", exact: true });
  await expect(checkInHistory.getByText("Registro exacto del aviso")).toBeVisible();
  await expect(checkInHistory.getByRole("button", { name: "Ver todo el historial" })).toBeVisible();
  await checkInHistory.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Ficha del alumno", exact: true }),
  ).toContainText("Alumno 20");
});

test("la biblioteca del coach guarda una semana reutilizable sin asignarla", async ({ page }) => {
  await setup(page, "rutinas", {
    overview: { plans: [], routines: [{ _id: "torso-base", name: "Torso base", kind: "template", exercises: [] }] },
  });
  await page.getByRole("tab", { name: "Plantillas" }).click();
  await page.getByRole("button", { name: "Nueva plantilla" }).click();
  const editor = page.getByRole("dialog", { name: "Organiza tu semana" });
  await editor.getByRole("button", { name: /Lunes:/ }).click();
  await page.getByRole("button", { name: "Torso base", exact: true }).click();
  await expect(editor.getByRole("button", { name: "Seguimiento" })).toHaveCount(0);
  const saved = [];
  await page.route("**/api/plan-templates", (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: saved });
    saved.push({ ...route.request().postDataJSON(), _id: "week-template" });
    return route.fulfill({ json: saved[0] });
  });
  await editor.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(editor).toHaveCount(0);
  expect(saved).toHaveLength(1);
  expect(saved[0].weeklySchedule[0].sourceRoutineId).toBe("torso-base");
  expect(saved[0].startDate).toBeUndefined();
});

test("crear planificación usa la semana del atleta y permite personalizar una plantilla", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, "coach_athletes", {
    exercises: [{ _id: "banca", name: "Press de banca", muscle: "Pecho", branches: ["sopocachi"] }],
    overview: {
      athlete: athletes[19],
      plans: [],
      routines: [{ _id: "torso-base", name: "Torso base", exercises: [
        { exerciseId: "press", name: "Press inclinado", sets: 3, muscle: "Pecho" },
      ] }],
      followUpRecords: { checkIns: [] },
    },
    workflowSettings: {
      followUp: {
        weight: {
          enabled: true,
          frequencyInterval: 2,
          frequencyUnit: "week",
          weekday: 5,
          required: false,
        },
        photos: { enabled: false, views: ["front"] },
        review: { enabled: true, intervalWeeks: 8, leadDays: 3 },
      },
    },
    planTemplates: [
      {
        _id: "base-template",
        name: "Fuerza base",
        durationWeeks: 6,
        weeklySchedule: Array.from({ length: 7 }, (_, index) => ({
          dayIndex: index + 1,
          type: index === 0 ? "training" : "rest",
          focus: index === 0 ? "Torso" : "",
        })),
      },
    ],
  });
  await page
    .getByPlaceholder(/Buscar (alumno|atleta)/)
    .filter({ visible: true })
    .fill("Alumno 20");
  await page
    .locator(".coach-directory .coach-athlete-row")
    .filter({ visible: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Crear plan del alumno", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Organiza tu semana",
    exact: true,
  });
  await expect(dialog.locator(".quick-plan__week button")).toHaveCount(7);
  await expect(dialog.getByRole("button", { name: "Activar plan" })).toBeDisabled();
    for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`create-plan-${theme}.png`),
      animations: "disabled",
    });
  }
  await dialog.getByRole("button", { name: /Usar una plantilla/ }).click();
  await page.getByRole("button", { name: /Fuerza base/ }).click();
  await expect(dialog.getByRole("button", { name: "Detalles del plan" })).toContainText("Fuerza base");
  await dialog.getByRole("button", { name: /Lunes:/ }).click();
  await page.getByRole("button", { name: "Descanso" }).click();
  await dialog.getByRole("button", { name: /Martes:/ }).click();
  const picker = page.getByRole("dialog", { name: "Rutina para el martes" });
  await picker.getByRole("button", { name: "Crear rutina" }).click();
  const routineEditor = page.getByRole("dialog", { name: "Nueva rutina" });
  await expect(routineEditor.getByText("Elige el enfoque de tu rutina")).toBeVisible();
  await routineEditor.getByRole("radio", { name: /Empuje/ }).click();
  await expect(routineEditor.getByRole("button", { name: "Elegir ejercicios" })).toBeEnabled();
  await routineEditor.getByRole("radio", { name: /Elegir músculos/ }).click();
  await routineEditor.getByRole("button", { name: "Pecho", exact: true }).click();
  await routineEditor.getByRole("button", { name: "Elegir ejercicios" }).click();
  await page.getByRole("button", { name: /Press de banca, Pecho/ }).click();
  await page.getByRole("button", { name: "Añadir 1 ejercicio" }).click();
  await routineEditor.getByLabel("Nombre de la rutina").fill("Pecho nuevo");
  await routineEditor.getByRole("button", { name: "Crear rutina", exact: true }).click();
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("button", { name: "Pecho nuevo", exact: true })).toBeVisible();
  await picker.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await page.screenshot({ scale: "css", path: testInfo.outputPath("personalizar-picker.png") });
  await picker.getByRole("button", { name: "Personalizar Torso base" }).click();
  const custom = page.getByRole("dialog", { name: "Personalizar rutina" });
  await expect(custom).toContainText("Press inclinado");
  await custom.getByLabel("Nombre de la rutina").fill("Torso adaptado");
  await page.screenshot({ scale: "css", path: testInfo.outputPath("personalizar-editor.png") });
  await custom.getByRole("button", { name: "Aplicar al día" }).click();
  await expect(dialog.getByRole("button", { name: "Martes: Torso adaptado" })).toContainText("Personalizada");
  await expect(dialog.getByRole("button", { name: "Lunes: Descanso" })).toBeVisible();
  await expect(dialog.getByText("Recuperación activa")).toHaveCount(0);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`plan-week-${theme}.png`),
      animations: "disabled",
    });
  }
  await dialog.getByRole("button", { name: "Seguimiento" }).click();
  const settings = page.getByRole("dialog", { name: "Seguimiento" });
  const photos = settings.locator(".plan-editor__task-photo");
  await expect(photos).toHaveCount(6);
  await expect.poll(() => photos.evaluateAll(images => images.every(image => image.naturalWidth > 0))).toBe(true);
  await expect(settings.getByRole("switch", { name: "Activar Fotos de progreso" })).toHaveAttribute("aria-checked", "false");
  await expect(settings.getByRole("button", { name: /Peso/ })).toContainText("Cada 2 semanas · Viernes");
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`plan-followup-${theme}.png`),
      animations: "disabled",
    });
  }
  await settings.getByRole("switch", { name: "Activar Peso" }).click();
  await settings.getByRole("button", { name: "Listo" }).click();
  let creations = 0;
  let activations = 0;
  let savedPlan;
  const endpoint = "**/api/coach/athletes/athlete-20/plans";
  await page.route(endpoint, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    creations += 1;
    savedPlan = route.request().postDataJSON();
    return route.fulfill({ json: { ...savedPlan, _id: "retry-plan", status: "draft" } });
  });
  await page.route(`${endpoint}/retry-plan`, (route) =>
    route.fulfill({ json: { ...savedPlan, _id: "retry-plan", status: "draft" } }),
  );
  await page.route(`${endpoint}/retry-plan/status`, (route) => {
    activations += 1;
    return activations === 1
      ? route.fulfill({ status: 503, json: { message: "No se pudo activar" } })
      : route.fulfill({ json: { ...savedPlan, _id: "retry-plan", status: "scheduled", startDate: "2026-11-05" } });
  });
  const assign = async () => {
    await dialog.getByRole("button", { name: "Activar plan", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: /(?:Activar|Programar) planificación/ });
    await expect(confirmation).toContainText("Evaluación inicial pendiente");
    await page.screenshot({ scale: "css", path: testInfo.outputPath("confirmar-plan.png") });
    await confirmation.getByRole("button", { name: /^Confirmar/ }).click();
  };
  await assign();
  const retry = page.getByRole("dialog", { name: "Activar planificación" });
  await expect(retry.getByRole("alert")).toContainText("No se pudo activar");
  await retry.getByRole("button", { name: "Confirmar y activar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Planificación programada", { exact: true }).first()).toBeVisible();
  expect(creations).toBe(1);
  expect(activations).toBe(2);
  expect(savedPlan.weeklySchedule[1]).toMatchObject({
    sourceRoutineId: "torso-base", customRoutine: { name: "Torso adaptado", exercises: [{ exerciseId: "press", sets: 3 }] },
  });
  expect(savedPlan.weeklySchedule.map((day) => day.type)).toEqual([
    "rest",
    "training",
    "rest",
    "rest",
    "rest",
    "rest",
    "rest",
  ]);
  expect(savedPlan.followUp).toMatchObject({
    useCoachDefaults: false,
    weight: { enabled: false, frequencyInterval: 2, weekday: 5 },
    photos: { enabled: false },
    review: { intervalWeeks: 8, leadDays: 3 },
  });
});

test("sesión presencial desde el resumen del alumno", async ({ page }, testInfo) => {
  if (testInfo.project.name.includes("mobile")) await page.setViewportSize({ width: 360, height: 800 });
  const athlete = athletes[19];
  const exercise = { _id: "press", name: "Press de banca", muscle: "Pecho", branches: ["sopocachi"] };
  const routine = { _id: "upper", name: "Torso A", ownerId: athlete.id, branch: "sopocachi",
    trainingPlanId: "active-plan", isAvailableForTraining: true,
    exercises: [{ exerciseId: "press", name: exercise.name, muscle: "Pecho", sets: 1 }] };
  const plan = { _id: "active-plan", name: "Fuerza", status: "active", startDate: "2026-10-26",
    endDate: "2026-11-29", durationWeeks: 5, scheduleMode: "fixed",
    weeklySchedule: [{ slotId: "thu", dayIndex: 4, type: "training", routineId: "upper" }] };
  const saved = [];
  await setup(page, "coach_athletes", { exercises: [exercise], overview: {
    athlete, plans: [plan], routines: [routine], recentTrainings: saved, followUpRecords: { checkIns: [] },
  } });
  await page.route("**/api/trainings**", async route => {
    if (new URL(route.request().url()).pathname !== "/api/trainings") return route.fallback();
    if (route.request().method() === "POST") {
      saved.push({ ...route.request().postDataJSON(), _id: "saved-session" });
      return route.fulfill({ json: saved[0] });
    }
    return route.fulfill({ json: saved });
  });
  await page.getByPlaceholder(/Buscar (alumno|atleta)/).filter({visible:true}).fill(athlete.name);
  await page.locator(".coach-directory .coach-athlete-row").filter({visible:true}).first().click();
  const register = page.getByRole("button", { name: /Torso A.*Registrar/ });
  await expect(register).toBeVisible();
  await page.screenshot({scale:"css",path:testInfo.outputPath("presencial.png")});
  await register.click();
  await expect(page.getByText("Entrenando a Alumno 20")).toBeVisible();
  await expect(page.getByText("Press de banca", {exact:true}).filter({visible:true}).first()).toBeVisible();
  await page.screenshot({scale:"css",path:testInfo.outputPath("series.png")});
  const expand = page.getByRole("button", { name: "Expandir Press de banca" }).first();
  if (await expand.isVisible()) await expand.click();
  await page.getByRole("textbox", {name:/Peso.*Press de banca, serie 1/}).fill("25");
  await page.getByRole("textbox", {name:/Repeticiones, Press de banca, serie 1/}).fill("8");
  await page.getByRole("button", {name:"Volver a Mis atletas sin cerrar la sesión"}).click();
  await expect(page.getByRole("button", {name:/Torso A.*Continuar/})).toBeVisible();
  const banner = page.locator("[data-active-training-banner]");
  await expect(banner).toContainText(athlete.name);
  await page.screenshot({scale:"css",path:testInfo.outputPath("volver.png")});
  await banner.getByRole("button", {name:/Volver al entrenamiento/}).click();
  await expect(page.getByText("Entrenando a Alumno 20")).toBeVisible();
  await expect(page.getByRole("textbox", {name:/Peso.*Press de banca, serie 1/})).toHaveValue("25");
  await expect(page.getByRole("textbox", {name:/Repeticiones, Press de banca, serie 1/})).toHaveValue("8");
  await page.getByRole("button", {name:"Completar Press de banca, serie 1"}).click();
  await page.screenshot({scale:"css",path:testInfo.outputPath("revisar.png")});
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.locator('[data-page-view="resumen_sesion"]')).toBeVisible();
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ownerId: athlete.id, routineId:"upper", trainingPlanId:"active-plan", trainingPlanSlotId:"thu"});
  expect(saved[0].exercises[0].sets[0]).toMatchObject({ weightKg: 25, reps: 8, done: true });
  await expect(page.getByRole("region", {name:"Resumen de la sesión"})).toBeVisible();
  await page.screenshot({scale:"css",path:testInfo.outputPath("resumen.png")});
  await expect.poll(() => page.evaluate(() => localStorage.getItem("active_training_snapshot"))).toBeNull();
  await page.goBack();
  await expect(page.locator(".coach-athlete-profile")).toContainText("Alumno 20");
  await expect(page.getByText("Entrenamiento completado", {exact:true}).first()).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test("una rutina del plan activo abre el registro con el alumno y el día seleccionados", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, "coach_athletes", {
    overview: {
      athlete: athletes[19],
      plans: [
        {
          _id: "active-plan",
          name: "Plan de fuerza",
          status: "active",
          startDate: "2026-10-26",
          endDate: "2026-11-29",
          scheduleMode: "fixed",
          weeklySchedule: [
            {
              slotId: "monday",
              dayIndex: 1,
              type: "training",
              routineId: "upper",
              focus: "Torso A",
            },
          ],
        },
      ],
      routines: [
        {
          _id: "upper",
          name: "Torso A",
          ownerId: "athlete-20",
          isAvailableForTraining: true,
          exercises: [],
        },
      ],
      recentTrainings: [],
      followUpRecords: { checkIns: [] },
    },
  });
  await page
    .getByPlaceholder(/Buscar (alumno|atleta)/)
    .filter({ visible: true })
    .fill("Alumno 20");
  await page
    .locator(".coach-directory .coach-athlete-row")
    .filter({ visible: true })
    .first()
    .click();
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  if (testInfo.project.name.includes("desktop"))
    await page.locator(".athlete-plan-catalog-card").click();
  await page
    .getByRole("button", {
      name: "Registrar entrenamiento de Torso A",
      exact: true,
    })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.locator('[data-page-view="registrar"]')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("active_page")))
    .toBe("registrar");
  await expect(
    page.getByRole("heading", { name: "Algo salió mal" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Torso A", { exact: true }).first(),
  ).toBeVisible();
});

test("el inicio del coach mantiene veinte alumnos en una lista compacta, paginada y con búsqueda", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, "trainer");
  const roster = page.getByRole("region", { name: "Alumnos del coach" });
  await expect(roster.locator(".coach-athlete-row")).toHaveCount(5);
  await expect(roster.getByRole("navigation")).toContainText("1–5 de 20");
  expect(
    (await roster.locator(".coach-athlete-row").first().boundingBox()).height,
  ).toBeLessThanOrEqual(64);
  expect((await roster.boundingBox()).height).toBeLessThanOrEqual(620);
  const hero = page.getByRole("region", { name: "Tu equipo", exact: true });
  await expect
    .poll(() => hero.locator("img").evaluate((image) => image.naturalWidth))
    .toBeGreaterThan(0);
  await roster.getByRole("button", { name: "Página siguiente" }).click();
  await expect(roster.getByRole("navigation")).toContainText("6–10 de 20");
  await roster
    .getByRole("searchbox", { name: "Buscar alumno" })
    .fill("Alumno 20");
  await expect(roster.locator(".coach-athlete-row")).toHaveCount(1);
  await expect(roster.locator(".coach-athlete-row")).toContainText("Alumno 20");
  await roster.getByRole("searchbox").fill("");
  await expect(roster.getByRole("navigation")).toContainText("1–5 de 20");
  await roster.getByRole("button", { name: "Atención", exact: true }).click();
  await expect(roster.locator(".coach-athlete-row")).toHaveCount(3);
  await roster.getByRole("button", { name: "Todos", exact: true }).click();
  for (const theme of ["light", "dark"]) {
    await page.evaluate((dark) => {
      document.documentElement.classList.toggle("dark", dark);
      window.scrollTo(0, 0);
    }, theme === "dark");
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`coach-home-${theme}.png`),
      fullPage: true,
      animations: "disabled",
    });
  }
  await page.getByRole("button", { name: "3 alumnos por revisar" }).click();
  const pending = page.getByRole("dialog", { name: "Alumnos por revisar" });
  await expect(pending.locator(".coach-athlete-row")).toHaveCount(3);
  await expect(pending.locator(".coach-athlete-row").first()).toContainText("Revisar su planificación");
  await page.screenshot({ scale: "css", path: testInfo.outputPath("coach-pending.png") });
  await pending.locator(".coach-athlete-row").first().click();
  const profile = page.locator(".coach-athlete-profile");
  await profile.getByRole("tab", { name: "Seguimiento" }).click();
  await profile.getByRole("button", { name: "Volver a la vista anterior" }).click();
  await expect(profile.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  await profile.getByRole("button", { name: "Volver al inicio del coach" }).click();
  await expect(roster).toBeVisible();
  await roster.getByRole("button", { name: "Ver todos", exact: true }).click();
  await expect(page.locator(".coach-directory")).toBeVisible();
});

test("el listado completo pagina veinte alumnos y permite abrir al último desde la búsqueda", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, "coach_athletes");
  const rows = page
    .locator(".coach-directory .coach-athlete-row")
    .filter({ visible: true });
  const pagination = page
    .getByRole("navigation", { name: "Páginas de alumnos" })
    .filter({ visible: true });
  await expect(rows).toHaveCount(8);
  await expect(pagination).toContainText("1–8 de 20");
  await pagination.getByRole("button", { name: "Página siguiente" }).click();
  await expect(pagination).toContainText("9–16 de 20");
  await pagination.getByRole("button", { name: "Página siguiente" }).click();
  await expect(rows).toHaveCount(4);
  await expect(pagination).toContainText("17–20 de 20");
  for (const theme of ["light", "dark"]) {
    await page.evaluate((dark) => {
      document.documentElement.classList.toggle("dark", dark);
      window.scrollTo(0, 0);
    }, theme === "dark");
    await noOverflow(page);
    await page.screenshot({ scale: "css",
      path: testInfo.outputPath(`coach-directory-${theme}.png`),
      fullPage: true,
      animations: "disabled",
    });
  }
  const search = page
    .getByPlaceholder(/Buscar (alumno|atleta)/)
    .filter({ visible: true });
  await search.fill("Alumno 20");
  await expect(rows).toHaveCount(1);
  const failOverview = (route) => route.fulfill({ status: 503, json: { message: "Falló la conexión" } });
  await page.route("**/api/coach/athletes/athlete-20/overview?*", failOverview);
  await rows.first().click();
  await expect(page.getByRole("alert")).toContainText("Falló la conexión");
  await page.unroute("**/api/coach/athletes/athlete-20/overview?*", failOverview);
  await page.getByRole("button", { name: "Reintentar carga" }).click();

  await expect(
    page.getByRole("tablist", { name: /Informacion del (alumno|atleta)/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Algo salió mal" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Ficha del alumno" }).getByRole("heading", { name: "Alumno 20" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ver estado de la evaluación del alumno" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Seguimiento", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Seguimiento del alumno" }),
  ).toContainText("Sin registro");
  await expect(page.locator(".athlete-followup__card")).toHaveCount(5);
  await expect(page.getByText("El informe semanal llegó incompleto.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar informe" })).toBeVisible();
  await noOverflow(page);
});

test("cada tarjeta de evolución abre registros en filas y columnas", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  const overview = {
    athlete: athletes[19],
    plans: [
      {
        _id: "strength-plan",
        name: "Fuerza base",
        status: "active",
        startDate: "2026-10-01",
        endDate: "2026-12-31",
        durationWeeks: 12,
        weeklySchedule: [],
      },
    ],
    routines: [],
    recentTrainings: [],
    followUpRecords: {
      checkIns: [
        {
          _id: "check",
          dateKey: today,
          readinessScore: 82,
          readinessState: "ready",
          sleep: 4,
          energy: 4,
          stress: 2,
          soreness: 1,
          motivation: 5,
          jointPain: 1,
          painAreas: ["hombro"],
          notes: "Molestia leve después de entrenar",
        },
      ],
      weights: Array.from({ length: 8 }, (_, index) => ({
        _id: `weight-${index}`,
        dateKey: `2026-10-${String(29 - index).padStart(2, "0")}`,
        weightKg: 74 + index * 0.2,
        note: "Registro al despertar",
        source: "self",
      })),
      measurements: [
        {
          _id: "measure",
          dateKey: today,
          values: {
            waist: 80,
            chest: 98,
            hips: 95,
            arm: 32,
            thigh: 55,
            calf: 36,
          },
          notes: "Sin ajustar la cinta",
        },
      ],
      photos: [
        {
          _id: "shared-photo",
          date: today,
          view: "front",
          label: "Primera semana",
          contentStatus: "available",
        },
      ],
      assessments: [
        {
          _id: "assessment",
          dateKey: today,
          planId: "strength-plan",
          answers: {
            progress: 4,
            goalReached: "partly",
            pain: "Sin molestias al caminar",
            feedback: "Me siento más fuerte y con energía",
            availabilityChanged: true,
          },
        },
      ],
    },
  };
  await setup(page, "coach_athletes", { overview });
  await page.route("**/api/photos/shared-photo/content**", (route) =>
    route.fulfill({
      path: "public/images/daily-progress-photos-card.webp",
      contentType: "image/webp",
    }),
  );
  await page
    .getByPlaceholder(/Buscar (alumno|atleta)/)
    .filter({ visible: true })
    .fill("Alumno 20");
  await page
    .locator(".coach-directory .coach-athlete-row")
    .filter({ visible: true })
    .first()
    .click();
  await page.getByRole("tab", { name: "Seguimiento", exact: true }).click();
  const weightCard = page.getByRole("button", {
    name: "Ver historial de peso",
    exact: true,
  });
  await expect(weightCard).toContainText("74 kg");
  await expect(weightCard).toContainText("8 pesajes");
  await expect(weightCard).toContainText("Último:");
  for (const [category, highlight] of [
    ["check-in", "Listo para entrenar"],
    ["medidas", "Cintura · 80 cm"],
    ["fotos de progreso", "1 foto compartida"],
    ["evaluación final", "Fuerza base"],
  ]) {
    await expect(page.getByRole("button", { name: `Ver historial de ${category}`, exact: true })).toContainText(highlight);
  }
  await expect(weightCard.locator("p, .athlete-followup__open")).toHaveCount(0);
  const cardHeight = (await weightCard.boundingBox()).height;
  expect(cardHeight).toBeLessThanOrEqual(165);
  await page
    .locator(".athlete-followup__grid")
    .screenshot({
      path: testInfo.outputPath("compact-evolution-cards.png"),
      animations: "disabled",
    });
  for (const [label, title, expected] of [
    ["check-in", "Check-in", "82 / 100"],
    ["peso", "Peso", "74 kg"],
    ["medidas", "Medidas", "80 cm"],
    ["fotos de progreso", "Fotos de progreso", "Frontal"],
    ["evaluación final", "Evaluación final", "Fuerza base"],
  ]) {
    await page
      .getByRole("button", { name: `Ver historial de ${label}`, exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: title, exact: true });
    const narrow = testInfo.project.name.includes("mobile");
    const recordsList = narrow ? dialog.getByRole("list", { name: /Registros de/ }) : dialog.getByRole("table");
    const rows = recordsList.getByRole(narrow ? "listitem" : "row");
    const headerRows = narrow ? 0 : 1;
    await expect(recordsList).toBeVisible();
    await expect(narrow ? recordsList.getByText(expected, { exact: false }).first()
      : recordsList.getByRole("cell", { name: expected, exact: true }).first()).toBeVisible();
    if (label === "peso") {
      await expect(rows).toHaveCount(6 + headerRows);
      await expect(dialog.getByLabel("Desde", { exact: true })).toBeHidden();
      await dialog.getByText("Filtrar registros", { exact: true }).click();
      await dialog.getByLabel("Desde", { exact: true }).fill("2026-10-29");
      await expect(rows).toHaveCount(1 + headerRows);
      await dialog.getByRole("button", { name: "Quitar filtros" }).click();
      await dialog.getByText("Filtrar registros", { exact: true }).click();
      await expect(dialog.getByLabel("Desde", { exact: true })).toBeHidden();
      await dialog
        .getByRole("button", { name: "Más registros", exact: true })
        .click();
      await expect(rows).toHaveCount(2 + headerRows);
      await dialog
        .getByRole("button", {
          name: "Registros anteriores de la lista",
          exact: true,
        })
        .click();
    }
    if (label === "fotos de progreso") {
      await expect(
        dialog.getByRole("img", { name: /Vista frontal/ }),
      ).toBeVisible();
      await dialog.getByRole("button", { name: /Ampliar foto/ }).click();
      await expect(dialog.locator(".followup-photo-large")).toBeVisible();
      await expect(dialog.locator(".followup-photo-large")).toHaveJSProperty(
        "complete",
        true,
      );
      await dialog
        .getByRole("button", { name: "Volver a registros", exact: true })
        .click();
    } else {
      await dialog
        .getByRole("button", { name: /Ver registro del/ })
        .first()
        .click();
      await expect(dialog.locator(".followup-record-fields")).toBeVisible();
      const fieldsBounds = await dialog
        .locator(".followup-record-fields")
        .boundingBox();
      const tableBounds = await dialog
        .locator(narrow ? "ul[aria-label^='Registros de']" : ".followup-detail-table")
        .boundingBox();
      expect(fieldsBounds.x).toBeGreaterThanOrEqual(tableBounds.x);
      expect(fieldsBounds.x + fieldsBounds.width).toBeLessThanOrEqual(
        tableBounds.x + tableBounds.width + 1,
      );
      if (label === "check-in")
        await expect(
          dialog.getByText("Molestia leve después de entrenar"),
        ).toBeVisible();
      if (label === "evaluación final")
        await expect(
          dialog.getByText("Me siento más fuerte y con energía"),
        ).toBeVisible();
    }
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (dark) => document.documentElement.classList.toggle("dark", dark),
        theme === "dark",
      );
      await noOverflow(page);
      await dialog.screenshot({
        path: testInfo.outputPath(`followup-${label}-${theme}.png`),
        animations: "disabled",
      });
    }
    await dialog.getByRole("button", { name: "Volver", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("tab", { name: "Seguimiento", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
  }
});

test("el perfil del alumno presenta sus cuatro pestañas con imágenes y registros reales", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes("mobile"))
    await page.setViewportSize({ width: 360, height: 800 });
  const plan = {
    _id: "strength-plan",
    name: "Fuerza y constancia",
    status: "active",
    startDate: "2026-10-26",
    endDate: "2026-11-22",
    durationWeeks: 4,
    scheduleMode: "fixed",
    weeklySchedule: [1, 3, 5].map((dayIndex) => ({
      slotId: `slot-${dayIndex}`,
      dayIndex,
      type: "training",
      routineId: "upper",
      focus: "Torso A",
    })),
  };
  const recentTrainings = [today, today, "2026-10-27"].map((date, index) => ({
    _id: `session-${index}`,
    ownerId: "athlete-20",
    date,
    routineId: "upper",
    routineName: "Torso A",
    durationSeconds: 2700,
    exercises: [
      {
        exerciseId: "bench",
        exerciseName: "Press de banca",
        sets: [{ reps: 8, weight: 60, done: true }],
      },
    ],
  }));
  const checkIn = {
    _id: "checkin-1",
    dateKey: today,
    readinessScore: 82,
    readinessState: "ready",
  };
  const assessment = {
    _id: "assessment-1",
    dateKey: today,
    answers: {
      progress: 4,
      goalReached: "partly",
      feedback: "Mayor constancia y mejor técnica.",
    },
  };
  const overview = {
    athlete: {
      ...athletes[19],
      profile: { ...athletes[19].profile, gender: "female", bodyBuild: "medium", birthDate: "1998-04-02", height: 170,
        weight: 68, dailyLifestyle: "non_sedentary", activityLevel: "3-4" },
      coachIntake: {
        status: "submitted",
        submittedAt: `${today}T10:00:00Z`,
        answers: [
          {
            key: "equipment",
            label: "Equipamiento",
            value: "Gimnasio completo",
            detail: "Tiene discos fraccionados y una estación de poleas.",
          },
        ],
      },
    },
    plans: [plan],
    routines: [{ _id: "upper", name: "Torso A", exercises: [] }],
    recentTrainings,
    followUpRecords: {
      checkIns: [checkIn, { ...checkIn, _id: "checkin-before-range", dateKey: "2026-10-01" }],
      latestAssessment: assessment,
      assessments: [assessment],
      weights: [74.8, 75.2, 75.5].map((weightKg, index) => ({
        _id: `weight-${index}`,
        dateKey: [today, "2026-10-22", "2026-10-15"][index],
        weightKg,
      })),
      measurements: [
        { _id: "measure-1", dateKey: today, values: { waist: 80, chest: 98 } },
      ],
      photos: [],
    },
  };
  await setup(page, "coach_athletes", { overview });
  const search = page
    .getByPlaceholder(/Buscar (alumno|atleta)/)
    .filter({ visible: true });
  await search.fill("Alumno 20");
  await page
    .locator(".coach-directory .coach-athlete-row")
    .filter({ visible: true })
    .first()
    .click();
  const profile = page.locator(".coach-athlete-profile");
  const identity = profile.getByRole("region", { name: "Ficha del alumno" });
  await expect(identity.getByRole("heading", { name: "Alumno 20" })).toBeVisible();
  await expect(identity.getByText("athlete20@example.invalid")).toHaveCount(0);
  const options = profile.getByLabel("Opciones del alumno");
  await options.click();
  await expect(profile.getByText("athlete20@example.invalid")).toBeVisible();
  await options.click();
  expect(
    (await profile.locator(".athlete-profile-header__hero").boundingBox())
      .height,
  ).toBeLessThan(100);
  await expect(
    profile.getByRole("button", { name: "Elegir entrenamiento", exact: true }),
  ).toHaveCount(0);
  const tabs = profile.getByRole("tablist");
  await expect(tabs.getByRole("tab")).toHaveCount(4);
  await expect(profile.locator(".athlete-profile-header__hero > img")).toHaveCount(0);
  const shortcuts = profile.locator(".athlete-overview__shortcuts");
  await expect(shortcuts.locator(".athlete-photo-card")).toHaveCount(2);
  for (const image of await shortcuts.locator("img").all()) {
    await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0);
  }
  const [planBounds, shortcutBounds] = await Promise.all([
    profile.locator(".athlete-photo-card--plan").boundingBox(),
    shortcuts.boundingBox(),
  ]);
  expect(shortcutBounds.y).toBeGreaterThanOrEqual(planBounds.y + planBounds.height);
  const planCover = profile.locator(".athlete-photo-card--plan > img");
  await expect(planCover).toHaveAttribute("src", "/images/coach-athlete-plan-cover.jpg");
  await expect.poll(() => planCover.evaluate((img) => img.naturalWidth)).toBe(1200);
  await expect(profile.getByRole("button", { name: "Editar plan", exact: true })).toHaveCount(0);
  await expect(
    profile.getByRole("button", { name: "Ver plan del alumno", exact: true }),
  ).toContainText(plan.name);
  await profile
    .getByRole("button", { name: "Ver evaluación del alumno" })
    .click();
  await expect(
    page.getByRole("heading", { name: /Evaluación de Alumno/ }),
  ).toBeVisible();
  const summary = page.getByRole("region", { name: "Resumen de condición física" });
  const keyFacts = page.locator(".coach-intake-review__details");
  await expect(keyFacts.getByText("Objetivo", { exact: true })).toBeInViewport();
  await expect(keyFacts.getByText("Gimnasio completo", { exact: true })).toBeInViewport();
  const [factsBounds, summaryBounds] = await Promise.all([keyFacts.boundingBox(), summary.boundingBox()]);
  if (testInfo.project.name.includes("mobile")) {
    expect(factsBounds.y + factsBounds.height).toBeLessThan(summaryBounds.y);
  } else {
    expect(factsBounds.x + factsBounds.width).toBeLessThan(summaryBounds.x);
  }
  await expect(page.getByRole("button", { name: "Resumen", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".coach-intake-review")).toHaveCSS("background-color", "rgb(251, 248, 240)");
  await expect(summary.getByText("Mesomorfo", { exact: true })).toBeVisible();
  await expect(summary.getByText("23,53", { exact: true })).toBeVisible();
  await expect(summary.getByText("No sedentario", { exact: true })).toBeVisible();
  await expect(summary.getByText("3–4 por semana", { exact: true })).toBeVisible();
  const portrait = summary.locator(".onboarding-summary__portrait img");
  await expect(portrait).toHaveAttribute("src", "/images/avatars/rirfit-build-female-medium.webp");
  await expect.poll(() => portrait.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await summary.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ scale: "css", path: testInfo.outputPath("evaluacion-inicial-coach.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Respuestas (1)", exact: true }).click();
  const responses = page.getByRole("region", { name: "Respuestas del formulario" });
  await expect(responses).toBeInViewport();
  const equipmentResponse = responses.getByText("Equipamiento", { exact: true });
  const equipmentDetail = responses.getByText(/Tiene discos fraccionados/);
  await expect(equipmentDetail).toBeHidden();
  await equipmentResponse.click();
  await expect(equipmentDetail).toBeVisible();
  await page.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(summary).toBeVisible();
  await page
    .getByRole("button", { name: /Volver al perfil/ })
    .first()
    .click();
  await expect(summary).toHaveCount(0);
  await tabs.getByRole("tab", { name: "Seguimiento" }).click();
  await profile.getByRole("button", { name: "Ver historial de peso", exact: true }).click();
  const weightHistory = page.getByRole("dialog", { name: "Peso", exact: true });
  await expect(weightHistory).toBeVisible();
  await page.goBack();
  await expect(weightHistory).toHaveCount(0);
  await expect(tabs.getByRole("tab", { name: "Seguimiento" })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "Historial" }).click();
  const back = profile.getByRole("button", { name: "Volver a la vista anterior" });
  await back.click();
  await expect(tabs.getByRole("tab", { name: "Seguimiento" })).toHaveAttribute("aria-selected", "true");
  await page.goForward();
  await expect(tabs.getByRole("tab", { name: "Historial" })).toHaveAttribute("aria-selected", "true");
  await profile.getByRole("button", { name: "Mensaje", exact: true }).click();
  await expect(page.locator('[data-page-view="coach_messages"]')).toBeVisible();
  await page.goBack();
  await expect(tabs.getByRole("tab", { name: "Historial" })).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(tabs.getByRole("tab", { name: "Seguimiento" })).toHaveAttribute("aria-selected", "true");
  await back.click();
  await expect(tabs.getByRole("tab", { name: "Resumen" })).toHaveAttribute("aria-selected", "true");
  await back.click();
  await expect(profile).toHaveCount(0);
  await page.locator(".coach-directory .coach-athlete-row").filter({ visible: true }).first().click();
  for (const [name, file] of [
    ["Resumen", "summary"],
    ["Plan", "plan"],
    ["Seguimiento", "followup"],
    ["Historial", "history"],
  ]) {
    await tabs.getByRole("tab", { name, exact: true }).click();
    await expect(tabs.getByRole("tab", { name, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    if (name === "Seguimiento" || name === "Historial") {
      await expect(identity.getByRole("button", { name: /^(Editar|Crear) plan$/ })).toHaveCount(0);
    }
    if (name === "Seguimiento") {
      await expect(profile.getByText("82/100", { exact: true })).toBeVisible();
      await expect(
        profile.getByText("74.8 kg", { exact: true }).first(),
      ).toBeVisible();
      await expect(
        profile.getByRole("img", {
          name: "Peso desde 75.5 hasta 74.8 kilogramos",
        }),
      ).toBeVisible();
    }
    if (name === "Historial") {
      await expect(profile.locator(".athlete-history")).toContainText(
        "Torso A",
      );
      const chart = profile.getByRole("img", { name: /^Actividad semanal/ });
      await expect(chart.locator("svg")).toBeVisible();
      await expect(chart.locator("svg")).toContainText("23 oct");
      await expect(chart.locator('svg text').filter({ hasText: /^2$/ })).toHaveCount(2);
      await expect(chart.locator("svg text").filter({ hasText: /^7$/ })).toBeVisible();
      await expect(profile.locator(".athlete-history__weekly-total")).toHaveText("2de 28 días");
      await expect(chart.locator("..").locator("figcaption")).toContainText("23 oct: 2");
    }
    for (const theme of ["light", "dark"]) {
      await page.evaluate((dark) => {
        document.documentElement.classList.toggle("dark", dark);
        window.scrollTo(0, 0);
      }, theme === "dark");
      await noOverflow(page);
      await page.screenshot({ scale: "css",
        path: testInfo.outputPath(`athlete-${file}-${theme}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
    if (name === "Plan" && testInfo.project.name.includes("desktop")) {
      await profile.locator(".athlete-plan-catalog-card").click();
      await expect(
        profile.getByRole("progressbar", {
          name: "Progreso temporal de la planificación",
          exact: true,
        }),
      ).toBeVisible();
      await noOverflow(page);
      await page.screenshot({ scale: "css",
        path: testInfo.outputPath("athlete-plan-detail-dark.png"),
        fullPage: true,
        animations: "disabled",
      });
    }
  }
  const history = profile.locator(".athlete-history");
  const rejectHistoryRequest = (route) => route.fulfill({ status: 503, json: { message: "Servicio no disponible" } });
  await page.route("**/api/trainings?**", rejectHistoryRequest);
  await tabs.getByRole("tab", { name: "Resumen" }).click();
  await tabs.getByRole("tab", { name: "Historial" }).click();
  await expect(history.getByRole("alert")).toHaveText("No se pudieron cargar los entrenamientos.");
  await expect(history).toContainText("1 check-in registrado");
  await page.unroute("**/api/trainings?**", rejectHistoryRequest);

  await page.route("**/api/check-ins?**", rejectHistoryRequest);
  await history.getByRole("button", { name: "Reintentar" }).click();
  await expect(history.getByRole("alert")).toHaveText("No se pudieron cargar los check-ins.");
  await expect(history).toContainText("Torso A");
  await page.unroute("**/api/check-ins?**", rejectHistoryRequest);
  await history.getByRole("button", { name: "Reintentar" }).click();
  await expect(history).toContainText("1 check-in registrado");
  await expect(history.getByRole("button", { name: "Ver todas" })).toHaveCount(0);
  const session = recentTrainings[0];
  await page.route(`**/api/trainings/${session._id}`, (route) => route.fulfill({ json: session }));
  const sessionRequest = page.waitForRequest(`**/api/trainings/${session._id}`);
  await history.getByRole("button", { name: /Torso A/ }).first().click();
  await sessionRequest;
  await expect(page.locator('[data-page-view="registrar"]')).toBeVisible();
  const returnToHistory = testInfo.project.name.includes("mobile")
    ? page.getByRole("button", { name: "Volver al historial" })
    : page.getByRole("button", { name: "Historial", exact: true });
  await returnToHistory.click();
  await expect(tabs.getByRole("tab", { name: "Historial" })).toHaveAttribute("aria-selected", "true");
  await expect(history.getByRole("img", { name: /^Actividad semanal/ })).toBeVisible();
  await tabs.getByRole("tab", { name: "Resumen", exact: true }).click();
  await profile
    .getByRole("button", { name: "Ver alimentación del alumno" })
    .click();
  await expect(page.locator('[data-page-view="nutricion"]')).toBeVisible();
});
