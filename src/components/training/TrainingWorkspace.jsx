import { useId } from "react";
import {
  ArrowRight,
  ChevronRight,
  Copy,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import RoutineThumbnail from "./RoutineThumbnail";
import MobilePageHeader from "../layout/MobilePageHeader";
import Badge from "../ui/badge";
import Button from "../ui/button";
import planningOverviewImage from "../../assets/planning-overview.webp";
import "./training-workspace.css";

const planningImage = "/images/dashboard-workout-completed-color.jpg";

const DAYS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const INITIALS = ["L", "M", "X", "J", "V", "S", "D"];

export function TrainingWorkspaceHeader({ onReturn }) {
  return (
    <MobilePageHeader
      title="Tu entrenamiento"
      mobileOnly={false}
      className="training-workspace__header"
      actions={onReturn && (
        <button
          type="button"
          onClick={onReturn}
          className="grid size-11 place-items-center rounded-full bg-[color:var(--surface-subtle)]"
          aria-label="Volver al entrenamiento"
        >
          <RotateCcw size={20} />
        </button>
      )}
    />
  );
}

export function TrainingWorkspaceCreateButton({ view, onClick }) {
  return (
    <Button type="button" className="training-workspace__create" onClick={onClick}>
      <Plus size={18} aria-hidden="true" />
      {view === "plans" ? "Nuevo plan" : "Nueva rutina"}
    </Button>
  );
}

export function TrainingDraftCard({ title, description, onContinue, onDiscard }) {
  return (
    <aside className="grid min-w-0 grid-cols-[0.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-xl bg-[color:var(--surface-subtle)] px-3 py-2.5 min-[420px]:grid-cols-[0.5rem_minmax(0,1fr)_auto]">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--text)]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[color:var(--text)]">{title}</p>
        <p className="mt-0.5 truncate text-xs text-[color:var(--text-muted)]">{description}</p>
      </div>
      <div className="col-start-2 flex items-center justify-self-end gap-1 min-[420px]:col-start-3">
        {onDiscard && (
          <button
            type="button"
            onClick={onDiscard}
            className="h-9 rounded-full px-2 text-[11px] font-medium text-[color:var(--text-muted)] transition hover:text-[color:var(--text)] sm:px-3 sm:text-xs"
          >
            Descartar
          </button>
        )}
        <button
          type="button"
          onClick={onContinue}
          className="h-9 rounded-full bg-[#181918] px-3 text-[11px] font-semibold text-white dark:bg-[#e2ff00] dark:text-[#111211] sm:px-4 sm:text-xs"
        >
          Continuar
        </button>
      </div>
    </aside>
  );
}

export function TrainingWorkspaceSection({
  view,
  hasActivePlan,
  canCreate,
  onCreate,
}) {
  const plans = view === "plans";
  return (
    <div className="training-workspace__section-heading">
      <h2>
        {plans
          ? hasActivePlan
            ? "Plan actual"
            : "Tus planificaciones"
          : "Tus rutinas"}
      </h2>
      {canCreate && (
        <TrainingWorkspaceCreateButton view={view} onClick={onCreate} />
      )}
    </div>
  );
}

export function PlanDetailHero({ goal, durationWeeks, status, statusLabel }) {
  const duration = Number(durationWeeks);
  return (
    <div className="plan-detail-hero relative h-44 overflow-hidden rounded-2xl bg-[#17130f] text-white sm:h-56">
      <img
        src={planningOverviewImage}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35" />
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 px-4 pb-5 pt-8 sm:px-6">
        <p className="min-w-0 break-words text-sm text-white/90">
          {goal || "Objetivo general"}
          {duration > 0 && ` · ${duration} ${duration === 1 ? "semana" : "semanas"}`}
        </p>
        <Badge
          variant={status}
          className="!min-h-8 !rounded-full !border-white/20 !bg-white/90 !px-3 !text-[#171817]"
        >
          {statusLabel}
        </Badge>
      </div>
    </div>
  );
}

export function PlanDetailDayLabel({ label, date, current = false }) {
  return (
    <span className="w-12 shrink-0 border-r border-[color:var(--border)] pr-3 text-center sm:w-16">
      <span className={`block text-xs font-medium uppercase ${current ? "text-[color:var(--accent-strong)]" : ""}`}>
        {label}
      </span>
      {date && (
        <span className="mt-1 block text-[10px] font-bold text-[color:var(--text-muted)]">
          {date}
        </span>
      )}
    </span>
  );
}

export function TrainingPlanOverview({ plan, currentWeek, onOpen }) {
  const schedule = plan.weeklySchedule || [];
  const fixed = plan.scheduleMode === "fixed";
  const weeks = Math.max(1, Number(plan.durationWeeks) || 1);
  const week = Math.min(weeks, Math.max(1, Number(currentWeek) || 1));
  const progress = Math.round((week / weeks) * 100);
  const count = schedule.filter((day) => day.type === "training").length;
  return (
    <section className="training-plan-overview" aria-label="Plan actual">
      <div className="training-plan-overview__summary">
        <img src={planningImage} width="80" height="80" alt="" />
        <div>
          <span className="training-plan-overview__status">Activo</span>
          <h3>{plan.name}</h3>
          <p>
            {[
              plan.goal,
              `${count} ${count === 1 ? "día" : "días"} ${fixed ? "por semana" : "por ciclo"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      {plan.startDate && (
        <div className="training-plan-overview__progress">
          <div>
            <span>
              Semana {week} de {weeks}
            </span>
            <span aria-hidden="true">{progress} %</span>
          </div>
          <div
            role="progressbar"
            aria-label="Avance de las semanas del plan"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`Semana ${week} de ${weeks}`}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}
      {!plan.startDate && (
        <p className="training-plan-overview__notice">
          Fecha de inicio pendiente
        </p>
      )}
      <ul
        className={`training-plan-overview__schedule ${fixed ? "" : "is-cycle"}`}
        aria-label={fixed ? "Días programados de la semana" : "Orden del ciclo"}
      >
        {(fixed
          ? Array.from({ length: 7 }, (_, index) => schedule[index])
          : schedule
        ).map((day, index) => (
          <li
            key={day?.slotId || index}
            className={day?.type === "training" ? "is-training" : ""}
            aria-label={`${fixed ? DAYS[index] : `Día ${index + 1}`}: ${!day ? "Sin configurar" : day.type === "training" ? day.focus || "Entrenamiento" : day.type === "recovery" ? "Recuperación activa" : "Descanso"}`}
          >
            <span aria-hidden="true">
              {fixed ? INITIALS[index] : index + 1}
            </span>
            <i aria-hidden="true" />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="training-plan-overview__open"
        onClick={onOpen}
      >
        Ver planificación
        <ArrowRight size={19} aria-hidden="true" />
      </button>
    </section>
  );
}

export function RoutineListRow({
  routine,
  image,
  exerciseCount,
  estimatedMinutes,
  focus,
  usage,
  label,
  onSelect,
  disabled,
  pressed,
  action,
  children,
}) {
  const detailsId = useId();
  return (
    <article className="training-routine-row">
      <button
        type="button"
        className="training-routine-row__open"
        aria-label={label}
        aria-describedby={detailsId}
        aria-pressed={pressed}
        onClick={onSelect}
        disabled={disabled}
      >
        <RoutineThumbnail routine={routine} image={image} />
        <span className="training-routine-row__copy">
          <strong>{pressed === undefined ? routine.name : routine.name?.replaceAll(" · ", "\u00a0· ")}</strong>
          <small id={detailsId}>
            {focus && <span className="training-routine-row__focus">{focus}</span>}
            {exerciseCount} {exerciseCount === 1 ? "ejercicio" : "ejercicios"}
            {estimatedMinutes > 0 ? ` · ${estimatedMinutes} min aprox.` : ""}
            {usage && <span className="training-routine-row__usage">{usage}</span>}
          </small>
        </span>
        {action}
      </button>
      {children}
    </article>
  );
}

export function RoutineLibraryGroups({
  groups,
  canEdit,
  onOpen,
  onEdit,
  onDuplicate,
  onDelete,
  onOptionsToggle,
  duplicatingRoutineId,
}) {
  const menuAction = (event, action, routine) => {
    event.currentTarget.closest("details")?.removeAttribute("open");
    action(routine);
  };
  return (
    <div className="training-routine-groups">
      {groups.map((group) => (
        <section key={group.id} className="training-routine-group">
          <header>
            <div>
              <h3>
                {group.id === "available"
                  ? "Sin planificación"
                  : group.status === "active"
                    ? "En tu plan"
                    : group.eyebrow}
              </h3>
              {group.id !== "available" && <p>{group.title}</p>}
            </div>
            <span>{group.routines.length}</span>
          </header>
          <div className="training-routine-list">
            {group.routines.map((routine) => {
              const id = routine.id || routine._id;
              const exerciseCount =
                routine.totalExerciseCount ?? routine.exercises?.length ?? 0;
              return (
                <RoutineListRow
                  key={id}
                  routine={routine}
                  image={routine.preview?.[0]?.url}
                  exerciseCount={exerciseCount}
                  estimatedMinutes={routine.estimatedMinutes}
                  label={`Ver ejercicios de ${routine.name}`}
                  onSelect={() => onOpen(routine)}
                  action={!canEdit && <ChevronRight size={18} aria-hidden="true" />}
                >
                  {canEdit && (
                    <details
                      name="routine-options"
                      data-routine-options
                      onToggle={onOptionsToggle}
                      className="overflow-menu training-routine-row__menu"
                    >
                      <summary
                        aria-label={`Opciones de ${routine.name}`}
                        className="overflow-menu-trigger"
                      >
                        <MoreVertical size={19} />
                      </summary>
                      <div className="overflow-menu-panel">
                        <button
                          type="button"
                          onClick={(event) =>
                            menuAction(event, onEdit, routine)
                          }
                        >
                          <Pencil size={16} />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(duplicatingRoutineId)}
                          onClick={(event) =>
                            menuAction(event, onDuplicate, routine)
                          }
                        >
                          <Copy size={16} />
                          {duplicatingRoutineId === id
                            ? "Duplicando..."
                            : "Duplicar"}
                        </button>
                        <button
                          type="button"
                          className="training-routine-row__delete"
                          onClick={(event) =>
                            menuAction(event, onDelete, routine)
                          }
                        >
                          <Trash2 size={16} />
                          Eliminar
                        </button>
                      </div>
                    </details>
                  )}
                </RoutineListRow>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
