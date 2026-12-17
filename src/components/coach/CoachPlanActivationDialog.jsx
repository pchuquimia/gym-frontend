import { formatPlanStartDate } from "../../utils/trainingPlanDates";
import { getLocalPlanDate } from "../../utils/quickPlan";
import { formatIntakeAnswer } from "../../utils/coachIntakeQuestions";
import Modal from "../shared/Modal";
import Button from "../ui/button";

export default function CoachPlanActivationDialog({
  plan,
  athlete,
  currentPlan,
  scheduledPlan,
  missingRoutines,
  saving,
  error,
  onConfirm,
  notifyAthlete,
  onNotifyChange,
  onClose,
}) {
  const date = String(plan.startDate || "").slice(0, 10);
  const future = date > getLocalPlanDate();
  const title = future ? "Programar planificación" : "Activar planificación";
  const intake = athlete?.coachIntake;
  const athleteName = athlete?.name || "El alumno";
  const hasIntake = intake?.status === "submitted" && intake.submittedAt;
  const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(`${date}T12:00:00Z`));
  const reviewAnswers = hasIntake && Array.isArray(intake.answers) ? intake.answers : [];

  return (
    <Modal
      portal
      size="small"
      title={title}
      onClose={() => !saving && onClose()}
      overlayClassName="!z-[120] !backdrop-blur-none"
      dialogClassName="coach-confirm sm:!max-w-md"
      footer={
        <div className="grid w-full gap-2">
          <Button onClick={onConfirm} disabled={saving || Boolean(missingRoutines) || !hasValidDate}>
            {saving ? "Guardando…" : future ? "Confirmar programación" : "Confirmar y activar"}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Volver</Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <p>
          {athlete?.name && <span className="block mb-1 text-[color:var(--text-muted)]">{athleteName}</span>}
          <strong>{plan.name}</strong>{" "}
          {future && hasValidDate ? `comenzará el ${formatPlanStartDate(date)}.` : "quedará disponible en Entrenar."}
        </p>
        {missingRoutines > 0 && (
          <p role="status">Faltan {missingRoutines} {missingRoutines === 1 ? "rutina" : "rutinas"} por asignar.</p>
        )}
        {future && scheduledPlan && <p>«{scheduledPlan.name}» se pausará al programar este plan.</p>}
        {currentPlan && (
          <p>{future
            ? "Al iniciar este plan, se pausará la planificación que esté activa en ese momento."
            : `«${currentPlan.name}» quedará en pausa. El historial se conserva.`}</p>
        )}
        {hasIntake ? (
          <details className="rounded-xl bg-[color:var(--surface-subtle)] p-3">
            <summary className="cursor-pointer font-medium">Ver respuestas de la evaluación inicial</summary>
            <dl className="mt-3 space-y-3">
              {reviewAnswers.map((answer) => (
                <div key={answer.key}>
                  <dt className="font-medium">{answer.label || answer.key}</dt>
                  <dd className="text-[color:var(--text-muted)]">
                    {formatIntakeAnswer(answer.value, answer.detail) || "Sin respuesta"}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ) : (
          <p className="rounded-xl bg-[color:var(--surface-subtle)] p-3">
            <strong className="block">Evaluación inicial pendiente</strong>
            {athleteName} aún no envió sus respuestas.
          </p>
        )}
        {onNotifyChange && (
          <label className="flex items-center gap-2 min-h-11">
            <input type="checkbox" checked={notifyAthlete} onChange={(event) => onNotifyChange(event.target.checked)} disabled={saving} />
            Notificar al alumno
          </label>
        )}
        {error && <p role="alert" className="text-[color:var(--danger)]">{error}</p>}
      </div>
    </Modal>
  );
}
