import { useEffect, useId, useMemo, useRef, useState } from "react";
import QuestionnaireOption from "../shared/QuestionnaireOption";
import { QuestionnaireHeader, QuestionnaireNextButton } from "../shared/QuestionnaireNavigation";
import { visibleIntakeQuestions } from "../../utils/coachIntakeQuestions";
import { weeklyFrequencyOptions } from "../../utils/weeklyFrequencyOptions";

const emptyIntakeAnswer = (question) =>
  question?.type === "multiple_choice"
    ? []
    : question?.type === "yes_no"
      ? { value: "", detail: "" }
      : "";

const intakeAnswerError = (question, answer) => {
  const primaryValue =
    question?.type === "yes_no" && answer && typeof answer === "object"
      ? answer.value
      : answer;
  const isEmpty = Array.isArray(primaryValue)
    ? primaryValue.length === 0
    : String(primaryValue ?? "").trim() === "";

  if (question?.required && isEmpty) return "Esta respuesta es obligatoria.";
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
};

const iconsByQuestion = {
  specific_goal: "goal",
  weekly_availability: "calendar",
  session_duration: "duration",
  equipment: "location",
  home_equipment: "weights",
  recovery_quality: "rest",
  stress_level: "level",
  daily_activity: "activity",
};

function AnswerOption({ label, icon, detail, selected, multiple, compact, onClick }) {
  return (
    <button type="button" aria-label={detail ? label : undefined} className={`questionnaire-option ${icon ? "" : "questionnaire-option--text-only"} ${compact ? "questionnaire-option--compact" : ""}`} aria-pressed={selected} onClick={onClick}>
      <QuestionnaireOption icon={icon} label={label} detail={detail} selected={selected} multiple={multiple} />
    </button>
  );
}

function IntakeQuestion({ question, answer, onAnswer, error, headingRef, disabled }) {
  const titleId = useId();
  const errorId = useId();
  const options = Array.isArray(question.options) ? question.options : [];
  const multiple = question.type === "multiple_choice";
  const hasOptions = multiple || question.type === "single_choice";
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
            {[["Sí", "yes"], ["No", "no"]].map(([option, icon]) => (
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
            const values = Array.isArray(answer) ? answer : [];
            const selected = multiple ? values.includes(option) : answer === option;
            const days = frequency && /^([1-7]) días?(?: o más)?$/.exec(option)?.[1];
            const presentation = weeklyFrequencyOptions.find(({ id }) => id === Number(days));
            return (
              <AnswerOption
                key={option}
                label={option}
                detail={presentation?.detail}
                compact={frequency}
                icon={presentation?.icon || (Object.hasOwn(iconsByOption, option)
                  ? iconsByOption[option]
                  : Object.hasOwn(iconsByQuestion, question.key) ? iconsByQuestion[question.key] : undefined)}
                selected={selected}
                multiple={multiple}
                onClick={() => onAnswer(multiple
                  ? selected ? values.filter((item) => item !== option) : [...values, option]
                  : option)}
              />
            );
          })}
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

const displayAnswer = (answer) => {
  if (Array.isArray(answer)) return answer.join(", ");
  if (answer && typeof answer === "object") return [answer.value, answer.detail].filter(Boolean).join(" · ");
  return String(answer ?? "").trim();
};

export default function CoachIntakeQuestionnaire({
  questions,
  answers = {},
  onAnswersChange,
  onComplete,
  onBack,
  submitting = false,
  submitLabel = "Enviar evaluación",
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
  const question = safeQuestions[visibleIndex];
  const selectedAnswer = question && answers[question.key];
  const awaitingChoice = question?.required && (
    (question.type === "single_choice" && !selectedAnswer) ||
    (question.type === "multiple_choice" && !selectedAnswer?.length) ||
    (question.type === "yes_no" && !selectedAnswer?.value)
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

  const skip = () => {
    if (submitting) return;
    goForward();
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
      className="questionnaire-screen flex min-h-full w-full flex-col"
    >
      <QuestionnaireHeader
        title="Evaluación inicial"
        current={Math.min(visibleIndex + 1, safeQuestions.length)}
        total={safeQuestions.length}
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
            <ul className="mt-6 divide-y divide-[color:var(--question-line)] rounded-2xl border border-[color:var(--question-line)] bg-[color:var(--question-card)] px-3">
              {safeQuestions.map((item, index) => (
                <li key={item.key} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0 break-words">
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[color:var(--text-muted)]">
                      {displayAnswer(answers[item.key]) || "Sin responder"}
                    </p>
                  </div>
                  <button type="button" disabled={submitting}
                    aria-label={`Editar: ${item.label}`}
                    className="min-h-11 shrink-0 px-2 text-sm font-semibold"
                    onClick={() => { setEditingReview(true); setIndex(index); }}>
                    Editar
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            {(questionSections[question.key] || !question.required) && (
              <p className="mb-2 flex items-center justify-center gap-2 text-sm font-medium text-[color:var(--question-accent)] dark:justify-start">
                {questionSections[question.key]}
                {!question.required && <span className="text-xs font-normal text-[color:var(--question-muted)]">Opcional</span>}
              </p>
            )}
            <IntakeQuestion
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
          {question && !question.required && !lastQuestion && !editingReview && !answers[question.key] ? (
            <button
              type="button"
              onClick={skip}
              disabled={submitting}
              className="mt-1 min-h-11 w-full text-center text-sm text-[color:var(--question-muted)] disabled:opacity-50"
            >
              Omitir pregunta
            </button>
          ) : null}
        </div>
      </footer>
    </form>
  );
}
