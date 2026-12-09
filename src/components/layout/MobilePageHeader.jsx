import { ArrowLeft } from "lucide-react";

export default function MobilePageHeader({
  title,
  variant = "main",
  onBack,
  backLabel = "Volver",
  actions = null,
  mobileOnly = true,
  className = "",
}) {
  const visibilityClass = mobileOnly ? "md:hidden" : "";

  if (variant === "detail") {
    return (
      <header
        className={`mobile-page-header mobile-page-header--detail app-detail-header grid ${visibilityClass} ${className}`}
      >
        <button
          type="button"
          onClick={() => onBack?.()}
          aria-label={backLabel}
          className="mobile-page-header__back grid h-11 w-11 place-items-center rounded-full text-[color:var(--text)] transition-colors hover:bg-[color:var(--surface-subtle)]"
        >
          <ArrowLeft className="h-6 w-6" strokeWidth={2.1} />
        </button>
        <h1 className="app-detail-title text-[color:var(--text)]">
          {title}
        </h1>
        {actions ? (
          <div className="mobile-page-header__actions flex shrink-0 items-center justify-end">
            {actions}
          </div>
        ) : null}
      </header>
    );
  }

  return (
    <header
      className={`mobile-page-header mobile-page-header--main app-page-header flex items-center justify-between ${visibilityClass} ${className}`}
    >
      <h1 className="app-page-title text-[color:var(--text)]">
        {title}
      </h1>
      {actions ? (
        <div className="mobile-page-header__actions flex shrink-0 items-center">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
