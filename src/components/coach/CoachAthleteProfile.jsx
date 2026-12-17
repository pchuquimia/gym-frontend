import { getLocalPlanDate } from "../../utils/quickPlan";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  MessageCircle,
  MoreHorizontal,
  UserMinus,
} from "lucide-react";
import ProfileAvatar from "../profile/ProfileAvatar";
import CoachFollowUpDetail from "./CoachFollowUpDetail";
import {
  followUpAssessmentPlan,
  followUpCountLabel,
  followUpMeasurementHighlight,
  followUpPhotoView,
  followUpReadinessLabel,
} from "./followUpPresentation";
import "./coachAthleteProfile.css";

const dateKey = (value = new Date()) => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const formatDate = (value) => {
  if (!value) return "Sin registro";
  const date =
    value instanceof Date
      ? value
      : new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? "Sin registro"
    : date.toLocaleDateString("es-BO", { day: "numeric", month: "short" });
};
const duration = (seconds) => {
  const minutes = Math.round(Number(seconds || 0) / 60);
  return minutes ? `${minutes} min` : "—";
};

export function AthletePhotoCard({
  image,
  eyebrow,
  title,
  description,
  onClick,
  children,
  className = "",
  actionLabel,
  imageWidth = 512,
  imageHeight = 512,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`athlete-photo-card ${className}`}
      aria-label={actionLabel}
    >
      <img src={image} alt="" width={imageWidth} height={imageHeight} loading="lazy" />
      <span className="athlete-photo-card__copy">
        {eyebrow && <small>{eyebrow}</small>}
        <strong>{title}</strong>
        {description && <span>{description}</span>}
        {children}
      </span>
      <ArrowRight size={18} aria-hidden="true" />
    </button>
  );
}

export function CoachAthleteHeader({
  athlete,
  goal,
  activeSession,
  title,
  onBack,
  backLabel = "Volver a alumnos",
  onMessage,
  onRelease,
}) {
  return (
    <div className="athlete-profile-header">
      <header className="athlete-profile-header__nav app-detail-header">
        <button type="button" onClick={onBack} aria-label={backLabel}>
          <ArrowLeft size={22} />
        </button>
        <h1 className="app-detail-title">{title}</h1>
        <details className="overflow-menu relative">
          <summary
            aria-label="Opciones del alumno"
            className="athlete-profile-header__more"
          >
            <MoreHorizontal size={23} />
          </summary>
          <div className="overflow-menu-panel absolute right-0 top-12 z-30 w-56">
            {athlete.email && <p className="athlete-profile-header__email">{athlete.email}</p>}
            <button
              type="button"
              disabled={Boolean(activeSession)}
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                onRelease();
              }}
              className="athlete-profile-header__release"
            >
              <UserMinus size={16} /> Desvincular alumno
            </button>
          </div>
        </details>
      </header>
      <section
        className="athlete-profile-header__hero"
        aria-label="Ficha del alumno"
      >
        <div className="athlete-profile-header__identity">
          <ProfileAvatar
            photoId={athlete.profile?.avatarPhotoId}
            avatarId={athlete.profile?.avatarId}
            gender={athlete.profile?.gender}
            name={athlete.name}
            className="athlete-profile-header__avatar"
          />
          <div>
            <h2>{athlete.name}</h2>
            {goal && <p>{goal}</p>}
          </div>
        </div>
        <div className="athlete-profile-header__actions">
          <button type="button" onClick={onMessage} className="athlete-profile-header__message" aria-label="Mensaje" title="Enviar mensaje">
            <MessageCircle size={19} aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}

export function CoachAthleteSummary({
  overview,
  activePlan,
  activePlanTimeProgress,
  recommendedPlanDay,
  currentSession,
  onRegisterSession,
  routineNameById,
  latestCheckIn,
  onOpenPlan,
  onOpenHistory,
  onOpenFollowUp,
  onReviewIntake,
  onCreatePlan,
  onOpenNutrition,
  activityImageFor,
}) {
  const today = overview.weeklyActivity?.to || getLocalPlanDate();
  const trainings = [...(overview.recentTrainings || [])].sort((a, b) =>
    String(b.date || "").localeCompare(String(a.date || "")),
  );
  const monday = new Date(`${overview.weeklyActivity?.from || today}T12:00:00`);
  if (!overview.weeklyActivity?.from) monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + i);
    return dateKey(date);
  });
  const weekly = overview.weeklyActivity?.sessions || trainings.filter((training) =>
    week.includes(String(training.date).slice(0, 10)),
  );
  const doneDays = new Set(weekly.map((training) => String(training.date).slice(0, 10)));
  const adherence = overview.weeklyActivity?.adherence?.percentage ?? null;
  const totalSeconds = weekly.reduce(
    (sum, training) =>
      sum +
      Number(training.durationOverrideSeconds ?? training.durationSeconds ?? 0),
    0,
  );
  const todayTraining = weekly.find(
    (training) => String(training.date).slice(0, 10) === today,
  );
  const plannedName = routineNameById.get(
    String(recommendedPlanDay?.routineId || ""),
  );
  const restDay =
    recommendedPlanDay?.type && recommendedPlanDay.type !== "training";
  const canRegister = Boolean(onRegisterSession && (currentSession ||
    (activePlan?.status === "active" && !todayTraining && plannedName && !restDay)));
  const todayTitle =
    currentSession?.selectedRoutine?.name ||
    todayTraining?.routineName ||
    (restDay
      ? "Descanso y recuperación"
      : plannedName || "Sin sesión programada");
  const intakeSubmitted = overview.athlete.coachIntake?.status === "submitted" &&
    Boolean(overview.athlete.coachIntake?.submittedAt);
  const live = activePlan?.status === "active";
  const planWeek = activePlan?.startDate
    ? Math.max(
        1,
        Math.min(
          Number(activePlan.durationWeeks || 1),
          Math.floor(
            (new Date(`${today}T12:00:00`) -
              new Date(
                `${String(activePlan.startDate).slice(0, 10)}T12:00:00`,
              )) /
              604800000,
          ) + 1,
        ),
      )
    : 1;
  const showActivity = currentSession || (live ? Boolean(todayTraining || plannedName || restDay) : trainings.length > 0);
  const showCheckIn = Boolean(latestCheckIn || ["completed", "pending"].includes(overview.checkInStatus));
  const weeklyMetrics = [
    [weekly.length, "Entrenos"],
    adherence === null ? null : [`${adherence}%`, "Adherencia"],
    totalSeconds > 0 ? [duration(totalSeconds / weekly.length), "Promedio"] : null,
  ].filter(Boolean);
  const statuses = {
    draft: "Borrador",
    scheduled: "Programado",
    paused: "Pausado",
    completed: "Finalizado",
    expired: "Vencido sin iniciar",
    cancelled: "Archivado",
  };
  return (
    <div className="athlete-overview">
      <div className="athlete-overview__features">
        <AthletePhotoCard
          className="athlete-photo-card--plan"
          image="/images/coach-athlete-plan-cover.jpg"
          imageWidth={1200}
          imageHeight={600}
          eyebrow={
            activePlan
              ? live
                ? "PLAN ACTUAL"
                : statuses[activePlan.status] || "PLANIFICACIÓN"
              : "SU SIGUIENTE PASO"
          }
          title={activePlan?.name || "Su primer plan"}
          description={
            activePlan
              ? live
                ? `Semana ${planWeek} de ${activePlan.durationWeeks || 1}`
                : activePlan.startDate
                  ? `Inicio · ${formatDate(activePlan.startDate)}`
                  : "Revisa su planificación"
              : intakeSubmitted
                ? "Evaluación lista para planificar"
                : "Organiza sus entrenamientos"
          }
          actionLabel={
            activePlan ? "Ver plan del alumno" : "Crear plan del alumno"
          }
          onClick={activePlan ? onOpenPlan : onCreatePlan}
        >
          {live && (
            <span
              className="athlete-photo-card__progress"
              role="progressbar"
              aria-label="Progreso temporal del plan"
              aria-valuenow={activePlanTimeProgress?.percentage || 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i
                style={{ width: `${activePlanTimeProgress?.percentage || 0}%` }}
              />
            </span>
          )}
        </AthletePhotoCard>
      </div>
      {(weekly.length > 0 || adherence !== null || showActivity || showCheckIn) && <div className="athlete-overview__data">
        {(showActivity || showCheckIn) && <section
          className="athlete-profile-panel"
          aria-label="Última actividad del alumno"
        >
          <header>
            <h3>{live ? "Hoy" : "Actividad reciente"}</h3>
          </header>
          {showActivity && <button
            className="athlete-activity-preview"
            type="button"
            onClick={canRegister ? () => onRegisterSession(recommendedPlanDay) : live && !todayTraining ? onOpenPlan : onOpenHistory}
          >
            <img
              src={
                restDay && !todayTraining
                  ? "/images/dashboard-rest-recovery.webp"
                  : activityImageFor(
                      live ? todayTitle : trainings[0]?.routineName,
                    )
              }
              alt=""
              width={80}
              height={80}
            />
            <span>
              <strong>
                {live || currentSession
                  ? todayTitle
                  : trainings[0]?.routineName || "Aún sin sesiones"}
              </strong>
              <small>
                {currentSession ? "Sesión en curso" : canRegister ? "Sesión presencial" : live
                  ? todayTraining
                    ? "Entrenamiento completado"
                    : restDay
                      ? "Recuperación programada"
                      : plannedName
                        ? "Programado"
                        : "Revisa su planificación"
                  : trainings[0]
                    ? formatDate(trainings[0].date)
                    : "El historial aparecerá aquí"}
              </small>
            </span>
            {canRegister ? (
              <b className="theme-accent-solid shrink-0 rounded-full px-3 py-2 text-xs font-semibold">
                {currentSession ? "Continuar" : "Registrar"}
              </b>
            ) : <ChevronRight size={16} />}
          </button>}
          {showCheckIn && <button type="button" className="athlete-activity-preview" onClick={onOpenFollowUp}>
            <img
              src="/images/daily-checkin-wellness.webp"
              alt=""
              width={80}
              height={80}
            />
            <span>
              <strong>Check-in de bienestar</strong>
              <small>
                {latestCheckIn
                  ? formatDate(latestCheckIn.dateKey || latestCheckIn.date)
                  : "Sin registros"}
              </small>
            </span>
            <small>
              {overview.checkInStatus === "completed" ? "Registrado"
                : overview.checkInStatus === "pending" ? "Pendiente hoy"
                  : ""}
            </small>
          </button>}
        </section>}
        {(weekly.length > 0 || adherence !== null) && <section
          className="athlete-profile-panel"
          aria-label="Actividad de la semana"
        >
          <header>
            <h3>Esta semana</h3>
            <small>
              {formatDate(week[0])} – {formatDate(week[6])}
            </small>
          </header>
          <div className="athlete-overview__metrics" style={{ "--athlete-metric-count": weeklyMetrics.length }}>
            {weeklyMetrics.map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
          </div>
          <div
            className="athlete-overview__week"
            role="img"
            aria-label={`${doneDays.size} días con entrenamiento esta semana`}
          >
            {week.map((key, i) => (
              <span
                key={key}
                className={doneDays.has(key) ? "is-complete" : ""}
                title={`${formatDate(key)}: ${doneDays.has(key) ? "entrenamiento registrado" : "sin entrenamiento"}`}
              >
                <small>{["L", "M", "X", "J", "V", "S", "D"][i]}</small>
                <i>{doneDays.has(key) ? <Check size={14} /> : key.slice(-2)}</i>
              </span>
            ))}
          </div>
        </section>}
      </div>}
        <div className="athlete-overview__shortcuts">
          <AthletePhotoCard
            className="athlete-photo-card--shortcut"
            image="/images/daily-checkin-card.webp"
            title="Evaluación inicial"
            description={intakeSubmitted ? "Completada" : "Pendiente"}
            actionLabel={intakeSubmitted ? "Ver evaluación del alumno" : "Ver estado de la evaluación del alumno"}
            onClick={onReviewIntake}
          />
          <AthletePhotoCard
            className="athlete-photo-card--shortcut"
            image="/images/nutrition/lunch.webp"
            title="Alimentación"
            actionLabel="Ver alimentación del alumno"
            onClick={onOpenNutrition}
          />
        </div>
    </div>
  );
}

export function CoachAthleteFollowUp({ overview, latestCheckIn, requestedDetail, onOpenDetail, onCloseRequestedDetail }) {
  const [detailType, setDetailType] = useState("");
  const openedDetailType = requestedDetail?.type || detailType;
  const records = overview.followUpRecords || {};
  const newestFirst = (items = []) =>
    [...items].sort((a, b) =>
      String(b.dateKey || b.date || "").localeCompare(
        String(a.dateKey || a.date || ""),
      ),
    );
  const checkIns = newestFirst(
    records.checkIns?.length
      ? records.checkIns
      : latestCheckIn
        ? [latestCheckIn]
        : [],
  );
  const measurements = newestFirst(
    records.measurements?.length
      ? records.measurements
      : records.latestMeasurement
        ? [records.latestMeasurement]
        : [],
  );
  const assessments = newestFirst(
    records.assessments?.length
      ? records.assessments
      : records.latestAssessment
        ? [records.latestAssessment]
        : [],
  );
  const photos = newestFirst(records.photos);
  const checkIn = checkIns[0];
  const weights = newestFirst(records.weights).filter(
    (item) =>
      item.weightKg != null &&
      item.weightKg !== "" &&
      Number.isFinite(Number(item.weightKg)),
  );
  const weight = weights[0];
  const measurement = measurements[0];
  const assessment = assessments[0];
  const items = [
    {
      label: "Check-in",
      type: "checkIns",
      image: "daily-checkin-wellness.webp",
      record: checkIn,
      value: checkIn?.readinessScore != null ? `${checkIn.readinessScore}/100` : "",
      context: checkIn && followUpReadinessLabel(checkIn),
      count: records.counts?.checkIns ?? checkIns.length,
    },
    {
      label: "Peso",
      type: "weights",
      image: "daily-weight-card.webp",
      record: weight,
      value: weight ? `${weight.weightKg} kg` : "",
      count: records.counts?.weights ?? weights.length,
    },
    {
      label: "Medidas",
      type: "measurements",
      image: "daily-measurements-card.webp",
      record: measurement,
      value: measurement ? followUpMeasurementHighlight(measurement) : "",
      count: records.counts?.measurements ?? measurements.length,
    },
    {
      label: "Fotos de progreso",
      type: "photos",
      image: "daily-progress-photos-card.webp",
      record: photos[0],
      value: photos[0] ? followUpPhotoView(photos[0]) : "",
      count: records.counts?.photos ?? photos.length,
    },
    {
      label: "Evaluación final",
      type: "assessments",
      image: "daily-final-assessment-card.webp",
      record: assessment,
      value: assessment ? followUpAssessmentPlan(assessment, overview.plans) : "",
      count: records.counts?.assessments ?? assessments.length,
    },
  ];
  const trend = [...weights].sort((a, b) =>
    String(a.dateKey || a.date).localeCompare(String(b.dateKey || b.date)),
  );
  const values = trend.map((entry) => Number(entry.weightKg));
  const dates = trend.map((entry) =>
    new Date(
      `${String(entry.dateKey || entry.date).slice(0, 10)}T12:00:00`,
    ).getTime(),
  );
  const firstDate = dates[0];
  const timeRange = (dates.at(-1) || 0) - (firstDate || 0);
  const min = Math.min(...values) - 0.5;
  const range = Math.max(...values) + 0.5 - min;
  const points = trend
    .map(
      (entry, index) =>
        `${12 + (timeRange > 0 && Number.isFinite(dates[index]) ? (dates[index] - firstDate) / timeRange : index / Math.max(1, trend.length - 1)) * 276},${85 - ((Number(entry.weightKg) - min) / range) * 65}`,
    )
    .join(" ");
  return (
    <section className="athlete-followup" aria-label="Seguimiento del alumno">
      <header>
        <h2>Su evolución</h2>
      </header>
      <div className="athlete-followup__grid">
        {items.map((item) => (
          <button
            type="button"
            className="athlete-followup__card"
            key={item.type}
            onClick={() => onOpenDetail ? onOpenDetail(item.type) : setDetailType(item.type)}
            aria-label={`Ver historial de ${item.label.toLowerCase()}`}
            aria-haspopup="dialog"
          >
            <img
              src={`/images/${item.image}`}
              alt=""
              width={512}
              height={512}
              loading="lazy"
            />
            <div className="athlete-followup__card-copy">
              <small>{item.label}</small>
              <strong>{item.value || (item.record
                ? formatDate(item.record.dateKey || item.record.date) : item.count ? "Ver historial" : "Sin registro")}</strong>
              {item.value && item.record && <span>
                {item.context || `Último: ${formatDate(item.record.dateKey || item.record.date)}`}
              </span>}
              <span className="athlete-followup__card-meta">
                <span>
                  {item.count > 0 && followUpCountLabel(item.type, item.count)}
                </span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </span>
            </div>
          </button>
        ))}
      </div>
      {openedDetailType && (
        <CoachFollowUpDetail
          key={`${overview.athlete?.id || overview.athlete?._id || "athlete"}-${openedDetailType}-${requestedDetail?.recordId || ""}`}
          type={openedDetailType}
          initialRecordId={requestedDetail?.recordId}
          overview={overview}
          latestCheckIn={latestCheckIn}
          onClose={() => {
            setDetailType("");
            onCloseRequestedDetail?.();
          }}
        />
      )}
      {trend.length > 1 && (
        <figure className="athlete-profile-panel athlete-followup__trend">
          <figcaption>
            <strong>Evolución del peso</strong>
            <span>
              {formatDate(trend[0].dateKey || trend[0].date)} –{" "}
              {formatDate(trend.at(-1).dateKey || trend.at(-1).date)}
            </span>
          </figcaption>
          <svg
            viewBox="0 0 300 100"
            role="img"
            aria-label={`Peso desde ${values[0]} hasta ${values.at(-1)} kilogramos`}
          >
            <path d="M12 85H288" fill="none" stroke="var(--border)" />
            <polyline
              points={points}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <div>
            <span>{values[0]} kg</span>
            <span>{values.at(-1)} kg</span>
          </div>
        </figure>
      )}
    </section>
  );
}
