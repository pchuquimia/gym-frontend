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
  {
    failAssignment = false,
    empty = false,
    completedHistory = false,
    library = false,
    extraRoutines = [],
    initialPage,
  } = {},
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
  const draftPlan = {
    ...formerPlan,
    _id: "draft-plan",
    name: "Borrador de fuerza",
    coachId: null,
    status: "draft",
  };
  let plan;
  let creates = 0;
  await page.clock.setFixedTime(new Date("2026-12-05T16:00:00Z"));
  await page.addInitScript(
    ({ user, empty, failAssignment, library, initialPage }) => {
      localStorage.setItem("gym_auth_token", "test-only-token");
      localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      localStorage.setItem("active_page", initialPage || (empty || library ? "rutinas" : "dashboard"));
      localStorage.setItem("theme", failAssignment ? "dark" : "light");
      sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
    },
    { user, empty, failAssignment, library, initialPage },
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
            library && draftPlan,
            library && { ...draftPlan, _id: "active-plan", name: "Fuerza actual", status: "active" },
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
    if (path === "/api/plans/personal-plan" && method === "PUT") {
      const payload = request.postDataJSON();
      plan = {
        ...plan,
        ...payload,
        weeklySchedule: payload.weeklySchedule.map((slot) => ({
          ...slot,
          routineId: slot.type === "training" && !payload.resetRoutineSlots.includes(slot.slotId)
            ? plan.weeklySchedule.find((day) => day.slotId === slot.slotId)?.routineId
            : null,
        })),
      };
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
              ...extraRoutines,
              ...Array.from({ length: library ? 4 : 0 }, (_, index) => ({
                _id: `routine-${index}`,
                name: `Rutina de fuerza ${index + 1}`,
                exercises: [{ exerciseId: "squat", exerciseName: "Sentadilla", sets: 3 }],
              })),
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
  if (!empty && !library && !initialPage) {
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

test("los encabezados comparten la escala y los márgenes de Mi día", async ({ page }, info) => {
  await openPlanner(page, { library: true, initialPage: "dashboard" });
  const goTo = (name) => page.getByRole("navigation")
    .getByRole("button", { name })
    .filter({ visible: true })
    .click();
  const measure = (heading) => heading.evaluate((element) => {
    const title = getComputedStyle(element);
    const header = getComputedStyle(element.closest(".app-page-header"));
    const { x, y } = element.getBoundingClientRect();
    return {
      x: Math.round(x),
      y: Math.round(y),
      size: title.fontSize,
      weight: title.fontWeight,
      lineHeight: title.lineHeight,
      marginTop: title.marginBlockStart,
      marginBottom: title.marginBlockEnd,
      top: header.paddingBlockStart,
      bottom: header.paddingBlockEnd,
    };
  });

  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await goTo(/^Inicio$/);
    const dashboard = page.getByRole("heading", { name: "Mi día", exact: true });
    await expect(dashboard).toBeVisible();
    const reference = await measure(dashboard);
    if (width === 320) {
      await page.screenshot({ path: info.outputPath("dashboard-movil.png"), animations: "disabled" });
    }
    for (const [navigation, title, view] of [
      [/^Rutinas(?: y Planificaci[oó]n)?$/, /^Tu entrenamiento$/, "rutinas"],
      [/^(Entrenar|Registrar Entrenamiento)$/, /^(Entrenar|Registrar entrenamiento)$/, "entrenar"],
    ]) {
      await goTo(navigation);
      const heading = page.getByRole("heading", { name: title, level: 1 });
      await expect(heading).toBeVisible();
      expect(await measure(heading)).toEqual(reference);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width === 320) {
        await page.screenshot({ path: info.outputPath(`${view}-movil.png`), animations: "disabled" });
      }
    }
  }
});

test("Rutinas alinea el título, las pestañas y el contenido en móvil y escritorio", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("rirfit_quick_plan_independent-athlete", JSON.stringify({
      name: "Mi borrador de fuerza",
      dayRoutines: { 1: "lower" },
    }));
  });
  await openPlanner(page, { library: true });
  const shell = page.locator(".routines-shell--library");
  const title = shell.getByRole("heading", { level: 1 });
  const tabs = shell.getByRole("tablist", { name: "Gestionar rutinas y planificaciones" });
  const planDraft = shell.locator("aside").filter({ hasText: "Borrador de planificación" });
  await expect(planDraft).toContainText("Mi borrador de fuerza");

  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    for (const dark of [false, true]) {
      await page.evaluate((enabled) => document.documentElement.classList.toggle("dark", enabled), dark);
      const planTab = tabs.getByRole("tab", { name: "Planificaciones 1 borrador" });
      await planTab.click();
      const tabLabel = planTab.getByText("Planificaciones", { exact: true });
      expect(await tabLabel.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
      const newPlan = shell.getByRole("button", { name: "Nuevo plan", exact: true });
      await expect(newPlan).toBeInViewport({ ratio: 1 });
      await expect(newPlan).toHaveText("Nuevo plan");
      await expect(newPlan).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const planList = shell.locator(".training-other-plans");
      await expect(planList).toBeVisible();
      const activePlan = shell.getByRole("region", { name: "Plan actual" });
      const [plan, secondary, strip] = await Promise.all(
        [activePlan, planList, tabs].map((element) => element.boundingBox()),
      );
      for (const bounds of [plan, secondary]) {
        expect(bounds.x).toBeCloseTo(strip.x, 0);
        expect(bounds.width).toBeCloseTo(strip.width, 0);
      }
      const planAction = await newPlan.boundingBox();
      expect(planAction.height).toBeGreaterThanOrEqual(44);
      if (width === 320) expect(planAction.width).toBeCloseTo(strip.width, 0);
      if (!dark && width === 320) {
        await page.screenshot({
          path: info.outputPath("planificaciones-movil.png"),
          animations: "disabled",
        });
      }
      await tabs.getByRole("tab", { name: "Rutinas", exact: true }).click();
      const draftBounds = await planDraft.boundingBox();
      expect(draftBounds.y + draftBounds.height).toBeLessThan(strip.y);
      const newRoutine = shell.getByRole("button", { name: "Nueva rutina", exact: true });
      await expect(newRoutine).toBeInViewport({ ratio: 1 });
      await expect(newRoutine).toHaveText("Nueva rutina");
      await expect(newRoutine).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const routineAction = await newRoutine.boundingBox();
      expect(routineAction.height).toBeGreaterThanOrEqual(44);
      if (width === 320) expect(routineAction.width).toBeCloseTo(strip.width, 0);
      const search = shell.getByRole("searchbox", { name: "Buscar rutina" });
      const list = shell.locator(".training-routine-list").first();
      await expect(list).toBeVisible();
      if ((!dark && width === 320) || (dark && width === 1440)) {
        await page.screenshot({
          path: info.outputPath(`rutinas-${width}.png`),
          animations: "disabled",
        });
      }
      const [heading, tabStrip, field, routineList] = await Promise.all(
        [title, tabs, search, list].map((element) => element.boundingBox()),
      );
      expect(heading.x).toBeCloseTo(tabStrip.x, 0);
      expect(field.x).toBeCloseTo(tabStrip.x, 0);
      expect(routineList.x).toBeCloseTo(tabStrip.x, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const typefaces = await shell
        .locator("h1, h2, h3, button:visible, input:visible, .training-routine-row__copy strong")
        .evaluateAll((elements) => elements.map((element) => getComputedStyle(element).fontFamily));
      expect(new Set(typefaces).size).toBe(1);
      expect(typefaces[0]).toMatch(/^"?Inter Tight/);
      if (width === 320) await expect(search).toHaveCSS("font-size", "16px");
      if (width >= 768) {
        const nextList = await shell.locator(".training-routine-list").nth(1).boundingBox();
        expect(routineList.y).toBeCloseTo(nextList.y, 0);
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await shell.getByRole("button", { name: "Nueva rutina", exact: true }).click();
  const routineEditor = page.getByRole("dialog", { name: "Nueva rutina" });
  await routineEditor.getByRole("radio", { name: /Empuje/ }).click();
  await routineEditor.getByRole("button", { name: "Volver", exact: true }).click();
  const exit = page.getByRole("dialog", { name: "¿Guardar el borrador?" });
  await expect(exit.getByRole("heading", { name: "¿Guardar el borrador?" })).toBeInViewport({ ratio: 1 });
  for (const action of ["Guardar como borrador", "Seguir editando", "Descartar cambios"]) {
    await expect(exit.getByRole("button", { name: action })).toBeInViewport({ ratio: 1 });
  }
  expect(await exit.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("salir-de-nueva-rutina.png") });
  await exit.getByRole("button", { name: "Guardar como borrador" }).click();
  await expect(routineEditor).toHaveCount(0);
  await expect(shell.getByText("Borrador de rutina", { exact: true })).toBeVisible();

  await page.reload();
  const draft = shell.locator("aside").filter({ hasText: "Borrador de rutina" });
  await expect(draft).toBeVisible();
  await draft.getByRole("button", { name: "Continuar" }).click();
  await expect(routineEditor.getByRole("radio", { name: /Empuje/ })).toHaveAttribute("aria-checked", "true");
  await routineEditor.getByRole("button", { name: "Volver", exact: true }).click();
  await exit.getByRole("button", { name: "Descartar cambios" }).click();
  await expect(draft).toHaveCount(0);
});

test("el selector muestra la rutina actual, encuentra ejercicios y señala repeticiones", async ({ page }, info) => {
  if (info.project.name.includes("mobile")) await page.setViewportSize({ width: 360, height: 760 });
  const extraRoutines = [
    ["Push A", "Pecho", "Press inclinado"],
    ["Pull A", "Espalda", "Remo con barra"],
    ["Lower B", "Glúteos", "Hip thrust"],
    ["Torso", "Hombros", "Press militar"],
    ["Push B", "Tríceps", "Extensiones"],
    ["Pull B", "Bíceps", "Curl martillo"],
  ].map(([name, muscle, exerciseName], i) => ({
    _id: `extra-${i}`, name, exercises: Array.from({ length: 4 + i }, (_, index) => ({
      exerciseId: `move-${index}`, name: exerciseName, muscle, sets: 3,
    })),
  }));
  await openPlanner(page, { extraRoutines });
  await page.getByRole("button", { name: "Organizar mi semana" }).click();
  await page.getByRole("button", { name: "Lunes: Añadir rutina" }).click();
  await page.getByRole("button", { name: "Push A", exact: true }).click();
  await page.getByRole("button", { name: "Martes: Añadir rutina" }).click();
  const picker = page.getByRole("dialog", { name: "Rutina para el martes" });
  await expect(picker.getByText("En el plan · Lun")).toBeVisible();
  await picker.getByRole("searchbox").fill("remo");
  await picker.getByRole("button", { name: "Pull A", exact: true }).click();
  await page.getByRole("button", { name: "Martes: Pull A" }).click();
  const current = picker.getByRole("button", { name: "Pull A", exact: true });
  await expect(current).toHaveAttribute("aria-pressed", "true");
  await expect(current).toBeInViewport({ ratio: 1 });
  await expect(picker.getByRole("button", { name: "Crear rutina" })).toBeInViewport({ ratio: 1 });
  const title = picker.getByRole("heading", { name: "Rutina para el martes" });
  const [heading, search, thumb, footer] = await Promise.all([
    title, picker.locator(".quick-plan__search"), current.locator(".routine-thumbnail"),
    picker.getByRole("button", { name: "Descanso" }),
  ].map(item => item.boundingBox()));
  for (const edge of [heading, thumb, footer]) expect(edge.x).toBeCloseTo(search.x, 0);
  await expect(current.locator("strong")).toHaveCSS("font-size", "16px");
  await expect(current.locator("small")).toHaveCSS("font-size", "13px");
  const action = await picker.getByRole("button", { name: "Crear rutina" }).boundingBox();
  const frame = await picker.boundingBox();
  expect(action.x - footer.x - footer.width).toBeGreaterThanOrEqual(12);
  expect(frame.x + frame.width - action.x - action.width).toBeGreaterThanOrEqual(16);
  expect(frame.y + frame.height - action.y - action.height).toBeGreaterThanOrEqual(20);
  await page.screenshot({ path: info.outputPath("rutinas-dia.png"), scale: "css", animations: "disabled" });
  await picker.getByRole("searchbox").fill("gluteos");
  await expect(picker.getByRole("button", { name: "Lower B", exact: true })).toBeVisible();
});

test("Entrenar abre el organizador con historial y permite retomar el borrador", async ({
  page,
}, info) => {
  if (info.project.name.includes("mobile"))
    await page.setViewportSize({ width: 320, height: 640 });
  const { plan } = await openPlanner(page);
  const trigger = page.getByRole("button", {
    name: "Organizar mi semana",
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  const settings = dialog.getByRole("region", { name: "Ajustes del plan" });
  const cover = dialog.locator(".plan-detail-hero");
  await expect(cover).toBeInViewport();
  await expect(cover.getByText("Borrador", { exact: true })).toBeVisible();
  await expect(cover.locator("img")).toHaveAttribute("src", /planning-overview/);
  const start = settings.getByText("Empieza hoy · 4 semanas");
  await start.scrollIntoViewIfNeeded();
  await expect(start).toBeInViewport();
  await expect(settings.getByText("Detalles del plan")).toBeVisible();
  const [weekBounds, settingsBounds] = await Promise.all([
    dialog.getByRole("list", { name: "Tu semana" }).boundingBox(),
    settings.boundingBox(),
  ]);
  expect(settingsBounds.x).toBeCloseTo(weekBounds.x, 0);
  expect(settingsBounds.width).toBeCloseTo(weekBounds.width, 0);
  await expect(
    dialog.getByRole("button", { name: "Activar plan" }),
  ).toBeDisabled();
  const sunday = dialog.getByRole("button", { name: "Domingo: Añadir rutina" });
  await sunday.scrollIntoViewIfNeeded();
  await expect(sunday).toBeInViewport();
  await sunday.click();
  const sundayPicker = page.getByRole("dialog", { name: "Rutina para el domingo" });
  await expect(sundayPicker).toHaveAttribute("aria-modal", "true");
  await expect(sundayPicker.getByRole("button", { name: "Cerrar", exact: true })).toBeInViewport();
  await expect(sundayPicker.getByRole("button", { name: "Volver", exact: true })).toHaveCount(0);
  await expect(page.locator('.quick-plan[role="dialog"]')).toHaveAttribute("aria-hidden", "true");
  await page.screenshot({ path: info.outputPath("selector-del-dia.png") });
  const rest = sundayPicker.getByRole("button", { name: "Descanso", exact: true });
  await expect(rest).toBeInViewport({ ratio: 1 });
  await expect(sundayPicker.getByRole("button", { name: "Crear rutina" })).toBeInViewport({ ratio: 1 });
  await rest.click();
  const sundayRest = dialog.getByRole("button", { name: "Domingo: Descanso" });
  await expect(sundayRest).toBeFocused();
  await dialog.getByRole("button", { name: "Lunes: Añadir rutina" }).click();
  const picker = page.getByRole("dialog", { name: "Rutina para el lunes" });
  await expect(picker.getByRole("button", { name: "Descanso", exact: true })).toBeVisible();
  const routineOption = picker.getByRole("button", { name: routineName, exact: true });
  await expect(routineOption.locator(".routine-thumbnail")).toBeVisible();
  await expect(routineOption).toContainText("min aprox.");
  await picker
    .getByRole("searchbox", { name: "Buscar rutina" })
    .fill("isquiotibiales");
  await expect(picker.getByRole("button", { name: "Descanso", exact: true })).toBeInViewport({ ratio: 1 });
  await picker.getByRole("button", { name: routineName, exact: true }).click();
  const monday = dialog.getByRole("button", { name: `Lunes: ${routineName}` });
  await expect(monday).toBeFocused();
  const thumbnail = monday.locator(".routine-thumbnail img");
  await expect(thumbnail).toBeVisible();
  const [thumbnailBox, routineTitleBox] = await Promise.all(
    [thumbnail, monday.getByText(routineName, { exact: true })].map(
      (item) => item.boundingBox(),
    ),
  );
  expect(thumbnailBox.x + thumbnailBox.width).toBeLessThan(routineTitleBox.x);
  expect(thumbnailBox.width).toBeGreaterThanOrEqual(48);
  expect(thumbnailBox.height).toBeCloseTo(thumbnailBox.width, 0);
  expect(await monday.evaluate((row) => row.scrollWidth <= row.clientWidth)).toBe(true);
  await expect(sundayRest.locator(".routine-thumbnail")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: /descartar|quitar copia/i })).toHaveCount(0);
  await expect(dialog.getByText("Borrador guardado automáticamente")).toBeVisible();
  await settings.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("organiza-tu-semana.png") });
  const back = dialog.getByRole("button", { name: "Volver" });
  const confirmation = page.getByRole("dialog", { name: "¿Guardar el borrador?" });
  await back.click();
  await expect(confirmation.getByRole("button", { name: "Guardar como borrador" })).toBeInViewport({ ratio: 1 });
  await expect(confirmation.getByRole("button", { name: "Descartar cambios" })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("salir-del-organizador.png") });
  await confirmation.getByRole("button", { name: "Seguir editando" }).click();
  await expect(back).toBeFocused();
  await expect(monday).toBeVisible();
  await back.click();
  await confirmation.getByRole("button", { name: "Guardar como borrador" }).click();
  const draftCard = page.locator("aside").filter({ hasText: "Borrador de planificación" });
  await expect(draftCard).toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport();
  await trigger.click();
  await expect(dialog.getByRole("button", { name: "Lunes: Añadir rutina" })).toBeVisible();
  await dialog.getByRole("button", { name: "Martes: Añadir rutina" }).click();
  await page.getByRole("dialog", { name: "Rutina para el martes" })
    .getByRole("button", { name: routineName, exact: true }).click();
  await back.click();
  await confirmation.getByRole("button", { name: "Descartar cambios" }).click();
  await expect(draftCard).toHaveCount(1);
  await draftCard.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(monday).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Martes: Añadir rutina" })).toBeVisible();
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
    .getByRole("button", { name: "Organizar mi semana" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  await dialog.getByRole("button", { name: "Lunes: Añadir rutina" }).click();
  await page.getByRole("dialog", { name: "Rutina para el lunes" })
    .getByRole("button", { name: routineName, exact: true }).click();
  const editSchedule = dialog.getByRole("button", { name: /^Inicio y duración/ });
  const editDetails = dialog.getByRole("button", { name: /^Detalles del plan/ });
  const schedule = page.getByRole("dialog", { name: "Inicio y duración", exact: true });
  const details = page.getByRole("dialog", { name: "Detalles del plan", exact: true });
  const assertControlTypography = async (fields) => {
    for (const field of fields) {
      await expect(field).toHaveCSS("font-size", "16px");
      await expect(field).toHaveCSS("font-family", /^"?Inter Tight/);
    }
  };
  await editSchedule.click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await schedule.getByLabel("Fecha de inicio").fill("2026-12-09");
  await assertControlTypography([
    schedule.getByLabel("Fecha de inicio", { exact: true }),
    schedule.getByRole("combobox", { name: "Duración", exact: true }),
  ]);
  await expect(schedule.getByRole("button", { name: "Listo" })).toBeInViewport({ ratio: 1 });
  await schedule.getByRole("button", { name: "8 sem." }).click();
  await expect(schedule.getByRole("combobox", { name: "Duración", exact: true })).toHaveValue("8");
  await page.screenshot({ path: info.outputPath("inicio-y-duracion.png"), scale: "css" });
  await schedule.getByRole("button", { name: "4 sem." }).click();
  await schedule.getByRole("button", { name: "Listo" }).click();
  await expect(editSchedule).toBeFocused();
  await editDetails.click();
  const goal = details.getByRole("combobox", { name: "Objetivo", exact: true });
  await expect(goal.locator("option")).toHaveText([
    "Entrenamiento general",
    "Ganar masa muscular",
    "Ganar fuerza",
    "Salud y bienestar",
  ]);
  await assertControlTypography([
    details.getByLabel("Nombre del plan", { exact: true }),
    details.getByLabel("Notas (opcional)", { exact: true }),
    goal,
    details.getByRole("combobox", { name: "Nivel de entrenamiento", exact: true }),
  ]);
  await expect(details.getByRole("button", { name: "Listo" })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("detalles-del-plan.png"), scale: "css" });
  await details.getByRole("button", { name: "Listo" }).click();
  await expect(editDetails).toBeFocused();
  await dialog.getByRole("button", { name: "Programar plan" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Error temporal al asignar.",
  );
  await expect(dialog.getByRole("alert")).toBeInViewport();
  await editSchedule.click();
  await schedule.getByLabel("Fecha de inicio").fill("2026-12-10");
  await schedule.getByRole("combobox", { name: "Duración", exact: true }).selectOption("5");
  await schedule.getByRole("button", { name: "Listo" }).click();
  await dialog.getByRole("button", { name: "Reintentar" }).click();
  const success = page.getByRole("dialog", { name: "Planificación lista" });
  await expect(success.getByText(/Plan programado/)).toBeVisible();
  await expect(
    success.getByRole("button", { name: "Ver mi plan" }),
  ).toBeInViewport();
  expect(plan().status).toBe("scheduled");
  expect(plan().durationWeeks).toBe(5);
  expect(plan().startDate).toBe("2026-12-10");
  expect(creates()).toBe(1);
  await page.screenshot({ path: info.outputPath("plan-programado.png") });
});

test("corrige una fecha local vencida y conserva cinco semanas en la vista y el selector", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("rirfit_quick_plan_independent-athlete", JSON.stringify({
      dayRoutines: { 1: "lower" },
      startDate: "2026-12-04",
      durationWeeks: 5,
    }));
  });
  await openPlanner(page);
  await page.locator("aside").filter({ hasText: "Borrador de planificación" })
    .getByRole("button", { name: "Continuar", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Organiza tu semana" });
  await expect(dialog.getByRole("button", { name: "Activar plan" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Usar hoy" }).click();
  await expect(dialog.getByRole("button", { name: "Activar plan" })).toBeEnabled();
  await expect(dialog.getByText(/Primera sesión 7.*dic.*Fin 8.*ene.*2027/)).toBeVisible();
  await dialog.getByText("Empieza hoy · 5 semanas", { exact: true }).click();
  const schedule = page.getByRole("dialog", { name: "Inicio y duración" });
  await expect(schedule.getByRole("combobox", { name: "Duración", exact: true })).toHaveValue("5");
  await schedule.getByRole("button", { name: "Listo" }).click();
  await dialog.getByText("Detalles del plan", { exact: true }).click();
  const details = page.getByRole("dialog", { name: "Detalles del plan" });
  await expect(details.getByLabel("Notas (opcional)", { exact: true })).toHaveAttribute("maxlength", "1000");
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
    name: "Organizar mi semana",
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
  for (const width of [320, 574, 640, 768, 1023]) {
    await page.setViewportSize({ width, height: 680 });
    await expect
      .poll(() => dialog.boundingBox())
      .toMatchObject({ x: 0, y: 0, width, height: 680 });
    const fonts = await dialog
      .locator(".app-detail-title, .quick-plan__day-name")
      .evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).fontFamily),
      );
    expect(fonts).toHaveLength(8);
    expect(fonts.every((font) => /^"?Inter Tight/.test(font))).toBe(true);
    const week = dialog.getByRole("list", { name: "Tu semana" });
    const settings = dialog.getByRole("region", { name: "Ajustes del plan" });
    const back = dialog.getByRole("button", { name: "Volver" });
    const activate = dialog.getByRole("button", { name: "Activar plan" });
    const [weekBox, settingsBox, backBox, activateBox] = await Promise.all(
      [week, settings, back, activate].map((item) => item.boundingBox()),
    );
    expect(weekBox.x).toBeCloseTo(backBox.x, 0);
    expect(weekBox.x).toBeCloseTo(settingsBox.x, 0);
    expect(weekBox.x).toBeCloseTo(activateBox.x, 0);
    expect(weekBox.width).toBeCloseTo(settingsBox.width, 0);
    expect(weekBox.width).toBeCloseTo(activateBox.width, 0);
    if (width <= 640) expect(weekBox.width).toBeGreaterThan(width - 48);
    const [titleSize, sectionSize, rowSize] = await dialog
      .locator(".app-detail-title, .quick-plan__week-heading h2, .quick-plan__row > span:first-child")
      .evaluateAll((elements) => elements.slice(0, 3).map(
        (element) => parseFloat(getComputedStyle(element).fontSize),
      ));
    expect(titleSize).toBeGreaterThan(sectionSize);
    expect(sectionSize).toBeGreaterThan(rowSize);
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
  await page.addInitScript(() => {
    localStorage.setItem("rirfit_quick_plan_independent-athlete", JSON.stringify({
      name: "Mi borrador de fuerza",
      dayRoutines: { 1: "lower" },
    }));
  });
  await openPlanner(page, { completedHistory: true });
  const plansLink = page.getByRole("button", {
    name: "Ver planificaciones",
    exact: true,
  });
  const planActions = page.getByRole("group", { name: "Planificación", exact: true });
  const createPlan = planActions.getByRole("button", { name: "Organizar mi semana" });
  await plansLink.scrollIntoViewIfNeeded();
  const [createBounds, plansBounds] = await Promise.all(
    [createPlan, plansLink].map((button) => button.boundingBox()),
  );
  expect(createBounds.y).toBeCloseTo(plansBounds.y, 0);
  expect(createBounds.height).toBeGreaterThanOrEqual(44);
  expect(createBounds.height).toBeCloseTo(plansBounds.height, 0);
  expect(createBounds.x + createBounds.width).toBeLessThan(plansBounds.x);
  await plansLink.click();
  const title = page.getByRole("heading", {
    name: "Tus planificaciones",
    exact: true,
  });
  await expect(title).toBeInViewport({ ratio: 1 });
  const newPlan = page.getByRole("button", { name: "Nuevo plan", exact: true });
  await expect(newPlan).toBeInViewport({ ratio: 1 });
  await expect(newPlan).toHaveText("Nuevo plan");
  const savedDraft = page.locator("aside").filter({ hasText: "Borrador de planificación" });
  await expect(savedDraft).toContainText("Mi borrador de fuerza");
  await expect(savedDraft.getByRole("button", { name: "Continuar", exact: true })).toBeVisible();
  const [titleBounds, backBounds, actionBounds, draftBounds] = await Promise.all(
    [title, page.getByRole("button", { name: "Volver", exact: true }), newPlan, savedDraft]
      .map((element) => element.boundingBox()),
  );
  expect(backBounds.x + backBounds.width).toBeLessThanOrEqual(titleBounds.x);
  expect(draftBounds.y).toBeGreaterThan(titleBounds.y + titleBounds.height);
  expect(actionBounds.y).toBeGreaterThan(draftBounds.y + draftBounds.height);
  expect(actionBounds.height).toBeGreaterThanOrEqual(44);
  if (info.project.name.includes("mobile")) {
    expect(actionBounds.x).toBeCloseTo(backBounds.x, 0);
  }
  await expect(
    page.getByRole("tablist", { name: "Gestionar rutinas y planificaciones" }),
  ).toHaveCount(0);
  const plan = page.getByRole("button", { name: /^Mes 1/ });
  await expect(plan).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("tus-planificaciones.png") });
  await newPlan.click();
  const organizer = page.getByRole("dialog", { name: "Organiza tu semana" });
  await expect(organizer).toBeVisible();
  await expect(organizer.getByRole("button", { name: "Lunes: Añadir rutina" })).toBeVisible();
  await organizer.getByRole("button", { name: "Volver" }).click();
  await expect(newPlan).toBeInViewport({ ratio: 1 });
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
    const planTitle = page.getByRole("heading", { name: "Mes 1", level: 1, exact: true });
    const back = page.getByRole("button", { name: "Volver a planificaciones" });
    const [titleBox, backBox, headerBox] = await Promise.all(
      [planTitle, back, page.locator(".plan-detail-header")].map((element) =>
        element.boundingBox(),
      ),
    );
    expect(backBox.x).toBeCloseTo(headerBox.x, 0);
    expect(titleBox.x).toBeGreaterThanOrEqual(backBox.x + backBox.width);
    expect(titleBox.y + titleBox.height / 2).toBeCloseTo(
      backBox.y + backBox.height / 2,
      0,
    );
    const titleSize = await planTitle.evaluate((element) =>
      parseFloat(getComputedStyle(element).fontSize),
    );
    expect(titleSize).toBeGreaterThanOrEqual(18);
    expect(titleSize).toBeLessThanOrEqual(22);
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
