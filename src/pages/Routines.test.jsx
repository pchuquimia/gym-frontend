import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAssignableRoutines,
  getPlanTodayState,
  RoutineModal,
  TrainingPlanSchedule,
} from "./Routines";
import { api } from "../services/api";
import RoutineDetails from "../components/training/RoutineDetails";

const schedule = [
  {
    slotId: "slot_1",
    dayIndex: 1,
    type: "training",
    focus: "Empuje",
    routineId: "routine_1",
  },
  {
    slotId: "slot_2",
    dayIndex: 2,
    type: "training",
    focus: "Piernas",
    routineId: null,
  },
  ...Array.from({ length: 5 }, (_, index) => ({
    slotId: `slot_${index + 3}`,
    dayIndex: index + 3,
    type: "rest",
    focus: "",
    routineId: null,
  })),
];

afterEach(() => {
  localStorage.removeItem("routine_edit_library_draft");
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("TrainingPlanSchedule", () => {
  it("abre la ficha con el día del plan sin iniciar una sesión", async () => {
    const routine = { id: "routine_1", name: "Empuje A", exercises: [{ name: "Press", sets: 3 }] };
    const onOpenRoutine = vi.fn();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 7, 10, 12));
    render(
      <TrainingPlanSchedule
        plan={{ _id: "plan_1", status: "active", scheduleMode: "fixed", startDate: "2026-08-10", weeklySchedule: schedule }}
        routines={[routine]}
        trainings={[]}
        isManagedClient
        onOpenRoutine={onOpenRoutine}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Ver ejercicios de Empuje A" }));
    expect(onOpenRoutine).toHaveBeenCalledWith(routine, schedule[0]);
    expect(screen.queryByRole("button", { name: "Iniciar", exact: true })).toBeNull();
  });

  it("no ofrece acciones de edición cuando la planificación finalizó", () => {
    render(
      <TrainingPlanSchedule
        plan={{
          _id: "plan_1",
          status: "completed",
          scheduleMode: "fixed",
          startDate: "2026-08-10",
          weeklySchedule: schedule,
        }}
        routines={[
          {
            id: "routine_1",
            name: "Empuje A",
            exercises: [{ name: "Press", sets: 3 }],
          },
        ]}
        trainings={[]}
        isManagedClient={false}
        onChooseRoutine={vi.fn()}
        onOpenRoutine={vi.fn()}
        onDuplicateRoutine={vi.fn()}
        onDeleteRoutine={vi.fn()}
        duplicatingRoutineId=""
        onStartRoutine={vi.fn()}
        onAdvanceCycle={vi.fn()}
        advancingCycle={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Ver ejercicios de Empuje A" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Asignar" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cambiar rutina de Lunes" }),
    ).toBeNull();
    expect(screen.queryByLabelText("Opciones de Empuje A")).toBeNull();
  });

  it("muestra las opciones de rutina solo al editar la agenda", () => {
    render(
      <TrainingPlanSchedule
        plan={{
          _id: "plan_1",
          status: "active",
          scheduleMode: "fixed",
          startDate: "2026-08-24",
          weeklySchedule: schedule,
        }}
        routines={[
          {
            id: "routine_1",
            name: "Empuje A",
            exercises: [{ name: "Press", sets: 3 }],
          },
        ]}
        trainings={[]}
        isManagedClient={false}
        onChooseRoutine={vi.fn()}
        onOpenRoutine={vi.fn()}
        onDuplicateRoutine={vi.fn()}
        onDeleteRoutine={vi.fn()}
        duplicatingRoutineId=""
        onStartRoutine={vi.fn()}
        onAdvanceCycle={vi.fn()}
        advancingCycle={false}
      />,
    );

    expect(screen.queryByLabelText("Opciones de Empuje A")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Opciones de Empuje A")).toBeVisible();
    expect(screen.getByRole("button", { name: "Listo" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Cambiar rutina de Lunes" }),
    ).toBeNull();
  });

  it("muestra automáticamente la semana actual sin repetir selectores de semanas", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-19T12:00:00"));
    render(
      <TrainingPlanSchedule
        plan={{
          _id: "plan_1",
          status: "active",
          scheduleMode: "fixed",
          startDate: "2026-08-10",
          durationWeeks: 4,
          weeklySchedule: schedule,
        }}
        routines={[]}
        trainings={[]}
        isManagedClient={false}
        onChooseRoutine={vi.fn()}
        onOpenRoutine={vi.fn()}
        onDuplicateRoutine={vi.fn()}
        onDeleteRoutine={vi.fn()}
        duplicatingRoutineId=""
        onStartRoutine={vi.fn()}
        onAdvanceCycle={vi.fn()}
        advancingCycle={false}
      />,
    );

    expect(screen.getByText("Semana 2 de 4")).toBeVisible();
    expect(screen.queryByLabelText("Seleccionar semana de la planificación")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Semana \d/ })).toBeNull();
  });

  it("cuenta una rutina que se movió de fecha solo en su bloque original", () => {
    render(
      <TrainingPlanSchedule
        plan={{
          _id: "plan_1",
          status: "completed",
          scheduleMode: "fixed",
          startDate: "2026-08-10",
          durationWeeks: 4,
          weeklySchedule: schedule.map((day) =>
            day.slotId === "slot_2" ? { ...day, routineId: "routine_1" } : day,
          ),
        }}
        routines={[
          {
            id: "routine_1",
            name: "Empuje A",
            exercises: [{ name: "Press", sets: 3 }],
          },
        ]}
        trainings={[
          {
            date: "2026-09-01",
            routineId: "routine_1",
            trainingPlanId: "plan_1",
            trainingPlanSlotId: "slot_1",
          },
        ]}
        isManagedClient={false}
        onChooseRoutine={vi.fn()}
        onOpenRoutine={vi.fn()}
        onDuplicateRoutine={vi.fn()}
        onDeleteRoutine={vi.fn()}
        duplicatingRoutineId=""
        onStartRoutine={vi.fn()}
        onAdvanceCycle={vi.fn()}
        advancingCycle={false}
      />,
    );

    expect(screen.getByText("1 de 2 realizados")).toBeVisible();
    expect(screen.getByText("Completada")).toBeVisible();
  });
});

it("presenta la ficha con la portada y los datos de la rutina antes de iniciar", async () => {
  const onStart = vi.fn();
  render(
    <RoutineDetails
      routine={{ name: "Empuje A", level: "beginner", description: "Controla el descenso en cada repetición." }}
      exercises={[
        { name: "Press", muscle: "Pecho", equipment: ["Mancuernas"], sets: 3, reps: "10" },
        { name: "Remo", primaryMuscleGroup: "Espalda", sets: 2 },
        { name: "Aperturas", muscle: "pecho", isExtra: true },
      ]}
      types={[{ id: "push", label: "Empuje", image: "/images/routine-push.webp" }]}
      levelLabels={{ beginner: "Principiante" }}
      onClose={vi.fn()}
      onStart={onStart}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: "Empuje A" });
  expect(dialog.querySelector("img")).toHaveAttribute("src", "/images/routine-push.webp");
  expect(within(dialog).getByText(/Principiante/)).toBeVisible();
  expect(within(dialog).getByText("Mancuernas")).toBeVisible();
  expect(onStart).not.toHaveBeenCalled();
  const chest = within(dialog).getByRole("heading", { name: "Pecho", exact: true }).parentElement;
  const back = within(dialog).getByRole("heading", { name: "Espalda", exact: true }).parentElement;
  expect(within(chest).getByText("3 series · 10 rep.")).toBeVisible();
  expect(within(chest).getByText("Aperturas")).toBeVisible();
  expect(within(back).getByText("Remo")).toBeVisible();
  await userEvent.click(within(dialog).getByRole("button", { name: "Iniciar entrenamiento" }));
  expect(onStart).toHaveBeenCalledOnce();
});

describe("getPlanTodayState", () => {
  it("identifica un descanso programado en la fecha actual", () => {
    const state = getPlanTodayState({
      plan: {
        _id: "plan_1",
        scheduleMode: "fixed",
        startDate: "2026-08-24",
        durationWeeks: 4,
        weeklySchedule: schedule,
      },
      now: new Date(2026, 7, 26, 12),
    });

    expect(state?.index).toBe(2);
    expect(state?.isRest).toBe(true);
    expect(state?.isCompleted).toBe(false);
  });

  it("reconoce la sesión de hoy como completada", () => {
    const trainingDaySchedule = schedule.map((day, index) =>
      index === 2
        ? {
            ...day,
            type: "training",
            routineId: "routine_2",
            focus: "Tirón",
          }
        : day,
    );
    const state = getPlanTodayState({
      plan: {
        _id: "plan_1",
        scheduleMode: "fixed",
        startDate: "2026-08-24",
        durationWeeks: 4,
        weeklySchedule: trainingDaySchedule,
      },
      routines: [{ id: "routine_2", name: "Tirón A", exercises: [] }],
      trainings: [
        {
          date: "2026-08-26T18:00:00.000Z",
          routineId: "routine_2",
          trainingPlanId: "plan_1",
          trainingPlanSlotId: "slot_3",
        },
      ],
      now: new Date(2026, 7, 26, 12),
    });

    expect(state?.routine?.name).toBe("Tirón A");
    expect(state?.isRest).toBe(false);
    expect(state?.isCompleted).toBe(true);
  });
});

describe("getAssignableRoutines", () => {
  it("muestra una sola opción por rutina y prioriza la copia del plan actual", () => {
    const original = {
      id: "routine_lower",
      name: "Lower A",
      kind: "personal",
    };
    const continuationCopy = {
      id: "routine_lower_continuation",
      name: "Lower A",
      kind: "assigned",
      sourceRoutineId: "routine_lower",
      trainingPlanId: "plan_continuation",
      isAvailableForTraining: false,
    };
    const result = getAssignableRoutines([original, continuationCopy], {
      id: "plan_continuation",
      weeklySchedule: [
        { type: "training", routineId: "routine_lower_continuation" },
      ],
    });

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("routine_lower_continuation");
  });

  it("conserva una copia creada por el usuario cuando tiene otro nombre", () => {
    const result = getAssignableRoutines(
      [
        { id: "routine_lower", name: "Lower A", kind: "personal" },
        {
          id: "routine_lower_copy",
          name: "Lower A (Copia)",
          sourceRoutineId: "routine_lower",
          kind: "personal",
        },
      ],
      { id: "plan_new", weeklySchedule: [] },
    );

    expect(result.map((routine) => routine.id)).toEqual([
      "routine_lower",
      "routine_lower_copy",
    ]);
  });
});

describe("RoutineModal drafts", () => {
  it("prioriza los más usados del enfoque y permite ampliar a todos los grupos", () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="create"
          availableExercises={[
            { id: "press-bar", name: "Press", muscle: "Pecho", equipment: ["Barra"], branches: ["general"], usageCount: 5 },
            { id: "press-dumbbell", name: "Press", muscle: "Pecho", equipment: ["Mancuernas"], branches: ["general"] },
            { id: "squat", name: "Sentadilla", muscle: "Cuadriceps", equipment: ["Barra"], branches: ["general"], usageCount: 100 },
          ]}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const focusChoices = within(
      screen.getByRole("radiogroup", { name: "Enfoque de la rutina" }),
    ).getAllByRole("radio");
    expect(focusChoices).toHaveLength(8);
    focusChoices.forEach((choice) => {
      expect(choice.querySelector("img")).toHaveAttribute("src");
      expect(choice.querySelector("img")).toHaveAttribute("alt", "");
    });
    fireEvent.click(screen.getByRole("radio", { name: /Empuje/ }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir ejercicios" }));
    expect(screen.getByRole("button", { name: "Empuje", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Todos los grupos" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByRole("button", { name: /Press, Pecho/ })).toHaveLength(2);
    expect(screen.getByText("Tus más usados")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Sentadilla/ })).toBeNull();
    expect(screen.queryByText("Toca un ejercicio para seleccionarlo.")).toBeNull();
    expect(screen.getByRole("group", { name: "Filtrar ejercicios por equipamiento" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Todos los grupos" }));
    expect(screen.getByRole("button", { name: /Sentadilla/ })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Press, Pecho, Barra" }));
    fireEvent.click(screen.getByRole("button", { name: "Añadir 1 ejercicio" }));
    expect(screen.queryByRole("heading", { name: "Elegir ejercicios" })).toBeNull();
    expect(screen.getAllByText("Press").length).toBeGreaterThan(0);
  });

  it("permite añadir complementos de grupos fuera del enfoque", () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const availableExercises = [
      { id: "press", name: "Press", muscle: "Pecho", branches: ["general"] },
      {
        id: "raise",
        name: "Elevación lateral",
        muscle: "Hombros",
        branches: ["general"],
      },
      {
        id: "extension",
        name: "Extensión",
        muscle: "Triceps",
        branches: ["general"],
      },
      {
        id: "calf",
        name: "Elevación de pantorrilla",
        muscle: "Pantorrillas",
        branches: ["general"],
      },
    ];

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="create"
          availableExercises={availableExercises}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("radio", { name: /Empuje/ }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir ejercicios" }));

    expect(
      screen.getByRole("button", {
        name: "Mostrar otros grupos musculares",
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Pantorrillas" }),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Mostrar otros grupos musculares",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Pantorrillas" }));

    expect(
      screen.getByText("Se añadirá como complemento de la rutina."),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Elevación de pantorrilla/ }),
    ).toBeVisible();

    const filterGroup = screen.getByRole("group", {
      name: "Filtrar ejercicios por equipamiento",
    });
    const orderBeforeSelection = within(filterGroup)
      .getAllByRole("button")
      .map((button) => button.textContent);
    fireEvent.click(within(filterGroup).getByRole("button", { name: "Barra" }));
    const orderAfterSelection = within(filterGroup)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(orderAfterSelection).toEqual(orderBeforeSelection);
  });

  it("abre la información del ejercicio al tocar su imagen", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(api, "getExercise").mockResolvedValue({
      id: "press",
      name: "Press",
      muscle: "Pecho",
      branches: ["general"],
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="edit"
          initialData={{
            id: "routine_1",
            name: "Empuje A",
            exercises: [
              { name: "Press", exerciseId: "press", muscle: "Pecho", sets: 3 },
            ],
          }}
          availableExercises={[
            {
              id: "press",
              name: "Press",
              muscle: "Pecho",
              branches: ["general"],
            },
          ]}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByLabelText("Ver información de Press"));
    expect(screen.getByText("Detalle del ejercicio")).toBeVisible();
    await waitFor(() => expect(api.getExercise).toHaveBeenCalledWith("press"));
  });

  it("añade una alternativa con un solo toque desde un selector contextual", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const availableExercises = [
      { id: "press", name: "Press", muscle: "Pecho", branches: ["general"] },
      {
        id: "fly",
        name: "Aperturas",
        muscle: "Pecho",
        branches: ["general"],
      },
    ];

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="edit"
          initialData={{
            id: "routine_1",
            name: "Empuje A",
            exercises: [
              { name: "Press", exerciseId: "press", muscle: "Pecho", sets: 3 },
            ],
          }}
          availableExercises={availableExercises}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByLabelText("Configurar Press"));
    expect(screen.getByText("Ajustar ejercicio")).toBeVisible();
    expect(screen.queryByText("Ejercicio opcional")).toBeNull();
    expect(screen.getByLabelText("Trabajar un lado a la vez")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Elegir reemplazo/ }));

    expect(screen.getByText("Alternativa para")).toBeVisible();
    expect(screen.getByPlaceholderText("Buscar reemplazo")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Selecciona una alternativa/ }),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Usar Aperturas como alternativa",
      }),
    );

    expect(screen.queryByPlaceholderText("Buscar reemplazo")).toBeNull();
    expect(screen.getByText("Ajustar ejercicio")).toBeVisible();
    expect(screen.getAllByText("Aperturas").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Quitar Aperturas" }));
    expect(screen.queryAllByRole("button", { name: "Quitar Aperturas" })).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /Elegir reemplazo/ }));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Usar Aperturas como alternativa",
      }),
    );
    expect(screen.getByRole("button", { name: "Quitar Aperturas" })).toBeVisible();
    const options = screen.getByRole("dialog", {
      name: "Ajustar ejercicio: Press",
    });
    const done = within(options).getByRole("button", { name: "Listo" });
    await waitFor(() => expect(done).toHaveFocus());
    fireEvent.keyDown(done, { key: "Escape" });
    expect(options).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Editar rutina" })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText("Configurar Press")).toHaveFocus(),
    );
    expect(screen.getByText("1 alternativa")).toBeVisible();
  });

  it("reordena con teclado y con clic, mantiene el foco y guarda el orden del bloque", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();
    const exerciseList = [
      { exerciseId: "press", name: "Press", muscle: "Pecho", sets: 2 },
      { exerciseId: "remo", name: "Remo", muscle: "Espalda", sets: 3 },
      { exerciseId: "fly", name: "Aperturas", muscle: "Pecho", sets: 4 },
    ];
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const editor = (initialData) => (
      <QueryClientProvider client={client}>
        <RoutineModal
          mode="edit"
          initialData={initialData}
          availableExercises={[]}
          onSave={onSave}
          onClose={onClose}
        />
      </QueryClientProvider>
    );
    const { unmount } = render(
      editor({
        id: "routine-1",
        name: "Torso A",
        exerciseOrderMode: "muscle_blocks",
        exercises: exerciseList,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Volver", exact: true }));
    expect(onClose).toHaveBeenCalledOnce();
    const up = screen.getByRole("button", { name: "Subir Aperturas" });
    const down = screen.getByRole("button", { name: "Bajar Aperturas" });
    expect(down).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.queryByRole("button", { name: "Subir Remo" }),
    ).not.toBeInTheDocument();

    up.focus();
    await user.keyboard("{Enter}");
    expect(up).toHaveFocus();
    expect(up).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Aperturas está en la posición 1 de 3."),
    ).toBeInTheDocument();
    await user.click(down);
    expect(down).toHaveFocus();
    expect(
      screen.getByText("Aperturas está en la posición 2 de 3."),
    ).toBeInTheDocument();
    await user.click(up);
    await user.click(screen.getByRole("button", { name: "Guardar rutina" }));
    const [saved] = onSave.mock.calls[0];
    expect(saved.exercises.map((exercise) => exercise.exerciseId)).toEqual([
      "fly", "press", "remo",
    ]);
    expect(saved.exercises[0]).not.toHaveProperty("editorKey");

    unmount();
    render(editor(saved));
    expect(
      screen.getByRole("button", { name: "Subir Aperturas" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("ofrece una sola acción global para añadir ejercicios opcionales", () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const availableExercises = [
      { id: "press", name: "Press", muscle: "Pecho", branches: ["general"] },
      {
        id: "fly",
        name: "Aperturas",
        muscle: "Pecho",
        branches: ["general"],
      },
      {
        id: "raise",
        name: "Elevación lateral",
        muscle: "Hombros",
        branches: ["general"],
      },
    ];

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="edit"
          initialData={{
            id: "routine_1",
            name: "Empuje A",
            exercises: [
              { name: "Press", exerciseId: "press", muscle: "Pecho", sets: 3 },
              {
                name: "Elevación lateral",
                exerciseId: "raise",
                muscle: "Hombros",
                sets: 3,
              },
            ],
          }}
          availableExercises={availableExercises}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(
      screen.getAllByRole("button", { name: /Añadir opcional/ }),
    ).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Extra$/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Añadir opcional/ }));
    expect(screen.getByText("Ejercicios opcionales")).toBeVisible();
    expect(
      screen.getByText("No forman parte del recorrido principal."),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /Aperturas/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Añadir 1 opcional" }),
    );
    expect(screen.getByText("Opcional")).toBeVisible();
  });

  it("mantiene el enfoque como resumen y permite editar claramente el nombre", async () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const availableExercises = [
      { id: "press", name: "Press", muscle: "Pecho", branches: ["general"] },
      {
        id: "raise",
        name: "Elevación lateral",
        muscle: "Hombros",
        branches: ["general"],
      },
      {
        id: "extension",
        name: "Extensión",
        muscle: "Triceps",
        branches: ["general"],
      },
    ];

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="create"
          availableExercises={availableExercises}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("radio", { name: /Empuje/ }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir ejercicios" }));

    fireEvent.click(screen.getByRole("button", { name: /Press/ }));
    fireEvent.click(screen.getByRole("button", { name: /Elevación lateral/ }));
    fireEvent.click(screen.getByRole("button", { name: /Extensión/ }));
    fireEvent.click(screen.getByRole("button", { name: "Añadir 3 ejercicios" }));

    expect(screen.queryByText("Cambiar enfoque")).not.toBeInTheDocument();
    expect(screen.getByText("Empuje").closest("p")).toHaveTextContent(
      "Empuje · Pecho, Hombros, Triceps",
    );

    const nameInput = screen.getByRole("textbox", {
      name: /Nombre de la rutina/,
    });
    expect(nameInput).toHaveValue("Pecho · Hombros · Triceps");
    fireEvent.change(nameInput, { target: { value: "Empuje A" } });
    expect(nameInput).toHaveValue("Empuje A");
  });

  it("guarda automáticamente el avance de una rutina nueva", async () => {
    localStorage.removeItem("routine_edit_library_draft");
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const availableExercises = [
      { id: "press", name: "Press", muscle: "Pecho", branches: ["general"] },
      {
        id: "raise",
        name: "Elevación lateral",
        muscle: "Hombros",
        branches: ["general"],
      },
      {
        id: "extension",
        name: "Extensión",
        muscle: "Triceps",
        branches: ["general"],
      },
    ];

    render(
      <QueryClientProvider client={queryClient}>
        <RoutineModal
          mode="create"
          availableExercises={availableExercises}
          existingRoutines={[]}
          onSave={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("radio", { name: /Empuje/ }));

    await waitFor(() => {
      expect(localStorage.getItem("routine_edit_library_draft")).toBeTruthy();
    });
    const draft = JSON.parse(
      localStorage.getItem("routine_edit_library_draft"),
    );
    expect(draft.origin).toBe("autosave");
    expect(draft.editor.routineType).toBe("push");
    expect(draft.editor.selectedSetupMuscles).toBeNull();
    expect(draft.routine.name).toBe("Pecho · Hombros · Triceps");
  });
});
