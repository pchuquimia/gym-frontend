import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import ThemeToggle from "../ThemeToggle";
import Button from "../ui/button";
import ModalSurface from "../shared/ModalSurface";
import RestTimingControl from "./RestTimingControl";
import "./training-session-options.css";

export default function TrainingSessionOptions({
  presentation = "popover",
  routineName,
  enabled,
  durationSeconds,
  onToggle,
  onDurationChange,
  onClose,
  onEditRoutine,
  onCancel,
  isEditing = false,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const isSheet = presentation === "sheet";
  useLayoutEffect(() => {
    if (isSheet) return;
    const resize = () => {
      const panel = panelRef.current;
      if (panel)
        panel.style.maxHeight = `${Math.max(0, window.innerHeight - panel.getBoundingClientRect().top - 16)}px`;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [isSheet]);
  const panel = (
    <section
      ref={panelRef}
      className={`training-options training-options--${presentation}`}
      aria-labelledby={titleId}
      tabIndex={-1}
      {...(!isSheet ? { role: "dialog", "aria-modal": false } : {})}
    >
      <header className="training-options__header">
        <div>
          <p className="training-options__eyebrow">
            {routineName || "Entrenamiento"}
          </p>
          <h2 id={titleId}>
            Opciones<span className="sr-only"> del entrenamiento</span>
          </h2>
        </div>
        <div className="training-options__header-actions">
          <ThemeToggle />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            aria-label="Listo, cerrar opciones"
            data-dialog-autofocus
            data-session-options-close
          >
            Listo
          </Button>
        </div>
      </header>

      <div className="training-options__settings">
        <RestTimingControl
          variant="options"
          enabled={enabled}
          durationSeconds={durationSeconds}
          onToggle={onToggle}
          onDurationChange={onDurationChange}
        />
      </div>

      {(onEditRoutine || onCancel) && (
        <footer className="training-options__actions">
          {onEditRoutine && (
            <Button type="button" variant="outline" onClick={onEditRoutine}>
              Editar rutina
            </Button>
          )}
          {onCancel && (
            <Button
              type="button"
              variant="destructive"
              className="dark:text-[#171717]"
              onClick={onCancel}
            >
              {isEditing ? "Descartar cambios" : "Descartar entrenamiento"}
            </Button>
          )}
        </footer>
      )}
    </section>
  );

  return isSheet
    ? createPortal(
        <ModalSurface
          title="Opciones del entrenamiento"
          onClose={onClose}
          overlayClassName="training-options-backdrop"
          dismissOnOutside
        >
          {panel}
        </ModalSurface>,
        document.body,
      )
    : panel;
}
