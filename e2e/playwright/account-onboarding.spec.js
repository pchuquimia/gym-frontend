import { expect, test } from "@playwright/test";

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

for (const nextStep of ["probar", "guardar", "entrenar", "planificar"]) {
  test(`una cuenta nueva completa su perfil y puede ${nextStep} con su primera rutina`, async ({
    page,
    isMobile,
  }) => {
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
          name: body.username,
          username: body.username,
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
    await page.getByLabel("Nombre de usuario").fill("lucia_nueva");
    await page
      .getByRole("textbox", { name: "Correo electrónico", exact: true })
      .fill("lucia@example.com");
    await page.locator("#register-password").fill("Rirfit1234");
    await page.locator("#register-confirmPassword").fill("Rirfit1234");
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(
      page.getByRole("radiogroup", { name: "Tipo de cuenta" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Tu punto de partida" }),
    ).toBeVisible();
    await page.getByText("Ganar masa", { exact: true }).click();
    await page.getByText("Intermedio", { exact: true }).click();
    const frequency = page.getByRole("group", { name: "Días por semana" });
    await frequency.getByText("4", { exact: true }).click();
    await expect(frequency.getByRole("radio", { name: "4" })).toBeChecked();
    await page.getByRole("button", { name: "Continuar" }).click();

    await expect(
      page.getByRole("heading", { name: "Tu perfil" }),
    ).toBeFocused();
    await expect(
      page.getByRole("textbox", { name: "Nombre de usuario" }),
    ).toHaveCount(0);
    const optional = page.getByRole("button", {
      name: /Añadir datos opcionales/,
    });
    await expect(optional).toHaveAttribute("aria-expanded", "false");
    if (nextStep === "probar") {
      await page.getByRole("button", { name: "Ver rutina de inicio" }).click();
      await expect(page.getByLabel("Nombre para tu perfil")).toBeFocused();
      expect(onboardingPayload).toBeNull();
    }
    await page.getByLabel("Nombre para tu perfil").fill("Lucía Nueva");
    if (nextStep === "planificar") {
      await optional.click();
      await page.getByLabel("Peso (kg)").fill("68.5");
      await page.getByLabel("Notas").fill("Prefiero entrenar por la mañana.");
    }
    await page
      .getByRole("button", {
        name: nextStep === "probar" ? "Ver rutina de inicio" : "Ir a Inicio",
      })
      .click();

    await expect(
      page.locator(
        `[data-active-page="${nextStep === "probar" ? "rutinas" : "dashboard"}"]`,
      ),
    ).toBeVisible();
    expect(onboardingPayload).toEqual({
      name: "Lucía Nueva",
      username: "lucia_nueva",
      goal: "volumen",
      experienceLevel: "intermediate",
      weeklyFrequency: 4,
      ...(nextStep === "planificar" ? { weight: 68.5 } : {}),
      healthNotes:
        nextStep === "planificar" ? "Prefiero entrenar por la mañana." : "",
    });

    if (nextStep === "probar" || nextStep === "guardar") {
      if (nextStep === "guardar") {
        const tryRoutine = page.getByRole("button", {
          name: "Probar rutina de inicio",
        });
        await expect(tryRoutine).toBeInViewport();
        await expect
          .poll(() =>
            page
              .locator(".mobile-daily-plan__starter-hero-image")
              .evaluate((image) => image.naturalWidth),
          )
          .toBeGreaterThan(0);
        await tryRoutine.click();
      }

      const editor = page.getByRole("dialog", { name: "Rutina de inicio" });
      const name = editor.getByRole("textbox", { name: "Nombre de la rutina" });
      await expect(name).toHaveValue("Cuerpo completo");
      for (const item of catalog) {
        await expect(
          editor.getByText(item.name, { exact: true }),
        ).toBeVisible();
      }
      expect(routines).toHaveLength(0);
      await name.fill("Mi primera sesión");
      if (nextStep === "guardar") {
        await editor
          .getByRole("button", { name: "Guardar para después" })
          .click();
        await expect(editor).toHaveCount(0);
        await expect(
          page.locator('[data-active-page="rutinas"]'),
        ).toBeVisible();
        await expect(
          page.getByText("Mi primera sesión", { exact: true }).first(),
        ).toBeVisible();
        expect(routines).toHaveLength(1);
        return;
      }
      await editor.getByRole("button", { name: "Guardar y entrenar" }).click();

      const training = page.locator('[data-active-page="registrar"]');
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
      expect(routines[0]).toMatchObject({ name: "Mi primera sesión" });
      expect(
        routines[0].exercises.map(({ exerciseId, sets }) => [exerciseId, sets]),
      ).toEqual([
        ["leg-press", 2],
        ["press", 2],
        ["pulldown", 2],
      ]);
      return;
    }

    await page
      .getByRole("button", { name: "Crear desde cero", exact: true })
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
    page.getByRole("heading", { name: "Tu punto de partida" }),
  ).toBeVisible();
  await expect(page.locator('[data-active-page="onboarding"]')).toBeVisible();
});
