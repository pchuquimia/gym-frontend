import { useLayoutEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  LogOut,
} from "lucide-react";
import Button from "../ui/button";
import OperationLoader from "../system/OperationLoader";

function Choice({ group, value, selected, onChange, label, icon: Icon }) {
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
      <span
        className={`flex min-h-11 items-center gap-2 rounded-xl border text-sm font-semibold transition peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--focus-ring)] ${selected ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-[color:var(--accent-contrast)]" : "border-[color:var(--border-strong)] bg-[color:var(--card)] hover:border-[color:var(--text)]"} ${Icon ? "px-2.5 text-left" : "justify-center px-1 text-center"}`}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
        <span className={Icon ? "flex-1" : "text-[13px] sm:text-sm"}>
          {label}
        </span>
        {Icon && (
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current"
            aria-hidden="true"
          >
            {selected && <Check size={13} strokeWidth={2.5} />}
          </span>
        )}
      </span>
    </label>
  );
}

function ProfileField({
  name,
  label,
  value,
  error,
  onChange,
  multiline,
  ...props
}) {
  const Field = multiline ? "textarea" : "input";
  const fieldId = `onboarding-${name}`;
  const errorId = `onboarding-${name}-error`;
  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <Field
        {...props}
        id={fieldId}
        name={name}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`min-h-12 w-full rounded-xl border bg-[color:var(--card)] px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus-ring)] ${multiline ? "py-2.5" : ""} ${error ? "border-[color:var(--danger)]" : "border-[color:var(--border-strong)]"}`}
      />
      {error && (
        <span
          id={errorId}
          className="mt-1.5 block text-sm text-[color:var(--danger)]"
        >
          {error}
        </span>
      )}
    </div>
  );
}

export default function IndependentOnboarding({
  step,
  goals,
  levels,
  form,
  errors,
  showUsername,
  showOptional,
  focusRequest,
  saving,
  onChange,
  onContinue,
  onBack,
  onExit,
  onFinish,
  onToggleOptional,
}) {
  const formRef = useRef(null);
  const headingRef = useRef(null);
  const start = step === 0;

  useLayoutEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  useLayoutEffect(() => {
    if (!focusRequest || saving) return;
    formRef.current?.elements.namedItem(focusRequest.field)?.focus();
  }, [focusRequest, saving]);

  const submit = (event) => {
    event.preventDefault();
    if (start) onContinue();
    else onFinish(event.nativeEvent.submitter?.value !== "home");
  };

  return (
    <div className="fixed inset-0 z-40 flex h-dvh min-w-0 flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--text)]">
      <header className="shrink-0 border-b border-[color:var(--border)]">
        <div className="mx-auto flex min-h-14 w-full max-w-[1120px] items-center justify-between gap-2 px-4 lg:px-10">
          <span className="text-sm font-bold tracking-[0.14em]">RIRFIT</span>
          <span className="text-center text-sm font-semibold">
            Configuración inicial
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onExit}
            disabled={saving}
            aria-label="Salir de la configuración"
          >
            <LogOut size={18} aria-hidden="true" />
          </Button>
        </div>
      </header>
      <div className="mx-auto grid min-h-0 w-full max-w-[1120px] flex-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.83fr)] lg:gap-12 lg:px-10">
        <form
          ref={formRef}
          onSubmit={submit}
          noValidate
          aria-busy={saving}
          className="flex min-h-0 min-w-0 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-lg px-4 pb-6 pt-4 sm:px-6 lg:px-1 lg:pt-5">
              <ol
                aria-label="Progreso de configuración"
                className="mb-4 grid grid-cols-2 gap-2 text-xs"
              >
                {["Punto de partida", "Perfil"].map((label, index) => (
                  <li
                    key={label}
                    aria-current={step === index ? "step" : undefined}
                    className={`flex flex-col gap-1.5 font-semibold ${step === index ? "" : "text-[color:var(--text-muted)]"}`}
                  >
                    <span
                      className={`h-1 rounded-full ${index <= step ? "bg-[color:var(--text)]" : "bg-[color:var(--border-strong)]"}`}
                      aria-hidden="true"
                    />
                    <span>
                      {index + 1}. {label}
                    </span>
                  </li>
                ))}
              </ol>

              <h1
                ref={headingRef}
                tabIndex={-1}
                className="text-[1.8rem] font-semibold leading-tight tracking-[-0.04em] outline-none sm:text-[2rem]"
              >
                {start ? "Tu punto de partida" : "Tu perfil"}
              </h1>
              <p className="mb-4 mt-1 text-sm leading-5 text-[color:var(--text-muted)]">
                {start
                  ? "Ajusta las sugerencias de entrenamiento a tu nivel y tu semana."
                  : "Elige el nombre que verás en RIRFIT."}
              </p>

              {start ? (
                <div className="space-y-3.5">
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-semibold">
                      Objetivo principal
                    </legend>
                    <div className="grid gap-1.5">
                      {goals.map((goal) => (
                        <Choice
                          key={goal.id}
                          group="goal"
                          value={goal.id}
                          label={goal.title}
                          icon={goal.icon}
                          selected={form.goal === goal.id}
                          onChange={onChange}
                        />
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-semibold">
                      Experiencia
                    </legend>
                    <div className="grid grid-cols-3 gap-1.5">
                      {levels.map((level) => (
                        <Choice
                          key={level.id}
                          group="experienceLevel"
                          value={level.id}
                          label={level.title}
                          selected={form.experienceLevel === level.id}
                          onChange={onChange}
                        />
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-semibold">
                      Días por semana
                    </legend>
                    <div className="grid grid-cols-7 gap-1.5">
                      {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                        <Choice
                          key={day}
                          group="weeklyFrequency"
                          value={day}
                          label={day}
                          selected={Number(form.weeklyFrequency) === day}
                          onChange={onChange}
                        />
                      ))}
                    </div>
                  </fieldset>
                </div>
              ) : (
                <fieldset disabled={saving} className="space-y-4">
                  <ProfileField
                    name="name"
                    label="Nombre para tu perfil"
                    value={form.name}
                    error={errors.name}
                    onChange={onChange}
                    autoComplete="name"
                    placeholder="Ej. Lucía"
                    maxLength={80}
                    required
                  />
                  {showUsername && (
                    <ProfileField
                      name="username"
                      label="Nombre de usuario"
                      value={form.username}
                      error={errors.username}
                      onChange={onChange}
                      autoComplete="username"
                      autoCapitalize="none"
                      maxLength={20}
                      required
                    />
                  )}
                  <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-subtle)]">
                    <button
                      type="button"
                      aria-expanded={showOptional}
                      aria-controls="onboarding-optional-fields"
                      onClick={onToggleOptional}
                      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus-ring)]"
                    >
                      <span>
                        <span className="block text-sm font-semibold">
                          Añadir datos opcionales
                        </span>
                        <span className="block text-xs text-[color:var(--text-muted)]">
                          Peso, altura y notas
                        </span>
                      </span>
                      <ChevronDown
                        size={18}
                        className={showOptional ? "rotate-180" : ""}
                        aria-hidden="true"
                      />
                    </button>
                    <div
                      id="onboarding-optional-fields"
                      hidden={!showOptional}
                      className="border-t border-[color:var(--border)] p-3"
                    >
                      <div className="mb-3 grid grid-cols-2 gap-2">
                        <ProfileField
                          name="weight"
                          label="Peso (kg)"
                          value={form.weight}
                          error={errors.weight}
                          onChange={onChange}
                          type="number"
                          inputMode="decimal"
                          min={20}
                          max={500}
                          step={0.1}
                        />
                        <ProfileField
                          name="height"
                          label="Altura (cm)"
                          value={form.height}
                          error={errors.height}
                          onChange={onChange}
                          type="number"
                          inputMode="numeric"
                          min={80}
                          max={250}
                          step={1}
                        />
                      </div>
                      <ProfileField
                        name="healthNotes"
                        label="Notas"
                        value={form.healthNotes}
                        onChange={onChange}
                        multiline
                        rows={2}
                        maxLength={500}
                      />
                    </div>
                  </section>
                </fieldset>
              )}
            </div>
          </div>

          <footer className="shrink-0 border-t border-[color:var(--border)] bg-[color:var(--bg)] pb-[max(8px,env(safe-area-inset-bottom))] pt-2 lg:pb-4">
            <div className="mx-auto grid w-full max-w-lg gap-1.5 px-4 sm:px-6 lg:px-1">
              <Button type="submit" size="lg" value="starter" disabled={saving}>
                {start ? "Continuar" : "Ver rutina de inicio"}{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </Button>
              {!start && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={onBack}
                    disabled={saving}
                  >
                    <ArrowLeft size={16} aria-hidden="true" /> Anterior
                  </Button>
                  <Button
                    type="submit"
                    variant="outline"
                    value="home"
                    disabled={saving}
                  >
                    Ir a Inicio
                  </Button>
                </div>
              )}
            </div>
          </footer>
        </form>

        <div className="relative my-5 hidden min-h-0 overflow-hidden rounded-[26px] bg-[#242420] lg:block">
          <img
            src="/images/rirfit-auth-register.webp"
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        </div>
      </div>
      <OperationLoader
        active={saving}
        delayMs={200}
        title="Guardando tu perfil"
      />
    </div>
  );
}
