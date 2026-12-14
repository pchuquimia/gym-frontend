import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CoachIntakeQuestionnaire from "./CoachIntakeQuestionnaire";

describe("CoachIntakeQuestionnaire", () => {
  it("permite elegir varias preferencias o indicar que no tiene ninguna", () => {
    const questions = [{ key: "preferences", label: "¿Qué ejercicios disfrutas?", type: "multiple_choice",
      options: ["Cardio", "Máquinas", "Sin preferencias"], exclusiveOptions: ["Sin preferencias"] }];
    function Form() {
      const [answers, setAnswers] = useState({});
      return <CoachIntakeQuestionnaire questions={questions} answers={answers} onAnswersChange={setAnswers} />;
    }
    render(<Form />);
    const cardio = screen.getByRole("button", { name: "Cardio" });
    const machines = screen.getByRole("button", { name: "Máquinas" });
    const none = screen.getByRole("button", { name: "Sin preferencias" });
    fireEvent.click(cardio);
    fireEvent.click(machines);
    expect(cardio).toHaveAttribute("aria-pressed", "true");
    expect(machines).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(none);
    expect(cardio).toHaveAttribute("aria-pressed", "false");
    expect(machines).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(machines);
    expect(none).toHaveAttribute("aria-pressed", "false");
  });

  it("impide avanzar una pregunta obligatoria vacía", () => {
    const onComplete = vi.fn();
    render(
      <CoachIntakeQuestionnaire
        questions={[
          {
            key: "goal",
            label: "¿Cuál es tu objetivo?",
            type: "long_text",
            required: true,
          },
        ]}
        answers={{}}
        onAnswersChange={vi.fn()}
        onComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /revisar respuestas/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Esta respuesta es obligatoria.",
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("solicita el detalle configurado cuando la respuesta es sí", () => {
    const onComplete = vi.fn();
    const onAnswersChange = vi.fn();
    const question = {
      key: "injuries",
      label: "¿Tienes alguna lesión?",
      type: "yes_no",
      required: true,
      detailPrompt: "¿Cuál?",
      detailRequired: true,
    };
    const { rerender } = render(
      <CoachIntakeQuestionnaire
        questions={[question]}
        answers={{}}
        onAnswersChange={onAnswersChange}
        onComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Sí" }));
    const nextAnswers = onAnswersChange.mock.calls.at(-1)[0];
    rerender(
      <CoachIntakeQuestionnaire
        questions={[question]}
        answers={nextAnswers}
        onAnswersChange={onAnswersChange}
        onComplete={onComplete}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /revisar respuestas/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Completa el detalle para continuar.",
    );
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("envía las mismas respuestas que presenta en pantalla", () => {
    const onComplete = vi.fn();
    const answers = { duration: "60 minutos" };
    render(
      <CoachIntakeQuestionnaire
        questions={[
          {
            key: "duration",
            label: "¿Cuánto dura tu sesión?",
            type: "single_choice",
            required: true,
            options: ["30 minutos", "60 minutos"],
          },
        ]}
        answers={answers}
        onAnswersChange={vi.fn()}
        onComplete={onComplete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /revisar respuestas/i }));

    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }));
    expect(onComplete).toHaveBeenCalledWith(answers);
  });

  it("muestra el equipo en casa y lo excluye si se cambia a gimnasio en la revisión", () => {
    const onComplete = vi.fn();
    const questions = [
      { key: "equipment", label: "Lugar", type: "single_choice", required: true, options: ["En casa", "En un gimnasio"] },
      { key: "home_equipment", label: "Equipo en casa", type: "multiple_choice", options: ["Mancuernas"], visibleWhen: { key: "equipment", value: "En casa" } },
    ];
    function Form() {
      const [answers, setAnswers] = useState({});
      return <CoachIntakeQuestionnaire questions={questions} answers={answers} onAnswersChange={setAnswers} onComplete={onComplete} />;
    }

    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "En casa" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mancuernas" }));
    fireEvent.click(screen.getByRole("button", { name: "Revisar respuestas" }));
    expect(screen.getByText("Mancuernas")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Editar: Lugar" }));
    fireEvent.click(screen.getByRole("button", { name: "En un gimnasio" }));
    fireEvent.click(screen.getByRole("button", { name: "Revisar respuestas" }));
    expect(screen.queryByText("Equipo en casa")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Enviar evaluación" }));
    expect(onComplete).toHaveBeenCalledWith({ equipment: "En un gimnasio" });
  });

});
