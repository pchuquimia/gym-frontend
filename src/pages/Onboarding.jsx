import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Dumbbell,
  Flame,
  LogOut,
  Scale,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { toast } from "../utils/toast";
import { useAuth } from "../context/AuthContext";
import OperationLoader from "../components/system/OperationLoader";
import CoachIntakeQuestionnaire from "../components/coach/CoachIntakeQuestionnaire";
import { reconcileIntakeDraft, visibleIntakeQuestions } from "../utils/coachIntakeQuestions";
import IndependentOnboarding from "../components/auth/IndependentOnboarding";
import { CREATE_ROUTINE_INTENT_KEY } from "../utils/appNavigation";
import { normalizeUsername, validateUsername } from "../utils/authValidation";
import { api } from "../services/api";

const DRAFT_KEY = "rirfit_onboarding_draft";
const LEGACY_DRAFT_KEY = "apex_onboarding_draft";
const INDEPENDENT_FLOW_VERSION = 2;

const goals = [
  {
    id: "volumen",
    title: "Ganar masa",
    detail: "Prioriza hipertrofia y progresion de carga.",
    icon: Dumbbell,
  },
  {
    id: "mantenimiento",
    title: "Mantenerme",
    detail: "Equilibra rendimiento, salud y composicion.",
    icon: ShieldCheck,
  },
  {
    id: "definicion",
    title: "Definición",
    detail: "Conserva fuerza mientras reduces grasa.",
    icon: Flame,
  },
];

const levels = [
  { id: "beginner", title: "Principiante", detail: "Menos de 1 ano" },
  { id: "intermediate", title: "Intermedio", detail: "1 a 3 anos" },
  { id: "advanced", title: "Avanzado", detail: "Mas de 3 anos" },
];

const readDraft = (
  profile = {},
  accountName = "",
  accountUsername = "",
  intakeCoachId = "",
  draftKey = DRAFT_KEY,
) => {
  const initialDraft = {
    name: accountName && accountName !== "Atleta" ? accountName : "",
    username: accountUsername || "",
    goal: profile.goal || "mantenimiento",
    experienceLevel: profile.experienceLevel || "beginner",
    weeklyFrequency: Number(profile.weeklyFrequency || 3),
    weight: profile.weight || "",
    height: profile.height || "",
    healthNotes: profile.healthNotes || "",
    intakeAnswers: {},
    intakeCoachId,
  };
  try {
    const currentDraft = draftKey ? window.localStorage.getItem(draftKey) : null;
    const legacyDraft = draftKey === DRAFT_KEY ? window.localStorage.getItem(LEGACY_DRAFT_KEY) : null;
    const stored = JSON.parse(currentDraft || legacyDraft || "null");
    if (!currentDraft && legacyDraft) {
      window.localStorage.setItem(DRAFT_KEY, legacyDraft);
      window.localStorage.removeItem(LEGACY_DRAFT_KEY);
    }
    if (stored) {
      return {
        ...initialDraft,
        ...stored,
        intakeAnswers:
          String(stored.intakeCoachId || "") === String(intakeCoachId || "")
            ? stored.intakeAnswers || {}
            : {},
        intakeCoachId,
      };
    }
  } catch {
    // Start from the server profile if the local draft is unreadable.
  }
  return initialDraft;
};

const intakePrimaryValue = (question, value) =>
  question.type === "yes_no" && value && typeof value === "object"
    ? value.value
    : value;

const serializeIntakeAnswer = (question, value) => {
  if (question.type !== "yes_no" || !value || typeof value !== "object") {
    return value ?? "";
  }
  const primary = String(value.value || "").trim();
  const detail = String(value.detail || "").trim();
  return primary === "Sí" && detail ? `${primary}: ${detail}` : primary;
};

function ChoiceCard({ selected, icon: Icon, title, detail, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-[88px] w-full items-center gap-3 rounded-[18px] border p-4 text-left transition ${
        selected
          ? "border-[#181918] bg-[#181918] text-white shadow-[0_12px_30px_rgba(0,0,0,0.12)] dark:border-[#eeeae2] dark:bg-[#eeeae2] dark:text-black"
          : "border-[color:var(--border)] bg-[color:var(--card)] shadow-[0_5px_18px_rgba(0,0,0,0.035)] hover:border-[#181918]/50 dark:hover:border-[#eeeae2]/50"
      }`}
    >
      {Icon ? (
        <span
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-[13px] ${
            selected
              ? "bg-white/10 text-current dark:bg-black/10"
              : "bg-[color:var(--surface-subtle)] text-[color:var(--text)]"
          }`}
        >
          <Icon className="h-5 w-5" />
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={`block text-base font-semibold tracking-[-0.02em] ${
            selected ? "text-current" : "text-[color:var(--text)]"
          }`}
        >
          {title}
        </span>
        <span
          className={`mt-1 block text-sm font-normal leading-5 ${
            selected ? "text-current/80" : "text-[color:var(--text-muted)]"
          }`}
        >
          {detail}
        </span>
      </span>
      {selected ? (
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-[#181918] dark:bg-black dark:text-[#eeeae2]">
          <Check className="h-3.5 w-3.5" />
        </span>
      ) : null}
    </button>
  );
}

export default function Onboarding({ onNavigate = () => {} }) {
  const auth = useAuth();
  const { user } = auth;
  const accountId = user?.id || user?._id || "";
  const coachId = user?.assignedTrainerId || user?.coachIntake?.coachId || "";
  return <OnboardingFlow key={JSON.stringify([accountId, coachId])}
    auth={auth} accountId={accountId} coachId={coachId} onNavigate={onNavigate} />;
}

function OnboardingFlow({ auth, accountId, coachId, onNavigate }) {
  const { user, completeOnboarding, completeCoachOnboarding, logout } = auth;
  const isManagedAthlete =
    user?.role === "Cliente" && user?.trainingMode === "coach_managed";
  const managedProfileAlreadyComplete =
    isManagedAthlete && user?.onboarding?.status === "complete";
  const accountType = user?.role === "Entrenador" ? "coach" : "athlete";
  const independent = accountType === "athlete" && !isManagedAthlete;
  const profileStep = independent ? 1 : 2;
  const draftKey = isManagedAthlete
    ? accountId && coachId
      ? `${DRAFT_KEY}:coach:${encodeURIComponent(accountId)}:${encodeURIComponent(coachId)}`
      : null
    : DRAFT_KEY;
  const [form, setForm] = useState(() =>
    readDraft(
      user?.profile,
      independent && user?.name === user?.username ? "" : user?.name,
      user?.username,
      coachId,
      draftKey,
    ),
  );
  const [step, setStep] = useState(() => {
    if (managedProfileAlreadyComplete) return 3;
    const savedStep = Number(form.step) || 0;
    if (!independent) return Math.max(0, Math.min(3, savedStep));
    const savedProfileStep =
      form.independentFlowVersion === INDEPENDENT_FLOW_VERSION ? 1 : 2;
    return savedStep >= savedProfileStep ? 1 : 0;
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [showUsername, setShowUsername] = useState(() =>
    Boolean(validateUsername(form.username)),
  );
  const [showOptional, setShowOptional] = useState(false);
  const [focusRequest, setFocusRequest] = useState(null);
  const [intakeQuestions, setIntakeQuestions] = useState([]);
  const [resumeIntake, setResumeIntake] = useState(
    () => isManagedAthlete && (form.intakeQuestionIndex > 0 || Object.keys(form.intakeAnswers).length > 0),
  );
  const [draftSaved, setDraftSaved] = useState(false);
  const [exitingWithDraft, setExitingWithDraft] = useState(false);
  const [intakeLoading, setIntakeLoading] = useState(isManagedAthlete);
  const [intakeError, setIntakeError] = useState("");
  const [intakeSubmissionError, setIntakeSubmissionError] = useState("");
  const [intakeSettingsVersion, setIntakeSettingsVersion] = useState("");

  const loadIntakeForm = useCallback(async () => {
    if (!isManagedAthlete) return null;
    setIntakeLoading(true);
    setIntakeError("");
    try {
      const data = await api.getCoachIntakeForm();
      const questions = Array.isArray(data.questions) ? data.questions : [];
      const nextVersion = String(data.version || "");
      setIntakeQuestions(questions);
      setIntakeSettingsVersion(nextVersion);
      setForm((current) => ({
        ...current,
        ...reconcileIntakeDraft(current, questions, nextVersion),
        intakeSettingsVersion: nextVersion,
      }));
      if (!questions.length) {
        setIntakeError("Tu coach todavía no tiene preguntas activas.");
      }
      return data;
    } catch (error) {
      const message = error.message || "No se pudo cargar la evaluación";
      setIntakeError(message);
      toast.error(message);
      return null;
    } finally {
      setIntakeLoading(false);
    }
  }, [isManagedAthlete]);

  useEffect(() => {
    loadIntakeForm();
  }, [loadIntakeForm]);

  const saveDraft = useCallback(() => {
    if (!draftKey) return false;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({
        ...form,
        step,
        ...(independent ? { independentFlowVersion: INDEPENDENT_FLOW_VERSION } : {}),
      }));
      return true;
    } catch {
      return false;
    }
  }, [draftKey, form, independent, step]);

  useEffect(() => {
    setDraftSaved(saveDraft());
  }, [saveDraft]);

  const clearDraft = () => {
    try {
      if (draftKey) window.localStorage.removeItem(draftKey);
      if (draftKey === DRAFT_KEY) window.localStorage.removeItem(LEGACY_DRAFT_KEY);
    } catch {
      // A storage failure does not undo a successful submission.
    }
  };

  const saveAndExitIntake = async () => {
    if (saving || exitingWithDraft) return;
    if (!saveDraft()) {
      setIntakeSubmissionError("No pudimos guardar el borrador en este dispositivo. Mantén abierta la evaluación o envíala cuando termines.");
      return;
    }
    setExitingWithDraft(true);
    try {
      await logout();
    } catch {
      // Auth closes the local session even when the server logout fails.
    } finally {
      onNavigate("login", { replace: true });
    }
  };

  const selectedGoal = useMemo(
    () => goals.find((goal) => goal.id === form.goal),
    [form.goal],
  );
  const selectedLevel = useMemo(
    () => levels.find((level) => level.id === form.experienceLevel),
    [form.experienceLevel],
  );

  const validateBody = () => {
    const weight = Number(form.weight);
    const height = Number(form.height);
    const nextErrors = {
      username: validateUsername(form.username),
      name:
        form.name.trim().length < 2 || form.name.trim().length > 80
          ? "Ingresa un nombre de 2 a 80 caracteres."
          : "",
      weight:
        (isManagedAthlete || form.weight !== "") &&
        (!Number.isFinite(weight) || weight < 20 || weight > 500)
          ? "Ingresa un peso entre 20 y 500 kg."
          : "",
      height:
        (isManagedAthlete || form.height !== "") &&
        (!Number.isFinite(height) || height < 80 || height > 250)
          ? "Ingresa una altura entre 80 y 250 cm."
          : "",
    };
    setErrors(nextErrors);
    const invalidField = Object.keys(nextErrors).find(
      (field) => nextErrors[field],
    );
    if (independent && invalidField) {
      if (nextErrors.username) setShowUsername(true);
      if (nextErrors.weight || nextErrors.height) setShowOptional(true);
      setFocusRequest({ field: invalidField });
    }
    return !invalidField;
  };

  const finishCoach = async () => {
    if (saving) return;
    const nextErrors = {
      username: validateUsername(form.username),
      name:
        form.name.trim().length < 2 || form.name.trim().length > 80
          ? "Ingresa un nombre de 2 a 80 caracteres."
          : "",
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    try {
      setSaving(true);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("rirfit_coach_welcome", "1");
      }
      await completeCoachOnboarding({
        name: form.name.trim(),
        username: normalizeUsername(form.username),
      });
      clearDraft();
      onNavigate("trainer");
    } catch (error) {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("rirfit_coach_welcome");
      }
      if (error.code === "USERNAME_TAKEN" || /usuario/i.test(error.message)) {
        setErrors((value) => ({
          ...value,
          username: "Este nombre de usuario ya esta en uso.",
        }));
      } else {
        toast.error(
          error.message || "No se pudo preparar tu espacio profesional",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const finish = async (
    submittedAnswers = form.intakeAnswers,
    openStarter = false,
  ) => {
    if (saving) return;
    setIntakeSubmissionError("");
    if (independent) setFocusRequest(null);
    if (!validateBody()) {
      if (isManagedAthlete) {
        toast.error("Revisa los datos de tu perfil", {
          description: "Corrige los campos marcados antes de enviar la evaluación.",
        });
      }
      setStep(profileStep);
      return;
    }
    const submittedQuestions = visibleIntakeQuestions(intakeQuestions, submittedAnswers);
    const missingAnswer = submittedQuestions.find((question) => {
      if (!question.required) return false;
      const value = submittedAnswers?.[question.key];
      const primaryValue = intakePrimaryValue(question, value);
      return Array.isArray(primaryValue)
        ? primaryValue.length === 0
        : String(primaryValue ?? "").trim() === "";
    });
    if (missingAnswer) {
      setErrors((value) => ({
        ...value,
        [`intake_${missingAnswer.key}`]: "Esta respuesta es obligatoria.",
      }));
      toast.error("Completa la evaluación", {
        description: `Falta responder: ${missingAnswer.label}`,
      });
      setStep(3);
      return;
    }
    const missingDetail = submittedQuestions.find((question) => {
      if (question.type !== "yes_no" || !question.detailRequired) return false;
      const value = submittedAnswers?.[question.key];
      return value?.value === "Sí" && String(value?.detail || "").trim() === "";
    });
    if (missingDetail) {
      setErrors((value) => ({
        ...value,
        [`intake_${missingDetail.key}`]: "Completa el detalle para continuar.",
      }));
      toast.error("Completa la evaluación", {
        description: missingDetail.detailPrompt,
      });
      setStep(3);
      return;
    }
    try {
      setSaving(true);
      await completeOnboarding({
        name: form.name.trim(),
        username: normalizeUsername(form.username),
        goal: form.goal,
        experienceLevel: form.experienceLevel,
        weeklyFrequency: Number(form.weeklyFrequency),
        ...(form.weight === "" ? {} : { weight: Number(form.weight) }),
        ...(form.height === "" ? {} : { height: Number(form.height) }),
        healthNotes: form.healthNotes.trim(),
        ...(isManagedAthlete
          ? {
              intakeAnswers: submittedQuestions.map((question) => ({
                key: question.key,
                value: serializeIntakeAnswer(
                  question,
                  submittedAnswers?.[question.key],
                ),
              })),
              ...(intakeSettingsVersion ? { intakeSettingsVersion } : {}),
            }
          : {}),
      });
      clearDraft();
      if (isManagedAthlete) {
        toast.success("Formulario enviado", {
          description: "Tu coach ya puede revisar tus respuestas y preparar tu plan.",
          duration: 5000,
        });
      }
      if (independent && openStarter) {
        try {
          window.sessionStorage.setItem(CREATE_ROUTINE_INTENT_KEY, "starter");
        } catch {
          onNavigate("dashboard", { replace: true });
          return;
        }
        onNavigate("rutinas", { replace: true });
      } else {
        onNavigate("dashboard", { replace: true });
      }
    } catch (error) {
      if (error.code === "INTAKE_FORM_UPDATED") {
        await loadIntakeForm();
        toast.error("Tu coach actualizó la evaluación", {
          description: "Revisa las preguntas nuevas antes de enviarla.",
        });
      } else if (
        error.code === "USERNAME_TAKEN" ||
        /usuario/i.test(error.message)
      ) {
        setErrors((value) => ({
          ...value,
          username: "Este nombre de usuario ya está en uso.",
        }));
        if (independent) {
          setShowUsername(true);
          setFocusRequest({ field: "username" });
        }
      } else if (isManagedAthlete) {
        setIntakeSubmissionError("No pudimos enviar la evaluación. Tus respuestas siguen aquí. Puedes volver a intentarlo.");
      } else {
        toast.error(error.message || "No se pudo guardar la configuracion");
      }
    } finally {
      setSaving(false);
    }
  };

  const exit = async () => {
    await logout();
    clearDraft();
    onNavigate("login");
  };

  if (independent) {
    return (
      <IndependentOnboarding
        step={step}
        goals={goals}
        levels={levels}
        form={form}
        errors={errors}
        showUsername={showUsername}
        showOptional={showOptional}
        focusRequest={focusRequest}
        saving={saving}
        onChange={(field, value) => {
          setForm((previous) => ({
            ...previous,
            [field]: field === "username" ? value.toLowerCase() : value,
          }));
          setErrors((previous) => ({ ...previous, [field]: "" }));
        }}
        onContinue={() => setStep(profileStep)}
        onBack={() => setStep(0)}
        onExit={exit}
        onFinish={(openStarter) => finish(form.intakeAnswers, openStarter)}
        onToggleOptional={() => setShowOptional((open) => !open)}
      />
    );
  }

  if (isManagedAthlete && step === 3) {
    if (intakeLoading) {
      return (
        <div className="fixed inset-0 z-40 bg-[color:var(--surface-subtle)]">
          <OperationLoader
            active
            delayMs={0}
            mode="screen"
            title="Cargando evaluación"
            description="Preparando las preguntas de tu coach."
          />
        </div>
      );
    }

    if (intakeError || !intakeQuestions.length) {
      return (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[color:var(--surface-subtle)] px-5 text-center text-[color:var(--text)]">
          <div className="w-full max-w-sm">
            <h1 className="text-2xl font-semibold tracking-[-0.04em]">
              No pudimos abrir la evaluación
            </h1>
            <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
              {intakeError || "No hay preguntas disponibles en este momento."}
            </p>
            <button
              type="button"
              onClick={loadIntakeForm}
              className="mt-6 h-12 w-full rounded-full bg-[color:var(--accent)] px-5 text-sm font-semibold text-[color:var(--accent-contrast)]"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={() =>
                managedProfileAlreadyComplete
                  ? onNavigate("dashboard", { replace: true })
                  : setStep(2)
              }
              className="mt-3 h-11 w-full text-sm font-medium text-[color:var(--text-muted)]"
            >
              Volver
            </button>
          </div>
        </div>
      );
    }

    if (resumeIntake) {
      return (
        <main className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-[color:var(--bg)] p-5 text-[color:var(--text)]">
          <section className="w-full max-w-sm rounded-card border border-[color:var(--border)] bg-[color:var(--card)] p-5">
            <h1 className="text-xl font-semibold">Evaluación inicial</h1>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {form.intakeReviewKeys?.length
                ? "La evaluación cambió. Conservamos las respuestas compatibles para que puedas revisar lo que falta."
                : "Tienes un borrador en este dispositivo. Retoma la evaluación donde la dejaste."}
            </p>
            <button type="button" onClick={() => setResumeIntake(false)}
              className="theme-accent-solid mt-5 min-h-12 w-full rounded-control px-4 font-semibold">
              Continuar evaluación
            </button>
          </section>
        </main>
      );
    }

    return (
      <div className="fixed inset-0 z-40 overflow-y-auto bg-[color:var(--surface-subtle)] text-[color:var(--text)]">
        <CoachIntakeQuestionnaire
          key={intakeSettingsVersion || "coach-intake"}
          questions={intakeQuestions}
          answers={form.intakeAnswers}
          onAnswersChange={(intakeAnswers) =>
            setForm((value) => ({ ...value, intakeAnswers }))
          }
          initialIndex={form.intakeQuestionIndex || 0}
          onIndexChange={(intakeQuestionIndex) =>
            setForm((value) => ({ ...value, intakeQuestionIndex }))
          }
          onBack={() =>
            managedProfileAlreadyComplete
              ? onNavigate("dashboard", { replace: true })
              : setStep(2)
          }
          onComplete={finish}
          submitting={saving || exitingWithDraft}
          draftSaved={draftSaved}
          reviewKeys={form.intakeReviewKeys}
          onSaveAndExit={saveAndExitIntake}
          submissionError={intakeSubmissionError}
          onClearSubmissionError={() => setIntakeSubmissionError("")}
        />
      </div>
    );
  }

  return (
    <div className="routines-shell fixed inset-0 z-40 flex h-dvh w-full flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--text)]">
      <header className="shrink-0 border-b border-[color:var(--border)] bg-[color:var(--bg)]">
        <div className="mx-auto grid min-h-16 w-full max-w-lg grid-cols-[72px_minmax(0,1fr)_72px] items-center px-5">
          <p className="text-base font-semibold italic tracking-[-0.04em]">
            RIRFIT
          </p>
          <h1 className="truncate text-center text-lg font-semibold tracking-[-0.03em]">
            Configuración inicial
          </h1>
          <button
            type="button"
            onClick={exit}
            aria-label="Salir de la configuración"
            className="ml-auto grid h-10 w-10 place-items-center rounded-full border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text-muted)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {accountType === "athlete" ? (
          <div
            className="mx-auto grid w-full max-w-lg grid-cols-4 px-5 pb-4 pt-2"
            aria-label="Progreso de configuración"
          >
            {["Objetivo", "Experiencia", "Perfil", "Evaluación"].map((label, index) => {
              const complete = index < step;
              const active = index === step;
              return (
                <div
                  key={label}
                  className="relative flex min-w-0 flex-col items-center gap-1.5"
                >
                  {index ? (
                    <span
                      className={`absolute right-1/2 top-3 h-px w-full ${index <= step ? "bg-[#181918] dark:bg-[#eeeae2]" : "bg-[color:var(--border)]"}`}
                    />
                  ) : null}
                  <span
                    className={`relative z-10 grid h-7 w-7 place-items-center rounded-full text-xs font-semibold ${
                      complete
                        ? "bg-[#181918] text-white dark:bg-[#eeeae2] dark:text-black"
                        : active
                          ? "bg-[#181918] text-white dark:bg-[#eeeae2] dark:text-black"
                          : "bg-[color:var(--surface-subtle)] text-[color:var(--text-muted)]"
                    }`}
                  >
                    {complete ? (
                      <Check className="h-4 w-4" strokeWidth={2.8} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={`relative z-10 max-w-full truncate bg-[color:var(--bg)] px-1 text-[10px] ${active ? "font-semibold" : "text-[color:var(--text-muted)]"}`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </header>

      <section className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-lg px-5 py-6 md:py-10">
          <p className="text-xs font-medium text-[color:var(--text-muted)]">
            Hola, {user?.name?.split(" ")[0] || "atleta"}
          </p>

          {accountType === "coach" ? (
            <div className="mt-3">
              <p className="text-xs font-medium text-[color:var(--text-muted)]">
                Espacio profesional
              </p>
              <h1 className="mt-2 text-[32px] font-semibold leading-[1.02] tracking-[-0.05em]">
                Preséntate ante tus alumnos.
              </h1>
              <p className="mt-3 text-sm font-normal leading-6 text-[color:var(--text-muted)]">
                Solo necesitamos cómo quieres aparecer en RIRFIT. Al terminar
                recibirás tu código privado de invitación.
              </p>
              <div className="mt-6 space-y-3 rounded-[20px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_6px_24px_rgba(0,0,0,0.04)]">
                <label className="block">
                  <span className="text-xs font-medium text-[color:var(--text-muted)]">
                    Nombre público
                  </span>
                  <input
                    type="text"
                    maxLength="80"
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) => {
                      setForm((value) => ({
                        ...value,
                        name: event.target.value,
                      }));
                      setErrors((value) => ({ ...value, name: "" }));
                    }}
                    placeholder="Tu nombre"
                    className="mt-2 h-12 w-full rounded-[13px] bg-[color:var(--surface-subtle)] px-3 text-base font-medium outline-none placeholder:text-[color:var(--text-muted)]"
                    aria-label="Nombre público del entrenador"
                  />
                  {errors.name ? (
                    <span className="mt-1 block text-xs font-semibold text-red-500">
                      {errors.name}
                    </span>
                  ) : null}
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[color:var(--text-muted)]">
                    Nombre de usuario
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    autoComplete="username"
                    value={form.username}
                    onChange={(event) => {
                      setForm((value) => ({
                        ...value,
                        username: event.target.value.toLowerCase(),
                      }));
                      setErrors((value) => ({ ...value, username: "" }));
                    }}
                    placeholder="coach_rirfit"
                    className="mt-2 h-12 w-full rounded-[13px] bg-[color:var(--surface-subtle)] px-3 text-base font-medium outline-none placeholder:text-[color:var(--text-muted)]"
                    aria-label="Nombre de usuario profesional"
                  />
                  {errors.username ? (
                    <span className="mt-1 block text-xs font-semibold text-red-500">
                      {errors.username}
                    </span>
                  ) : null}
                </label>
              </div>
              <div className="mt-4 flex items-center gap-3 px-1 text-xs font-normal leading-5 text-[color:var(--text-muted)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[color:var(--text)]" />
                Ningún alumno será vinculado sin aceptar tu invitación.
              </div>
            </div>
          ) : null}

          {accountType === "athlete" && step === 0 ? (
            <div className="mt-2">
              {isManagedAthlete ? (
                <p className="mb-2 inline-flex rounded-full bg-[#e6f6e9] px-3 py-1.5 text-xs font-semibold text-[#27743d]">
                  Evaluación inicial para tu coach
                </p>
              ) : null}
              <h1 className="text-[30px] font-semibold leading-[1.05] tracking-[-0.05em]">
                ¿Cuál es tu objetivo principal?
              </h1>
              <p className="mt-2 text-sm font-normal leading-6 text-[color:var(--text-muted)]">
                Usaremos esta elección para orientar tus métricas y
                recomendaciones.
              </p>
              <div className="mt-5 grid gap-3">
                {goals.map((goal) => (
                  <ChoiceCard
                    key={goal.id}
                    {...goal}
                    selected={form.goal === goal.id}
                    onClick={() =>
                      setForm((value) => ({ ...value, goal: goal.id }))
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}

          {accountType === "athlete" && step === 1 ? (
            <div className="mt-2">
              <h1 className="text-[30px] font-semibold leading-[1.05] tracking-[-0.05em]">
                Ajustemos el punto de partida
              </h1>
              <p className="mt-2 text-sm font-normal leading-6 text-[color:var(--text-muted)]">
                Esto calibra la complejidad y frecuencia sugerida, no limita tus
                rutinas.
              </p>
              <div className="mt-5 grid gap-3">
                {levels.map((level) => (
                  <ChoiceCard
                    key={level.id}
                    {...level}
                    selected={form.experienceLevel === level.id}
                    onClick={() =>
                      setForm((value) => ({
                        ...value,
                        experienceLevel: level.id,
                      }))
                    }
                  />
                ))}
              </div>
              <div className="mt-5 rounded-[20px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_6px_24px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold">Días por semana</p>
                    <p className="mt-1 text-xs font-normal text-[color:var(--text-muted)]">
                      Una meta realista ayuda a medir adherencia.
                    </p>
                  </div>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-[#181918] text-xl font-semibold text-white dark:bg-[#eeeae2] dark:text-black">
                    {form.weeklyFrequency}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-6 gap-2">
                  {[2, 3, 4, 5, 6, 7].map((frequency) => (
                    <button
                      key={frequency}
                      type="button"
                      aria-label={`${frequency} dias por semana`}
                      aria-pressed={form.weeklyFrequency === frequency}
                      onClick={() =>
                        setForm((value) => ({
                          ...value,
                          weeklyFrequency: frequency,
                        }))
                      }
                      className={`h-11 rounded-[12px] border text-sm font-semibold ${
                        form.weeklyFrequency === frequency
                          ? "border-[#181918] bg-[#181918] text-white dark:border-[#eeeae2] dark:bg-[#eeeae2] dark:text-black"
                          : "border-[color:var(--border)] bg-[color:var(--bg)]"
                      }`}
                    >
                      {frequency}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {accountType === "athlete" && step === 2 ? (
            <div className="mt-2">
              <h1 className="text-[30px] font-semibold leading-[1.05] tracking-[-0.05em]">
                Completa tu perfil base
              </h1>
              <p
                id="onboarding-measures-information"
                className="mt-2 text-sm font-normal leading-6 text-[color:var(--text-muted)]"
              >
                Tu coach usará tus medidas para preparar tu plan.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <label className="col-span-2 rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_5px_18px_rgba(0,0,0,0.035)]">
                  <span className="text-sm font-semibold">
                    Nombre de usuario
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    autoComplete="username"
                    value={form.username}
                    onChange={(event) => {
                      setForm((value) => ({
                        ...value,
                        username: event.target.value.toLowerCase(),
                      }));
                      setErrors((value) => ({ ...value, username: "" }));
                    }}
                    placeholder="usuario"
                    className="mt-2 h-12 w-full rounded-[13px] bg-[color:var(--surface-subtle)] px-3 text-base font-medium outline-none placeholder:text-[color:var(--text-muted)]"
                    aria-label="Nombre de usuario"
                  />
                  {errors.username ? (
                    <span className="mt-2 block text-xs font-bold text-red-500">
                      {errors.username}
                    </span>
                  ) : null}
                </label>
                <label className="col-span-2 rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_5px_18px_rgba(0,0,0,0.035)]">
                  <span className="text-sm font-semibold">
                    ¿Cómo quieres que te llamemos?
                  </span>
                  <input
                    type="text"
                    maxLength="80"
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) => {
                      setForm((value) => ({
                        ...value,
                        name: event.target.value,
                      }));
                      setErrors((value) => ({ ...value, name: "" }));
                    }}
                    placeholder="Tu nombre"
                    className="mt-2 h-12 w-full rounded-[13px] bg-[color:var(--surface-subtle)] px-3 text-base font-medium outline-none placeholder:text-[color:var(--text-muted)]"
                    aria-label="Nombre para tu perfil"
                  />
                  {errors.name ? (
                    <span className="mt-2 block text-xs font-bold text-red-500">
                      {errors.name}
                    </span>
                  ) : null}
                </label>
                <label className="rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_5px_18px_rgba(0,0,0,0.035)]">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Scale className="h-4 w-4 text-[#181918] dark:text-[#eeeae2]" />
                    Peso actual
                  </span>
                  <span className="mt-2 flex items-center gap-2 rounded-[13px] bg-[color:var(--surface-subtle)] px-3">
                    <input
                      type="number"
                      min="20"
                      max="500"
                      step="0.1"
                      inputMode="decimal"
                      value={form.weight}
                      onChange={(event) => {
                        setForm((value) => ({
                          ...value,
                          weight: event.target.value,
                        }));
                        setErrors((value) => ({ ...value, weight: "" }));
                      }}
                      className="h-12 min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none"
                      aria-label="Peso actual en kilogramos"
                      aria-describedby="onboarding-measures-information"
                      required
                    />
                    <span className="text-xs font-medium text-[color:var(--text-muted)]">
                      kg
                    </span>
                  </span>
                  {errors.weight ? (
                    <span className="mt-2 block text-xs font-bold text-red-500">
                      {errors.weight}
                    </span>
                  ) : null}
                </label>
                <label className="rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-[0_5px_18px_rgba(0,0,0,0.035)]">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Target className="h-4 w-4 text-[#181918] dark:text-[#eeeae2]" />
                    Altura
                  </span>
                  <span className="mt-2 flex items-center gap-2 rounded-[13px] bg-[color:var(--surface-subtle)] px-3">
                    <input
                      type="number"
                      min="80"
                      max="250"
                      step="1"
                      inputMode="numeric"
                      value={form.height}
                      onChange={(event) => {
                        setForm((value) => ({
                          ...value,
                          height: event.target.value,
                        }));
                        setErrors((value) => ({ ...value, height: "" }));
                      }}
                      className="h-12 min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none"
                      aria-label="Altura en centimetros"
                      aria-describedby="onboarding-measures-information"
                      required
                    />
                    <span className="text-xs font-medium text-[color:var(--text-muted)]">
                      cm
                    </span>
                  </span>
                  {errors.height ? (
                    <span className="mt-2 block text-xs font-bold text-red-500">
                      {errors.height}
                    </span>
                  ) : null}
                </label>
              </div>
              <div className="mt-4 flex items-start gap-3 rounded-[16px] bg-[color:var(--surface-subtle)] p-4 text-[color:var(--text)]">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-current" />
                <p className="text-xs font-semibold text-current/80">
                  Configuraremos{" "}
                  <strong className="text-current">
                    {selectedGoal?.title}
                  </strong>
                  , nivel{" "}
                  <strong className="text-current">
                    {selectedLevel?.title.toLowerCase()}
                  </strong>{" "}
                  y una meta de{" "}
                  <strong className="text-current">
                    {form.weeklyFrequency} dias
                  </strong>{" "}
                  por semana.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <footer className="shrink-0 border-t border-[color:var(--border)] bg-[color:var(--bg)] px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2">
          {accountType === "coach" ? (
            <>
              <button
                type="button"
                onClick={finishCoach}
                disabled={saving}
                className="inline-flex h-12 items-center gap-2 rounded-[14px] bg-[#181918] px-5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#eeeae2] dark:text-black"
              >
                Crear mi espacio <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep((value) => Math.max(0, value - 1))}
                disabled={saving || step === 0}
                className="inline-flex h-12 items-center gap-2 rounded-[14px] border border-[color:var(--border-strong)] bg-[color:var(--card)] px-4 text-sm font-semibold disabled:opacity-50"
              >
                <ArrowLeft className="h-4 w-4" /> Anterior
              </button>
              <button
                type="button"
                onClick={() => setStep((value) => Math.min(3, value + 1))}
                disabled={saving}
                className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#181918] px-5 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#eeeae2] dark:text-black"
              >
                Continuar <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </footer>

      <OperationLoader
        active={saving}
        delayMs={200}
        title="Preparando tu cuenta"
        description={
          accountType === "coach"
            ? "Creando tu perfil profesional y codigo de invitacion."
            : "Guardando objetivos y configurando el dashboard."
        }
      />
    </div>
  );
}
