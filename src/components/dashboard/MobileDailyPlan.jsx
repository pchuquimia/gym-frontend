import { hasSavedIntakeDraft } from "../../utils/coachIntakeQuestions";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "../shared/Modal";
import { Check, ChevronRight, ArrowUpRight } from "lucide-react";
import DailyBanner from "./DailyBanner";
import WorkoutSeriesCard from "./WorkoutMuscleChart";
import { buildWorkoutWeeks } from "../../utils/workoutMuscleSeries";
import DashboardPlanTrend from "./DashboardPlanTrend";
import ProfileAvatar from "../profile/ProfileAvatar";
import AthleteNotifications from "./AthleteNotifications";
import "./starter-experience.css";
import "./daily-workspace.css";
import "./workout-highlight.css";

const WEEKDAY_LABELS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const DAILY_CARD_IMAGES = Object.freeze({
  check_in: "/images/daily-checkin-card.webp",
  completed: "/images/dashboard-workout-completed-color.jpg",
  finalAssessment: "/images/daily-final-assessment-card.webp",
  hydration: "/images/daily-hydration-card.webp",
  measurements: "/images/daily-measurements-card.webp",
  final_evaluation: "/images/daily-final-assessment-card.webp",
  photos: "/images/daily-progress-photos-card.webp",
  plan: "/images/daily-planning-card.webp",
  ready: "/images/daily-plan-ready-card.webp",
  recovery: "/images/dashboard-rest-recovery.webp",
  weight: "/images/daily-weight-card.webp",
});

const formatHeaderDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Hoy";
  const formatted = new Intl.DateTimeFormat("es-BO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const formatSubmittedAt = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return `Enviada el ${date.toLocaleDateString("es-BO", {
    day: "numeric",
    month: "short",
    timeZone: "America/La_Paz",
  })}`;
};

function WeekDay({ day }) {
  const date = new Date(`${day.key}T12:00:00`);
  const isValid = !Number.isNaN(date.getTime());
  return (
    <div
      className={`mobile-daily-plan__day ${day.isToday ? "is-today" : ""} ${day.trained ? "is-trained" : ""}`}
      aria-current={day.isToday ? "date" : undefined}
    >
      <span>{isValid ? WEEKDAY_LABELS[date.getDay()] : day.label}</span>
      <strong>{isValid ? date.getDate() : ""}</strong>
      {day.trained && <span className="sr-only">Entrenamiento registrado</span>}
      <i aria-hidden="true">{day.trained ? <Check /> : null}</i>
    </div>
  );
}

function DashboardHeader({
  date,
  profile,
  user,
  starter = false,
  adminControl,
  onOpenProfile,
  notificationUnread = 0,
  notifications,
  onReadNotifications,
  onOpenNotification,
}) {
  return (
    <header className="mobile-daily-plan__header app-page-header">
      <div>
        <span className="daily-workspace__brand" aria-hidden="true">
          RIRFIT
        </span>
        <h1 className="app-page-title">{starter ? "Mi día" : "Tu día"}</h1>
        <p>{formatHeaderDate(date)}</p>
      </div>
      <div className="mobile-daily-plan__header-actions">
        {adminControl}
        <AthleteNotifications
          notifications={notifications}
          unread={notificationUnread}
          onRead={onReadNotifications}
          onOpen={onOpenNotification}
        />
        <button
          type="button"
          onClick={onOpenProfile}
          className="mobile-daily-plan__avatar"
          aria-label="Abrir perfil"
        >
          <ProfileAvatar
            photoId={profile?.avatarPhotoId || user?.profile?.avatarPhotoId}
            avatarId={profile?.avatarId || user?.profile?.avatarId}
            gender={profile?.gender || user?.profile?.gender}
            name={profile?.name || user?.name}
            className="h-full w-full"
            fallbackClassName="bg-[#e8e1d8] text-sm font-semibold text-[#252525]"
          />
        </button>
      </div>
    </header>
  );
}

function ManagedOnboarding({
  stage,
  submittedAt,
  hasDraft,
  hasFinalReceipt,
  planning,
  onStartEvaluation,
  onOpenScheduledPlan,
}) {
  const pending = stage === "evaluation_pending";
  const scheduled = stage === "plan_scheduled";
  const awaitingFirstPlan = !pending && !scheduled && !hasFinalReceipt;
  const receiptDate = awaitingFirstPlan ? formatSubmittedAt(submittedAt) : "";
  const title = pending
    ? "Tu evaluación inicial"
    : scheduled
      ? "Tu plan está listo"
      : hasFinalReceipt && stage === "evaluation_submitted"
        ? "En espera de tu próximo plan"
        : "Tu coach está preparando tu plan";
  const description = pending
    ? hasDraft
      ? "En curso"
      : "5–7 min"
    : scheduled
      ? `${planning?.name || "Tu nueva planificación"} comenzará${planning?.startDate ? ` el ${new Date(planning.startDate).toLocaleDateString("es-BO", { day: "numeric", month: "long", timeZone: "UTC" })}` : " pronto"}.`
      : receiptDate;
  const thumbnail = pending
    ? DAILY_CARD_IMAGES.check_in
    : scheduled
      ? DAILY_CARD_IMAGES.ready
      : awaitingFirstPlan
        ? "/images/coach-dashboard.webp"
        : DAILY_CARD_IMAGES.plan;
  const canOpen = scheduled && planning?.id && onOpenScheduledPlan;
  return (
    <section aria-label={pending ? "Tu punto de partida" : "Estado de tu plan"}>
      <DailyBanner
        image={thumbnail}
        imageClass="managed-start__photo"
        title={title}
        headingId="daily-start-title"
        detail={description}
        badge={
          awaitingFirstPlan && (
            <span className="daily-banner__badge is-done">
              Evaluación enviada
            </span>
          )
        }
      >
        {pending && (
          <button
            className="daily-banner__action daily-banner__open"
            type="button"
            aria-label={
              hasDraft ? "Continuar evaluación" : "Comenzar evaluación"
            }
            onClick={onStartEvaluation}
          >
            {hasDraft ? "Continuar" : "Comenzar"}
          </button>
        )}
        {canOpen && (
          <button
            className="daily-banner__action daily-banner__open"
            type="button"
            aria-label="Ver planificación"
            onClick={() => onOpenScheduledPlan(planning.id)}
          >
            Ver plan
          </button>
        )}
      </DailyBanner>
    </section>
  );
}

function CoachConversation({ coach, onOpen }) {
  return (
    <DailyBanner
      image={
        coach?.name ? (
          <span aria-hidden="true" className="daily-banner__coach">
            <ProfileAvatar
              avatarId={coach.profile?.avatarId}
              photoId={coach.profile?.avatarPhotoId}
              gender={coach.profile?.gender}
              name={coach.name}
              className="h-full w-full"
            />
          </span>
        ) : (
          "/images/coach-athlete-plan-cover.jpg"
        )
      }
      title="Mensaje a tu coach"
      detail={coach?.name}
      action="Escribir"
      onClick={onOpen}
    />
  );
}

function WorkoutMission({ task, onOpen, readOnly }) {
  if (!task) return null;
  const actionLabel =
    task.actionLabel ||
    (task.completed ? "Ver resumen" : "Comenzar entrenamiento");
  const isRest = task.type === "rest";
  const isCompleted = task.type === "completed" || (task.completed && !isRest);
  const label = isRest
    ? "Recuperación"
    : isCompleted
      ? "Completado"
      : task.type === "active"
        ? "En curso"
        : "Tu entrenamiento";
  const image = isRest
    ? DAILY_CARD_IMAGES.recovery
    : isCompleted
      ? DAILY_CARD_IMAGES.completed
      : task.image || "/images/workout-hero-model.webp";

  return (
    <WorkoutHighlight
      title={task.title}
      subtitle={
        task.type === "empty" ||
        isRest ||
        task.subtitle === "Entrenamiento completado"
          ? null
          : task.subtitle
      }
      action={actionLabel}
      onOpen={onOpen}
      disabled={readOnly}
      label={label !== task.title && !isRest ? label : null}
      state={isRest ? "is-rest" : isCompleted ? "is-complete" : "is-compact"}
      image={image}
    />
  );
}

function WorkoutHighlight({
  title,
  subtitle,
  label,
  image,
  state,
  action,
  accessibleName,
  onOpen,
  disabled,
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onOpen}
      className={`daily-workout ${state}`}
      aria-label={accessibleName || action}
    >
      <span className="daily-workout__copy">
        {label && (
          <span className="daily-workout__state">
            {state === "is-complete" && (
              <Check size={13} strokeWidth={3} aria-hidden="true" />
            )}
            {label}
          </span>
        )}
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
        <span className="daily-workout__action">{action}</span>
      </span>
      <span className="daily-workout__photo">
        <img src={image} alt="" decoding="async" fetchPriority="high" />
      </span>
    </button>
  );
}

const TRACKING_ACTIONS = {
  weight: { create: "Registrar peso", saved: "Editar peso" },
  photos: { create: "Subir fotos", saved: "Ver fotos" },
  measurements: { create: "Registrar medidas", saved: "Editar medidas" },
  check_in: { create: "Responder check-in", saved: "Ver mis respuestas" },
  final_evaluation: {
    create: "Responder evaluación",
    saved: "Ver mis respuestas",
  },
};

const trackingState = (task) => {
  if (task.completed) return "completed";
  if (task.dueToday === false) return "scheduled";
  return task.required || task.personal ? "pending" : "optional";
};

const trackingStateLabels = {
  completed: "Completado",
  scheduled: "Programado",
  pending: "Pendiente",
  optional: "Opcional",
};

function PendingRecords({ tasks, label, onOpen, readOnly }) {
  const [open, setOpen] = useState(false);
  const opener = useRef(null);
  return createPortal(
    <>
      <div className="daily-tracking-reminder" role="status">
        <button
          type="button"
          ref={opener}
          className="daily-reminder"
          aria-haspopup="dialog"
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <span className="daily-reminder__stack" aria-hidden="true">
            {tasks.slice(0, 3).map((task) => (
              <img
                key={task.id || task.type}
                src={DAILY_CARD_IMAGES[task.type] || DAILY_CARD_IMAGES.check_in}
                alt=""
              />
            ))}
          </span>
          <span className="daily-reminder__copy">
            <strong>{label}</strong>
            <small>{tasks.map((task) => task.title).join(" · ")}</small>
          </span>
          <span className="daily-reminder__arrow">
            <ArrowUpRight size={19} aria-hidden="true" />
          </span>
        </button>
      </div>
      {open && (
        <Modal
          title="Pendientes de hoy"
          returnFocus={() => opener.current}
          dialogClassName="daily-pending-sheet"
          overlayClassName="daily-pending-overlay"
          mobilePage
          size="small"
          onClose={() => setOpen(false)}
        >
          <div className="daily-tasks__cards">
            {tasks.map((task) => (
              <TrackingRegistration
                key={task.id || task.type}
                task={task}
                readOnly={readOnly}
                onOpen={() => {
                  setOpen(false);
                  onOpen(task);
                }}
              />
            ))}
          </div>
        </Modal>
      )}
    </>,
    document.body,
  );
}

function TrackingRegistration({ task, onOpen, readOnly }) {
  const image = DAILY_CARD_IMAGES[task.type] || DAILY_CARD_IMAGES.measurements;
  const state = trackingState(task);
  const stateLabel = trackingStateLabels[state];
  const action =
    TRACKING_ACTIONS[task.type]?.[task.completed ? "saved" : "create"] ||
    "Abrir formulario";
  const accessibleLabel = `${stateLabel}: ${task.title}${task.subtitle ? `: ${task.subtitle}` : ""}. ${action}`;
  const cta = task.completed
    ? task.type === "weight" || task.type === "measurements"
      ? "Editar"
      : "Ver"
    : { photos: "Subir", check_in: "Responder", final_evaluation: "Responder" }[
        task.type
      ] || "Registrar";
  return (
    <DailyBanner
      onClick={onOpen}
      disabled={readOnly}
      className={`daily-tracking-row is-${state}`}
      label={accessibleLabel}
      title={task.title}
      image={image}
      action={cta}
      badge={task.completed && <CompletionBadge />}
      detail={
        task.completed
          ? task.type === "final_evaluation"
            ? "Enviada a tu coach"
            : task.subtitle
          : state === "optional"
            ? "Opcional"
            : undefined
      }
    />
  );
}

function CompletionBadge() {
  return (
    <span
      className="daily-banner__badge is-done"
      role="img"
      aria-label="Completado"
    >
      <Check
        className="daily-tracking-row__check"
        size={12}
        strokeWidth={2.5}
        aria-hidden="true"
      />
      Completado
    </span>
  );
}

function ActivePlanContext({ plan, onOpen, summary, chart }) {
  if (!plan) return null;
  return (
    <section
      className="daily-plan-overview"
      aria-labelledby="daily-plan-overview-title"
    >
      <div className="daily-workspace__section-heading">
        <h2 id="daily-plan-overview-title">Tu planificación</h2>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Ver progreso de ${plan.name}`}
        >
          Ver plan <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <div className="daily-plan-overview__summary">
        <div>
          <h3>{plan.name}</h3>
          <p>
            Semana {plan.currentWeek} de {plan.durationWeeks}
          </p>
        </div>
        {summary?.change !== null && summary?.change !== undefined && (
          <div
            className={`daily-plan-overview__change${summary.changeValue < 0 ? " is-negative" : summary.changeValue > 0 ? " is-positive" : ""}`}
          >
            <strong>{summary.change}</strong>
            <span>desde el inicio</span>
          </div>
        )}
      </div>
      {chart}
    </section>
  );
}

function StarterRow({
  title,
  subtitle,
  image,
  onOpen,
  disabled,
  status,
  label,
  action,
}) {
  return (
    <li>
      <DailyBanner
        title={title}
        action={action}
        image={image}
        label={label || [title, subtitle].filter(Boolean).join(" · ")}
        detail={status === "completed" ? subtitle : undefined}
        onClick={onOpen}
        disabled={disabled}
        badge={status === "completed" && <CompletionBadge />}
      />
    </li>
  );
}

function DailyTrackingRows({ tasks, onOpenTracking, readOnly }) {
  return tasks.map((task) => {
    const status = trackingState(task);
    return (
      <StarterRow
        key={task.id || task.type}
        title={task.title}
        subtitle={
          task.completed
            ? task.subtitle || "Completado"
            : TRACKING_ACTIONS[task.type]?.create
        }
        image={DAILY_CARD_IMAGES[task.type] || DAILY_CARD_IMAGES.measurements}
        status={status}
        action={task.completed ? "Ver" : "Registrar"}
        label={`${trackingStateLabels[status]}: ${task.title}${task.subtitle ? `, ${task.subtitle}` : ""}`}
        onOpen={() => onOpenTracking(task)}
        disabled={readOnly}
      />
    );
  });
}

const SERIES_PREVIEW = [25, 62, 38, 75, 49, 85, 56, 70];

function PreviewChart({ title, message, detail, trend = false }) {
  return (
    <div className="daily-chart-preview">
      {title && <h2>{title}</h2>}
      <div className="daily-chart-preview__plot">
        <div className="daily-chart-preview__grid" aria-hidden="true">
          {trend ? (
            <svg
              viewBox="0 0 300 100"
              preserveAspectRatio="none"
              className="daily-chart-preview__line"
            >
              <path
                d="M0 81 L45 64 L93 72 L143 40 L192 49 L243 24 L300 11 V100 H0 Z"
                fill="currentColor"
                opacity=".22"
              />
              <path
                d="M0 81 L45 64 L93 72 L143 40 L192 49 L243 24 L300 11"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
              />
            </svg>
          ) : (
            SERIES_PREVIEW.map((height, index) => (
              <span
                key={index}
                style={{ height: `${height}%` }}
                data-stacked="true"
              />
            ))
          )}
        </div>
        <div className="daily-chart-preview__veil">
          <p>
            {message}
            <small>{detail}</small>
          </p>
        </div>
      </div>
    </div>
  );
}

function StarterExperience({
  nutritionContent,
  stage,
  readOnly,
  tasks,
  onOpenTracking,
  onTryStarterRoutine,
  onCreateRoutine,
  onStartWorkout,
  onOpenLibrary,
}) {
  const hasRoutine = stage === "ready_to_train";
  return (
    <section
      className="starter-day"
      aria-label="Entrenamiento y registros de hoy"
    >
      <ul className="starter-day__items">
        <li>
          <WorkoutHighlight
            title="Tu primer entrenamiento"
            action={
              hasRoutine ? "Elegir entrenamiento" : "Ver rutinas sugeridas"
            }
            accessibleName={
              hasRoutine
                ? "Tu primer entrenamiento · Elegir entrenamiento"
                : "Tu primer entrenamiento · Ver rutinas sugeridas"
            }
            image={
              hasRoutine
                ? "/images/routine-upper.webp"
                : "/images/workout-hero-model.webp"
            }
            state="is-first"
            onOpen={hasRoutine ? onStartWorkout : onTryStarterRoutine}
            disabled={readOnly}
          />
        </li>
        {nutritionContent && <li>{nutritionContent}</li>}
        <DailyTrackingRows
          tasks={tasks}
          onOpenTracking={onOpenTracking}
          readOnly={readOnly}
        />
      </ul>
      <ul className="starter-day__links" aria-label="Opciones de entrenamiento">
        <StarterRow
          title="Crear mi rutina"
          action="Crear"
          image={DAILY_CARD_IMAGES.plan}
          onOpen={onCreateRoutine}
          disabled={readOnly}
        />
        <StarterRow
          title="Explorar ejercicios"
          action="Explorar"
          image="/images/routine-pull.webp"
          onOpen={onOpenLibrary}
          disabled={readOnly}
        />
      </ul>
    </section>
  );
}

export default function MobileDailyPlan({
  date,
  profile,
  user,
  adminControl = null,
  weekDays = [],
  starterStage = null,
  journeyStage = null,
  planningContext = null,
  coach = null,
  activePlanContext = null,
  planTrend = null,
  workoutTask,
  trackingMissions = [],
  workoutSeries = [],
  readOnly = false,
  onOpenProfile,
  onStartEvaluation,
  onOpenCoachMessages,
  onOpenScheduledPlan,
  onOpenPlan,
  onTryStarterRoutine,
  onCreateRoutine,
  onOpenLibrary,
  onOpenWorkout,
  onOpenWeighIn,
  onOpenTrackingMission,
  onOpenMuscleDetails,
  notifications = [],
  notificationUnread = 0,
  onReadNotifications,
  onOpenNotification,
  nutritionContent = null,
}) {
  const isManagedAthlete = Boolean(
    journeyStage || (user?.role === "Cliente" && user?.assignedTrainerId),
  );
  const assignedTracking = isManagedAthlete
    ? trackingMissions
    : trackingMissions.filter((task) => task.required || task.personal);
  const pendingTasks = assignedTracking.filter(
    (task) => trackingState(task) === "pending",
  );
  const dailyTracking = assignedTracking.filter((task) =>
    ["completed", "optional"].includes(trackingState(task)),
  );
  const hasFinalReceipt = dailyTracking.some(
    (task) => task.type === "final_evaluation" && task.completed,
  );
  const pendingTrackingCount = pendingTasks.length;
  const pendingTrackingLabel =
    pendingTrackingCount === 1
      ? "1 registro pendiente hoy"
      : `${pendingTrackingCount} registros pendientes hoy`;
  const completedTracking = dailyTracking.filter(
    (task) => trackingState(task) === "completed",
  ).length;
  const isDailyWorkspace =
    !starterStage && (!journeyStage || journeyStage === "plan_assigned");

  const workoutCompleted = workoutTask?.type === "completed";
  const seriesRecordedDays = workoutCompleted
    ? buildWorkoutWeeks(workoutSeries, date)
        .flat()
        .filter((day) => day.completedSets > 0).length
    : 0;
  const openTracking = (task) => {
    if (task.type === "weight") {
      onOpenWeighIn?.();
      return;
    }
    if (task.type === "final_evaluation")
      onOpenTrackingMission?.(task.type, task);
    else onOpenTrackingMission?.(task.type);
  };

  const trackingSection = dailyTracking.length > 0 && (
    <section
      className="daily-tasks"
      aria-labelledby="mobile-daily-plan-tracking-title"
    >
      <header className="daily-tasks__heading">
        <h2
          id="mobile-daily-plan-tracking-title"
          className="daily-tasks__title"
        >
          Bienestar y progreso
        </h2>
        {isManagedAthlete && (
          <span
            role="status"
            aria-label="Estado de los registros asignados"
            className="daily-tasks__summary"
          >
            {completedTracking === 1
              ? "1 registro guardado hoy"
              : `${completedTracking} registros guardados hoy`}
          </span>
        )}
      </header>
      {workoutCompleted ? (
        <ul className="starter-day starter-day--tracking">
          <DailyTrackingRows
            tasks={dailyTracking}
            onOpenTracking={openTracking}
            readOnly={readOnly}
          />
        </ul>
      ) : (
        <div className="daily-tasks__cards">
          {dailyTracking.map((task) => (
            <TrackingRegistration
              key={task.id || task.type}
              task={task}
              onOpen={() => openTracking(task)}
              readOnly={readOnly}
            />
          ))}
        </div>
      )}
    </section>
  );

  return (
    <section
      className={`mobile-daily-plan daily-workspace ${pendingTrackingCount ? "has-pending-records" : ""} ${starterStage ? "daily-workspace--starter" : ""} ${journeyStage && journeyStage !== "plan_assigned" ? "daily-workspace--managed-start" : ""} ${journeyStage === "plan_assigned" && nutritionContent ? "daily-workspace--managed-meals" : ""}`}
      aria-label="Tu plan del día"
    >
      <DashboardHeader
        date={date}
        profile={profile}
        user={user}
        starter={Boolean(starterStage)}
        adminControl={adminControl}
        onOpenProfile={onOpenProfile}
        notificationUnread={notificationUnread}
        notifications={notifications}
        onReadNotifications={onReadNotifications}
        onOpenNotification={onOpenNotification}
      />
      {(isDailyWorkspace || starterStage) && weekDays.length ? (
        <div className="mobile-daily-plan__week" aria-label="Actividad semanal">
          {weekDays.map((day) => (
            <WeekDay key={day.key} day={day} />
          ))}
        </div>
      ) : null}

      {pendingTrackingCount > 0 && (
        <PendingRecords
          tasks={pendingTasks}
          label={pendingTrackingLabel}
          onOpen={openTracking}
          readOnly={readOnly}
        />
      )}

      {starterStage ? (
        <StarterExperience
          nutritionContent={nutritionContent}
          stage={starterStage}
          readOnly={readOnly}
          tasks={dailyTracking}
          onOpenTracking={openTracking}
          onTryStarterRoutine={onTryStarterRoutine}
          onCreateRoutine={onCreateRoutine}
          onStartWorkout={onOpenWorkout}
          onOpenLibrary={onOpenLibrary}
        />
      ) : journeyStage && journeyStage !== "plan_assigned" ? (
        <div
          className={`managed-dashboard ${nutritionContent ? "has-meals" : ""}`}
        >
          <div className="managed-dashboard__main">
            <ManagedOnboarding
              stage={journeyStage}
              submittedAt={user?.coachIntake?.submittedAt}
              hasDraft={
                journeyStage === "evaluation_pending" &&
                hasSavedIntakeDraft(user)
              }
              hasFinalReceipt={hasFinalReceipt}
              planning={planningContext}
              onStartEvaluation={onStartEvaluation}
              onOpenScheduledPlan={onOpenScheduledPlan}
            />
            {journeyStage !== "evaluation_pending" &&
              !readOnly &&
              onOpenCoachMessages && (
                <CoachConversation coach={coach} onOpen={onOpenCoachMessages} />
              )}
            {hasFinalReceipt && trackingSection}
          </div>
          {nutritionContent}
        </div>
      ) : (
        <div className="daily-workspace__content">
          <div className="daily-workspace__today">
            <WorkoutMission
              task={workoutTask}
              onOpen={onOpenWorkout}
              readOnly={readOnly}
            />
            {nutritionContent}
            {workoutCompleted && trackingSection}
          </div>
          <div className="daily-workspace__insights">
            {workoutCompleted && seriesRecordedDays < 2 ? (
              <PreviewChart
                title="Series por entrenamiento"
                message="Aquí verás tus series por músculo"
                detail={
                  seriesRecordedDays === 1
                    ? "Completa series en un día más para ver la gráfica."
                    : "Completa series en dos días distintos para ver la gráfica."
                }
              />
            ) : (
              <WorkoutSeriesCard
                rows={workoutSeries}
                date={date}
                onOpenDetails={onOpenMuscleDetails}
              />
            )}
            {activePlanContext && (
              <DashboardPlanTrend
                ownerId={planTrend?.ownerId || ""}
                plan={planTrend?.plan || null}
                recentTrainings={planTrend?.trainings || []}
                variant="sparkline"
                renderEmptyTrend={(detail) => (
                  <PreviewChart
                    message="Aquí verás cómo cambian tus marcas"
                    detail={detail}
                    trend
                  />
                )}
                renderPlanCard={(summary, chart) => (
                  <ActivePlanContext
                    plan={activePlanContext}
                    onOpen={onOpenPlan}
                    summary={summary}
                    chart={chart}
                  />
                )}
              />
            )}
            {!workoutCompleted && trackingSection}
          </div>
        </div>
      )}
    </section>
  );
}
