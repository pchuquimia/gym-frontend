import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useThemeMode } from "../../hooks/useThemeMode";
import Button from "../ui/button";
import ModalSurface from "../shared/ModalSurface";
import ExerciseOptionSwitch from "./ExerciseOptionSwitch";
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
  const { theme, setTheme } = useThemeMode();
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
      </header>

      <div className="training-options__settings">
        <div className="training-options__field">
          <p className="training-options__label">Apariencia</p>
          <ExerciseOptionSwitch
            label="Apariencia del entrenamiento"
            value={theme}
            options={[
              ["light", "Claro"],
              ["dark", "Oscuro"],
            ]}
            onChange={setTheme}
          />
        </div>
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
