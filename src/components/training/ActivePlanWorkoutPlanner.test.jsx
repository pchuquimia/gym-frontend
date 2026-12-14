import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ActivePlanWorkoutPlanner from "./ActivePlanWorkoutPlanner";

describe("ActivePlanWorkoutPlanner", () => {
  it("abre el detalle de una rutina independiente sin iniciarla", async () => {
    const onStart = vi.fn();
    const onPreviewRoutine = vi.fn();
    const onOpenPlans = vi.fn();
    const onCreateQuickPlan = vi.fn();
    render(
      <ActivePlanWorkoutPlanner
        plan={null}
        allowStandalone
        completedPlan={{ id: "finished", name: "Bloque terminado" }}
        routines={[
          { id: "first-routine", name: "Mi rutina", exerciseCount: 3 },
          { id: "archived", name: "Rutina archivada", exerciseCount: 3, isArchived: true },
        ]}
        trainings={[]}
        loading={false}
        error=""
        onStart={onStart}
        onPreviewRoutine={onPreviewRoutine}
        onOpenPlans={onOpenPlans}
        onCreateQuickPlan={onCreateQuickPlan}
      />,
    );

    expect(screen.getByText("Entrenamiento libre")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Mi rutina/ }));
    expect(onPreviewRoutine).toHaveBeenCalledWith(expect.objectContaining({ id: "first-routine" }));
    expect(onStart).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Organizar mi semana" }),
    );
    expect(onCreateQuickPlan).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: /Rutina archivada/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ver planificaciones" }));
    expect(onOpenPlans).toHaveBeenCalledOnce();
  });

  it("mantiene la invitación a crear un plan cuando el modo libre está desactivado", () => {
    render(
      <ActivePlanWorkoutPlanner
        plan={null}
        routines={[
          { id: "first-routine", name: "Mi rutina", exerciseCount: 3 },
        ]}
        trainings={[]}
        loading={false}
        error=""
        onOpenPlans={vi.fn()}
      />,
    );
    expect(screen.getByText("No hay una planificación vigente")).toBeVisible();
    expect(screen.queryByText("Entrenamiento libre")).toBeNull();
  });

  it("presenta el cierre del plan y permite extenderlo", async () => {
    const user = userEvent.setup();
    const onExtendPlan = vi.fn();

    render(
      <ActivePlanWorkoutPlanner
        plan={null}
        completedPlan={{
          id: "plan-completed",
          name: "Mes 1",
          status: "completed",
          endDate: "2026-09-06T00:00:00.000Z",
        }}
        routines={[]}
        trainings={[]}
        loading={false}
        error=""
        selectedWeek={0}
        currentDate="2026-09-07"
        onRetry={vi.fn()}
        onOpenPlans={vi.fn()}
        onExtendPlan={onExtendPlan}
        onStart={vi.fn()}
        onAdvance={vi.fn()}
        advancing={false}
        preparingRoutineId=""
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Mes 1 llegó a su fin" }),
    ).toBeVisible();
    expect(
      screen.getByText("Tu progreso y tus marcas quedaron guardados."),
    ).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Extender planificación" }),
    );
    expect(onExtendPlan).toHaveBeenCalledOnce();
  });

  it("muestra la rutina y permite elegir si se usarán tiempos de descanso", async () => {
    const user = userEvent.setup();
    const onRestTimingToggle = vi.fn();

    render(
      <ActivePlanWorkoutPlanner
        plan={{
          id: "plan-1",
          name: "Plan vigente",
          goal: "Fuerza",
          startDate: "2026-08-10",
          scheduleMode: "fixed",
          weeklySchedule: [
            {
              slotId: "slot-1",
              dayIndex: 1,
              type: "training",
              focus: "Jale",
              routineId: "routine-1",
            },
          ],
        }}
        routines={[
          {
            id: "routine-1",
            name: "Upper",
            exercises: [],
            estimatedDuration: 60,
          },
        ]}
        trainings={[]}
        loading={false}
        error=""
        selectedWeek={0}
        currentDate="2026-08-10"
        onRetry={vi.fn()}
        onOpenPlans={vi.fn()}
        onStart={vi.fn()}
        onAdvance={vi.fn()}
        advancing={false}
        preparingRoutineId=""
        restTimingEnabled
        restDurationSeconds={120}
        onRestTimingToggle={onRestTimingToggle}
        onRestDurationChange={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Upper" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Jale" })).toBeNull();
    expect(screen.getByText("Tiempos de descanso")).toBeVisible();
    expect(screen.queryByText(/beta/i)).toBeNull();

    await user.click(
      screen.getByRole("switch", { name: "Usar tiempos de descanso" }),
    );
    expect(onRestTimingToggle).toHaveBeenCalledWith(false);
  });

  it("prioriza hoy y permite revisar otra sesión sin desplegar toda la semana", async () => {
    const user = userEvent.setup();
    const onRestDurationChange = vi.fn();
    const onRestTimingToggle = vi.fn();
    const onStart = vi.fn();

    render(
      <ActivePlanWorkoutPlanner
        plan={{
          id: "plan-2",
          name: "Mes 1",
          goal: "Fuerza",
          startDate: "2026-08-24",
          scheduleMode: "fixed",
          weeklySchedule: [
            { slotId: "slot-1", type: "training", routineId: "upper" },
            { slotId: "slot-2", type: "training", routineId: "lower" },
            { slotId: "slot-3", type: "rest" },
            { slotId: "slot-4", type: "training", routineId: "lower" },
          ],
        }}
        routines={[
          { id: "upper", name: "Upper", exercises: [] },
          { id: "lower", name: "Lower B", exercises: [] },
        ]}
        trainings={[]}
        loading={false}
        error=""
        selectedWeek={0}
        currentDate="2026-08-26"
        restTimingEnabled
        restDurationSeconds={120}
        onRestDurationChange={onRestDurationChange}
        onRestTimingToggle={onRestTimingToggle}
        onRetry={vi.fn()}
        onOpenPlans={vi.fn()}
        onStart={onStart}
        onAdvance={vi.fn()}
        advancing={false}
        preparingRoutineId=""
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Descanso completo" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Lower B" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Ver Jue: Lower B" }));

    expect(screen.getByRole("heading", { name: "Lower B" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Entrenar esta rutina" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "2 min" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "3 min" }));
    expect(onRestDurationChange).toHaveBeenCalledWith(180);
    await user.click(
      screen.getByRole("switch", { name: "Usar tiempos de descanso" }),
    );
    expect(onRestTimingToggle).toHaveBeenCalledWith(false);

    const start = screen.getByRole("button", { name: "Entrenar esta rutina" });
    await user.click(start);

    const overrideDialog = screen.getByRole("dialog", {
      name: "Cambiar día de entrenamiento",
    });
    expect(overrideDialog).toHaveAccessibleDescription(
      /^Se registrará el miércoles 26 de agosto\s*\.$/,
    );
    await user.click(
      within(overrideDialog).getByRole("button", { name: "Volver" }),
    );
    await waitFor(() => expect(start).toHaveFocus());
    expect(onStart).not.toHaveBeenCalled();

    await user.click(start);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Entrenar",
      }),
    );
    expect(onStart).toHaveBeenCalledWith("lower", "slot-4", {
      isScheduleOverride: true,
      scheduledDate: "2026-08-27",
      dayIndex: 3,
      scheduleMode: "fixed",
    });
  });

  it("muestra como finalizada una sesión guardada aunque falten series de la rutina", () => {
    const onStart = vi.fn();
    render(
      <ActivePlanWorkoutPlanner
        plan={{
          id: "partial-plan",
          name: "Plan vigente",
          startDate: "2026-08-26",
          scheduleMode: "fixed",
          weeklySchedule: [{ slotId: "thursday", dayIndex: 4, type: "training", routineId: "upper" }],
        }}
        routines={[{ id: "upper", name: "Upper", exercises: [{ sets: 3 }] }]}
        trainings={[{
          id: "partial-session",
          date: "2026-08-27",
          routineId: "upper",
          volumeBreakdown: { recordedSets: 1, completedSets: 1, incompleteSets: 0 },
        }]}
        selectedWeek={0}
        currentDate="2026-08-27"
        onStart={onStart}
      />,
    );
    expect(screen.getByRole("button", { name: "Ver Jue: Upper" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status", { name: "Sesión finalizada" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Continuar sesión" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Iniciar entrenamiento" })).toBeNull();
    expect(screen.getByText("1 de 1")).toBeVisible();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("presenta una rutina completada como estado final y no permite iniciarla otra vez", () => {
    render(
      <ActivePlanWorkoutPlanner
        plan={{
          id: "plan-3",
          name: "Plan vigente",
          goal: "Fuerza",
          startDate: "2026-08-10",
          scheduleMode: "fixed",
          weeklySchedule: [
            {
              slotId: "slot-1",
              type: "training",
              routineId: "routine-1",
            },
          ],
        }}
        routines={[
          {
            id: "routine-1",
            name: "Upper",
            exercises: [],
            estimatedDuration: 60,
          },
        ]}
        trainings={[
          {
            id: "training-1",
            routineId: "routine-1",
            date: "2026-08-10",
          },
        ]}
        loading={false}
        error=""
        selectedWeek={0}
        currentDate="2026-08-10"
        onRetry={vi.fn()}
        onOpenPlans={vi.fn()}
        onStart={vi.fn()}
        onAdvance={vi.fn()}
        advancing={false}
        preparingRoutineId=""
      />,
    );

    expect(
      screen.getByRole("status", { name: "Rutina completada" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /iniciar entrenamiento/i }),
    ).toBeNull();
  });

  it("mantiene el tiempo promedio completo aunque las calorías usen tiempo efectivo", () => {
    render(
      <ActivePlanWorkoutPlanner
        plan={{
          id: "plan-4",
          name: "Plan vigente",
          startDate: "2026-08-17",
          scheduleMode: "fixed",
          weeklySchedule: [
            { slotId: "slot-1", type: "training", routineId: "lower-b" },
          ],
        }}
        routines={[{ id: "lower-b", name: "Lower B", exercises: [] }]}
        trainings={[
          {
            routineId: "lower-b",
            date: "2026-08-10",
            durationSeconds: 5880,
            workSeconds: 1200,
            restSeconds: 600,
            preparationSeconds: 4080,
          },
        ]}
        loading={false}
        error=""
        selectedWeek={0}
        currentDate="2026-08-17"
        onRetry={vi.fn()}
        onOpenPlans={vi.fn()}
        onStart={vi.fn()}
        onAdvance={vi.fn()}
        advancing={false}
        preparingRoutineId=""
        weightKg={75}
      />,
    );

    expect(screen.getByText("1 h 38 min")).toBeVisible();
    expect(
      screen.getByLabelText(/calorías estimadas, calculadas con el promedio/),
    ).toBeVisible();
  });
});
