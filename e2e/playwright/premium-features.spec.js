import { expect, test } from "@playwright/test";

const athlete = {
  _id: "a1",
  id: "a1",
  name: "Ana Atleta",
  email: "ana@example.com",
  role: "Cliente",
  isActive: true,
  trainingMode: "coach_managed",
  assignedTrainerId: "c1",
  priority: "high",
  trainingCount: 2,
  lastTraining: { date: "2026-08-12" },
  profile: { goal: "Hipertrofia" },
};

const coach = {
  _id: "c1",
  id: "c1",
  name: "Carlos Coach",
  email: "coach@example.com",
  role: "Entrenador",
  isActive: true,
};

const json = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

async function mockApplication(page, { user, users = [], onRequest } = {}) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    onRequest?.({ request, path, method });

    if (path === "/api/auth/me") return json(route, { user });
    if (path === "/api/auth/dev-admin")
      return json(route, { error: "disabled" }, 401);
    if (path === "/api/users" && method === "GET") return json(route, users);
    if (path === "/api/coach/portfolio") {
      return json(route, {
        summary: {
          athletes: 1,
          attention: 1,
          sessionsThisWeek: 2,
          adherence: 50,
        },
        athletes: [athlete],
        alerts: [
          {
            athleteId: "a1",
            athleteName: "Ana Atleta",
            code: "inactive",
            severity: "high",
            title: "7 dias sin entrenar",
          },
        ],
      });
    }
    if (path === "/api/coach/athletes") return json(route, [athlete]);
    if (path === "/api/coach/link-code") {
      return json(route, { coachCode: "RIRFIT-TEST0000", athleteCount: 1 });
    }
    if (path === "/api/coach/plan-catalog") {
      return json(route, { plans: [], routines: [] });
    }
    if (path === "/api/coach/athletes/a1/overview") {
      return json(route, { athlete, plans: [], routines: [], templates: [] });
    }
    if (path === "/api/coach/athletes/a1/weekly-report") {
      return json(route, {
        athlete: { id: "a1", name: "Ana Atleta" },
        period: { from: "2026-08-10", to: "2026-08-16" },
        adherence: { completed: 2, target: 4, percentage: 50 },
        current: { volume: 4200, sets: 24 },
        comparison: { volumePercent: 12, setsPercent: 9 },
        readiness: { score: 82 },
        alerts: [],
        recommendation: "Mantener la carga y revisar la recuperacion.",
      });
    }
    if (path === "/api/coach/athletes/a1/plan-draft" && method === "POST") {
      return json(route, {
        source: "rules_v1",
        rationale: ["Basado en la adherencia reciente."],
        plan: {
          name: "Plan Hipertrofia - Ana",
          level: "intermediate",
          goal: "Hipertrofia",
          durationWeeks: 8,
          startDate: "2026-08-17",
          scheduleMode: "fixed",
          weeklySchedule: [
            { dayIndex: 1, type: "training", focus: "Full body" },
            { dayIndex: 2, type: "rest", focus: "" },
            { dayIndex: 3, type: "training", focus: "Full body" },
          ],
        },
      });
    }
    if (path === "/api/check-ins/latest") return json(route, { checkIn: null });
    if (path === "/api/check-ins" && method === "POST") {
      const body = request.postDataJSON();
      return json(route, {
        checkIn: {
          ...body,
          readinessState: "ready",
          readinessScore: 82,
        },
        recommendation: "Puedes entrenar segun lo planificado.",
      });
    }
    if (path === "/api/analytics/intelligence") {
      return json(route, {
        dataset: {
          sessions: 8,
          firstDate: "2026-07-01",
          lastDate: "2026-08-17",
          completeness: 96,
          setEntries: 80,
          exerciseObservations: 32,
          recordLimit: 2000,
        },
        totals: { volume: 24000, sets: 80, durationMinutes: 480 },
        weekly: [],
        prediction: {
          available: false,
          reason: "Se necesitan mas semanas de historial",
          sampleSize: 0,
        },
        anomalies: [],
        descriptive: {
          volume: {},
          duration: {},
          sets: {},
          correlations: { volumeDuration: null, volumeSets: null },
        },
        machineLearning: { available: false, clusters: [] },
        deepLearning: {
          ready: false,
          readiness: 10,
          currentSessions: 8,
          requiredSessions: 200,
          sequenceCoverage: 50,
          modelType: "Serie temporal multivariable",
        },
        infrastructure: {
          storage: "MongoDB",
          aggregation: "API Node.js",
          delivery: "JSON agregado",
          rawRowsSent: 0,
        },
        advanced: {
          available: true,
          requiresPremium: false,
          decisionSupport: {
            score: 84,
            state: "optimal",
            confidence: "alta",
            recommendation:
              "Mantener la sesion planificada y progresar con tecnica estable.",
            adjustment: { minPercent: 0, maxPercent: 5 },
            load: {
              acuteVolume: 4200,
              chronicWeeklyVolume: 4000,
              ratio: 1.05,
              sessionsLast7Days: 3,
              consecutiveDays: 1,
            },
            adherence: { completed: 3, target: 4, percentage: 75 },
            weight: {
              currentKg: 72,
              change30dPercent: 0.5,
              observations: 4,
            },
            factors: [
              {
                code: "check_in",
                label: "Check-in reciente",
                tone: "positive",
                detail: "84/100 registrado hoy.",
              },
              {
                code: "load_stable",
                label: "Carga estable",
                tone: "positive",
                detail: "La carga se mantiene cerca del patron previo.",
              },
            ],
          },
          exerciseProgression: {
            available: true,
            exercisesAnalyzed: 4,
            actionable: 1,
            items: [
              {
                exerciseId: "bench-press",
                name: "Press banca",
                muscleGroup: "Pecho",
                sessionCount: 6,
                lastDate: "2026-08-17",
                current: { oneRM: 104, weight: 80, reps: 9 },
                bestOneRM: 104,
                changePercent: 0.8,
                status: "plateau",
                confidence: "alta",
                suggestedWeightKg: 82,
                suggestion:
                  "Prueba 82 kg manteniendo el rango actual de repeticiones.",
                history: [],
              },
            ],
          },
          periodComparison: {
            period: {
              current: { from: "2026-08-17", to: "2026-08-17" },
              previous: { from: "2026-08-10", to: "2026-08-10" },
              elapsedDays: 1,
              comparisonMode: "equivalent_weekdays",
            },
            metrics: {
              sessions: {
                available: true,
                hasReference: true,
                current: 2,
                previous: 1,
                changePercent: 100,
                trend: "up",
              },
              volume: {
                available: true,
                hasReference: true,
                current: 4200,
                previous: 3800,
                changePercent: 10.5,
                trend: "up",
              },
              strength: {
                available: true,
                hasReference: true,
                current: 104,
                previous: 100,
                changePercent: 4,
                trend: "up",
                comparableExercises: 3,
              },
              adherence: {
                available: true,
                hasReference: true,
                current: 100,
                previous: 50,
                changePercent: 100,
                trend: "up",
                target: 2,
              },
              recovery: {
                available: true,
                hasReference: true,
                current: 84,
                previous: 78,
                changePercent: 7.7,
                trend: "up",
                currentObservations: 1,
                previousObservations: 1,
              },
            },
          },
        },
      });
    }
    if (path === "/api/routines") return json(route, []);
    if (path === "/api/trainings") return json(route, []);
    if (path === "/api/preferences") {
      return json(route, {
        branch: "sopocachi",
        locationMode: "single",
        allowedBranches: ["sopocachi"],
        goals: {},
      });
    }
    if (path === "/api/sessions" || path === "/api/photos")
      return json(route, []);
    if (path === "/api/exercises") {
      return json(route, { items: [], total: 0, page: 1, limit: 500 });
    }
    return json(route, {});
  });
}

async function openAs(page, activePage, user, options = {}) {
  await mockApplication(page, { user, ...options });
  await page.addInitScript(
    ({ pageName }) => {
      window.localStorage.clear();
      window.sessionStorage.clear();
      window.localStorage.setItem("active_page", pageName);
    },
    { pageName: activePage },
  );
  await page.goto("/");
}

test("el coach puede consultar su cartera sin pagar", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium");
  await openAs(page, "coach_athletes", coach);
  await expect(
    page.getByRole("heading", { name: "Centro de control" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Ana Atleta 7 dias sin entrenar/ }),
  ).toBeVisible();
});

test("el atleta independiente puede guardar su estado diario sin pagar", async ({
  page,
}) => {
  await openAs(page, "check_in", {
    ...athlete,
    trainingMode: "independent",
    assignedTrainerId: null,
  });
  await expect(
    page.getByRole("heading", { name: /te sientes hoy/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Guardar estado de hoy" }).click();
  await expect(
    page.getByText("Estado de hoy guardado", { exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-active-page="dashboard"]')).toBeVisible();
});

for (const trainingMode of ["independent", "coach_managed"]) {
  test(`Datos muestra recomendaciones y ejercicios sin pagar en modo ${trainingMode}`, async ({
    page,
  }) => {
    await openAs(page, "data_intelligence", {
      ...athlete,
      trainingMode,
      assignedTrainerId: trainingMode === "coach_managed" ? "c1" : null,
      coachIntake: {
        coachId: "c1",
        status: "submitted",
        submittedAt: "2026-08-17T12:00:00Z",
      },
    });
    await expect(
      page.getByText(/Mantener la sesion planificada/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Ejercicios", exact: true }).click();
    await expect(page.getByText("Press banca")).toBeVisible();
    await expect(page.getByText(/Prueba 82 kg/)).toBeVisible();
  });
}

test("el directorio de administración no ofrece gestionar Premium", async ({
  page,
}) => {
  const admin = {
    id: "admin1",
    name: "Admin Principal",
    role: "Admin",
    isActive: true,
  };
  await openAs(page, "coach_admin", admin, { users: [admin, athlete] });
  await page.getByRole("button", { name: "Directorio" }).click();
  await page.getByRole("button", { name: "Acciones para Ana Atleta" }).click();
  await expect(
    page.getByRole("button", { name: "Gestionar Premium" }),
  ).toHaveCount(0);
});

test("un acceso guardado al centro de suscripciones vuelve a Inicio", async ({
  page,
}) => {
  await openAs(page, "planes", {
    ...athlete,
    trainingMode: "independent",
    assignedTrainerId: null,
  });
  await expect(page.locator('[data-active-page="dashboard"]')).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Planes y Premium/ }),
  ).toHaveCount(0);
});
