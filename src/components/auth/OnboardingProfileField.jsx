export default function OnboardingProfileField({
  name,
  label,
  value,
  error,
  onChange,
  minimal,
  ...props
}) {
  const fieldId = `onboarding-${name}`;
  const errorId = `onboarding-${name}-error`;
  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className={minimal ? "sr-only" : "mb-1.5 block text-sm font-semibold"}>
        {label}
      </label>
      <input
        {...props}
        id={fieldId}
        name={name}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={minimal ? "min-h-14 w-full border-b border-[color:var(--question-line)] bg-transparent px-3 text-center text-2xl font-medium focus-visible:!outline-none focus-visible:border-[color:var(--question-accent)] focus-visible:shadow-[0_1px_0_var(--question-accent)]" : `min-h-12 w-full rounded-xl border bg-[color:var(--question-card)] px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--question-accent)] ${error ? "border-[color:var(--danger)]" : "border-[color:var(--question-line)]"}`}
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
