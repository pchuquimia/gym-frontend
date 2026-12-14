import { expect, test } from "@playwright/test";

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

test("la cuenta verificada con invitación completa solo el formulario del coach", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 760 });
  const token = "i".repeat(43);
  let user = { id: "invited-athlete", name: "Nombre del registro", username: "atleta_inv", role: "Cliente",
    isActive: true, trainingMode: "independent", onboarding: { status: "pending" }, profile: {} };
  let verified = false;
  let submitted;
  await page.addInitScript(() => sessionStorage.setItem("gym_dev_auto_login_disabled", "true"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return verified ? json(route, { user }) : json(route, {}, 401);
    if (path === "/api/auth/verify-email") {
      verified = true;
      return json(route, { user, token: "test-only" });
    }
    if (path === `/api/coach/invitations/${token}/accept`) {
      user = { ...user, trainingMode: "coach_managed", assignedTrainerId: "coach",
        coachIntake: { coachId: "coach", status: "pending" } };
      return json(route, { connected: true, coach: { name: "Coach" } });
    }
    if (path === "/api/coach/intake-form") return json(route, { version: "1", questions: [
      { key: "weekly_availability", label: "¿Cuántos días puedes entrenar?", type: "single_choice", options: ["2 días", "4 días"] },
      { key: "session_duration", label: "¿Cuánto tiempo tienes por sesión?", type: "single_choice", options: ["45 minutos", "75 minutos"] },
      { key: "daily_activity", label: "¿Cómo es tu actividad fuera del entrenamiento?", type: "single_choice", options: ["Sedentaria", "Ligera"] },
      { key: "specific_goal", label: "¿Qué resultados quieres conseguir?", type: "multiple_choice", options: ["Fuerza", "Resistencia"], detailPrompt: "Añade una meta" },
    ] });
    if (path === "/api/auth/onboarding") {
      submitted = route.request().postDataJSON();
      user = { ...user, onboarding: { status: "complete" }, coachIntake: { ...user.coachIntake, status: "submitted", submittedAt: "2026-12-14" } };
      return json(route, { user });
    }
    return json(route, {});
  });
  const next = page.getByRole("button", { name: "Continuar", exact: true });
  await page.goto(`/verificar-correo?token=test-verification&invite=${token}`);
  await page.getByText("Femenino", { exact: true }).click();
  await next.click();
  await expect(page.getByRole("heading", { name: "¿Cuál es tu objetivo principal?" })).toBeVisible();
  await next.click();
  await expect(page.getByRole("group", { name: "Días por semana" })).toHaveCount(0);
  await next.click();
  await page.getByRole("button", { name: "Piernas", exact: true }).click();
  await next.click();
  await page.getByText("Mesomorfo", { exact: true }).click();
  await next.click();
  await page.getByRole("spinbutton", { name: "Centímetros" }).press("Enter");
  await next.click();
  await page.getByRole("spinbutton", { name: "Kilogramos" }).press("Enter");
  await next.click();
  await expect(page.getByRole("heading", { name: "¿Cuál es tu peso objetivo?" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Kilogramos" }).press("Enter");
  await next.click();
  await page.getByRole("spinbutton", { name: "Día", exact: true }).press("Enter");
  await next.click();
  await page.getByText("1–2 entrenamientos por semana", { exact: true }).click();
  await next.click();
  await expect(page.getByRole("heading", { name: "¿Cómo te llamas?" })).toBeVisible();
  const name = page.getByRole("textbox", { name: "Nombre para tu perfil" });
  await expect(name).toHaveValue("");
  await expect(name).toHaveAttribute("placeholder", "Ej. Alex García");
  await name.fill("Atleta Invitado");
  await next.click();
  await expect(next).toBeDisabled();
  await expect(page.getByRole("button", { name: "4 días" }).locator(".rirfit-question-icon__badge")).toHaveText("4");
  await page.getByRole("button", { name: "2 días" }).click();
  await page.getByRole("button", { name: "4 días" }).click();
  await expect(page.getByRole("button", { name: "2 días" })).toHaveAttribute("aria-pressed", "false");
  await next.click();
  await page.getByRole("button", { name: "75 minutos" }).click();
  await next.click();
  await page.getByRole("button", { name: "Ligera" }).click();
  await next.click();
  const review = page.getByRole("button", { name: "Revisar respuestas" });
  await expect(review).toBeDisabled();
  await expect(page.getByRole("button", { name: /Omitir/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Fuerza" }).locator("img")).toHaveAttribute("src", "/icons/rirfit-questionnaire/strength.png");
  await page.getByRole("button", { name: "Fuerza" }).click();
  await page.getByRole("button", { name: "Resistencia" }).click();
  await page.getByRole("button", { name: "Añadir detalle opcional" }).click();
  await page.getByRole("textbox", { name: "Añade una meta" }).fill("Completar 5 km");
  await review.click();
  const summary = page.getByRole("region", { name: "Resumen de tu condición física" });
  await expect(summary.getByText("No sedentario", { exact: true })).toBeVisible();
  await expect(summary.getByText("1–2 por semana", { exact: true })).toBeVisible();
  await expect(summary.getByText("Mesomorfo", { exact: true })).toBeVisible();
  await expect(summary.getByRole("region", { name: "Índice de masa corporal" })).toBeVisible();
  const model = summary.locator(".onboarding-summary__portrait img");
  await expect(model).toHaveAttribute("src", "/images/avatars/rirfit-build-female-medium.webp");
  await expect.poll(() => model.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(summary.getByRole("list", { name: "Rangos de referencia para adultos" })).toBeVisible();
  const answer = page.getByText("Fuerza, Resistencia · Completar 5 km");
  await expect(answer).toBeVisible();
  const [summaryBox, answerBox] = await Promise.all([summary.boundingBox(), answer.boundingBox()]);
  expect(answerBox.y).toBeGreaterThan(summaryBox.y + summaryBox.height);
  await page.getByRole("button", { name: "Enviar evaluación" }).click();
  await expect.poll(() => submitted).toMatchObject({ name: "Atleta Invitado", height: 170, weight: 70,
    sex: "female", bodyBuild: "medium", dailyLifestyle: "non_sedentary", activityLevel: "1-2",
    intakeAnswers: [
      { key: "weekly_availability", value: "4 días" },
      { key: "session_duration", value: "75 minutos" },
      { key: "daily_activity", value: "Ligera" },
      { key: "specific_goal", value: ["Fuerza", "Resistencia"], detail: "Completar 5 km" },
    ],
  });
  expect(submitted).not.toHaveProperty("username");
});

test("el cuestionario del coach muestra opciones con iconos y conserva el borrador", async ({ page, isMobile }, info) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const user = { id: "test-athlete", name: "Atleta", username: "atleta", role: "Cliente", isActive: true,
    assignedTrainerId: "test-coach", trainingMode: "coach_managed",
    onboarding: { status: "complete" }, coachIntake: { status: "pending" },
    profile: { gender: "female", bodyBuild: "medium", birthDate: "1998-03-12", height: 170, weight: 70,
      dailyLifestyle: "sedentary", activityLevel: "1-2" },
  };
  const questions = [
    { key: "equipment", label: "¿Dónde tienes pensado entrenar?", type: "single_choice", required: true,
      options: ["En un gimnasio", "En casa", "Al aire libre", "En varios lugares", "Aún no lo sé"] },
    { key: "home_equipment", label: "¿Con qué puedes entrenar en casa?", type: "multiple_choice", options: ["Mancuernas", "Bandas elásticas"], visibleWhen: { key: "equipment", value: "En casa" } },
  ];
  await page.addInitScript((account) => {
    localStorage.setItem("active_page", "onboarding");
    localStorage.setItem("gym_auth_token", "test-only");
    localStorage.setItem("gym_authenticated_user", JSON.stringify(account));
    sessionStorage.setItem("gym_dev_auto_login_disabled", "true");
  }, user);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return json(route, { user });
    if (path === "/api/coach/intake-form") return json(route, { questions, version: "1" });
    return json(route, {});
  });
  await page.goto("/");
  const continueButton = page.getByRole("button", { name: "Continuar", exact: true });
  const option = page.getByRole("button", { name: "En casa", exact: true });
  await expect(page.getByRole("button", { name: "Revisar respuestas", exact: true })).toBeDisabled();
  await expect(option.locator("img")).toHaveAttribute("src", "/icons/rirfit-questionnaire/home.png");
  await expect.poll(() => option.locator("img").evaluate((icon) => icon.naturalWidth)).toBeGreaterThan(0);
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await expect(continueButton).toBeInViewport({ ratio: 1 });
  const questionnaire = page.locator("form.questionnaire-screen");
  for (const theme of ["claro", "oscuro"]) {
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "oscuro");
    await page.screenshot({ path: info.outputPath(`cuestionario-${theme}.png`), animations: "disabled" });
  }
  expect(await questionnaire.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await continueButton.click();
  await page.getByRole("button", { name: "Mancuernas", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Continuar evaluación" }).click();
  await expect(page.getByRole("button", { name: "Mancuernas", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Revisar respuestas" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tus respuestas" })).toBeVisible();
  await expect(page.getByText("Mancuernas", { exact: true })).toBeVisible();
});

for (const nextStep of ["probar", "volver", "entrenar", "planificar"]) {
  test(`una cuenta nueva completa su perfil y puede ${nextStep} con su primera rutina`, async ({
    page,
    isMobile,
  }, info) => {
    if (isMobile) {
      await page.setViewportSize({ width: 360, height: 800 });
    }
    let currentUser = null;
    let onboardingPayload = null;
    const routines = [];
    let releaseCatalog;
    const catalogReady = new Promise((resolve) => {
      releaseCatalog = resolve;
    });
    const exercise = {
      _id: "press",
      name: "Press de banca",
      muscle: "Pecho",
      equipment: ["Barra"],
      branches: ["general"],
    };
    const catalog = [
      exercise,
      {
        _id: "leg-press",
        name: "Prensa de piernas",
        muscle: "Cuadriceps",
        equipment: ["Máquina"],
        branches: ["general"],
      },
      {
        _id: "pulldown",
        name: "Jalón al pecho",
        muscle: "Espalda",
        equipment: ["Polea"],
        branches: ["general"],
      },
      {
        _id: "row",
        name: "Remo con mancuerna",
        muscle: "Espalda",
        equipment: ["Mancuernas"],
        branches: ["general"],
      },
    ];

    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const method = request.method();

      if (path === "/api/auth/me") {
        return currentUser
          ? json(route, { user: currentUser })
          : json(route, { error: "No autenticado" }, 401);
      }
      if (path === "/api/auth/csrf")
        return json(route, { csrfToken: "test-csrf" });
      if (path === "/api/auth/dev-admin") {
        return json(route, { error: "disabled" }, 401);
      }
      if (path === "/api/auth/register" && method === "POST") {
        const body = request.postDataJSON();
        currentUser = {
          id: "new-athlete",
          name: "Atleta",
          email: body.email,
          role: "Cliente",
          trainingMode: "independent",
          onboarding: { status: "pending", completedAt: null },
          profile: {
            goal: "mantenimiento",
            experienceLevel: "beginner",
            weeklyFrequency: 3,
            weight: null,
            height: null,
          },
          subscription: {
            plan: "free",
            status: "active",
            effectivePlan: "free",
          },
          entitlements: [],
        };
        return json(route, { user: currentUser, token: "test-token" }, 201);
      }
      if (path === "/api/auth/onboarding" && method === "PATCH") {
        onboardingPayload = request.postDataJSON();
        currentUser = {
          ...currentUser,
          onboarding: {
            accountType: "athlete",
            status: "complete",
            completedAt: "2026-08-17T12:00:00.000Z",
          },
          profile: { ...currentUser.profile, ...onboardingPayload },
        };
        return json(route, { user: currentUser });
      }
      if (path === "/api/auth/profile") {
        return json(route, {
          profile: currentUser?.profile || {},
          security: {},
          capabilities: { emailChange: false },
        });
      }
      if (path === "/api/preferences") {
        return json(route, {
          branch: "sopocachi",
          locationMode: "single",
          allowedBranches: ["sopocachi"],
          goals: {},
        });
      }
      if (path === "/api/exercises/catalog/version") {
        return json(route, { version: "onboarding-e2e" });
      }
      if (path === "/api/exercises/catalog/custom") {
        return json(route, { items: [] });
      }
      if (
        path === "/api/exercises" ||
        path === "/api/exercises/catalog/system"
      ) {
        if (nextStep === "planificar") await catalogReady;
        return json(route, {
          items: catalog,
          total: catalog.length,
          page: 1,
          limit: 500,
        });
      }
      if (path === "/api/routines" && method === "POST") {
        const routine = request.postDataJSON();
        routines.push(routine);
        return json(route, routine, 201);
      }
      if (path === "/api/routines") return json(route, routines);
      if (path === "/api/training-drafts/active")
        return json(route, { snapshot: null });
      if (
        path === "/api/trainings/routine-counts" ||
        path === "/api/trainings" ||
        path === "/api/plans" ||
        path === "/api/plan-templates" ||
        path === "/api/plans/templates" ||
        path === "/api/weigh-ins"
      ) {
        return json(route, path === "/api/weigh-ins" ? { entries: [] } : []);
      }
      return json(route, {});
    });

    await page.goto("/registro", { waitUntil: "domcontentloaded" });
    await expect(page.getByLabel("Nombre de usuario")).toHaveCount(0);
    await page
      .getByRole("textbox", { name: "Correo electrónico", exact: true })
      .fill("lucia@example.com");
    await page.locator("#register-password").fill("Rirfit1234");
    await page.locator("#register-confirmPassword").fill("Rirfit1234");
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(
      page.getByRole("radiogroup", { name: "Tipo de cuenta" }),
    ).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "¿Cuál es tu sexo?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Volver al inicio de sesión" })).toBeVisible();
    const firstContinue = page.getByRole("button", { name: "Continuar" });
    await expect(firstContinue).toBeDisabled();
    await expect(firstContinue).toHaveCSS("border-top-width", "1px");
    expect(await firstContinue.evaluate((button) => window.innerHeight - button.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(24);
    await expect(page.getByRole("button", { name: "Omitir" })).toHaveCount(0);
    const sex = nextStep === "volver" ? "male" : "female";
    const sexLabel = sex === "male" ? "Masculino" : "Femenino";
    await page.getByText(sexLabel, { exact: true }).click();
    await expect(page.getByRole("radio", { name: sexLabel })).toBeChecked();
    await expect(page.locator(".questionnaire-option.is-selected img")).toHaveAttribute("src", `/icons/rirfit-questionnaire/${sex}.png`);
    await expect(page.locator(".questionnaire-option.is-selected")).toHaveCSS("border-top-width", "0px");
    await expect(page.locator(".questionnaire-option:not(.is-selected)")).toHaveCSS("border-top-width", "0px");
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("primera-pregunta.png"), animations: "disabled" });
    }
    await firstContinue.click();
    await expect(
      page.getByRole("heading", { name: "¿Cuál es tu objetivo principal?" }),
    ).toBeVisible();
    await page.getByText("Ganar masa", { exact: true }).click();
    await expect(page.getByRole("radio", { name: "Ganar masa" })).toBeChecked();
    await expect(page.getByRole("group", { name: "Experiencia" })).toHaveCount(0);
    const goalIcons = await page.getByRole("group", { name: "Objetivo principal" }).locator("img")
      .evaluateAll((images) => images.map((image) => image.getAttribute("src")));
    if (nextStep === "probar") {
      for (const theme of ["claro", "oscuro"]) {
        await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "oscuro");
        const choices = await page.getByRole("group", { name: "Objetivo principal" }).boundingBox();
        const footer = await page.locator(".questionnaire-footer").boundingBox();
        if (theme === "claro") expect(footer.y - choices.y - choices.height).toBeLessThanOrEqual(24);
        await page.screenshot({ path: info.outputPath(`objetivo-${theme}.png`), animations: "disabled" });
      }
    }
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByText("Intermedio", { exact: true }).click();
    const experienceIcons = await page.getByRole("group", { name: "Experiencia" }).locator("img")
      .evaluateAll((images) => images.map((image) => image.getAttribute("src")));
    await page.getByRole("button", { name: "Continuar" }).click();
    const frequency = page.getByRole("group", { name: "Días por semana" });
    await expect(frequency.getByRole("radio")).toHaveCount(7);
    await expect(page.getByRole("tab")).toHaveCount(0);
    const frequencyIcons = await frequency.locator("img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
    expect(frequencyIcons).toEqual(Array(7).fill("/icons/rirfit-questionnaire/calendar.png"));
    const calendarBadges = await frequency.locator(".rirfit-question-icon__badge").allTextContents();
    expect(calendarBadges).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(frequencyIcons.filter((icon) => [...goalIcons, ...experienceIcons].includes(icon))).toEqual([]);
    await expect.poll(() => frequency.locator("img").evaluateAll((images) => images.filter((image) => image.naturalWidth > 0).length)).toBe(7);
    await frequency.getByText("4 días", { exact: true }).click();
    await expect(frequency.getByRole("radio", { name: "4 días" })).toBeChecked();
    if (nextStep === "probar") {
      await expect(frequency.getByText("Todos los días", { exact: true })).toBeInViewport();
      await page.screenshot({ path: info.outputPath("frecuencia.png"), animations: "disabled" });
    }
    await page.getByRole("button", { name: "Continuar" }).click();

    const duration = page.getByRole("group", { name: "Duración por sesión" });
    await expect(duration.getByRole("radio")).toHaveCount(5);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await duration.getByText("45 minutos", { exact: true }).click();
    await expect(duration.getByRole("radio", { name: "45 minutos" })).toBeChecked();
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("duracion.png"), animations: "disabled" });
    }
    await page.getByRole("button", { name: "Continuar" }).click();

    const muscles = page.getByRole("group", { name: "Zonas musculares" });
    await expect(muscles.locator("img")).toHaveAttribute("src", `/images/avatars/rirfit-training-${sex}.webp`);
    await expect.poll(() => muscles.locator("img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await muscles.locator("svg.muscle-priority__overlay").boundingBox()).toEqual(await muscles.locator("img").boundingBox());
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await muscles.getByRole("button", { name: "Brazos" }).click();
    await expect(muscles.locator('[data-muscle-zone="arms"]')).toHaveAttribute("data-selected", "true");
    await muscles.locator('[data-muscle-zone="core"]').click();
    await expect(muscles.getByRole("button", { name: "Abdomen" })).toHaveAttribute("aria-pressed", "true");
    await expect(muscles.getByText("2 de 4 seleccionadas")).toBeVisible();
    await expect(muscles.locator('[data-muscle-zone="chest"]')).toHaveAttribute("data-selected", "false");
    if (nextStep === "probar" || nextStep === "volver") {
      await page.evaluate(() => document.documentElement.classList.remove("dark"));
      await page.screenshot({ path: info.outputPath(`zonas-${sex}.png`), animations: "disabled" });
    }
    await page.getByRole("button", { name: "Continuar" }).click();

    const build = page.getByRole("group", { name: "Complexión" });
    await expect(build.getByRole("radio")).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    for (const variant of ["slim", "medium", "broad"]) {
      const image = build.locator(`img[src$="rirfit-build-${sex}-${variant}.webp"]`);
      await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    }
    await build.getByText("Mesomorfo", { exact: true }).click();
    await expect(build.getByRole("radio", { name: "Mesomorfo" })).toBeChecked();
    if (nextStep === "probar" || nextStep === "volver") {
      await page.evaluate(() => document.documentElement.classList.remove("dark"));
      await page.screenshot({ path: info.outputPath(`complexion-${sex}.png`), animations: "disabled" });
    }
    await page.getByRole("button", { name: "Continuar" }).click();

    const height = page.getByRole("spinbutton", { name: "Centímetros" });
    const continueButton = page.getByRole("button", { name: "Continuar" });
    await expect(continueButton).toBeDisabled();
    await expect(page.getByRole("button", { name: /omitir/i })).toHaveCount(0);
    await height.focus();
    for (let index = 0; index < 5; index++) await height.press("ArrowUp");
    await expect(height).toHaveAttribute("aria-valuenow", "175");
    expect((await height.boundingBox()).y).toBeGreaterThan((await continueButton.boundingBox()).y);
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("altura.png"), animations: "disabled" });
    }
    await continueButton.click();

    const weight = page.getByRole("spinbutton", { name: "Kilogramos", exact: true });
    const tenths = page.getByRole("spinbutton", { name: "Décimas de kilogramo" });
    await expect(weight).toBeVisible();
    expect((await weight.boundingBox()).y).toBeGreaterThan((await continueButton.boundingBox()).y);
    await expect(continueButton).toBeDisabled();
    await expect(page.getByRole("button", { name: /omitir/i })).toHaveCount(0);
    await weight.hover();
    await page.mouse.wheel(0, -84);
    await expect(weight).toHaveAttribute("aria-valuenow", "68");
    await tenths.focus();
    for (let index = 0; index < 5; index++) await tenths.press("ArrowUp");
    await expect(tenths).toHaveAttribute("aria-valuenow", "5");
    await expect(page.getByText("Tu IMC es 22,4", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pregunta anterior" }).click();
    await expect(height).toHaveAttribute("aria-valuenow", "175");
    await height.press("ArrowUp");
    await continueButton.click();
    await expect(weight).toHaveAttribute("aria-valuenow", "68");
    await expect(tenths).toHaveAttribute("aria-valuenow", "5");
    await expect(page.getByText("Tu IMC es 22,1", { exact: true })).toBeVisible();
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("peso.png"), animations: "disabled" });
    }
    await continueButton.click();

    await expect(page.getByRole("heading", { name: "¿Cuál es tu peso objetivo?" })).toBeVisible();
    await expect(continueButton).toBeDisabled();
    await weight.press("PageDown");
    await weight.press("PageDown");
    await expect(page.getByText(/por debajo de la referencia/i)).toBeVisible();
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("peso-objetivo.png"), animations: "disabled" });
    }
    await weight.press("PageUp");
    await weight.press("PageUp");
    await weight.press("ArrowUp");
    await expect(page.getByText("IMC objetivo de 22,4", { exact: true })).toBeVisible();
    await continueButton.click();

    await expect(page.getByRole("heading", { name: "¿Cuál es tu fecha de nacimiento?" })).toBeVisible();
    await expect(continueButton).toBeDisabled();
    const year = page.getByRole("spinbutton", { name: "Año" });
    const month = page.getByRole("spinbutton", { name: "Mes" });
    const day = page.getByRole("spinbutton", { name: "Día" });
    expect((await day.boundingBox()).y).toBeGreaterThan((await continueButton.boundingBox()).y);
    await year.press("Home");
    for (let index = 0; index < 10; index++) await year.press("PageUp");
    await expect(year).toHaveAttribute("aria-valuenow", "2000");
    await month.press("ArrowUp");
    await day.press("End");
    await expect(day).toHaveAttribute("aria-valuenow", "29");
    await year.press("ArrowUp");
    await expect(day).toHaveAttribute("aria-valuenow", "28");
    await year.press("ArrowDown");
    await day.press("End");
    const useAdultReference = nextStep !== "entrenar";
    if (!useAdultReference) {
      await year.press("PageUp");
      await year.press("ArrowUp");
      await year.press("ArrowUp");
      await expect(year).toHaveAttribute("aria-valuenow", "2012");
    }
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("fecha-de-nacimiento.png"), animations: "disabled" });
    }
    await continueButton.click();

    const lifestyle = page.getByRole("group", { name: "Estilo de vida" });
    await expect(lifestyle.getByRole("radio")).toHaveCount(2);
    await expect(continueButton).toBeDisabled();
    await lifestyle.getByText("Sí", { exact: true }).click();
    await expect(lifestyle.getByRole("radio", { name: "Sí", exact: true })).toBeChecked();
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("habitos-estilo-de-vida.png"), animations: "disabled" });
    }
    await continueButton.click();

    const activity = page.getByRole("group", { name: "Actividad actual" });
    await expect(activity.getByRole("radio")).toHaveCount(4);
    await expect(continueButton).toBeDisabled();
    await activity.getByText("3–4 entrenamientos por semana", { exact: true }).click();
    if (nextStep === "probar") {
      await page.getByRole("button", { name: "Pregunta anterior" }).click();
      await expect(lifestyle.getByRole("radio", { name: "Sí", exact: true })).toBeChecked();
      await continueButton.click();
      await expect(activity.getByRole("radio", { name: "3–4 entrenamientos por semana" })).toBeChecked();
      await page.screenshot({ path: info.outputPath("habitos-actividad.png"), animations: "disabled" });
    }
    await continueButton.click();

    await expect(
      page.getByRole("heading", { name: "¿Cómo te llamas?" }),
    ).toBeFocused();
    await expect(
      page.getByRole("textbox", { name: "Nombre de usuario" }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: /añadir notas|ir a inicio/i })).toHaveCount(0);
    await expect(continueButton).toBeDisabled();
    expect(onboardingPayload).toBeNull();
    await page.getByLabel("Nombre para tu perfil").fill("Lucía Nueva");
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("nombre.png"), animations: "disabled" });
    }
    await continueButton.click();
    await expect(page.getByRole("heading", { name: "Resumen de tu condición física" })).toBeVisible();
    await expect(page.getByText("Mesomorfo", { exact: true })).toBeVisible();
    await expect(page.getByText("Estilo de vida", { exact: true })).toBeVisible();
    await expect(page.getByText("Nivel de actividad", { exact: true })).toBeVisible();
    await expect(page.getByText("Sedentario", { exact: true })).toBeVisible();
    await expect(page.getByText("3–4 por semana", { exact: true })).toBeVisible();
    const ranges = page.getByRole("list", { name: "Rangos de referencia para adultos" });
    const scale = page.locator(".onboarding-summary__scale");
    const marker = page.locator(".onboarding-summary__marker");
    const indicator = page.locator(".onboarding-summary__indicator");
    await expect(indicator).toHaveText("Tu IMC 22,11");
    await expect(scale).toBeInViewport();
    await expect(scale).toHaveCSS("background-image", /rgb\(145, 215, 250\).*rgb\(250, 130, 116\)/);
    if (useAdultReference) {
      await expect(ranges).toBeVisible();
      await expect(page.getByRole("complementary").locator("svg.lucide-check")).toBeVisible();
      await expect(marker).toBeInViewport();
      expect((await indicator.boundingBox()).y).toBeLessThan((await marker.boundingBox()).y);
    } else {
      await expect(ranges).toHaveCount(0);
      await expect(marker).toHaveCount(0);
      await expect(page.getByRole("complementary").locator("svg")).toHaveCount(0);
      await page.screenshot({ path: info.outputPath("resumen-sin-rangos.png"), animations: "disabled" });
    }
    expect(onboardingPayload).toBeNull();
    if (nextStep === "probar") {
      await page.screenshot({ path: info.outputPath("resumen.png"), animations: "disabled" });
    }
    await continueButton.click();
    await expect(page.locator('[data-active-page="dashboard"]')).toBeVisible();
    expect(onboardingPayload).toEqual({
      sex,
      name: "Lucía Nueva",
      goal: "volumen",
      experienceLevel: "intermediate",
      weeklyFrequency: 4,
      preferredSessionMinutes: 45,
      bodyBuild: "medium",
      musclePriorities: ["arms", "core"],
      weight: 68.5,
      height: 176,
      targetWeight: 69.5,
      birthDate: useAdultReference ? "2000-02-29" : "2012-02-28",
      dailyLifestyle: "sedentary",
      activityLevel: "3-4",
      healthNotes: "",
    });

    if (nextStep === "probar" || nextStep === "volver") {
      {
        const tryRoutine = page.getByRole("button", {
          name: /Ver rutinas sugeridas/,
        });
        await expect(tryRoutine).toBeInViewport();
        await expect
          .poll(() =>
            tryRoutine
              .locator("img")
              .evaluate((image) => image.naturalWidth),
          )
          .toBeGreaterThan(0);
        await tryRoutine.click();
      }

      const training = page.locator('[data-active-page="registrar"]');
      await expect(training.getByRole("heading", { name: "Elige tu entrenamiento" })).toBeVisible();
      await expect(training.getByRole("button", { name: "Ver rutina Tracción" })).toBeVisible();
      await training.getByRole("button", { name: "Ver rutina Cuerpo completo" }).click();
      const editor = page.getByRole("dialog", { name: "Cuerpo completo" });
      for (const item of catalog.slice(0, 3)) {
        await expect(
          editor.getByText(item.name, { exact: true }),
        ).toBeVisible();
      }
      expect(routines).toHaveLength(0);
      await expect(editor.getByRole("button", { name: "Guardar para después" })).toHaveCount(0);
      if (nextStep === "volver") {
        await editor.getByRole("button", { name: "Volver a rutinas" }).click();
        await expect(editor).toHaveCount(0);
        await expect(
          training.getByRole("button", { name: "Ver rutina Cuerpo completo" }),
        ).toBeVisible();
        expect(routines).toHaveLength(0);
        return;
      }
      await editor.getByRole("button", { name: "Iniciar entrenamiento" }).click();

      await expect(training).toBeVisible();
      const reps = training
        .getByLabel("Repeticiones, Prensa de piernas, serie 1")
        .filter({ visible: true });
      await expect(reps).toBeInViewport();
      await training
        .getByLabel("Peso de máquina en kilogramos, Prensa de piernas, serie 1")
        .filter({ visible: true })
        .fill("20");
      await reps.fill("10");
      await training
        .getByRole("button", { name: "Completar Prensa de piernas, serie 1" })
        .filter({ visible: true })
        .click();
      const minimizeTimer = page.getByRole("button", { name: "Minimizar temporizador" });
      if (await minimizeTimer.isVisible()) await minimizeTimer.click();
      await expect(
        training
          .getByRole("button", {
            name: "Marcar Prensa de piernas, serie 1 como pendiente",
          })
          .filter({ visible: true }),
      ).toBeVisible();
      expect(routines).toHaveLength(1);
      expect(routines[0]).toMatchObject({ name: "Cuerpo completo" });
      expect(
        routines[0].exercises.map(({ exerciseId, sets }) => [exerciseId, sets]),
      ).toEqual([
        ["leg-press", 3],
        ["press", 3],
        ["pulldown", 3],
      ]);
      return;
    }

    await page
      .getByRole("button", { name: "Crear mi rutina", exact: true })
      .click();
    await page.getByRole("radio", { name: /Empuje/ }).click();
    releaseCatalog();
    await page
      .getByRole("button", { name: "Elegir ejercicios", exact: true })
      .click();
    await page.getByRole("button", { name: /Press de banca, Pecho/ }).click();
    await page.getByRole("button", { name: "Añadir 1 ejercicio" }).click();
    await page
      .getByRole("textbox", { name: "Nombre de la rutina" })
      .fill("Empuje de Lucía");
    await page
      .getByRole("button", { name: "Crear rutina", exact: true })
      .click();

    const success = page.getByRole("dialog", {
      name: "Tu primera rutina está lista",
    });
    await expect(success.getByText("Empuje de Lucía")).toBeVisible();
    expect(routines).toHaveLength(1);
    if (nextStep === "entrenar") {
      await success.getByRole("button", { name: "Entrenar ahora" }).click();
      await expect(
        page.locator('[data-active-page="registrar"]'),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() =>
            JSON.parse(localStorage.getItem("active_training_snapshot")),
          ),
        )
        .toMatchObject({ selectedRoutineId: routines[0].id, hasStarted: true });
      await expect(
        page
          .getByText("Empuje de Lucía", { exact: true })
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
    } else {
      await success
        .getByRole("button", { name: "Organizar mi semana" })
        .click();
      await expect(
        page.getByText("Elige los días para Empuje de Lucía."),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Lunes: Programar Empuje de Lucía" })
        .click();
      await expect(
        page.getByRole("button", { name: "Lunes: Empuje de Lucía" }),
      ).toBeVisible();
    }
  });
}

test("una cuenta pendiente no puede saltarse la configuracion", async ({
  page,
}) => {
  const user = {
    id: "pending-athlete",
    name: "Atleta Pendiente",
    email: "pending@example.com",
    role: "Cliente",
    trainingMode: "independent",
    onboarding: { status: "pending", completedAt: null },
    profile: {},
    subscription: { plan: "free", status: "active", effectivePlan: "free" },
    entitlements: [],
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return json(route, { user });
    if (path === "/api/auth/profile") {
      return json(route, { profile: {}, security: {}, capabilities: {} });
    }
    return json(route, []);
  });
  await page.addInitScript(() => {
    window.localStorage.setItem("active_page", "dashboard");
  });
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "¿Cuál es tu sexo?" }),
  ).toBeVisible();
  await expect(page.locator('[data-active-page="onboarding"]')).toBeVisible();
});

test("una invitación distingue un fallo de conexión de un enlace vencido", async ({ page }, info) => {
  await page.addInitScript(() => sessionStorage.setItem("gym_dev_auto_login_disabled", "true"));
  const token = "M".repeat(43);
  let invitationState = "offline";
  await page.route("**/api/**", (route) => {
    if (!new URL(route.request().url()).pathname.endsWith(token))
      return json(route, {}, 401);
    if (invitationState === "offline") return json(route, { error: "Temporal" }, 503);
    if (invitationState === "available") return json(route, { coach: { name: "Coach de prueba" } });
    return json(route, { code: "INVITATION_EXPIRED" }, 410);
  });
  await page.goto(`/invitacion/${token}`);
  await expect(page.getByText(/revisa tu conexión/i)).toBeVisible();
  invitationState = "available";
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("heading", { name: "Coach de prueba te invita a entrenar" })).toBeVisible();

  invitationState = "expired";
  await page.reload();
  await expect(page.getByText(/El enlace venció. Pídele a tu coach/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("rirfit_pending_coach_invitation"))).toBeNull();
  await page.screenshot({ path: info.outputPath("invitacion-vencida.png") });
});
