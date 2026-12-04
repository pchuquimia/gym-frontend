import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import SetRow from "./SetRow";

const renderSet = (overrides = {}) => {
  const props = {
    setId: "set-1",
    index: 1,
    exerciseName: "Press de banca",
    entries: [
      {
        id: "entry-1",
        previousText: "40 kg x 10",
        kg: "",
        reps: "",
        done: false,
      },
    ],
    onChangeEntry: vi.fn(),
    onToggleEntry: vi.fn(),
    ...overrides,
  };
  render(<SetRow {...props} />);
  return props;
};

describe("SetRow", () => {
  it("registra peso, repeticiones y la finalizacion de una serie", async () => {
    const user = userEvent.setup();
    const props = renderSet();

    fireEvent.change(
      screen.getByLabelText(/Peso en kilogramos, Press de banca, serie 1/i),
      { target: { value: "42,5" } },
    );
    fireEvent.change(
      screen.getByLabelText(/Repeticiones, Press de banca, serie 1/i),
      { target: { value: "8" } },
    );
    await user.click(
      screen.getByRole("button", {
        name: /Completar Press de banca, serie 1/i,
      }),
    );

    expect(props.onChangeEntry).toHaveBeenCalledWith("entry-1", "kg", "42.5");
    expect(props.onChangeEntry).toHaveBeenCalledWith("entry-1", "reps", "8");
    expect(props.onToggleEntry).toHaveBeenCalledWith("entry-1");
  });

  it("bloquea la edicion en modo lectura", () => {
    renderSet({ readOnly: true });

    expect(
      screen.getByLabelText(/Peso en kilogramos, Press de banca, serie 1/i),
    ).toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", {
        name: /Completar Press de banca, serie 1/i,
      }),
    ).toBeDisabled();
  });

  it("distingue la mejor marca del resultado de la ultima sesion", () => {
    renderSet({ prSummary: "45 kg x 8 | 15 ago" });

    expect(screen.getByText("Mejor marca")).toBeInTheDocument();
    expect(screen.getByText("45 kg × 8")).toBeInTheDocument();
    expect(screen.getByText("15 ago")).toBeInTheDocument();
    expect(screen.getByText("Última sesión")).toBeInTheDocument();
    expect(screen.getByText("40 kg × 10")).toBeInTheDocument();
  });

  it("evita repetir el numero de una serie simple dentro de su entrada", () => {
    renderSet();

    expect(screen.queryByText("S1")).not.toBeInTheDocument();
  });

  it("mantiene las etiquetas de entrada en una biserie", () => {
    const onRemove = vi.fn();
    renderSet({
      onRemove,
      seriesType: "biserie",
      weightLabel: "Peso por lado",
      entries: [
        {
          id: "entry-1",
          previousText: "40 kg x 10",
          kg: "17.5",
          reps: "8",
          done: true,
        },
        {
          id: "entry-2",
          previousText: "12 kg x 12",
          kg: "",
          reps: "",
          done: false,
        },
      ],
    });

    expect(screen.getByText("E1")).toBeInTheDocument();
    expect(screen.getByText("E2")).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: "Peso por lado en kilogramos, Press de banca, serie 1, entrada 1",
      }),
    ).toHaveValue("17.5");
    const completed = screen.getByRole("button", {
      name: "Marcar Press de banca, serie 1, entrada 1 como pendiente",
    });
    const pending = screen.getByRole("button", {
      name: "Completar Press de banca, serie 1, entrada 2",
    });
    expect(completed.querySelector("svg")).toBeInTheDocument();
    expect(pending.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    const remove = screen.getByRole("button", {
      name: "Quitar serie 1 de Press de banca",
    });
    fireEvent.click(remove);
    expect(onRemove).toHaveBeenCalledWith(remove);
  });
});
