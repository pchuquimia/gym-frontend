import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Onboarding from "./Onboarding";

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
      "rirfit_onboarding_draft",
      JSON.stringify({ step: 3, intakeCoachId: "coach-1" }),
    );
  };

  it("avisa y vuelve al perfil cuando faltan datos antes de enviar", async () => {
    setManagedUser({ weight: "" });

    render(<Onboarding />);
    fireEvent.click(
      await screen.findByRole("button", { name: /enviar evaluación/i }),
    );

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
      await screen.findByRole("button", { name: /enviar evaluación/i }),
    );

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

  it("lleva a un alumno ya configurado directamente a las preguntas", async () => {
    setManagedUser({ weight: 60 });
    window.localStorage.removeItem("rirfit_onboarding_draft");

    render(<Onboarding />);

    expect(await screen.findByText("Pregunta 1 de 1")).toBeVisible();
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

  it("descarta respuestas antiguas si el coach cambió el formulario", async () => {
    setManagedUser({ weight: 60 });
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({
        step: 3,
        intakeCoachId: "coach-1",
        intakeSettingsVersion: "form-anterior",
        intakeQuestionIndex: 4,
        intakeAnswers: { old_question: "Respuesta anterior" },
      }),
    );

    render(<Onboarding />);

    await screen.findByText("Pregunta 1 de 1");
    await waitFor(() => {
      const draft = JSON.parse(
        window.localStorage.getItem("rirfit_onboarding_draft"),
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

  it("reúne objetivo, experiencia y frecuencia en una pantalla", () => {
    render(<Onboarding />);
    expect(screen.queryByRole("radiogroup", { name: /tipo de cuenta/i })).toBeNull();
    expect(screen.queryByText(/cómo quieres usar rirfit/i)).toBeNull();
    expect(screen.getByRole("button", { name: /continuar/i })).toBeEnabled();
    expect(screen.getByRole("group", { name: "Objetivo principal" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Experiencia" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Días por semana" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /anterior/i })).toBeNull();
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
    expect(screen.getByRole("heading", { name: "Tu perfil" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Ir a Inicio" }));

    await waitFor(() => expect(auth.completeOnboarding).toHaveBeenCalled());
    const payload = auth.completeOnboarding.mock.calls[0][0];
    expect(payload).toEqual(
      expect.objectContaining({
        username: "liz",
        weight: 59,
        height: 164,
        weeklyFrequency: 5,
      }),
    );
    expect(payload).not.toHaveProperty("intakeSettingsVersion");
    expect(payload).not.toHaveProperty("intakeAnswers");
  });

  it("conserva las selecciones de un borrador que estaba en el paso anterior de experiencia", () => {
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({ step: 1, goal: "definicion", experienceLevel: "advanced", weeklyFrequency: 5 }),
    );

    render(<Onboarding />);
    expect(screen.getByRole("heading", { name: "Tu punto de partida" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Definición" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Avanzado" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "5" })).toBeChecked();
  });

  it("muestra y enfoca una medida incorrecta aunque el grupo estuviera cerrado", () => {
    auth.user = { ...auth.user, name: "Lucía", username: "lucia" };
    window.localStorage.setItem(
      "rirfit_onboarding_draft",
      JSON.stringify({ step: 1, independentFlowVersion: 2, weight: "10" }),
    );

    render(<Onboarding />);
    const optional = screen.getByRole("button", { name: /añadir datos opcionales/i });
    expect(optional).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Ver rutina de inicio" }));
    expect(optional).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("spinbutton", { name: "Peso (kg)" })).toHaveFocus();
    expect(auth.completeOnboarding).not.toHaveBeenCalled();
  });
});
