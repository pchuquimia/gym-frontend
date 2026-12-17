import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MobileDailyPlan from "./MobileDailyPlan";

const openPending = async () => {
  await userEvent.click(screen.getByRole("button", { name: /registros? pendientes? hoy/ }));
  return screen.getByRole("dialog", { name: "Pendientes de hoy" });
};

const baseProps = {
  date: new Date("2026-09-09T12:00:00"),
  user: { name: "Pedro Invitado", onboarding: { status: "pending" } },
  coach: { name: "Coach Pablo" },
  weekDays: [
    { key: "2026-09-07" },
    { key: "2026-09-08" },
    { key: "2026-09-09", isToday: true },
    { key: "2026-09-10" },
    { key: "2026-09-11" },
    { key: "2026-09-12" },
    { key: "2026-09-13" },
  ],
  workoutTask: {
    title: "LOWER A",
    subtitle: "6 ejercicios · 55 min",
    actionLabel: "Comenzar entrenamiento",
  },
  onOpenProfile: vi.fn(),
  onStartEvaluation: vi.fn(),
  onOpenPlan: vi.fn(),
  onOpenCheckIn: vi.fn(),
  onOpenWorkout: vi.fn(),
  onOpenWeighIn: vi.fn(),
  onOpenTrackingMission: vi.fn(),
};

const renderPlan = (props = {}) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MobileDailyPlan {...baseProps} {...props} />
    </QueryClientProvider>,
  );
};

describe("MobileDailyPlan", () => {
  it("oculta el peso personal entre fechas sin duplicarlo en registros rápidos", async () => {
    const onOpenWeighIn = vi.fn();
    const user = { role: "Cliente", trainingMode: "independent" };
    const weight = {
      id: "personal-weight", type: "weight", title: "Peso",
      personal: true, nextDueDate: "2026-09-16",
    };
    const betweenDates = renderPlan({ user, trackingMissions: [{ ...weight, dueToday: false }] });
    expect(screen.queryByRole("button", { name: /registrar peso/i })).toBeNull();
    betweenDates.unmount();

    renderPlan({ user, trackingMissions: [{ ...weight, dueToday: true }], onOpenWeighIn });
    const section = await openPending();
    await userEvent.click(within(section).getByRole("button", { name: /pendiente: peso/i }));
    expect(onOpenWeighIn).toHaveBeenCalledOnce();
  });

  it("muestra los seguimientos personales antes del primer entrenamiento", async () => {
    const onOpenWeighIn = vi.fn();
    renderPlan({
      user: { role: "Cliente", trainingMode: "independent" },
      starterStage: "no_routine",
      trackingMissions: [{ id: "personal-weight", type: "weight", title: "Peso", personal: true }],
      onOpenWeighIn,
    });
    expect(screen.getByLabelText("Actividad semanal")).toBeVisible();
    await openPending();
    await userEvent.click(screen.getByRole("button", { name: /pendiente: peso/i }));
    expect(onOpenWeighIn).toHaveBeenCalledOnce();
  });

  it("avisa solo de los registros pendientes de hoy y quita el aviso cuando se guardan", async () => {
    const user = { role: "Cliente", trainingMode: "independent" };
    const weight = { id: "personal-weight", type: "weight", title: "Peso", personal: true, dueToday: true };
    const photos = { id: "personal-photos", type: "photos", title: "Fotos", personal: true, dueToday: false };
    const pending = renderPlan({ user, trackingMissions: [weight, photos] });
    await userEvent.click(screen.getByRole("button", { name: "1 registro pendiente hoy" }));
    expect(screen.getByRole("dialog", { name: "Pendientes de hoy" })).toBeVisible();
    pending.unmount();

    renderPlan({ user, trackingMissions: [{ ...weight, completed: true }, photos] });
    expect(screen.queryByRole("button", { name: /registro pendiente hoy/i })).toBeNull();
    expect(screen.getByRole("button", { name: /completado: peso/i })).toBeVisible();
  });

  it.each([true, false])(
    "usa fotos laterales para peso y check-in (atleta con coach: %s)",
    async (managed) => {
      const onOpenWeighIn = vi.fn();
      const onOpenTrackingMission = vi.fn();
      const types = [
        ["weight", "daily-weight-card.webp"],
        ["measurements", "daily-measurements-card.webp"],
        ["photos", "daily-progress-photos-card.webp"],
        ["check_in", "daily-checkin-card.webp"],
        ["final_evaluation", "daily-final-assessment-card.webp"],
      ];
      renderPlan({
        user: { role: "Cliente", assignedTrainerId: managed ? "coach" : null },
        journeyStage: managed ? "plan_assigned" : null,
        trackingMissions: types.map(([type]) => ({
          id: type,
          type,
          title: `Registro ${type}`,
          required: true,
          completed: false,
        })),
        onOpenWeighIn,
        onOpenTrackingMission,
      });
      expect(screen.queryByRole("button", { name: /Pendiente:/ })).toBeNull();
      for (const [type, image] of types) {
        const tracking = await openPending();
        const card = within(tracking).getByRole("button", {
          name: new RegExp(`Registro ${type}`),
        });
        expect(card.querySelector("img")).toHaveAttribute(
          "src",
          `/images/${image}`,
        );
        expect(card).toHaveClass("daily-tracking-row", "is-pending");
        await userEvent.click(card);
        if (type === "weight") expect(onOpenWeighIn).toHaveBeenCalledOnce();
        else if (type === "final_evaluation")
          expect(onOpenTrackingMission).toHaveBeenCalledWith(type, expect.objectContaining({ type }));
        else expect(onOpenTrackingMission).toHaveBeenCalledWith(type);
      }
    },
  );
  it.each(["evaluation_pending", "plan_assigned"])(
    "keeps the meal section in the daily workspace during %s",
    (journeyStage) => {
      renderPlan({
        journeyStage,
        nutritionContent: (
          <section aria-label="Alimentación">Almuerzo</section>
        ),
      });
      expect(
        within(
          screen.getByRole("region", { name: "Tu plan del día" }),
        ).getByRole("region", { name: "Alimentación" }),
      ).toBeVisible();
      expect(screen.queryByText("Vinculado como tu coach")).toBeNull();
    },
  );
  it("muestra la notificación del coach y permite abrir su mensaje", async () => {
    const open = vi.fn();
    const read = vi.fn();
    const notification = {
      _id: "notice",
      type: "coach_message",
      peerId: "coach",
      title: "Nuevo mensaje de tu coach",
      message: "Revisemos la próxima sesión",
    };
    renderPlan({
      notifications: [notification],
      notificationUnread: 1,
      onReadNotifications: read,
      onOpenNotification: open,
    });
    expect(screen.queryByText("Últimas novedades")).toBeNull();
    expect(screen.queryByText(notification.message)).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Notificaciones, 1 sin leer" }),
    );
    expect(screen.getByText(notification.message)).toBeVisible();
    expect(
      screen.getByRole("dialog", { name: "Notificaciones" }),
    ).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", { name: /Nuevo mensaje de tu coach/ }),
    );
    expect(open).toHaveBeenCalledWith(notification);
    expect(read).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("guía al usuario sin rutina hacia su primer entrenamiento", async () => {
    const onTryStarterRoutine = vi.fn();
    const onCreateRoutine = vi.fn();
    const onOpenLibrary = vi.fn();
    renderPlan({
      coach: null,
      starterStage: "no_routine",
      profile: { name: "Lucía", goal: "volumen", weeklyFrequency: 3 },
      onTryStarterRoutine,
      onCreateRoutine,
      onOpenLibrary,
    });

    expect(
      screen.getByRole("button", { name: /Tu primer entrenamiento.*Ver rutinas sugeridas/ }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: "Mi día" })).toBeVisible();
    expect(screen.queryByText("Ganar masa muscular · 3 días por semana")).toBeNull();
    expect(screen.getByLabelText("Actividad semanal")).toBeVisible();
    expect(screen.queryByText("Misión de hoy")).toBeNull();
    expect(screen.queryByText("Series por grupo muscular")).toBeNull();
    expect(screen.queryByText("Registrar progreso")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /Ver rutinas sugeridas/ }));
    expect(onTryStarterRoutine).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Crear mi rutina" }));
    expect(onCreateRoutine).toHaveBeenCalledTimes(1);
    await userEvent.click(
      screen.getByRole("button", { name: "Explorar ejercicios" }),
    );
    expect(onOpenLibrary).toHaveBeenCalledTimes(1);
  });

  it("invita a iniciar la primera sesión cuando ya hay rutina", async () => {
    const onOpenWorkout = vi.fn();
    renderPlan({
      coach: null,
      starterStage: "ready_to_train",
      onOpenWorkout,
    });

    const row = screen.getByRole("button", { name: /Tu primer entrenamiento.*Elegir entrenamiento/ });
    expect(row.querySelector("img[src]")).toHaveAttribute("src", "/images/routine-upper.webp");
    expect(screen.queryByText("Misión de hoy")).toBeNull();
    await userEvent.click(
      row,
    );
    expect(onOpenWorkout).toHaveBeenCalledTimes(1);
  });

  it("ofrece recuperación en descanso sin mostrar la tarjeta de check-in pendiente", async () => {
    const onOpenWorkout = vi.fn();
    renderPlan({
      workoutTask: {
        type: "rest",
        title: "Hoy toca descansar",
        subtitle: "Descanso para tu próxima sesión.",
        actionLabel: "Ver recuperación",
        completed: true,
      },
      checkInTask: {
        title: "Check-in diario",
        subtitle: "Sueño, energía y molestias · 20 s",
      },
      onOpenWorkout,
    });

    const rest = screen.getByRole("button", { name: "Ver recuperación" });
    expect(
      screen.queryByRole("button", { name: /Check-in diario/ }),
    ).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Bienestar y progreso" }),
    ).toBeNull();
    expect(rest).toHaveTextContent("Hoy toca descansar");
    expect(rest.querySelector(".daily-workout__action.is-primary")).toBeNull();
    await userEvent.click(rest);
    expect(onOpenWorkout).toHaveBeenCalledTimes(1);
  });

  it("muestra una fila compacta para elegir rutina desde el dashboard", async () => {
    const onOpenWorkout = vi.fn();
    renderPlan({
      workoutTask: { type: "empty", title: "Tu entrenamiento", actionLabel: "Elegir rutina" },
      onOpenWorkout,
    });
    const workout = screen.getByRole("button", { name: "Elegir rutina" });
    expect(workout).toHaveClass("is-compact");
    expect(workout.querySelector(".daily-workout__photo img")).toBeVisible();
    expect(within(workout).getAllByText("Tu entrenamiento")).toHaveLength(1);
    await userEvent.click(workout);
    expect(onOpenWorkout).toHaveBeenCalledOnce();
  });

  it("permite ver la sesión completada sin mostrar check-in ni iniciar otra sesión", async () => {
    const onOpenWorkout = vi.fn();
    renderPlan({
      workoutTask: {
        type: "completed",
        title: "UPPER",
        subtitle: "Entrenamiento completado",
        actionLabel: "Ver resumen",
        completed: true,
      },
      checkInTask: {
        title: "Check-in diario",
        subtitle: "Pendiente",
        completed: false,
      },
      onOpenWorkout,
    });

    const workout = screen.getByRole("button", { name: "Ver resumen" });
    expect(
      screen.queryByRole("button", { name: /Check-in diario/ }),
    ).toBeNull();
    expect(workout).toHaveTextContent("Completado");
    expect(workout).toHaveTextContent("UPPER");
    expect(workout).toHaveClass("is-complete");
    expect(workout.querySelector(".daily-workout__photo img")).toHaveAttribute("src", "/images/dashboard-workout-completed-color.jpg");
    expect(workout.querySelector(".daily-workout__badge")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Comenzar entrenamiento" }),
    ).toBeNull();
    expect(workout.querySelectorAll("button")).toHaveLength(0);
    await userEvent.click(workout);
    expect(onOpenWorkout).toHaveBeenCalledOnce();
  });

  it("pone los registros debajo del resumen y muestra las series desde el primer día", async () => {
    const onOpenWeighIn = vi.fn();
    const props = {
      workoutTask: { type: "completed", title: "Upper A", actionLabel: "Ver resumen" },
      trackingMissions: [{ type: "weight", title: "Peso corporal", personal: true, completed: true }],
      onOpenWeighIn,
    };
    const firstDay = { date: "2026-09-09", completedSets: 3, byPrimaryMuscle: [{ name: "Pecho", sets: 3 }] };
    const first = renderPlan({ ...props, workoutSeries: [firstDay] });
    const summary = screen.getByRole("button", { name: "Ver resumen" });
    const tracking = screen.getByRole("region", { name: "Bienestar y progreso" });
    expect(summary.parentElement).toBe(tracking.parentElement);
    expect(summary.nextElementSibling).toBe(tracking);
    const saved = within(tracking).getByRole("button", { name: "Completado: Peso corporal" });
    expect(within(saved).getByRole("img", { name: "Completado" })).toBeVisible();
    await userEvent.click(saved);
    expect(onOpenWeighIn).toHaveBeenCalledOnce();
    expect(screen.getByRole("img", { name: /3 series .*Pecho: 3/ })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Tu planificación" })).toBeNull();

    first.unmount();
    renderPlan({ ...props, workoutSeries: [firstDay, { ...firstDay, date: "2026-09-08" }] });
    expect(screen.getAllByRole("img", { name: /3 series .*Pecho: 3/ })).toHaveLength(2);
  });

  it("abre el perfil al tocar la foto del usuario", async () => {
    const onOpenProfile = vi.fn();
    renderPlan({ onOpenProfile });

    await userEvent.click(screen.getByRole("button", { name: "Abrir perfil" }));

    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it("ofrece continuar la evaluación solo al dueño del borrador", () => {
    const key = "rirfit_onboarding_draft:coach:alumno:coach";
    window.localStorage.setItem(key, JSON.stringify({ intakeAnswers: { goal: "Fuerza" } }));
    const user = { id: "alumno", role: "Cliente", assignedTrainerId: "coach" };
    try {
      const current = renderPlan({ journeyStage: "evaluation_pending", user });
      expect(screen.getByRole("button", { name: "Continuar evaluación" })).toBeVisible();
      current.unmount();
      renderPlan({ journeyStage: "evaluation_pending", user: { ...user, id: "otro" } });
      expect(screen.getByRole("button", { name: "Comenzar evaluación" })).toBeVisible();
    } finally {
      window.localStorage.removeItem(key);
    }
  });

  it("prioriza la evaluacion al aceptar la invitacion", () => {
    const { container } = renderPlan({ journeyStage: "evaluation_pending" });
    expect(
      screen.getByRole("button", { name: "Comenzar evaluación" }),
    ).toBeVisible();
    expect(screen.queryByText("Misión de hoy")).toBeNull();
    expect(container.querySelector(".managed-start__photo")).toHaveAttribute(
      "src",
      "/images/daily-checkin-card.webp",
    );
  });

  it("confirma el envío y permite escribir al coach mientras prepara el plan", async () => {
    const onOpenCoachMessages = vi.fn();
    const { container } = renderPlan({
      journeyStage: "evaluation_submitted",
      coach: { name: "Ana Rojas" },
      onOpenCoachMessages,
      user: {
        name: "Pedro Invitado",
        onboarding: {
          status: "complete",
        },
        coachIntake: {
          coachId: "coach-1",
          status: "submitted",
          submittedAt: "2026-09-09T13:24:00.000Z",
        },
      },
    });
    expect(screen.getByText("Evaluación enviada")).toBeVisible();
    expect(screen.getByText("Tu coach está preparando tu plan")).toBeVisible();
    expect(container.querySelector(".managed-start__photo")).toHaveAttribute("src", "/images/coach-dashboard.webp");
    expect(screen.getByText(/Enviada el 9/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Mensaje a tu coach.*Ana Rojas/ }));
    expect(onOpenCoachMessages).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText("Actividad semanal")).toBeNull();
    expect(screen.queryByText("Comenzar entrenamiento")).toBeNull();
  });

  it("mantiene los registros requeridos del coach separados de los opcionales", () => {
    renderPlan({
      journeyStage: "plan_assigned",
      activePlanContext: {
        name: "Mes 1 · Adaptación",
        currentWeek: 1,
        durationWeeks: 6,
        progress: 17,
      },
      checkInTask: {
        title: "Check-in diario",
        subtitle: "Completado",
        completed: true,
      },
      trackingMissions: [
        {
          id: "weight-today",
          type: "weight",
          title: "Peso de seguimiento",
          subtitle: "Registrar peso actual",
          required: true,
          completed: false,
        },
      ],
    });
    const planContext = screen.getByText("Mes 1 · Adaptación");
    const workoutAction = screen.getByRole("button", {
      name: "Comenzar entrenamiento",
    });
    expect(
      workoutAction.compareDocumentPosition(planContext) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "1 registro pendiente hoy" })).toBeVisible();
    expect(screen.getAllByText("Mes 1 · Adaptación")).toHaveLength(1);
    expect(screen.queryByText("Vinculado como tu coach")).toBeNull();
    expect(screen.queryByText("Próximo paso")).toBeNull();
    expect(screen.queryByText("Solicitado por tu coach")).toBeNull();
    expect(screen.queryByRole("button", { name: /Peso/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Hidratación/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Registros opcionales" })).toBeNull();
    expect(screen.queryByText("3 accesos")).toBeNull();
    expect(screen.queryByText("Otros registros")).toBeNull();
    expect(workoutAction).toBeVisible();
    expect(screen.queryByRole("region", { name: "Bienestar y progreso" })).toBeNull();
  });

  it("abre el progreso de la planificación desde su tarjeta", async () => {
    const onOpenPlan = vi.fn();
    renderPlan({
      journeyStage: "plan_assigned",
      activePlanContext: {
        id: "plan-1",
        name: "Mes 1 · Continuación",
        currentWeek: 2,
        durationWeeks: 4,
        progress: 50,
      },
      onOpenPlan,
    });
    const planCard = screen.getByRole("button", {
      name: "Ver progreso de Mes 1 · Continuación",
    });
    expect(screen.getByText("Semana 2 de 4")).toBeVisible();
    const chart = screen.getByRole("heading", {
      name: "Series por entrenamiento",
    });
    expect(
      chart.compareDocumentPosition(planCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", {
        name: "Ver progreso de Mes 1 · Continuación",
      }),
    );
    expect(onOpenPlan).toHaveBeenCalledTimes(1);
  });

  it("muestra el trabajo muscular sin registros opcionales del atleta independiente", () => {
    renderPlan({
      workoutSeries: [
        {
          key: "session-1",
          name: "Piernas",
          date: "2026-09-09",
          completedSets: 23,
          byPrimaryMuscle: [
            { name: "Cuádriceps", sets: 10 },
            { name: "Isquiotibiales", sets: 7 },
            { name: "Espalda", sets: 6 },
          ],
        },
      ],
    });

    const workout = screen.getByRole("button", {
      name: "Comenzar entrenamiento",
    });
    const muscleHeading = screen.getByRole("heading", {
      name: "Series por entrenamiento",
    });
    expect(
      workout.compareDocumentPosition(muscleHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByLabelText(/Esta semana:/)).toBeVisible();
    expect(
      screen.getByRole("group", {
        name: "Series diarias por músculo, agrupadas por semana",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("img", { name: /8 sept 2026: Descanso/ }),
    ).toBeVisible();
    expect(screen.queryByRole("img", { name: /10 sept 2026/ })).toBeNull();
    expect(
      screen.getByLabelText(/Esta semana: 7 sept 2026 – 9 sept 2026/),
    ).toBeVisible();
    expect(
      within(
        screen.getByRole("group", {
          name: "Series diarias por músculo, agrupadas por semana",
        }),
      ).getAllByRole("img"),
    ).toHaveLength(10);
    expect(screen.queryByRole("heading", { name: "Registros opcionales" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Fotos|Hidratación/ })).toBeNull();
  });

  it("no inventa barras cuando no hay series completadas", () => {
    renderPlan({ journeyStage: "plan_assigned" });
    const chart = screen.getByRole("group", { name: /Series diarias por músculo/ });
    expect(chart).toBeVisible();
    expect(within(chart).getAllByRole("img")).toHaveLength(10);

    expect(
      screen.getByText(
        "Completa una serie para ver qué grupos musculares trabajaste.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it.each([1, 6, 0])(
    "permite abrir el detalle con %s grupos",
    async (count) => {
      const onOpenMuscleDetails = vi.fn();
      renderPlan({
        journeyStage: "plan_assigned",
        workoutSeries: [
          {
            key: "session-1",
            name: "Torso",
            date: "2026-09-09",
            completedSets: 33,
            byPrimaryMuscle: [
              { name: "Espalda", sets: 8 },
              { name: "Bíceps", sets: 7 },
              { name: "Pecho", sets: 6 },
              { name: "Tríceps", sets: 5 },
              { name: "Hombros", sets: 4 },
              { name: "Core", sets: 3 },
            ].slice(0, count),
          },
        ],
        onOpenMuscleDetails,
      });

      await userEvent.click(
        screen.getByRole("button", {
          name: "Ver series por grupo muscular por entrenamiento",
        }),
      );
      expect(onOpenMuscleDetails).toHaveBeenCalledTimes(1);
    },
  );

  it("abre el ingreso rapido de peso sin navegar al historial", async () => {
    const onOpenWeighIn = vi.fn();
    const onOpenTrackingMission = vi.fn();
    renderPlan({
      journeyStage: "plan_assigned",
      trackingMissions: [
        {
          id: "weight-today",
          type: "weight",
          title: "Peso de seguimiento",
          subtitle: "Registrar peso actual",
          required: true,
          completed: false,
        },
      ],
      onOpenWeighIn,
      onOpenTrackingMission,
    });

    await openPending();
    await userEvent.click(
      screen.getByRole("button", { name: /Peso de seguimiento/ }),
    );

    expect(onOpenWeighIn).toHaveBeenCalledTimes(1);
    expect(onOpenTrackingMission).not.toHaveBeenCalledWith("weight");
  });

  it("muestra solo las tareas asignadas por el coach, incluidas las opcionales y completadas", async () => {
    const onOpenTrackingMission = vi.fn();
    renderPlan({
      journeyStage: "plan_assigned",
      trackingMissions: [
        {
          id: "check_in",
          type: "check_in",
          title: "Check-in de bienestar",
          subtitle: "Pendiente",
          required: true,
          completed: false,
        },
        {
          id: "photos",
          type: "photos",
          title: "Fotos de progreso",
          subtitle: "1 vista pendiente",
          required: false,
          completed: false,
        },
        {
          id: "weight",
          type: "weight",
          title: "Peso de seguimiento",
          subtitle: "70 kg registrados",
          required: true,
          completed: true,
        },
      ],
      onOpenTrackingMission,
    });
    const tracking = screen.getByRole("region", { name: "Bienestar y progreso" });
    expect(screen.getByRole("button", { name: "1 registro pendiente hoy" })).toBeVisible();
    expect(within(tracking).getAllByRole("button")).toHaveLength(2);
    expect(within(tracking).getByText("Opcional")).toBeVisible();
    expect(
      within(tracking).getByRole("status", {
        name: "Estado de los registros asignados",
      }),
    ).toHaveTextContent("1 registro guardado hoy");
    const completedCard = within(tracking).getByRole("button", {
      name: /Completado: Peso de seguimiento/,
    });
    expect(completedCard).toHaveClass("is-completed");
    expect(within(completedCard).getByText("70 kg registrados")).toBeVisible();
    expect(completedCard).toHaveAccessibleName(/Editar peso/);
    expect(
      within(tracking).getByRole("button", {
        name: /Opcional: Fotos de progreso/,
      }),
    ).toHaveClass("is-optional");
    expect(
      within(tracking).getByRole("button", {
        name: /Completado: Peso de seguimiento/,
      }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /Medidas/ })).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Registros opcionales" }),
    ).toBeNull();
    await userEvent.click(
      within(await openPending()).getByRole("button", { name: /Check-in de bienestar/ }),
    );
    expect(onOpenTrackingMission).toHaveBeenCalledWith("check_in");
    await userEvent.click(
      within(tracking).getByRole("button", { name: /Fotos de progreso/ }),
    );
    expect(onOpenTrackingMission).toHaveBeenCalledWith("photos");
  });

  it("no añade tareas de seguimiento cuando el coach no las ha programado para hoy", () => {
    renderPlan({
      user: { role: "Cliente", assignedTrainerId: "coach" },
      journeyStage: "plan_assigned",
      trackingMissions: [],
    });
    expect(
      screen.queryByRole("region", { name: "Bienestar y progreso" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Peso|Fotos|Medidas/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /Hidratación/ })).toBeNull();
  });

  it("distingue un borrador de un plan programado", async () => {
    const onOpenScheduledPlan = vi.fn();
    const { rerender } = renderPlan({
      journeyStage: "plan_drafting",
      planningContext: { status: "draft", name: "Bloque inicial" },
    });
    expect(screen.getByText("Tu coach está preparando tu plan")).toBeVisible();
    expect(screen.queryByText("Misión de hoy")).toBeNull();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MobileDailyPlan
          {...baseProps}
          journeyStage="plan_scheduled"
          onOpenScheduledPlan={onOpenScheduledPlan}
          planningContext={{
            status: "scheduled",
            id: "future-plan",
            name: "Bloque inicial",
            startDate: "2026-09-14T00:00:00.000Z",
          }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Tu plan está listo")).toBeVisible();
    expect(screen.getByText(/Bloque inicial comenzará/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Ver planificación" }));
    expect(onOpenScheduledPlan).toHaveBeenCalledWith("future-plan");
  });

  it("muestra la gráfica de series sin el bloque de Tu actividad", () => {
    renderPlan();
    expect(screen.queryByRole("region", { name: "Tu actividad" })).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Series por entrenamiento" }),
    ).toBeVisible();
  });

  it("mantiene continuar como acción principal durante una sesión", () => {
    renderPlan({
      workoutTask: {
        type: "active",
        title: "Continúa LOWER A",
        subtitle: "4 de 14 series",
        actionLabel: "Continuar entrenamiento",
      },
      checkInTask: { title: "Check-in diario", subtitle: "Pendiente" },
    });
    expect(
      screen.getByRole("button", { name: "Continuar entrenamiento" }),
    ).toHaveTextContent("En curso");
    expect(screen.queryByText("Completar check-in")).toBeNull();
  });

  it("deshabilita el registro y entrenamiento en modo de solo lectura", async () => {
    renderPlan({
      readOnly: true,
      trackingMissions: [{ type: "photos", title: "Fotos de progreso", required: true }],
    });
    expect(
      screen.getByRole("button", { name: "Comenzar entrenamiento" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: /Completar Check-in diario/ }),
    ).toBeNull();
    await openPending();
    expect(screen.getByRole("button", { name: /Fotos/ })).toBeDisabled();
  });
});
