import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "../utils/toast";
import { useAuth } from "../context/AuthContext";
import OperationLoader from "../components/system/OperationLoader";
import CoachIntakeQuestionnaire from "../components/coach/CoachIntakeQuestionnaire";
import { coachIntakeDraftKey, hasIntakeDraftProgress, intakeChoiceValue, reconcileIntakeDraft, usesIntakeDailyLifestyle, usesIntakeSessionDuration, usesIntakeWeeklyFrequency, visibleIntakeQuestions } from "../utils/coachIntakeQuestions";
import IndependentOnboarding from "../components/auth/IndependentOnboarding";
import { athleteProfileFields } from "../components/auth/onboardingSteps";
import { OnboardingProfileStep } from "../components/auth/OnboardingProfileStep";
import { findHabitOption } from "../utils/onboardingHabits";
import { bodyBuildOptions } from "../utils/onboardingBodyBuild";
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
const oldManagedSteps = ["goal", "experienceLevel", "height", "weight", "name", "username"];
const managedProfileFields = athleteProfileFields;
const managedIntakeStep = managedProfileFields.length;
const summaryFields = {
  sex: (value) => ["female", "male"].includes(value),
  bodyBuild: (value) => bodyBuildOptions.some(({ id }) => id === value),
  height: (value) => parseOnboardingHeight(value) !== null,
  weight: (value) => parseOnboardingWeight(value) !== null,
  birthDate: (value) => birthDateParts(value) !== null,
  dailyLifestyle: (value) => Boolean(findHabitOption("dailyLifestyle", value)),
  activityLevel: (value) => Boolean(findHabitOption("activityLevel", value)),
};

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
  { id: "beginner", title: "Principiante", detail: "Menos de 1 año", icon: "level", iconValue: 1 },
  { id: "intermediate", title: "Intermedio", detail: "1 a 3 años", icon: "level", iconValue: 3 },
  { id: "advanced", title: "Avanzado", detail: "Más de 3 años", icon: "level", iconValue: 5 },
];

const readDraft = (
  profile = {},
  accountName = "",
  intakeCoachId = "",
  draftKey = DRAFT_KEY,
) => {
  const initialDraft = {
    name: accountName && accountName !== "Atleta" ? accountName : "",
    sex: intakeCoachId ? profile.gender || "" : "",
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

const serializeIntakeAnswer = (question, value) => {
  const primary = intakeChoiceValue(value) ?? "";
  const detail = value?.detail?.trim();
  return {
    key: question.key,
    value: question.type === "yes_no" && primary === "Sí" && detail ? `${primary}: ${detail}` : primary,
    ...(question.type !== "yes_no" && detail ? { detail } : {}),
  };
};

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
  const profileStep = INDEPENDENT_ACTIVITY_STEP + 1;
  const draftKey = isManagedAthlete
    ? coachIntakeDraftKey(accountId, coachId)
    : DRAFT_KEY;
  const [form, setForm] = useState(() =>
    readDraft(
      user?.profile,
      accountType === "coach" || managedProfileAlreadyComplete ? user?.name : "",
      coachId,
      draftKey,
    ),
  );
  const [missingSummaryFields] = useState(() => Object.keys(summaryFields).filter((field) =>
    !summaryFields[field](user?.profile?.[field === "sex" ? "gender" : field]),
  ));
  const intakeStep = managedIntakeStep;
  const [step, setStep] = useState(() => {
    const savedStep = Number(form.step) || 0;
    if (isManagedAthlete) {
      if (form.managedProfileVersion >= 2) return Math.max(0, Math.min(intakeStep, savedStep));
      if (managedProfileAlreadyComplete) {
        const missing = managedProfileFields.find((field) => missingSummaryFields.includes(field) && !summaryFields[field](form[field]));
        return missing ? managedProfileFields.indexOf(missing) : intakeStep;
      }
      if (!form.sex) return 0;
      const oldField = form.managedProfileVersion === 1 ? oldManagedSteps[savedStep] : oldManagedSteps[Math.min(savedStep, 2)];
      return Math.max(0, managedProfileFields.indexOf(oldField));
    }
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
      if (boundedStep > profileStep && form.name.trim().length < 2) return profileStep;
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
  const [savedProfileSex, setSavedProfileSex] = useState("");
  const lifestyleFromIntake = intakeQuestions.some(usesIntakeDailyLifestyle);
  const dailyActivity = intakeChoiceValue(form.intakeAnswers.daily_activity);
  const dailyLifestyle = lifestyleFromIntake && dailyActivity
    ? dailyActivity === "Sedentaria" ? "sedentary" : "non_sedentary"
    : form.dailyLifestyle;
  const managedFields = managedProfileFields.filter((field) => {
    if (field === "sex" && managedProfileAlreadyComplete && savedProfileSex) return false;
    if (field === "dailyLifestyle" && lifestyleFromIntake) return false;
    if (managedProfileAlreadyComplete) return missingSummaryFields.includes(field);
    if (field === "weeklyFrequency") return !intakeQuestions.some(usesIntakeWeeklyFrequency);
    if (field === "preferredSessionMinutes") return !intakeQuestions.some(usesIntakeSessionDuration);
    return true;
  });
  const managedFieldIndex = managedFields.findIndex((field) => managedProfileFields.indexOf(field) >= step);
  const atIntake = managedFieldIndex < 0;
  const previousManagedField = managedFields[managedFieldIndex - 1];
  const nextManagedField = managedFields[managedFieldIndex + 1];
  const showManagedField = (field) => setStep(field ? managedProfileFields.indexOf(field) : intakeStep);
  const backFromIntake = () => {
    const previous = managedFields.at(-1);
    if (previous) showManagedField(previous);
    else onNavigate("dashboard", { replace: true });
  };

  const loadIntakeForm = useCallback(async () => {
    if (!isManagedAthlete) return null;
    setIntakeLoading(true);
    setIntakeError("");
    try {
      const data = await api.getCoachIntakeForm();
      const questions = Array.isArray(data.questions) ? data.questions : [];
      const nextVersion = String(data.version || "");
      setSavedProfileSex(data.profileSex || "");
      setIntakeQuestions(questions);
      setIntakeSettingsVersion(nextVersion);
      setForm((current) => ({
        ...current,
        ...(data.profileSex && !current.sex ? { sex: data.profileSex } : {}),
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
        ...(isManagedAthlete ? { managedProfileVersion: 3 } : {}),
      }));
      return true;
    } catch {
      return false;
    }
  }, [draftKey, form, independent, isManagedAthlete, step]);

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

  const validateBody = () => {
    const nextErrors = {
      name:
        form.name.trim().length < 2 || form.name.trim().length > 80
          ? "Ingresa un nombre de 2 a 80 caracteres."
          : "",
      weight:
        (independent || isManagedAthlete || form.weight !== "") &&
        parseOnboardingWeight(form.weight) === null
          ? "Ingresa un peso entre 20 y 500 kg."
          : "",
      targetWeight: (independent || (isManagedAthlete && !managedProfileAlreadyComplete)) && parseOnboardingWeight(form.targetWeight) === null
        ? "Elige tu peso objetivo." : "",
      sex: isManagedAthlete && !summaryFields.sex(form.sex) ? "Selecciona tu sexo." : "",
      bodyBuild: isManagedAthlete && !summaryFields.bodyBuild(form.bodyBuild) ? "Selecciona tu complexión." : "",
      musclePriorities: isManagedAthlete && !managedProfileAlreadyComplete && !form.musclePriorities.length
        ? "Selecciona las zonas que quieres priorizar." : "",
      birthDate: (independent || isManagedAthlete) && birthDateParts(form.birthDate) === null
        ? "Elige una fecha de nacimiento válida." : "",
      dailyLifestyle: (independent || (isManagedAthlete && !lifestyleFromIntake)) && !findHabitOption("dailyLifestyle", form.dailyLifestyle)
        ? "Selecciona tu estilo de vida." : "",
      activityLevel: (independent || isManagedAthlete) && !findHabitOption("activityLevel", form.activityLevel)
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
    return invalidField;
  };

  const finishCoach = async () => {
    if (saving) return;
    const nextErrors = {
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
      });
      clearDraft();
      onNavigate("trainer");
    } catch (error) {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("rirfit_coach_welcome");
      }
      toast.error(error.message || "No se pudo preparar tu espacio profesional");
    } finally {
      setSaving(false);
    }
  };

  const finish = async (submittedAnswers = form.intakeAnswers) => {
    if (saving) return;
    setIntakeSubmissionError("");
    if (independent) setFocusRequest(null);
    const invalidField = validateBody();
    if (invalidField) {
      if (isManagedAthlete) {
        toast.error("Revisa los datos de tu perfil", {
          description: "Corrige los campos marcados antes de enviar la evaluación.",
        });
        showManagedField(invalidField);
      } else if (independent && parseOnboardingHeight(form.height) === null) {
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
      const value = submittedAnswers?.[question.key];
      const primaryValue = intakeChoiceValue(value);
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
      setStep(intakeStep);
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
      setStep(intakeStep);
      return;
    }
    try {
      setSaving(true);
      await completeOnboarding({
        name: form.name.trim(),
        goal: form.goal,
        experienceLevel: form.experienceLevel,
        weeklyFrequency: Number(form.weeklyFrequency),
        ...(form.sex ? { sex: form.sex } : {}),
        ...(form.preferredSessionMinutes ? { preferredSessionMinutes: Number(form.preferredSessionMinutes) } : {}),
        ...(form.bodyBuild ? { bodyBuild: form.bodyBuild } : {}),
        ...(form.musclePriorities?.length ? { musclePriorities: form.musclePriorities } : {}),
        ...(form.weight === "" ? {} : { weight: independent ? parseOnboardingWeight(form.weight) : Number(form.weight) }),
        ...(form.height === "" ? {} : { height: Number(form.height) }),
        ...(form.targetWeight ? { targetWeight: parseOnboardingWeight(form.targetWeight) } : {}),
        ...(form.birthDate ? {
          birthDate: form.birthDate,
          ...(dailyLifestyle ? { dailyLifestyle } : {}),
          activityLevel: form.activityLevel,
        } : {}),
        healthNotes: form.healthNotes.trim(),
        ...(isManagedAthlete
          ? {
              intakeAnswers: submittedQuestions.map((question) =>
                serializeIntakeAnswer(question, submittedAnswers?.[question.key])),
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
            [field]: value,
          }));
          setErrors((previous) => ({ ...previous, [field]: "" }));
        }}
        onContinue={() => {
          setStep((current) => Math.min(current + 1, profileStep + 1));
        }}
        onBack={() => setStep((current) => Math.max(current - 1, 0))}
        onExit={exit}
        onFinish={() => finish()}
      />
    );
  }

  if (isManagedAthlete && (atIntake || intakeLoading || intakeError)) {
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
              onClick={() => onNavigate("dashboard", { replace: true })}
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
                onClick={backFromIntake}>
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
          progressOffset={managedFields.length}
          reviewSummary={{ ...form, dailyLifestyle }}
          onIndexChange={(intakeQuestionIndex) =>
            setForm((value) => ({ ...value, intakeQuestionIndex }))
          }
          onBack={backFromIntake}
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

  const changeProfileField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: "" }));
  };

  if (isManagedAthlete) return (
    <IndependentOnboarding
      step={managedFieldIndex}
      managedFields={managedFields}
      questionCount={visibleIntakeQuestions(intakeQuestions, form.intakeAnswers).length}
      form={form}
      errors={errors}
      goals={goals}
      levels={levels}
      saving={saving || exitingWithDraft}
      onChange={changeProfileField}
      onBack={() => showManagedField(previousManagedField)}
      onExit={() => onNavigate("dashboard", { replace: true })}
      onSaveAndExit={saveAndExitIntake}
      onContinue={() => {
        if (nextManagedField) showManagedField(nextManagedField);
        else {
          const invalidField = validateBody();
          if (invalidField) showManagedField(invalidField);
          else showManagedField();
        }
      }}
    />
  );
  return (
    <OnboardingProfileStep
      form={form} errors={errors} busy={saving}
      onChange={changeProfileField} onBack={exit} onContinue={finishCoach}
    />
  );
}
