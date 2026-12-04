import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import TrainingScheduleConfirmation from "./TrainingScheduleConfirmation";

describe("TrainingScheduleConfirmation", () => {
  it("muestra la fecha de guardado y confirma con una acción breve", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <TrainingScheduleConfirmation
        actualDate="2026-10-29"
        confirmLabel="Guardar"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(
      screen.getByRole("dialog", { name: "Cambiar día de entrenamiento" }),
    ).toHaveAccessibleDescription(
      /^Se registrará el jueves 29 de octubre\s*\.$/,
    );
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Guardar" }),
    );
    expect(onConfirm).toHaveBeenCalledOnce();
  });
  it("cancela el cambio sin iniciar la sesión", async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <TrainingScheduleConfirmation
        actualDate="2026-10-29"
        advancesCycle
        confirmLabel="Entrenar"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      /Se registrará el jueves 29 de octubre.*Al guardar, el ciclo avanzará/,
    );
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
