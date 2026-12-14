import { ChevronDown } from "lucide-react";
import OnboardingSummary from "../auth/OnboardingSummary";
import { formatIntakeAnswer } from "../../utils/coachIntakeQuestions";

export default function IntakeReviewContent({ summary, answers, onEdit, disabled, coach = false }) {
  return (
    <>
      {summary && (
        <section className="mt-5" aria-label={coach ? "Resumen de condición física" : "Resumen de tu condición física"}>
          <h3 className="text-base font-semibold">{coach ? "Resumen de condición física" : "Resumen de tu condición física"}</h3>
          <OnboardingSummary form={summary} audience={coach ? "coach" : "athlete"} />
          {coach && (!summary.sex || !summary.bodyBuild) && (
            <p className="mt-3 text-center text-sm text-[color:var(--question-muted)]">
              El modelo corporal aparece cuando el alumno registra su sexo y complexión.
            </p>
          )}
        </section>
      )}
      {answers.length > 0 && (
        <section className="intake-review-answers mt-6" aria-label="Respuestas del formulario">
          {coach && <h3 className="mb-3 text-base font-semibold">Respuestas del formulario</h3>}
          <ul className="divide-y divide-[color:var(--question-line)] rounded-2xl border border-[color:var(--question-line)] bg-[color:var(--question-card)] px-3">
            {answers.map((answer, index) => {
              const value = formatIntakeAnswer(answer.value) || "Sin responder";
              const text = formatIntakeAnswer(answer.value, answer.detail) || "Sin responder";
              if (coach && (answer.detail?.trim() || value.length > 90 || value.includes("\n"))) {
                return (
                  <li key={answer.key}>
                    <details className="coach-intake-review__answer">
                      <summary>
                        <div className="min-w-0">
                          <p>{answer.label}</p>
                          <p className="coach-intake-review__answer-preview">{value}</p>
                        </div>
                        <ChevronDown size={15} aria-hidden="true" />
                      </summary>
                      <p className="coach-intake-review__answer-detail">{text}</p>
                    </details>
                  </li>
                );
              }
              return (
              <li key={answer.key} className="flex items-start justify-between gap-4 py-3">
                <div className="min-w-0 break-words">
                  <p className="text-sm font-medium">{answer.label}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-[color:var(--question-muted)]">
                    {text}
                  </p>
                </div>
                {onEdit && (
                  <button type="button" disabled={disabled} aria-label={`Editar: ${answer.label}`}
                    className="min-h-11 shrink-0 px-2 text-sm font-semibold" onClick={() => onEdit(index)}>
                    Editar
                  </button>
                )}
              </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
