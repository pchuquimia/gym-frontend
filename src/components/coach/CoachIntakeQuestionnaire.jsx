import { useEffect, useId, useMemo, useRef, useState } from "react";
import QuestionnaireOption from "../shared/QuestionnaireOption";
import IntakeReviewContent from "./IntakeReviewContent";
import { QuestionnaireHeader, QuestionnaireNextButton } from "../shared/QuestionnaireNavigation";
import { intakeChoiceValue, toggleIntakeChoice, visibleIntakeQuestions } from "../../utils/coachIntakeQuestions";
import { weeklyFrequencyOptions } from "../../utils/weeklyFrequencyOptions";

const emptyIntakeAnswer = (question) =>
  question?.type === "multiple_choice"
    ? []
    : question?.type === "yes_no"
      ? { value: "", detail: "" }
      : "";

const intakeAnswerError = (question, answer) => {
  const primaryValue = intakeChoiceValue(answer);
  const isEmpty = Array.isArray(primaryValue)
    ? primaryValue.length === 0
    : String(primaryValue ?? "").trim() === "";

  if (isEmpty) return "Esta respuesta es obligatoria.";
  if (Array.isArray(primaryValue) && primaryValue.length > 1 &&
    primaryValue.some((value) => question.exclusiveOptions?.includes(value))) {
    return "Elige esa opción sola o selecciona las alternativas que aplican.";
  }
  if (
    question?.type === "yes_no" &&
    question.detailRequired &&
    primaryValue === "Sí" &&
    !String(answer?.detail || "").trim()
  ) {
    return "Completa el detalle para continuar.";
  }
  return "";
};

const iconsByOption = {
  "En un gimnasio": "gym",
  "En casa": "home",
  "Al aire libre": "outdoors",
  "En varios lugares": "location",
  "Con mi peso corporal": "strength",
  Mancuernas: "weights",
  "Bandas elásticas": "bands",
  "Otro equipo": "weights",
  "Aún no lo sé": "unsure",
  "Ganar fuerza": "strength",
  Fuerza: "strength",
  Resistencia: "activity",
  "Ganar masa muscular": "weights",
  "Reducir grasa corporal": "definition",
  "Mejorar resistencia": "activity",
  "Moverme con más facilidad": "mobility",
  "Crear el hábito de entrenar": "calendar",
  "Fuerza con pesas": "weights",
  "Ejercicios con mi peso corporal": "strength",
  Cardio: "activity",
  Deportes: "sports",
  "Movilidad o clases dirigidas": "mobility",
  "No he entrenado con regularidad": "rest",
  "Pesas libres": "weights",
  Máquinas: "machine",
  Movilidad: "mobility",
  "Sin preferencias": "unsure",
  Sedentaria: "desk",
  Ligera: "walk",
  Moderada: "activity",
  Alta: "runner",
};

const iconsByQuestion = {
  specific_goal: "goal",
  recent_training: "weights",
  weekly_availability: "calendar",
  session_duration: "duration",
  equipment: "location",
  home_equipment: "weights",
  recovery_quality: "rest",
  stress_level: "level",
  daily_activity: "activity",
  preferences: "weights",
};

const affirmativeIcons = { injuries: "injury", medical_conditions: "health", medications: "medication" };

function AnswerOption({ label, icon, iconValue, detail, selected, multiple, compact, onClick }) {
  return (
    <button type="button" aria-label={detail ? label : undefined} className={`questionnaire-option ${icon ? "" : "questionnaire-option--text-only"} ${compact ? "questionnaire-option--compact" : ""}`} aria-pressed={selected} onClick={onClick}>
      <QuestionnaireOption icon={icon} iconValue={iconValue} label={label} detail={detail} selected={selected} multiple={multiple} />
    </button>
  );
}

function IntakeQuestion({ question, answer, onAnswer, error, headingRef, disabled }) {
  const titleId = useId();
  const errorId = useId();
  const detailId = useId();
  const [addingDetail, setAddingDetail] = useState(false);
  const options = Array.isArray(question.options) ? question.options : [];
  const multiple = question.type === "multiple_choice";
  const hasOptions = multiple || question.type === "single_choice";
  const primary = intakeChoiceValue(answer);
  const values = Array.isArray(primary) ? primary : [];
  const detail = answer?.detail || "";
  const frequency = question.key === "weekly_availability";
  const fieldClass =
    "w-full rounded-control border border-[color:var(--question-line)] bg-[color:var(--question-card)] px-4 text-base text-[color:var(--question-ink)] outline-none transition focus:border-[color:var(--question-accent)] focus:ring-1 focus:ring-[color:var(--question-accent)]";

  return (
    <fieldset disabled={disabled} aria-labelledby={titleId} aria-describedby={error ? errorId : undefined} className="flex min-w-0 flex-1 flex-col">
      <h2 id={titleId} ref={headingRef} tabIndex={-1}
        className="questionnaire-title scroll-mt-28 outline-none">
        {question.label}
      </h2>
      {multiple && (
        <p className="mt-3 text-center text-sm text-[color:var(--question-muted)] dark:text-left">Puedes elegir varias opciones.</p>
      )}

      {question.type === "long_text" ? (
        <textarea
          value={answer || ""}
          onChange={(event) => onAnswer(event.target.value)}
          rows={6}
          maxLength={1000}
          placeholder="Escribe tu respuesta..."
          aria-label={question.label}
          aria-invalid={Boolean(error)}
          className={`${fieldClass} mt-5 resize-none py-4`}
        />
      ) : null}
      {question.type === "short_text" ? (
        <input
          type="text"
          value={answer || ""}
          onChange={(event) => onAnswer(event.target.value)}
          maxLength={1000}
          placeholder="Escribe tu respuesta..."
          aria-label={question.label}
          aria-invalid={Boolean(error)}
          className={`${fieldClass} mt-5 h-12`}
        />
      ) : null}
      {question.type === "number" ? (
        <input
          type="number"
          inputMode="decimal"
          value={answer || ""}
          onChange={(event) => onAnswer(event.target.value)}
          placeholder="Ingresa un número"
          aria-label={question.label}
          aria-invalid={Boolean(error)}
          className={`${fieldClass} mt-5 h-12`}
        />
      ) : null}
      {question.type === "yes_no" ? (
        <div className="questionnaire-answers">
          <div className="grid gap-2.5">
            {[["Sí", Object.hasOwn(affirmativeIcons, question.key) ? affirmativeIcons[question.key] : "yes"], ["No", "no"]].map(([option, icon]) => (
              <AnswerOption
                key={option}
                label={option}
                icon={icon}
                selected={answer?.value === option}
                onClick={() => onAnswer({
                  value: option,
                  detail: answer?.value === option ? answer.detail || "" : "",
                })}
              />
            ))}
          </div>
          {answer?.value === "Sí" && question.detailPrompt ? (
            <label className="mt-5 block">
              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--text-muted)]">
                {question.detailPrompt}{" "}
                {!question.detailRequired ? (
                  <span className="normal-case">(opcional)</span>
                ) : null}
              </span>
              <textarea
                rows={4}
                maxLength={1000}
                value={answer.detail || ""}
                onChange={(event) =>
                  onAnswer({ ...answer, detail: event.target.value })
                }
                placeholder="Escribe los detalles..."
                aria-invalid={Boolean(error)}
                className={`${fieldClass} mt-2 resize-none py-4`}
              />
            </label>
          ) : null}
        </div>
      ) : null}
      {hasOptions && options.length > 0 && (
        <div className="questionnaire-answers grid gap-2.5">
          {options.map((option) => {
            const selected = multiple ? values.includes(option) : primary === option;
            const days = frequency && (option === "Todos los días" ? 7 : /^([1-7]) días?(?: o más)?$/.exec(option)?.[1]);
            const presentation = weeklyFrequencyOptions.find(({ id }) => id === Number(days));
            const iconValue = days || (question.key === "stress_level" ? /^([1-5]) ·/.exec(option)?.[1] : undefined);
            return (
              <AnswerOption
                key={option}
                label={option}
                detail={presentation?.detail}
                compact={frequency}
                icon={presentation ? "calendar" : (Object.hasOwn(iconsByOption, option)
                  ? iconsByOption[option]
                  : Object.hasOwn(iconsByQuestion, question.key) ? iconsByQuestion[question.key] : undefined)}
                iconValue={iconValue || undefined}
                selected={selected}
                multiple={multiple}
                onClick={() => {
                  const value = multiple
                    ? toggleIntakeChoice(values, option, question.exclusiveOptions)
                    : option;
                  onAnswer(detail ? { value, detail } : value);
                }}
              />
            );
          })}
          {question.detailPrompt && (
            <div>
              <button type="button" aria-expanded={addingDetail || Boolean(detail)}
                className="min-h-11 text-left text-sm font-semibold text-[color:var(--question-accent)]"
                onClick={() => {
                  const expanded = addingDetail || Boolean(detail);
                  if (expanded && detail) onAnswer(primary);
                  setAddingDetail(!expanded);
                }}>
                {addingDetail || detail ? "Quitar detalle" : "Añadir detalle opcional"}
              </button>
              {(addingDetail || detail) && (
                <label className="block" htmlFor={detailId}>
                  <span className="text-sm text-[color:var(--question-muted)]">{question.detailPrompt}</span>
                  <textarea id={detailId} rows={3} maxLength={1000} value={detail}
                    onChange={(event) => onAnswer({ value: primary, detail: event.target.value })}
                    className={`${fieldClass} mt-2 resize-y py-3`} />
                </label>
              )}
            </div>
          )}
        </div>
      )}
      {hasOptions && options.length === 0 ? (
        <p className="mt-5 text-sm font-medium text-[color:var(--text-muted)]">
          Esta pregunta todavía no tiene opciones configuradas.
        </p>
      ) : null}

      {error ? (
        <p id={errorId}
          className="mt-4 text-sm font-semibold text-[color:var(--danger)]"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

const questionSections = {
  specific_goal: "Objetivo",
  recent_training: "Entrenamiento",
  weekly_availability: "Entrenamiento",
  session_duration: "Entrenamiento",
  equipment: "Entrenamiento",
  home_equipment: "Entrenamiento",
};

export default function CoachIntakeQuestionnaire({
  questions,
  answers = {},
  onAnswersChange,
  onComplete,
  onBack,
  submitting = false,
  submitLabel = "Enviar evaluación",
  reviewSummary,
  progressOffset = 0,
  initialIndex = 0,
  onIndexChange,
  draftSaved = false,
  reviewKeys,
  onSaveAndExit,
  submissionError = "",
  onClearSubmissionError,
}) {
  const safeQuestions = useMemo(
    () => visibleIntakeQuestions(questions, answers),
    [questions, answers],
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(
      Math.max(0, Number(initialIndex) || 0),
      safeQuestions.length,
    ),
  );
  const [error, setError] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const visibleIndex = Math.min(currentIndex, safeQuestions.length);
  const reviewing = visibleIndex === safeQuestions.length;
  const totalSteps = progressOffset + safeQuestions.length;
  const question = safeQuestions[visibleIndex];
  const selectedAnswer = question && intakeChoiceValue(answers[question.key]);
  const awaitingChoice = question && (
    (question.type === "single_choice" && !selectedAnswer) ||
    (question.type === "multiple_choice" && !selectedAnswer?.length) ||
    (question.type === "yes_no" && !selectedAnswer)
  );
  const questionHeading = useRef(null);
  const focusNextQuestion = useRef(false);
  const nextIndex = reviewKeys?.length
    ? safeQuestions.findIndex((item, index) => index > visibleIndex && reviewKeys.includes(item.key))
    : visibleIndex + 1;
  const lastQuestion = nextIndex < 0 || nextIndex === safeQuestions.length;

  useEffect(() => {
    if (!focusNextQuestion.current) return;
    focusNextQuestion.current = false;
    questionHeading.current?.focus({ preventScroll: true });
    questionHeading.current?.scrollIntoView?.({ block: "start" });
  }, [visibleIndex]);

  const setIndex = (nextIndex) => {
    setError("");
    onClearSubmissionError?.();
    focusNextQuestion.current = true;
    setCurrentIndex(nextIndex);
    onIndexChange?.(nextIndex);
  };

  const updateAnswer = (nextAnswer) => {
    setError("");
    onClearSubmissionError?.();
    onAnswersChange?.({
      ...answers,
      [question.key]: nextAnswer,
    });
  };

  const goBack = () => {
    if (editingReview) {
      setEditingReview(false);
      setIndex(safeQuestions.length);
    } else if (visibleIndex === 0) onBack?.();
    else setIndex(visibleIndex - 1);
  };

  const complete = async (nextAnswers) => {
    const invalidIndex = safeQuestions.findIndex((item) =>
      intakeAnswerError(item, nextAnswers[item.key]),
    );
    if (invalidIndex >= 0) {
      if (invalidIndex !== visibleIndex) setIndex(invalidIndex);
      setError(intakeAnswerError(safeQuestions[invalidIndex], nextAnswers[safeQuestions[invalidIndex].key]));
      return;
    }
    await onComplete?.(Object.fromEntries(safeQuestions.map((item) => [item.key, nextAnswers[item.key]])));
  };

  const goForward = () => {
    if (submitting) return;
    if (reviewing) return complete(answers);
    const nextError = intakeAnswerError(question, answers[question.key]);
    if (nextError) {
      setError(nextError);
      return;
    }
    if (lastQuestion || editingReview) {
      setEditingReview(false);
      setIndex(safeQuestions.length);
      return;
    }
    setIndex(nextIndex);
  };

  if (!safeQuestions.length) {
    return (
      <section className="mx-auto max-w-sm px-5 py-8">
        <h2 className="text-xl font-semibold">Evaluación sin preguntas disponibles</h2>
        <p className="mt-2 text-sm text-[color:var(--text-muted)]">El Coach debe activar una pregunta que puedan responder todos los alumnos.</p>
        <button type="button" onClick={onBack} className="mt-4 min-h-11 underline">Volver</button>
      </section>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        goForward();
      }}
      className={`questionnaire-screen flex min-h-full w-full flex-col${reviewing && reviewSummary ? " independent-questionnaire independent-questionnaire--summary" : ""}`}
    >
      <QuestionnaireHeader
        title="Evaluación inicial"
        segmented={!reviewing}
        segmentCount={Math.min(totalSteps, 5)}
        current={Math.min(progressOffset + visibleIndex + 1, totalSteps)}
        total={totalSteps}
        progressLabel="Avance de la evaluación"
        progressText={reviewing ? "Revisión" : undefined}
        onBack={goBack}
        backLabel={editingReview ? "Volver a la revisión" : visibleIndex === 0 ? "Volver" : "Pregunta anterior"}
        disabled={submitting}
        action={onSaveAndExit && (
          <button type="button" onClick={onSaveAndExit} disabled={submitting}
            className="min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-[color:var(--question-accent)] hover:bg-[color:var(--question-icon)]">
            Guardar y salir
          </button>
        )}
      />

      <div className="questionnaire-content mx-auto w-full max-w-[34rem] flex-1 px-5 pb-5 pt-[clamp(1.5rem,5dvh,3rem)] sm:px-8">
        {reviewing ? (
          <>
            <h2 ref={questionHeading} tabIndex={-1} className="questionnaire-title scroll-mt-28 outline-none">
              Revisa tus respuestas
            </h2>
            <IntakeReviewContent summary={reviewSummary} disabled={submitting}
              answers={safeQuestions.map(({ key, label }) => ({ key, label, value: intakeChoiceValue(answers[key]), detail: answers[key]?.detail }))}
              onEdit={(index) => { setEditingReview(true); setIndex(index); }} />
          </>
        ) : (
          <>
            {questionSections[question.key] && (
              <p className="mb-2 flex items-center justify-center gap-2 text-sm font-medium text-[color:var(--question-accent)] dark:justify-start">
                {questionSections[question.key]}
              </p>
            )}
            <IntakeQuestion
              key={question.key}
              question={question}
              answer={answers[question.key] ?? emptyIntakeAnswer(question)}
              onAnswer={updateAnswer}
              error={error}
              headingRef={questionHeading}
              disabled={submitting}
            />
          </>
        )}
      </div>

      <footer className="questionnaire-footer">
        <div className="mx-auto max-w-[34rem] px-5 pt-3 sm:px-8">
          {onSaveAndExit && draftSaved && (
            <p className="mb-2 text-xs text-[color:var(--question-muted)]">Borrador guardado en este dispositivo</p>
          )}
          {submissionError && (
            <p role="alert" className="mb-3 text-sm text-[color:var(--danger)]">{submissionError}</p>
          )}
          <QuestionnaireNextButton disabled={awaitingChoice} busy={submitting}>
            {submitting
              ? "Enviando..."
              : reviewing
                ? submitLabel
                : lastQuestion || editingReview ? "Revisar respuestas" : "Continuar"}
          </QuestionnaireNextButton>
        </div>
      </footer>
    </form>
  );
}
