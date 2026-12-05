import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { visibleIntakeQuestions } from "../../utils/coachIntakeQuestions";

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

function IntakeQuestion({ question, answer, onAnswer, error, headingRef, disabled }) {
  const titleId = useId();
  const errorId = useId();
  const options = Array.isArray(question.options) ? question.options : [];
  const fieldClass =
    "w-full rounded-control border border-[color:var(--border)] bg-[color:var(--card)] px-4 text-base text-[color:var(--text)] outline-none transition focus:border-[color:var(--accent)] focus:ring-2 focus:ring-[color:var(--focus-ring)]";

  return (
    <fieldset disabled={disabled} aria-labelledby={titleId} aria-describedby={error ? errorId : undefined} className="min-w-0">
      <h2 id={titleId} ref={headingRef} tabIndex={-1}
        className="break-words text-[clamp(1.35rem,5vw,1.8rem)] font-semibold leading-tight tracking-[-0.025em] outline-none">
        {question.label}
      </h2>
      {["single_choice", "multiple_choice"].includes(question.type) && (
        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
          {question.type === "multiple_choice" ? "Puedes elegir varias opciones." : "Elige una opción."}
        </p>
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
        <div className="mt-5">
          <div className="grid grid-cols-2 gap-3">
            {["Sí", "No"].map((option) => {
              const selected = answer?.value === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    onAnswer({
                      value: option,
                      detail:
                        answer?.value === option ? answer.detail || "" : "",
                    })
                  }
                  className={`h-12 rounded-control border text-base font-semibold transition ${selected ? "border-[color:var(--text)] bg-[color:var(--text)] text-[color:var(--card)]" : "border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"}`}
                >
                  {option}
                </button>
              );
            })}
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
      {question.type === "single_choice" ? (
        <div className="mt-5 grid gap-3">
          {options.map((option) => {
            const selected = answer === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => onAnswer(option)}
                className={`min-h-12 rounded-control border px-5 text-left text-base font-medium transition ${selected ? "border-[color:var(--text)] bg-[color:var(--text)] text-[color:var(--card)]" : "border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"}`}
              >
                {option}
              </button>
            );
          })}
        </div>
      ) : null}
      {question.type === "multiple_choice" ? (
        <div className="mt-5 grid gap-3">
          {options.map((option) => {
            const selected = Array.isArray(answer) && answer.includes(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onAnswer(
                    selected
                      ? answer.filter((item) => item !== option)
                      : [...(Array.isArray(answer) ? answer : []), option],
                  )
                }
                className={`flex min-h-12 items-center justify-between rounded-control border px-5 text-left text-base font-medium transition ${selected ? "border-[color:var(--text)] bg-[color:var(--text)] text-[color:var(--card)]" : "border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"}`}
              >
                {option}
                {selected ? <Check className="h-5 w-5" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
      {["single_choice", "multiple_choice"].includes(question.type) &&
      options.length === 0 ? (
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
  const progress = safeQuestions.length
    ? (Math.min(visibleIndex + 1, safeQuestions.length) / safeQuestions.length) * 100
    : 0;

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
    questionHeading.current?.scrollIntoView?.({ block: "center" });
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
      className="mx-auto flex min-h-full w-full max-w-xl flex-col bg-[color:var(--card)] sm:border-x sm:border-[color:var(--border)]"
    >
      <header className="border-b border-[color:var(--border)] px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h1 className="text-base font-semibold">Evaluación inicial</h1>
          {onSaveAndExit && (
            <button type="button" onClick={onSaveAndExit} disabled={submitting}
              className="min-h-11 shrink-0 px-2 text-sm font-medium text-[color:var(--text-muted)]">
              Guardar y salir
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 text-xs font-medium uppercase tracking-wide">
          <span className="text-[color:var(--text-muted)]">
            {reviewing ? "Revisión final" : `Pregunta ${visibleIndex + 1} de ${safeQuestions.length}`}
          </span>
          <span className="normal-case tracking-normal text-[color:var(--text)]">
            {!reviewing && (question.required ? "Obligatoria" : "Opcional")}
          </span>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-[color:var(--surface-subtle)]"
          role="progressbar" aria-label="Avance de la evaluación"
          aria-valuemin={0} aria-valuemax={safeQuestions.length} aria-valuenow={Math.min(visibleIndex + 1, safeQuestions.length)}>
          <div
            className="h-full rounded-full bg-[color:var(--accent)] transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      <div className="flex-1 px-5 pb-8 pt-6 sm:px-8">
        {reviewing ? (
          <>
            <h2 ref={questionHeading} tabIndex={-1} className="text-2xl font-semibold outline-none">
              Revisa tus respuestas
            </h2>
            <ul className="mt-4 divide-y divide-[color:var(--border)]">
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
            <p className="mb-2 text-sm font-medium text-[color:var(--text-muted)]">
              {questionSections[question.key] || "Consideraciones"}
            </p>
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

      <div className="sticky bottom-0 border-t border-[color:var(--border)] bg-[color:var(--card)] px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
        {onSaveAndExit && draftSaved && (
          <p className="mb-2 text-xs text-[color:var(--text-muted)]">Borrador guardado en este dispositivo</p>
        )}
        {submissionError && (
          <p role="alert" className="mb-3 text-sm text-[color:var(--danger)]">{submissionError}</p>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            disabled={submitting}
            className="grid size-12 shrink-0 place-items-center rounded-control border border-[color:var(--border)] bg-[color:var(--card)] disabled:opacity-50"
            aria-label={editingReview ? "Volver a la revisión" : visibleIndex === 0 ? "Volver" : "Pregunta anterior"}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="theme-accent-solid flex min-h-12 flex-1 items-center justify-center rounded-control px-3 text-base font-semibold disabled:opacity-50"
          >
            {submitting
              ? "Enviando..."
              : reviewing
                ? submitLabel
                : lastQuestion || editingReview ? "Revisar respuestas" : "Continuar"}
          </button>
        </div>
        {question && !question.required && !lastQuestion && !editingReview && !answers[question.key] ? (
          <button
            type="button"
            onClick={skip}
            disabled={submitting}
            className="mt-1 min-h-11 w-full text-center text-sm text-[color:var(--text-muted)] disabled:opacity-50"
          >
            Omitir pregunta
          </button>
        ) : null}
      </div>
    </form>
  );
}
