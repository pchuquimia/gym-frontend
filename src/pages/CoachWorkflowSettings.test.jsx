import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import CoachWorkflowSettings from "./CoachWorkflowSettings";

const { loadSettings } = vi.hoisted(() => ({ loadSettings: vi.fn() }));
vi.mock("../services/api", () => ({
  api: { getCoachWorkflowSettings: loadSettings },
}));

it("permite reintentar y volver al perfil si falla la carga", async () => {
  loadSettings
    .mockRejectedValueOnce(new Error("Sin conexión"))
    .mockRejectedValueOnce(new Error("Servicio no disponible"));
  const onBack = vi.fn();
  const user = userEvent.setup();
  render(<CoachWorkflowSettings onBack={onBack} />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
  await user.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Servicio no disponible");
  expect(loadSettings).toHaveBeenCalledTimes(2);

  await user.click(screen.getByRole("button", { name: "Volver al perfil" }));
  expect(onBack).toHaveBeenCalledOnce();
});
