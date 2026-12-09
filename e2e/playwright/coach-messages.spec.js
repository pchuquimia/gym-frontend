import { expect, test } from "@playwright/test";

test("un atleta sin coach no ve Mensajes aunque sea su última pantalla", async ({
  page,
}) => {
  const user = {
    id: "athlete",
    name: "Ana Alumna",
    role: "Cliente",
    trainingMode: "independent",
    isActive: true,
    onboarding: { status: "complete" },
    profile: { language: "es" },
    subscription: { plan: "free", effectivePlan: "free", status: "active" },
  };
  await page.addInitScript((athlete) => {
    localStorage.setItem("active_page", "coach_messages");
    localStorage.setItem("gym_auth_token", "e2e-only-token");
    localStorage.setItem("gym_authenticated_user", JSON.stringify(athlete));
  }, user);
  const inboxRequests = [];
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/api/messages")) inboxRequests.push(path);
    return route.fulfill({
      json: path === "/api/auth/me" ? { user } : {},
    });
  });
  await page.goto("/");
  await expect(page.locator('[data-active-page="dashboard"]')).toBeVisible();
  if (page.viewportSize()?.width < 1024) {
    const navigation = page.locator(".mobile-bottom-nav");
    await expect(
      navigation.getByRole("button", { name: /Mensajes/ }),
    ).toHaveCount(0);
    await navigation.getByRole("button", { name: "Más", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Menu principal" }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: /Mensajes/ }).filter({ visible: true }),
  ).toHaveCount(0);
  expect(inboxRequests).toEqual([]);
});

for (const trainingMode of ["coach_managed", "independent"]) {
  test(`el atleta ${trainingMode} recibe el aviso y tiene Mensajes en su menú`, async ({
    page,
    context,
  }, testInfo) => {
    const coachPage = await context.newPage();
    const messages = [];
    const athlete = {
      id: "athlete",
      name: "Ana Alumna",
      role: "Cliente",
      trainingMode,
      assignedTrainerId: "coach",
      isActive: true,
      onboarding: { status: "complete" },
      coachIntake: { status: "pending", coachId: "coach" },
      profile: { language: "es" },
      subscription: { plan: "free", effectivePlan: "free", status: "active" },
      entitlements: [],
    };
    const coach = {
      ...athlete,
      id: "coach",
      name: "Diego Coach",
      role: "Entrenador",
      trainingMode: "independent",
      assignedTrainerId: null,
    };
    const setup = async (target, user, peer, initialPage) => {
      await target.addInitScript(
        ({ user, initialPage }) => {
          localStorage.setItem("active_page", initialPage);
          localStorage.setItem("gym_auth_token", "e2e-only-token");
          localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
        },
        { user, initialPage },
      );
      await target.route("**/api/**", async (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        const json = (body, status = 200) =>
          route.fulfill({
            status,
            contentType: "application/json",
            body: JSON.stringify(body),
          });
        if (path === "/api/auth/me") return json({ user });
        if (path === "/api/auth/dev-admin")
          return json({ error: "disabled" }, 401);
        if (path === "/api/messages")
          return json({
            conversations: [
              {
                peer,
                lastMessage: messages.at(-1) || null,
                unread: messages.filter(
                  (message) =>
                    message.recipientId === user.id && !message.readAt,
                ).length,
              },
            ],
          });
        if (path === `/api/messages/${peer.id}` && req.method() === "POST") {
          const message = {
            _id: "message-1",
            ...req.postDataJSON(),
            senderId: user.id,
            recipientId: peer.id,
            createdAt: new Date().toISOString(),
            readAt: null,
          };
          messages.push(message);
          return json({ message }, 201);
        }
        if (path === `/api/messages/${peer.id}`)
          return json({ messages, nextCursor: null });
        if (path === `/api/messages/${peer.id}/read`) {
          for (const message of messages)
            if (message.recipientId === user.id)
              message.readAt = new Date().toISOString();
          return json({ updated: messages.length });
        }
        if (path === "/api/nutrition/day")
          return json({ plan: { _id: "meal-plan", content: { meals: [] } }, day: null });
        if (path === "/api/auth/profile")
          return json({
            profile: user.profile,
            security: {},
            capabilities: {},
          });
        if (path === "/api/preferences")
          return json({
            branch: "sopocachi",
            locationMode: "single",
            allowedBranches: ["sopocachi"],
            goals: {},
          });
        if (path === "/api/exercises") return json({ items: [], total: 0 });
        return json({});
      });
      await target.goto("/");
    };
    // Use isolated storage so coach and athlete can remain signed in together.
    const coachContext = await context
      .browser()
      .newContext({ viewport: page.viewportSize() });
    const isolatedCoachPage = await coachContext.newPage();
    await coachPage.close();
    try {
      await setup(page, athlete, coach, "nutricion");
      await expect(
        page.getByRole("heading", { name: "Mi alimentación", exact: true }),
      ).toBeVisible();
      const mobile = (page.viewportSize()?.width || 0) < 1024;
      if (mobile && trainingMode !== "coach_managed")
        await page.getByRole("button", { name: "Más", exact: true }).click();
      await expect(
        page
          .getByRole("button", { name: /Mensajes/ })
          .filter({ visible: true }),
      ).toBeVisible();
      if (mobile && trainingMode === "coach_managed")
        await expect(
          page
            .getByRole("navigation")
            .filter({ visible: true })
            .getByRole("button", { name: "Progreso", exact: true }),
        ).toHaveCount(0);
      if (mobile && trainingMode !== "coach_managed")
        await page
          .getByRole("button", { name: "Cerrar menu principal" })
          .click();
      await setup(isolatedCoachPage, coach, athlete, "coach_messages");
      await isolatedCoachPage
        .getByRole("button", { name: /Ana Alumna/ })
        .click();
      await isolatedCoachPage
        .getByLabel("Escribe un mensaje")
        .fill("Ana, revisemos tu entrenamiento de mañana.");
      await isolatedCoachPage
        .getByRole("button", { name: "Enviar mensaje" })
        .click();
      await expect(
        isolatedCoachPage.getByRole("log").getByText(/Ana, revisemos/),
      ).toBeVisible();
      await expect(
        page.getByText("Nuevo mensaje de tu coach", { exact: true }),
      ).toBeVisible({ timeout: 25_000 });
      await expect(
        page.locator('[aria-label="1 mensajes sin leer"]:visible'),
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("athlete-message-notification.png"),
        fullPage: true,
      });
      if (mobile) {
        if (trainingMode !== "coach_managed")
          await page.getByRole("button", { name: /Más/ }).click();
        await page
          .getByRole("button", { name: /Mensajes/ })
          .filter({ visible: true })
          .click();
        await page.getByRole("button", { name: /Diego Coach/ }).click();
      } else
        await page
          .getByRole("button", { name: "Ver mensaje", exact: true })
          .click();
      await expect(
        page.getByRole("log").getByText(/Ana, revisemos/),
      ).toBeVisible();
      await expect(
        page.locator('[aria-label="1 mensajes sin leer"]:visible'),
      ).toHaveCount(0);
      expect(messages[0].readAt).toBeTruthy();
    } finally {
      await coachContext.close();
    }
  });
}

for (const role of ["Entrenador", "Cliente"]) {
  test(`${role} abre una conversación y envía mensajes`, async ({
    page,
  }, testInfo) => {
    const user = {
      id: role === "Entrenador" ? "coach" : "athlete",
      name: role === "Entrenador" ? "Diego Coach" : "Ana Alumna",
      email: "test@example.invalid",
      role,
      isActive: true,
      trainingMode: role === "Cliente" ? "coach_managed" : "independent",
      assignedTrainerId: role === "Cliente" ? "coach" : null,
      onboarding: { status: "complete" },
      // A new athlete can contact their coach before finishing their intake.
      coachIntake: { status: "pending", coachId: "coach" },
      profile: { language: "es" },
      subscription: { plan: "free", status: "active", effectivePlan: "free" },
      entitlements: [],
    };
    const peer = {
      id: role === "Entrenador" ? "athlete" : "coach",
      name: role === "Entrenador" ? "Ana Alumna" : "Diego Coach",
      role: role === "Entrenador" ? "Cliente" : "Entrenador",
      avatarId: role === "Entrenador" ? "gym-04" : "gym-01",
    };
    const messages = [
      {
        _id: "message-1",
        senderId: peer.id,
        recipientId: user.id,
        text: "¿Revisamos el entrenamiento de mañana?",
        readAt: null,
        createdAt: "2026-10-28T12:00:00.000Z",
      },
    ];
    let sentPayload;
    if ((page.viewportSize()?.width || 0) < 768) {
      // Browser automation has no native soft keyboard. Model its visual
      // viewport separately so dvh stays full-size, as on iOS and Android.
      await page.addInitScript(({ width, height }) => {
        const viewport = Object.assign(new EventTarget(), {
          height,
          width,
          offsetTop: 0,
          offsetLeft: 0,
          scale: 1,
        });
        Object.defineProperty(window, "visualViewport", { value: viewport });
        window.resizeMessageViewport = (height, offsetTop = 0) => {
          Object.assign(viewport, { height, offsetTop });
          viewport.dispatchEvent(new Event("resize"));
        };
      }, page.viewportSize());
    }
    await page.addInitScript(
      ({ user }) => {
        localStorage.setItem("active_page", "coach_messages");
        localStorage.setItem("gym_auth_token", "e2e-only-token");
        localStorage.setItem("gym_authenticated_user", JSON.stringify(user));
      },
      { user },
    );
    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const json = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
      if (path === "/api/auth/me") return json({ user });
      if (path === "/api/auth/dev-admin")
        return json({ error: "disabled" }, 401);
      if (path === "/api/messages")
        return json({
          conversations: [
            {
              peer,
              lastMessage: messages.at(-1),
              unread: messages.filter(
                (message) => message.recipientId === user.id && !message.readAt,
              ).length,
            },
          ],
        });
      if (path === `/api/messages/${peer.id}` && req.method() === "GET")
        return json({ messages, nextCursor: null });
      if (path === `/api/messages/${peer.id}` && req.method() === "POST") {
        sentPayload = req.postDataJSON();
        const message = {
          _id: `message-${messages.length + 1}`,
          ...sentPayload,
          senderId: user.id,
          recipientId: peer.id,
          createdAt: "2026-10-28T12:01:00.000Z",
        };
        messages.push(message);
        return json({ message }, 201);
      }
      if (path.endsWith("/read")) {
        for (const message of messages)
          if (message.recipientId === user.id)
            message.readAt = "2026-10-28T12:01:00.000Z";
        return json({ updated: 1 });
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
      return json([]);
    });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Mensajes", exact: true }),
    ).toBeVisible();
    const pageHeader = page.locator(
      ".messages-page > .mobile-page-header--main",
    );
    await expect(pageHeader).toBeVisible();
    await expect(
      page.locator(".messenger__contacts [data-avatar-id]"),
    ).toHaveAttribute("data-avatar-id", peer.avatarId);
    await expect(page.getByText("RIRFIT CONNECT", { exact: true })).toHaveCount(
      0,
    );
    expect(
      await pageHeader
        .getByRole("heading", { name: "Mensajes", exact: true })
        .evaluate((element) => ({
          size: getComputedStyle(element).fontSize,
          weight: getComputedStyle(element).fontWeight,
        })),
    ).toEqual({
      size: await page.evaluate(() => `${Math.min(44, Math.max(33.6, window.innerWidth * 0.08))}px`),
      weight: "600",
    });
    await page.screenshot({
      path: testInfo.outputPath(`messages-list-${role}.png`),
      fullPage: true,
      animations: "disabled",
    });
    const listBounds = await page.locator(".messenger").boundingBox();
    await page.getByRole("button", { name: new RegExp(peer.name) }).click();
    await expect(
      page.getByRole("log").getByText("¿Revisamos el entrenamiento de mañana?"),
    ).toBeVisible();
    await expect(pageHeader).toBeVisible();
    await expect(
      page.locator(".messenger__thread-header [data-avatar-id]"),
    ).toHaveAttribute("data-avatar-id", peer.avatarId);
    const chatBounds = await page.locator(".messenger").boundingBox();
    expect(chatBounds.y).toBe(listBounds.y);
    expect(chatBounds.height).toBe(listBounds.height);
    if ((page.viewportSize()?.width || 0) < 768) {
      const navigation = page.locator(".mobile-bottom-nav");
      await expect(navigation).toBeVisible();
      const navBounds = await navigation.boundingBox();
      expect(chatBounds.y + chatBounds.height).toBeLessThan(navBounds.y);
    }
    await page
      .getByLabel("Escribe un mensaje")
      .fill("Sí, revisemos las cargas y el horario.");
    await page.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(
      page.getByRole("log").getByText("Sí, revisemos las cargas y el horario."),
    ).toBeVisible();
    await expect(page.getByLabel("Escribe un mensaje")).toHaveValue("");
    expect(sentPayload.clientMessageId).toBeTruthy();
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
    await page.screenshot({
      path: testInfo.outputPath(`messages-${role}.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.screenshot({
      path: testInfo.outputPath(`messages-${role}-dark.png`),
      fullPage: true,
      animations: "disabled",
    });
    await page.evaluate(() =>
      document.documentElement.classList.remove("dark"),
    );
    if ((page.viewportSize()?.width || 0) < 768) {
      const input = page.getByLabel("Escribe un mensaje");
      const chat = page.locator(".messages-page");
      const navigation = page.locator(".mobile-bottom-nav");
      const originalViewport = page.viewportSize();
      const visualHeight = originalViewport.height - 300;
      const visualTop = 36;
      await input.fill(
        "Mensaje con el teclado abierto\nSegunda línea\nTercera línea",
      );
      await page.evaluate(
        ({ height, top }) => window.resizeMessageViewport(height, top),
        {
          height: visualHeight,
          top: visualTop,
        },
      );
      await expect(chat).toHaveAttribute("data-keyboard-open", "true");
      await expect(navigation).toBeHidden();
      await expect(pageHeader).toBeHidden();
      const expectKeyboardLayout = async (height, top) => {
        await expect
          .poll(async () => {
            const header = await page
              .locator(".messenger__thread-header")
              .boundingBox();
            const composer = await page
              .locator(".messenger__composer")
              .boundingBox();
            const history = await page.getByRole("log").boundingBox();
            return (
              header.y >= top &&
              history.height > 0 &&
              composer.y >= header.y + header.height &&
              composer.y + composer.height <= top + height
            );
          })
          .toBe(true);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(originalViewport.width + 1);
      };
      await expectKeyboardLayout(visualHeight, visualTop);
      await page.getByRole("button", { name: "Enviar mensaje" }).click();
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await expect(chat).toHaveAttribute("data-keyboard-open", "true");
      await expectKeyboardLayout(visualHeight, visualTop);

      messages.push({
        _id: "message-4",
        senderId: peer.id,
        recipientId: user.id,
        text: "Respuesta mientras escribes",
        readAt: null,
        createdAt: "2026-10-28T12:02:00.000Z",
      });
      const pageScroll = await page.evaluate(() => window.scrollY);
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await expect(
        page.getByRole("log").getByText("Respuesta mientras escribes"),
      ).toBeVisible();
      await expect(input).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
      await expectKeyboardLayout(visualHeight, visualTop);
      await page.screenshot({
        path: testInfo.outputPath(`messages-keyboard-${role}.png`),
      });

      // Android can also resize the layout viewport when the keyboard opens.
      await page.setViewportSize({ ...originalViewport, height: visualHeight });
      await page.evaluate(
        (height) => window.resizeMessageViewport(height),
        visualHeight,
      );
      await expectKeyboardLayout(visualHeight, 0);
      await page.setViewportSize(originalViewport);
      await input.blur();
      await page.evaluate(
        (height) => window.resizeMessageViewport(height),
        originalViewport.height,
      );
      await expect(chat).not.toHaveAttribute("data-keyboard-open");
      await expect(navigation).toBeVisible();
      await expect(pageHeader).toBeVisible();
      const restored = await page.locator(".messenger").boundingBox();
      expect(restored.height).toBeCloseTo(chatBounds.height, 0);
      await page
        .getByRole("button", { name: "Volver a conversaciones" })
        .click();
      await expect(
        page.getByRole("textbox", { name: "Buscar conversación" }),
      ).toBeVisible();
    }
  });
}
