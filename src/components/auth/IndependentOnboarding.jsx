import { useLayoutEffect, useRef } from "react";
import OperationLoader from "../system/OperationLoader";
import QuestionnaireOption from "../shared/QuestionnaireOption";
import QuestionnaireIcon from "../shared/QuestionnaireIcon";
import MusclePriorityQuestion from "./MusclePriorityQuestion";
import BodyBuildQuestion from "./BodyBuildQuestion";
import OnboardingProfileField from "./OnboardingProfileField";
import OnboardingSummary from "./OnboardingSummary";
import WeightPicker, { BirthDatePicker, HeightPicker } from "./WeightPicker";
import { QuestionnaireHeader, QuestionnaireNextButton } from "../shared/QuestionnaireNavigation";
import { weeklyFrequencyOptions } from "../../utils/weeklyFrequencyOptions";
import { birthDateParts } from "../../utils/onboardingBirthDate";
import { parseOnboardingHeight, parseOnboardingWeight } from "../../utils/onboardingWeight";
import { activityOptions, findHabitOption, lifestyleOptions } from "../../utils/onboardingHabits";
import "./onboardingHabits.css";

const steps = [
  { field: "sex", label: "Sexo", title: "¿Cuál es tu sexo?" },
  { field: "goal", label: "Objetivo principal", title: "¿Cuál es tu objetivo principal?" },
  { field: "experienceLevel", label: "Experiencia", title: "¿Cuánta experiencia tienes entrenando?" },
  { field: "weeklyFrequency", label: "Días por semana", title: "¿Cuántos días puedes entrenar por semana?" },
  { field: "preferredSessionMinutes", label: "Duración por sesión", title: "¿Cuánto quieres que dure cada entrenamiento?" },
  { field: "musclePriorities", title: "¿Qué zonas quieres priorizar?" },
  { field: "bodyBuild", title: "¿Cuál es tu complexión?" },
  { field: "height", title: "¿Cuál es tu altura?" },
  { field: "weight", title: "¿Cuánto pesas actualmente?" },
  { field: "targetWeight", title: "¿Cuál es tu peso objetivo?" },
  { field: "birthDate", title: "¿Cuál es tu fecha de nacimiento?" },
  { field: "dailyLifestyle", label: "Estilo de vida", title: "¿Tu día a día es sedentario?" },
  { field: "activityLevel", label: "Actividad actual", title: "¿Cuánto entrenas actualmente?" },
  { field: "name", title: "¿Cómo te llamas?" },
  { summary: true, title: "Resumen de tu condición física" },
];
export const athleteProfileFields = steps.filter(({ field }) => field).map(({ field }) => field);

const sexOptions = [
  { id: "male", title: "Masculino", icon: "male" },
  { id: "female", title: "Femenino", icon: "female" },
];
const sessionDurationOptions = [
  { id: 15, title: "15 minutos", detail: "Rápida" },
  { id: 30, title: "30 minutos", detail: "Breve" },
  { id: 45, title: "45 minutos", detail: "Intermedia" },
  { id: 60, title: "60 minutos", detail: "Larga" },
  { id: 90, title: "90 minutos o más", detail: "Extendida" },
];
function Choice({ group, value, selected, onChange, label, icon, iconValue, detail, compact }) {
  return (
    <label className="relative block min-w-0">
      <input
        type="radio"
        name={group}
        value={value}
        checked={selected}
        onChange={() => onChange(group, value)}
        aria-label={label}
        className="peer sr-only"
      />
      <span className={`questionnaire-option ${selected ? "is-selected" : ""} ${compact ? "questionnaire-option--compact" : ""} ${icon ? "" : "questionnaire-option--text-only"}`}>
        <QuestionnaireOption icon={icon} iconValue={iconValue} label={label} detail={detail} selected={selected} />
      </span>
    </label>
  );
}

export default function IndependentOnboarding({
  step,
  goals,
  levels,
  form,
  errors,
  focusRequest,
  saving,
  onChange,
  onContinue,
  onBack,
  onExit,
  onFinish,
  managedFields,
  questionCount = 0,
  onSaveAndExit,
}) {
  const formRef = useRef(null);
  const scrollRef = useRef(null);
  const headingRef = useRef(null);
  const flow = managedFields
    ? managedFields.map((key) => steps.find(({ field }) => field === key))
    : steps;
  const { field, label, summary, title } = flow[step];
  const profileStep = field === "name";
  const muscleStep = field === "musclePriorities";
  const lifestyleStep = field === "dailyLifestyle";
  const habitsStep = lifestyleStep || field === "activityLevel";
  const weightStep = field === "weight" || field === "targetWeight";
  const selectedMuscles = Array.isArray(form.musclePriorities) ? form.musclePriorities : [];
  const measurementParser = field === "height" ? parseOnboardingHeight : weightStep ? parseOnboardingWeight : field === "birthDate" ? birthDateParts : null;
  const hasAnswer = summary || (profileStep ? form.name.trim().length >= 2 : (measurementParser
    ? measurementParser(form[field]) !== null
    : habitsStep ? Boolean(findHabitOption(field, form[field]))
      : muscleStep ? selectedMuscles.length > 0 : Boolean(form[field])));
  const compactOptions = field === "weeklyFrequency" || field === "preferredSessionMinutes";
  const options = {
    sex: sexOptions,
    goal: goals,
    experienceLevel: levels,
    weeklyFrequency: weeklyFrequencyOptions,
    preferredSessionMinutes: sessionDurationOptions,
    activityLevel: activityOptions,
  }[field];

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo?.(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  useLayoutEffect(() => {
    if (!focusRequest || saving) return;
    const control = formRef.current?.elements.namedItem(focusRequest.field);
    (control?.[0] ?? control)?.focus();
  }, [focusRequest, saving]);

  const submit = (event) => {
    event.preventDefault();
    if (summary) onFinish();
    else if (hasAnswer) onContinue();
  };

  const nextButton = (
    <QuestionnaireNextButton busy={saving} disabled={!hasAnswer}>
      Continuar
    </QuestionnaireNextButton>
  );

  return (
    <div ref={scrollRef} className={`questionnaire-screen independent-questionnaire fixed inset-0 z-40 overflow-y-auto${summary ? " independent-questionnaire--summary" : ""}`}>
      <form
        ref={formRef}
        onSubmit={submit}
        noValidate
        aria-busy={saving}
        className="flex min-h-full w-full flex-col"
      >
        <QuestionnaireHeader
          title={managedFields ? "Evaluación inicial" : summary ? "Ya casi" : habitsStep ? "Hábitos" : "Sobre ti"}
          current={step + 1}
          total={flow.length + questionCount}
          progressLabel="Avance de la configuración"
          onBack={step > 0 ? onBack : onExit}
          backLabel={step > 0 ? "Pregunta anterior" : "Volver al inicio de sesión"}
          disabled={saving}
          segmented
          segmentCount={5}
          action={(onSaveAndExit || (step > 0 && !profileStep && !summary)) && (
            <button type="button" onClick={onSaveAndExit || onExit} disabled={saving}
              className="min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-[color:var(--question-accent)] hover:bg-[color:var(--question-icon)]">
              {onSaveAndExit ? "Guardar y salir" : "Salir"}
            </button>
          )}
        />
        <div className="questionnaire-content mx-auto w-full max-w-[34rem] flex-1 px-5 pb-5 pt-[clamp(1.5rem,5dvh,3rem)] sm:px-8">
          <h2 ref={headingRef} tabIndex={-1} className="questionnaire-title outline-none">{title}</h2>
          {summary ? (
            <OnboardingSummary form={form} />
          ) : profileStep ? (
            <fieldset disabled={saving} className="my-auto space-y-4 py-8">
              <OnboardingProfileField
                name="name"
                label="Nombre para tu perfil"
                value={form.name}
                error={errors.name}
                onChange={onChange}
                autoComplete="name"
                placeholder="Ej. Alex García"
                minimal
                maxLength={80}
                required
              />
            </fieldset>
          ) : field === "bodyBuild" ? (
            <BodyBuildQuestion sex={form.sex} selected={form.bodyBuild} disabled={saving} onChange={(value) => onChange(field, value)} />
          ) : field === "height" ? (
            <HeightPicker action={nextButton} value={form.height} disabled={saving} onChange={(value) => onChange(field, value)} />
          ) : weightStep ? (
            <WeightPicker key={field} action={nextButton} value={form[field]} height={form.height}
              target={field === "targetWeight"} initialWeight={field === "targetWeight" ? form.weight : undefined}
              disabled={saving} onChange={(value) => onChange(field, value)} />
          ) : field === "birthDate" ? (
            <BirthDatePicker action={nextButton} value={form.birthDate} disabled={saving} onChange={(value) => onChange(field, value)} />
          ) : lifestyleStep ? (
            <fieldset disabled={saving} aria-label={label} className="questionnaire-answers onboarding-habits onboarding-habits--binary">
              {lifestyleOptions.map(({ id, title: optionTitle }) => {
                const selected = form[field] === id;
                return (
                  <label key={id} className="relative block min-w-0">
                    <input type="radio" name={field} value={id} checked={selected} className="peer sr-only"
                      onChange={() => onChange(field, id)} />
                    <span className={`questionnaire-option onboarding-habits__tile${selected ? " is-selected" : ""}`}>
                      <QuestionnaireIcon name={id === "sedentary" ? "desk" : "walk"} className="onboarding-habits__symbol" />
                      {optionTitle}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ) : muscleStep ? (
            <>
              <p className="mt-3 text-center text-sm text-[color:var(--question-muted)] dark:text-left">Toca el avatar o elige varias zonas de la lista.</p>
              <MusclePriorityQuestion sex={form.sex} selected={selectedMuscles} disabled={saving} onChange={(value) => onChange(field, value)} />
            </>
          ) : (
            <fieldset disabled={saving} aria-label={label} className={`questionnaire-answers grid min-w-0 gap-2.5${habitsStep ? " onboarding-habits" : ""}`}>
              {options.map((option, index) => (
                <Choice
                  key={option.id}
                  group={field}
                  value={option.id}
                  label={option.title}
                  icon={field === "weeklyFrequency" ? "calendar"
                    : field === "preferredSessionMinutes" ? "duration"
                      : field === "activityLevel" ? ["rest", "walk", "runner", "weights"][index] : option.icon}
                  iconValue={field === "weeklyFrequency" ? option.id : option.iconValue}
                  detail={option.detail}
                  selected={String(form[field]) === String(option.id)}
                  compact={compactOptions}
                  onChange={onChange}
                />
              ))}
            </fieldset>
          )}
        </div>
        {!measurementParser && <footer className="questionnaire-footer">
          <div className="mx-auto grid max-w-[34rem] gap-1.5 px-5 pt-3 sm:px-8">
            {nextButton}
          </div>
        </footer>}
      </form>
      <OperationLoader active={saving} delayMs={200} title="Guardando tu perfil" />
    </div>
  );
}
