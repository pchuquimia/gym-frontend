import { ArrowLeft } from "lucide-react";

export function QuestionnaireHeader({ title, current, total, progressLabel, progressText, onBack, backLabel, action, disabled, segmented, segmentCount = total }) {
  const segmentProgress = ((current - 2 / 3) / total) * segmentCount;
  return (
    <header className="questionnaire-header">
      <div className="mx-auto max-w-[34rem] px-5 pb-3 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-8">
        <div className="grid min-h-12 grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)_minmax(0,1fr)] items-center gap-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={disabled}
              className="col-start-1 row-start-1 -ml-2 grid size-11 place-items-center rounded-xl hover:bg-[color:var(--question-icon)] disabled:opacity-50"
              aria-label={backLabel}
            >
              <ArrowLeft size={22} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          <h1 className="col-start-2 row-start-1 text-center text-sm font-medium leading-tight">{title}</h1>
          <div className="col-start-3 row-start-1 justify-self-end leading-tight">{action}</div>
        </div>
        {segmented ? (
          <div className="mx-auto mb-1 flex w-[min(40%,9rem)] gap-1.5" role="progressbar" aria-label={progressLabel}
            aria-valuemin={0} aria-valuemax={total} aria-valuenow={current}>
            {Array.from({ length: segmentCount }, (_, index) => (
              <span key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-[color:var(--question-line)]" aria-hidden="true">
                <span className="block h-full rounded-full bg-[color:var(--question-accent)]"
                  style={{ width: `${Math.max(0, Math.min(1, segmentProgress - index)) * 100}%` }} />
              </span>
            ))}
          </div>
        ) : <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--question-line)]"
            role="progressbar" aria-label={progressLabel} aria-valuemin={0} aria-valuemax={total} aria-valuenow={current}>
            <div className="h-full rounded-full bg-[color:var(--question-accent)] motion-safe:transition-[width]" style={{ width: `${current / total * 100}%` }} />
          </div>
          <span className="text-xs font-medium tabular-nums text-[color:var(--question-muted)]">{progressText || `${current} / ${total}`}</span>
        </div>}
      </div>
    </header>
  );
}

export function QuestionnaireNextButton({ children, disabled, busy, value }) {
  return (
    <button type="submit" value={value} disabled={disabled || busy} className="questionnaire-action grid w-full place-items-center px-4 text-base">
      {children}
    </button>
  );
}
