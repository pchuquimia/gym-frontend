import { useLayoutEffect, useRef } from "react";
import { QuestionnaireHeader, QuestionnaireNextButton } from "../shared/QuestionnaireNavigation";
import OnboardingProfileField from "./OnboardingProfileField";
import "../shared/questionnaire.css";

export function OnboardingProfileStep({ form, errors, busy, onChange, onContinue, onBack }) {
  const headingRef = useRef(null);
  useLayoutEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="questionnaire-screen fixed inset-0 z-40 overflow-y-auto">
      <form className="flex min-h-full flex-col" noValidate onSubmit={(event) => {
        event.preventDefault();
        if (!busy) onContinue();
      }}>
        <QuestionnaireHeader title="Espacio profesional" current={1} total={1} segmented
          progressLabel="Avance de la configuraci?n" onBack={onBack}
          backLabel="Volver al inicio de sesi?n" disabled={busy} />
        <div className="questionnaire-content mx-auto w-full max-w-[34rem] flex-1 px-5 pb-5 pt-[clamp(1.5rem,5dvh,3rem)] sm:px-8">
          <h2 ref={headingRef} tabIndex={-1} className="questionnaire-title outline-none">
            Pres?ntate ante tus alumnos
          </h2>
          <p className="mt-3 text-center text-sm text-[color:var(--question-muted)] dark:text-left">
            Elige c?mo quieres aparecer en RIRFIT.
          </p>
          <fieldset disabled={busy} className="questionnaire-answers space-y-4">
            <OnboardingProfileField name="name" label="Nombre p?blico del entrenador"
              value={form.name} error={errors.name} onChange={onChange} autoComplete="name" maxLength={80} />
          </fieldset>
        </div>
        <footer className="questionnaire-footer">
          <div className="mx-auto max-w-[34rem] px-5 pt-3 sm:px-8">
            <QuestionnaireNextButton busy={busy}>Crear mi espacio</QuestionnaireNextButton>
          </div>
        </footer>
      </form>
    </main>
  );
}
