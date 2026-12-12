import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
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
import { coachIntakeDraftKey, hasIntakeDraftProgress, reconcileIntakeDraft, visibleIntakeQuestions } from "../utils/coachIntakeQuestions";
import IndependentOnboarding from "../components/auth/IndependentOnboarding";
import IllustratedIcon from "../components/shared/IllustratedIcon";
import { normalizeUsername, validateUsername } from "../utils/authValidation";
import { findHabitOption } from "../utils/onboardingHabits";
import { birthDateParts } from "../utils/onboardingBirthDate";
import { parseOnboardingHeight, parseOnboardingWeight } from "../utils/onboardingWeight";
import { api } from "../services/api";

const DRAFT_KEY = "rirfit_onboarding_draft";
const LEGACY_DRAFT_KEY = "apex_onboarding_draft";
const INDEPENDENT_FLOW_VERSION = 12;
const INDEPENDENT_DURATION_STEP = 4;
const INDEPENDENT_MUSCLE_STEP = 5;
const INDEPENDENT_BUILD_STEP = 6;
const INDEPENDENT_HEIGHT_STEP = 7;
const INDEPENDENT_WEIGHT_STEP = 8;
const INDEPENDENT_TARGET_WEIGHT_STEP = 9;
const INDEPENDENT_BIRTH_DATE_STEP = 10;
const INDEPENDENT_LIFESTYLE_STEP = 11;
const INDEPENDENT_ACTIVITY_STEP = 12;

const usernameFromOnboardingName = (name) =>
  normalizeUsername(name).normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9_]+/g, "_").replace(/^_+/, "").slice(0, 20).replace(/_+$/, "");

const goals = [
  {
    id: "volumen",
    title: "Ganar masa",
    detail: "Desarrolla masa muscular.",
    icon: "strength",
  },
  {
    id: "mantenimiento",
    title: "Mantenerme",
    detail: "Mantén tu fuerza y actividad.",
    icon: "activity",
  },
  {
    id: "definicion",
    title: "Definición",
    detail: "Conserva fuerza mientras reduces grasa.",
    icon: "definition",
  },
];

const levels = [
  { id: "beginner", title: "Principiante", detail: "Menos de 1 año", icon: "beginner" },
  { id: "intermediate", title: "Intermedio", detail: "1 a 3 años", icon: "level" },
  { id: "advanced", title: "Avanzado", detail: "Más de 3 años", icon: "advanced" },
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
    sex: "",
    goal: profile.goal || "mantenimiento",
    experienceLevel: profile.experienceLevel || "beginner",
    weeklyFrequency: Number(profile.weeklyFrequency || 3),
    preferredSessionMinutes: profile.preferredSessionMinutes || "",
    bodyBuild: profile.bodyBuild || "",
    musclePriorities: Array.isArray(profile.musclePriorities) ? profile.musclePriorities : [],
    weight: profile.weight || "",
    targetWeight: profile.targetWeight || "",
    birthDate: profile.birthDate || "",
    dailyLifestyle: profile.dailyLifestyle || "",
    activityLevel: profile.activityLevel || "",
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

function ChoiceCard({ selected, icon, title, detail, onClick }) {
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
      {icon && <IllustratedIcon name={icon} className="size-9 shrink-0 object-contain" />}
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
  const profileStep = independent ? INDEPENDENT_ACTIVITY_STEP + 1 : 2;
  const draftKey = isManagedAthlete
    ? coachIntakeDraftKey(accountId, coachId)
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
    if ([5, 6, 7, 8, 9, 10, 11, INDEPENDENT_FLOW_VERSION].includes(form.independentFlowVersion)) {
      if (!form.sex) return 0;
      const boundedStep = Math.max(0, Math.min(profileStep + 1, Math.trunc(savedStep)));
      if (!form.preferredSessionMinutes && boundedStep > INDEPENDENT_DURATION_STEP) return INDEPENDENT_DURATION_STEP;
      if (form.independentFlowVersion < 9 && boundedStep > INDEPENDENT_DURATION_STEP) {
        if (!form.musclePriorities?.length) return INDEPENDENT_MUSCLE_STEP;
        return form.bodyBuild ? INDEPENDENT_HEIGHT_STEP : INDEPENDENT_BUILD_STEP;
      }
      if (!form.musclePriorities?.length && boundedStep > INDEPENDENT_MUSCLE_STEP) return INDEPENDENT_MUSCLE_STEP;
      if (!form.bodyBuild && boundedStep > INDEPENDENT_BUILD_STEP) return INDEPENDENT_BUILD_STEP;
      if (boundedStep > INDEPENDENT_HEIGHT_STEP && parseOnboardingHeight(form.height) === null) return INDEPENDENT_HEIGHT_STEP;
      if (boundedStep > INDEPENDENT_WEIGHT_STEP && parseOnboardingWeight(form.weight) === null) return INDEPENDENT_WEIGHT_STEP;
      if (boundedStep > INDEPENDENT_TARGET_WEIGHT_STEP && parseOnboardingWeight(form.targetWeight) === null) return INDEPENDENT_TARGET_WEIGHT_STEP;
      if (boundedStep > INDEPENDENT_BIRTH_DATE_STEP && birthDateParts(form.birthDate) === null) return INDEPENDENT_BIRTH_DATE_STEP;
      if (boundedStep >= INDEPENDENT_LIFESTYLE_STEP && form.independentFlowVersion < INDEPENDENT_FLOW_VERSION) return INDEPENDENT_LIFESTYLE_STEP;
      if (boundedStep > INDEPENDENT_LIFESTYLE_STEP && !findHabitOption("dailyLifestyle", form.dailyLifestyle)) return INDEPENDENT_LIFESTYLE_STEP;
      if (boundedStep > INDEPENDENT_ACTIVITY_STEP && !findHabitOption("activityLevel", form.activityLevel)) return INDEPENDENT_ACTIVITY_STEP;
      if (boundedStep > profileStep && validateUsername(usernameFromOnboardingName(form.name))) return profileStep;
      return boundedStep;
    }
    if (form.independentFlowVersion === 4) {
      return form.sex ? Math.max(0, Math.min(INDEPENDENT_DURATION_STEP, Math.trunc(savedStep))) : 0;
    }
    if (form.independentFlowVersion === 3 && savedStep > 0) {
      return Math.min(INDEPENDENT_DURATION_STEP, Math.trunc(savedStep) + 1);
    }
    const savedProfileStep = form.independentFlowVersion === 2 ? 1 : 2;
    return savedStep >= savedProfileStep ? INDEPENDENT_DURATION_STEP : 0;
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [focusRequest, setFocusRequest] = useState(null);
  const [intakeQuestions, setIntakeQuestions] = useState([]);
  const [resumeIntake, setResumeIntake] = useState(
    () => isManagedAthlete && !window.history.state?.resumeIntake && hasIntakeDraftProgress(form),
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
    const nextErrors = {
      username: independent ? "" : validateUsername(form.username),
      name:
        form.name.trim().length < 2 || form.name.trim().length > 80
          ? "Ingresa un nombre de 2 a 80 caracteres."
          : independent && validateUsername(usernameFromOnboardingName(form.name))
            ? "Elige un nombre con al menos 3 letras o números." : "",
      weight:
        (independent || isManagedAthlete || form.weight !== "") &&
        parseOnboardingWeight(form.weight) === null
          ? "Ingresa un peso entre 20 y 500 kg."
          : "",
      targetWeight: independent && parseOnboardingWeight(form.targetWeight) === null
        ? "Elige tu peso objetivo." : "",
      birthDate: independent && birthDateParts(form.birthDate) === null
        ? "Elige una fecha de nacimiento válida." : "",
      dailyLifestyle: independent && !findHabitOption("dailyLifestyle", form.dailyLifestyle)
        ? "Selecciona tu estilo de vida." : "",
      activityLevel: independent && !findHabitOption("activityLevel", form.activityLevel)
        ? "Selecciona tu nivel de actividad." : "",
      height:
        (independent || isManagedAthlete || form.height !== "") &&
        parseOnboardingHeight(form.height) === null
          ? "Ingresa una altura entre 80 y 250 cm."
          : "",
    };
    setErrors(nextErrors);
    const invalidField = Object.keys(nextErrors).find(
      (field) => nextErrors[field],
    );
    if (independent && invalidField) {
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

  const finish = async (submittedAnswers = form.intakeAnswers) => {
    if (saving) return;
    setIntakeSubmissionError("");
    if (independent) setFocusRequest(null);
    if (!validateBody()) {
      if (isManagedAthlete) {
        toast.error("Revisa los datos de tu perfil", {
          description: "Corrige los campos marcados antes de enviar la evaluación.",
        });
      }
      if (independent && parseOnboardingHeight(form.height) === null) {
        setStep(INDEPENDENT_HEIGHT_STEP);
      } else if (independent && parseOnboardingWeight(form.weight) === null) {
        setStep(INDEPENDENT_WEIGHT_STEP);
      } else if (independent && parseOnboardingWeight(form.targetWeight) === null) {
        setStep(INDEPENDENT_TARGET_WEIGHT_STEP);
      } else if (independent && birthDateParts(form.birthDate) === null) {
        setStep(INDEPENDENT_BIRTH_DATE_STEP);
      } else if (independent && !findHabitOption("dailyLifestyle", form.dailyLifestyle)) {
        setStep(INDEPENDENT_LIFESTYLE_STEP);
      } else if (independent && !findHabitOption("activityLevel", form.activityLevel)) {
        setStep(INDEPENDENT_ACTIVITY_STEP);
      } else {
        setStep(profileStep);
      }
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
        username: independent ? usernameFromOnboardingName(form.name) : normalizeUsername(form.username),
        goal: form.goal,
        experienceLevel: form.experienceLevel,
        weeklyFrequency: Number(form.weeklyFrequency),
        ...(independent && form.sex ? { sex: form.sex } : {}),
        ...(independent && form.preferredSessionMinutes ? { preferredSessionMinutes: Number(form.preferredSessionMinutes) } : {}),
        ...(independent && form.bodyBuild ? { bodyBuild: form.bodyBuild } : {}),
        ...(independent && form.musclePriorities?.length ? { musclePriorities: form.musclePriorities } : {}),
        ...(form.weight === "" ? {} : { weight: independent ? parseOnboardingWeight(form.weight) : Number(form.weight) }),
        ...(form.height === "" ? {} : { height: Number(form.height) }),
        ...(independent ? {
          targetWeight: parseOnboardingWeight(form.targetWeight),
          birthDate: form.birthDate,
          dailyLifestyle: form.dailyLifestyle,
          activityLevel: form.activityLevel,
        } : {}),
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
      onNavigate("dashboard", { replace: true });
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
          [independent ? "name" : "username"]: independent
            ? "Ese nombre de usuario ya está en uso. Prueba con otro nombre."
            : "Este nombre de usuario ya está en uso.",
        }));
        if (independent) {
          setStep(profileStep);
          setFocusRequest({ field: "name" });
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
        focusRequest={focusRequest}
        saving={saving}
        onChange={(field, value) => {
          setForm((previous) => ({
            ...previous,
            [field]: field === "username" ? value.toLowerCase() : value,
          }));
          setErrors((previous) => ({ ...previous, [field]: "" }));
        }}
        onContinue={() => {
          if (step === profileStep && validateUsername(usernameFromOnboardingName(form.name))) {
            setErrors((previous) => ({ ...previous, name: "Elige un nombre con al menos 3 letras o números." }));
            setFocusRequest({ field: "name" });
            return;
          }
          setStep((current) => Math.min(current + 1, profileStep + 1));
        }}
        onBack={() => setStep((current) => Math.max(current - 1, 0))}
        onExit={exit}
        onFinish={() => finish()}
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
        <div className="questionnaire-screen fixed inset-0 z-40 grid place-items-center px-5 text-center">
          <div className="w-full max-w-sm">
            <h1 className="questionnaire-title">
              No pudimos abrir la evaluación
            </h1>
            <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
              {intakeError || "No hay preguntas disponibles en este momento."}
            </p>
            <button
              type="button"
              onClick={loadIntakeForm}
              className="questionnaire-action mt-6 w-full px-5 text-sm"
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
        <main className="questionnaire-screen fixed inset-0 z-40 overflow-y-auto">
          <header className="questionnaire-header">
            <div className="mx-auto flex min-h-14 max-w-[34rem] items-center gap-2 px-5 pt-[env(safe-area-inset-top)] sm:px-8">
              <button type="button" aria-label="Volver" className="-ml-2 grid size-11 place-items-center rounded-xl"
                onClick={() => managedProfileAlreadyComplete ? onNavigate("dashboard", { replace: true }) : setStep(2)}>
                <ArrowLeft size={22} aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold">Evaluación inicial</span>
            </div>
          </header>
          <section className="mx-auto w-full max-w-[34rem] px-5 pb-8 pt-7 sm:px-8">
            <h1 className="questionnaire-title">Retoma tu evaluación</h1>
            <p className="mt-3 text-sm leading-relaxed text-[color:var(--question-muted)]">
              {form.intakeReviewKeys?.length
                ? "La evaluación cambió. Conservamos las respuestas compatibles para que puedas revisar lo que falta."
                : "Tienes un borrador en este dispositivo. Retoma la evaluación donde la dejaste."}
            </p>
            <img src="/images/daily-plan-ready-card.webp" alt="" width={512} height={512}
              className="mt-6 max-h-[32dvh] w-full rounded-2xl object-cover object-center" />
            <button type="button" onClick={() => setResumeIntake(false)}
              className="questionnaire-action mt-5 w-full px-4">
              Continuar evaluación
            </button>
          </section>
        </main>
      );
    }

    return (
      <div className="questionnaire-screen fixed inset-0 z-40 overflow-y-auto">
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
              <h1 className="app-page-title">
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
              <h1 className="app-page-title">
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
              <h1 className="app-page-title">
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
              <h1 className="app-page-title">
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
