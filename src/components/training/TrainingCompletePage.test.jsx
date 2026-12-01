import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import TrainingCompletePage from "./TrainingCompletePage";

const renderModal = (overrides = {}) => {
  const props = {
    routineName: "Upper A",
    completedExercises: 5,
    totalExercises: 5,
    completedSets: 16,
    totalSets: 16,
    progressPercent: 100,
    isComplete: true,
    durationLabel: "00:42:18",
    calorieEstimate: {
      available: true,
      calories: 341,
      minCalories: 280,
      maxCalories: 402,
    },
    photoPreview: "",
    photoError: "",
    onPhotoChange: vi.fn(),
    onClearPhoto: vi.fn(),
    isFinalizing: false,
    onFinish: vi.fn(),
    onDismiss: vi.fn(),
    ...overrides,
  };
  const result = render(<TrainingCompletePage {...props} />);
  return { ...result, props };
};

describe("TrainingCompletePage", () => {
  it("distingue las series completas de una sesión pendiente de guardar", () => {
    const { props } = renderModal();

    expect(
      screen.getByRole("heading", { name: "Revisa tu sesión" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Series completas")).toBeInTheDocument();
    expect(screen.getByText("Pendiente de guardar")).toBeInTheDocument();
    expect(
      screen.queryByText("Entrenamiento guardado"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("5/5")).toBeInTheDocument();
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("00:42:18")).toBeInTheDocument();
    expect(screen.getByText("~341 kcal")).toBeInTheDocument();
    expect(screen.getByText(/280–402 kcal/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Guardar entrenamiento" }),
    );
    expect(props.onFinish).toHaveBeenCalledOnce();
  });

  it("ofrece adjuntar una foto antes de finalizar", () => {
    renderModal();

    expect(screen.getByText("Cámara")).toBeInTheDocument();
    expect(screen.getByText("Galería")).toBeInTheDocument();
    expect(screen.getByLabelText("Tomar foto con la cámara")).toHaveAttribute(
      "capture",
      "environment",
    );
    expect(
      screen.getByLabelText("Elegir foto desde la galería"),
    ).not.toHaveAttribute("capture");
    expect(screen.getByText("Opcional")).toBeInTheDocument();
  });

  it("bloquea el cierre mientras prepara una foto móvil", () => {
    renderModal({ photoProcessing: true });

    expect(
      screen.getByText("Preparando la foto para subirla…"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Preparando foto" }),
    ).toBeDisabled();
  });

  it("muestra la foto elegida y permite quitarla", () => {
    const { props } = renderModal({ photoPreview: "workout.webp" });

    expect(
      screen.getByRole("img", { name: "Vista previa de la foto final" }),
    ).toHaveAttribute("src", "workout.webp");
    fireEvent.click(screen.getByRole("button", { name: "Quitar foto final" }));
    expect(props.onClearPhoto).toHaveBeenCalledOnce();
  });

  it("distingue una sesión guardada de su foto pendiente", () => {
    const { props } = renderModal({
      isSaved: true,
      photoPreview: "workout.webp",
      photoError: "La foto no pudo subirse.",
      finishLabel: "Reintentar foto",
      onDismiss: undefined,
      onSkipPhoto: vi.fn(),
    });

    expect(
      screen.getByRole("heading", { name: "Entrenamiento guardado" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "La foto no pudo subirse.",
    );
    expect(
      screen.getByRole("button", { name: "Reintentar foto" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Pendiente de guardar")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Volver al entrenamiento" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continuar sin foto" }));
    expect(props.onSkipPhoto).toHaveBeenCalledOnce();
    expect(props.onFinish).not.toHaveBeenCalled();
  });

  it("mantiene las métricas y permite reintentar un guardado fallido", () => {
    const { props } = renderModal({ saveError: "Se perdió la conexión." });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Se perdió la conexión.",
    );
    expect(screen.getByText("Pendiente de guardar")).toBeInTheDocument();
    expect(screen.getByText("5/5")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Reintentar guardado" }),
    );
    expect(props.onFinish).toHaveBeenCalledOnce();
  });

  it("presenta un resumen parcial cuando se finaliza anticipadamente", () => {
    renderModal({
      completedExercises: 3,
      totalExercises: 5,
      completedSets: 9,
      totalSets: 16,
      progressPercent: 56,
      isComplete: false,
    });

    expect(
      screen.getByRole("heading", { name: "Revisa tu sesión" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sesión parcial")).toBeInTheDocument();
    expect(screen.getByText("3/5")).toBeInTheDocument();
    expect(screen.getByText("9/16")).toBeInTheDocument();
    expect(screen.getByText("56%")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Guardar entrenamiento" }),
    ).toBeInTheDocument();
  });

  it("vuelve al entrenamiento desde la acción secundaria", () => {
    const { props } = renderModal();

    fireEvent.click(
      screen.getByRole("button", { name: "Volver al entrenamiento" }),
    );
    expect(props.onDismiss).toHaveBeenCalledOnce();
  });

  it("bloquea las acciones mientras se guarda la sesion", () => {
    renderModal({ isFinalizing: true });

    expect(
      screen.getByRole("button", { name: "Guardando entrenamiento…" }),
    ).toBeDisabled();
    screen
      .getAllByRole("button", { name: "Volver al entrenamiento" })
      .forEach((button) => expect(button).toBeDisabled());
  });
});
