import { intakeQuestionSignatures } from "../utils/coachIntakeQuestions";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Onboarding from "./Onboarding";
import OnboardingSummary from "../components/auth/OnboardingSummary";

const mocks = vi.hoisted(() => ({
  getCoachIntakeForm: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("../services/api", () => ({
  api: { getCoachIntakeForm: mocks.getCoachIntakeForm },
}));

vi.mock("sonner", () => ({
  toast: {
    error: mocks.toastError,
    success: mocks.toastSuccess,
  },
}));

const auth = {
  user: {
    id: "new-user",
    name: "Atleta",
    username: null,
    role: "Cliente",
    onboarding: { accountType: null, status: "pending" },
    profile: {},
  },
  completeOnboarding: vi.fn(),
  completeCoachOnboarding: vi.fn(),
  selectOnboardingAccountType: vi.fn().mockResolvedValue({}),
  logout: vi.fn(),
};

vi.mock("../context/AuthContext", () => ({
  useAuth: () => auth,
}));

describe("Onboarding managed evaluation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
    auth.completeOnboarding.mockResolvedValue({});
    mocks.getCoachIntakeForm.mockResolvedValue({
      version: "form-v1",
      questions: [
        {
          key: "notes",
          label: "¿Hay algo más que tu coach deba saber?",
          type: "long_text",
          required: false,
          options: [],
        },
      ],
    });
  });

  const setManagedUser = (profile) => {
    auth.user = {
      id: "managed-user",
      name: "Laura M.",
      username: "laura",
      role: "Cliente",
      trainingMode: "coach_managed",
      assignedTrainerId: "coach-1",
      onboarding: { accountType: "athlete", status: "complete" },
      coachIntake: { coachId: "coach-1", status: "pending" },
      profile: {
        goal: "mantenimiento",
        experienceLevel: "beginner",
        weeklyFrequency: 3,
        height: 165,
        ...profile,
      },
    };
    window.localStorage.setItem(
      "rirfit_onboarding_draft:coach:managed-user:coach-1",
      JSON.stringify({ step: 3, intakeCoachId: "coach-1" }),
    );
  };

  it("avisa y vuelve al perfil cuando faltan datos antes de enviar", async () => {
    setManagedUser({ weight: "" });

    render(<Onboarding />);
    fireEvent.click(
      await screen.findByRole("button", { name: /revisar respuestas/i }),
    );

    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }));
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Revisa los datos de tu perfil",
      expect.any(Object),
    );
    expect(
      screen.getByRole("heading", { name: /completa tu perfil base/i }),
    ).toBeVisible();
    expect(auth.completeOnboarding).not.toHaveBeenCalled();
  });

  it("confirma el formulario y abre el dashboard al enviarlo", async () => {
    const onNavigate = vi.fn();
    setManagedUser({ weight: 60 });

    render(<Onboarding onNavigate={onNavigate} />);
    fireEvent.click(
      await screen.findByRole("button", { name: /revisar respuestas/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }));

    await waitFor(() => expect(auth.completeOnboarding).toHaveBeenCalled());
    expect(auth.completeOnboarding).toHaveBeenCalledWith(
      expect.objectContaining({ intakeSettingsVersion: "form-v1" }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Formulario enviado",
      expect.any(Object),
    );
    expect(onNavigate).toHaveBeenCalledWith("dashboard", { replace: true });
  });

  it("conserva la respuesta y permite reenviar si falla el envío", async () => {
    setManagedUser({ weight: 60 });
    auth.completeOnboarding.mockRejectedValueOnce(new Error("Sin conexión"));
    render(<Onboarding />);

    const answer = await screen.findByRole("textbox", { name: "¿Hay algo más que tu coach deba saber?" });
    fireEvent.change(answer, { target: { value: "Entreno por las mañanas" } });
    fireEvent.click(screen.getByRole("button", { name: /revisar respuestas/i }));
    const submit = screen.getByRole("button", { name: /enviar evaluación/i });
    fireEvent.click(submit);

    expect(await screen.findByRole("alert")).toHaveTextContent("Tus respuestas siguen aquí");
    expect(screen.getByText("Entreno por las mañanas")).toBeVisible();
    fireEvent.click(submit);
    await waitFor(() => expect(auth.completeOnboarding).toHaveBeenCalledTimes(2));
    expect(auth.completeOnboarding.mock.calls[0]).toEqual(auth.completeOnboarding.mock.calls[1]);
  });

  it("lleva a un alumno ya configurado directamente a las preguntas", async () => {
    setManagedUser({ weight: 60 });
    window.localStorage.removeItem("rirfit_onboarding_draft:coach:managed-user:coach-1");

    render(<Onboarding />);

    expect(await screen.findByRole("progressbar", { name: "Avance de la evaluación" })).toHaveAttribute("aria-valuenow", "1");
    expect(
      screen.queryByRole("heading", { name: /objetivo principal/i }),
    ).toBeNull();
  });

  it("muestra una recuperación clara cuando falla la carga", async () => {
    setManagedUser({ weight: 60 });
    mocks.getCoachIntakeForm.mockRejectedValueOnce(new Error("Sin conexión"));

    render(<Onboarding />);

    expect(
      await screen.findByRole("heading", {
        name: /no pudimos abrir la evaluación/i,
      }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /reintentar/i })).toBeVisible();
  });

  it("guarda al salir, restaura para la misma cuenta y aísla a otros alumnos del coach", async () => {
    setManagedUser({ weight: 60 });
    const onNavigate = vi.fn();
    const { unmount } = render(<Onboarding onNavigate={onNavigate} />);
    const field = await screen.findByRole("textbox", { name: "¿Hay algo más que tu coach deba saber?" });
    fireEvent.change(field, { target: { value: "Prefiero entrenar temprano" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y salir" }));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith("login", { replace: true }));
    unmount();

    const restored = render(<Onboarding />);
    fireEvent.click(await screen.findByRole("button", { name: "Continuar evaluación" }));
    expect(screen.getByRole("textbox", { name: "¿Hay algo más que tu coach deba saber?" }))
      .toHaveValue("Prefiero entrenar temprano");
    restored.unmount();

    auth.user = { ...auth.user, id: "another-student" };
    render(<Onboarding />);
    expect(await screen.findByRole("textbox", { name: "¿Hay algo más que tu coach deba saber?" }))
      .toHaveValue("");
  });

  it("abre directamente la pregunta si el alumno continúa desde su inicio", async () => {
    setManagedUser({ weight: 60 });
    window.localStorage.setItem("rirfit_onboarding_draft:coach:managed-user:coach-1", JSON.stringify({
      step: 3,
      intakeCoachId: "coach-1",
      intakeAnswers: { notes: "Entreno temprano" },
    }));
    const previousState = window.history.state;
    window.history.replaceState({ resumeIntake: true }, "");
    try {
      render(<Onboarding />);
      const field = await screen.findByRole("textbox", { name: "¿Hay algo más que tu coach deba saber?" });
      expect(field).toHaveValue("Entreno temprano");
      expect(screen.queryByRole("button", { name: "Continuar evaluación" })).toBeNull();
    } finally {
      window.history.replaceState(previousState, "");
    }
  });

  it("conserva respuestas compatibles y vuelve a la primera pregunta modificada", async () => {
    setManagedUser({ weight: 60 });
    const unchanged = { key: "goal", label: "¿Cuál es tu objetivo?", type: "short_text", required: true };
    const oldLocation = { key: "location", label: "¿Dónde entrenas?", type: "short_text" };
    const newLocation = { ...oldLocation, label: "¿Dónde vas a entrenar esta semana?" };
    mocks.getCoachIntakeForm.mockResolvedValue({ version: "form-v2", questions: [unchanged, newLocation] });
    window.localStorage.setItem("rirfit_onboarding_draft:coach:managed-user:coach-1", JSON.stringify({
      step: 3,
      intakeCoachId: "coach-1",
      intakeSettingsVersion: "form-v1",
      intakeQuestionIndex: 2,
      intakeQuestionSignatures: intakeQuestionSignatures([unchanged, oldLocation]),
      intakeAnswers: { goal: "Ganar fuerza", location: "En casa" },
    }));

    render(<Onboarding />);
    fireEvent.click(await screen.findByRole("button", { name: "Continuar evaluación" }));
    expect(screen.getByRole("textbox", { name: newLocation.label })).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Pregunta anterior" }));
    expect(screen.getByRole("textbox", { name: unchanged.label })).toHaveValue("Ganar fuerza");
  });

  it("descarta respuestas antiguas si el coach cambió el formulario", async () => {
    setManagedUser({ weight: 60 });
    window.localStorage.setItem(
      "rirfit_onboarding_draft:coach:managed-user:coach-1",
      JSON.stringify({
        step: 3,
        intakeCoachId: "coach-1",
        intakeSettingsVersion: "form-anterior",
        intakeQuestionIndex: 4,
        intakeAnswers: { old_question: "Respuesta anterior" },
      }),
    );

    render(<Onboarding />);

    fireEvent.click(await screen.findByRole("button", { name: "Continuar evaluación" }));
    await screen.findByRole("progressbar", { name: "Avance de la evaluación" });
    await waitFor(() => {
      const draft = JSON.parse(
        window.localStorage.getItem("rirfit_onboarding_draft:coach:managed-user:coach-1"),
      );
      expect(draft.intakeSettingsVersion).toBe("form-v1");
      expect(draft.intakeQuestionIndex).toBe(0);
      expect(draft.intakeAnswers).toEqual({});
    });
  });
});

describe("Onboarding account type", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
    auth.user = {
      id: "new-user",
      name: "Atleta",
      username: null,
      role: "Cliente",
      onboarding: { accountType: null, status: "pending" },
      profile: {},
    };
    auth.selectOnboardingAccountType.mockResolvedValue({});
    auth.completeOnboarding.mockResolvedValue({});
    mocks.getCoachIntakeForm.mockResolvedValue({ questions: [] });
  });

  it("muestra objetivo, experiencia y frecuencia en pantallas consecutivas", () => {
    render(<Onboarding />);
    expect(screen.queryByRole("radiogroup", { name: /tipo de cuenta/i })).toBeNull();
    expect(screen.queryByText(/cómo quieres usar rirfit/i)).toBeNull();
    expect(screen.getByRole("heading", { name: "¿Cuál es tu sexo?" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Volver al inicio de sesión" })).toBeVisible();
    expect(screen.getByRole("button", { name: /continuar/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Omitir" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Femenino" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("group", { name: "Objetivo principal" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Experiencia" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("group", { name: "Experiencia" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Días por semana" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("group", { name: "Días por semana" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("group", { name: "Duración por sesión" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Pregunta anterior" }));
    expect(screen.getByRole("group", { name: "Días por semana" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Pregunta anterior" }));
    expect(screen.getByRole("group", { name: "Experiencia" })).toBeVisible();
    expect(auth.selectOnboardingAccountType).not.toHaveBeenCalled();
  });

  it("envía el perfil base sin una versión vacía de evaluación de coach", async () => {
    auth.user = {
      ...auth.user,
      onboarding: { accountType: "athlete", status: "pending" },
    };
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({
        step: 2,
        username: "liz",
        name: "Liz",
        goal: "volumen",
        experienceLevel: "beginner",
        weeklyFrequency: 5,
        weight: "59",
        height: "164",
      }),
    );

    render(<Onboarding />);
    fireEvent.click(screen.getByRole("radio", { name: "60 minutos" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Piernas" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Mesomorfo" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("spinbutton", { name: "Centímetros" })).toHaveAttribute("aria-valuenow", "164");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("spinbutton", { name: "Kilogramos" })).toHaveAttribute("aria-valuenow", "59");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("heading", { name: "¿Cuál es tu peso objetivo?" })).toBeVisible();
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "Kilogramos" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "Día" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "No", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "1–2 entrenamientos por semana" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("heading", { name: "¿Cómo te llamas?" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(screen.getByRole("heading", { name: "Resumen de tu condición física" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(auth.completeOnboarding).toHaveBeenCalled());
    const payload = auth.completeOnboarding.mock.calls[0][0];
    expect(payload).toEqual(
      expect.objectContaining({
        username: "liz",
        weight: 59,
        height: 164,
        targetWeight: 59,
        birthDate: expect.stringMatching(/^\d{4}-01-01$/),
        weeklyFrequency: 5,
        dailyLifestyle: "non_sedentary",
        activityLevel: "1-2",
        preferredSessionMinutes: 60,
        bodyBuild: "medium",
        musclePriorities: ["legs"],
      }),
    );
    expect(payload).not.toHaveProperty("intakeSettingsVersion");
    expect(payload).not.toHaveProperty("intakeAnswers");
  });

  it.each([
    [48, "#91d7fa", "#a4e6cc"],
    [68.5, "#a4e6cc", "#c7ed99"],
    [84, "#c7ed99", "#f5e57b"],
    [100, "#f5e57b", "#fab98a"],
    [150, "#fab98a", "#fa8274"],
  ])("toma el color de la posición en la barra para un peso de %s kg", (weight, start, end) => {
    render(<OnboardingSummary form={{
      sex: "female", bodyBuild: "medium", birthDate: "1986-01-01", height: 176, weight,
    }} />);
    const note = screen.getByRole("complementary");
    const color = note.style.getPropertyValue("--bmi-note-color");
    expect(color).toContain(start);
    expect(color).toContain(end);
    expect(note.querySelectorAll("svg")).toHaveLength(weight === 68.5 ? 1 : 0);
  });

  it("mantiene la barra de IMC visible con una fecha de nacimiento de menos de 20 años", () => {
    const birthYear = new Date().getFullYear() - 16;
    const { container } = render(<OnboardingSummary form={{
      sex: "female", bodyBuild: "medium", birthDate: `${birthYear}-01-01`, height: 176, weight: 68.5,
    }} />);
    expect(container.querySelector(".onboarding-summary__chart--unclassified .onboarding-summary__scale")).toBeVisible();
    expect(screen.getByText("22,11")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Rangos de referencia para adultos" })).toBeNull();
    expect(screen.getByRole("complementary").querySelector("svg")).toBeNull();
  });

  it("recupera un borrador anterior a Hábitos conservando el nombre", () => {
    window.localStorage.setItem("rirfit_onboarding_draft", JSON.stringify({
      independentFlowVersion: 11, step: 12, name: "Lucía Nueva", sex: "female",
      preferredSessionMinutes: 45, musclePriorities: ["legs"], bodyBuild: "medium",
      height: "176", weight: "68.5", targetWeight: "69.5", birthDate: "2000-02-29",
    }));

    render(<Onboarding />);
    expect(screen.getByRole("heading", { name: "¿Tu día a día es sedentario?" })).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: "No", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "5–7 entrenamientos por semana" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("textbox", { name: "Nombre para tu perfil" })).toHaveValue("Lucía Nueva");
  });

  it("corrige un usuario ocupado desde el único campo de nombre", async () => {
    const usernameTaken = Object.assign(new Error("Usuario en uso"), { code: "USERNAME_TAKEN" });
    auth.completeOnboarding.mockRejectedValueOnce(usernameTaken);
    window.localStorage.setItem("rirfit_onboarding_draft", JSON.stringify({
      independentFlowVersion: 12,
      step: 14,
      name: "Lucía Nueva",
      username: "temporal",
      sex: "female",
      preferredSessionMinutes: 45,
      musclePriorities: ["legs"],
      bodyBuild: "medium",
      height: "176",
      weight: "68.5",
      targetWeight: "69.5",
      birthDate: "2000-02-29",
      dailyLifestyle: "sedentary",
      activityLevel: "3-4",
    }));

    render(<Onboarding />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    const name = await screen.findByRole("textbox", { name: "Nombre para tu perfil" });
    expect(name).toHaveFocus();
    expect(screen.queryByRole("textbox", { name: "Nombre de usuario" })).toBeNull();
    expect(screen.getByText(/ya está en uso/)).toBeVisible();
    fireEvent.change(name, { target: { value: "Lucía Otra" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(auth.completeOnboarding).toHaveBeenLastCalledWith(expect.objectContaining({
      name: "Lucía Otra",
      username: "lucia_otra",
    })));
  });

  it("conserva las selecciones de un borrador que estaba en el paso anterior de experiencia", () => {
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({ step: 1, goal: "definicion", experienceLevel: "advanced", weeklyFrequency: 5 }),
    );

    render(<Onboarding />);
    fireEvent.click(screen.getByRole("radio", { name: "Masculino" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("heading", { name: "¿Cuál es tu objetivo principal?" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Definición" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("radio", { name: "Avanzado" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByRole("radio", { name: "5 días" })).toBeChecked();
  });

  it("bloquea un peso inválido guardado en un borrador", () => {
    auth.user = { ...auth.user, name: "Lucía", username: "lucia" };
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({ step: 1, independentFlowVersion: 2, weight: "10" }),
    );

    render(<Onboarding />);
    fireEvent.click(screen.getByRole("radio", { name: "30 minutos" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "Pecho" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("radio", { name: "Ectomorfo" }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.keyDown(screen.getByRole("spinbutton", { name: "Centímetros" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("Elige un peso entre 20 y 500 kg.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
    expect(auth.completeOnboarding).not.toHaveBeenCalled();
  });
});
