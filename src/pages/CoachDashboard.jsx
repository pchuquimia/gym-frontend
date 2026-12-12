import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  AlertTriangle,
  BarChart3,
  CalendarPlus,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Dumbbell,
  FileText,
  ListFilter,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  MoreVertical,
  Link2,
  Search,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "../utils/toast";
import Badge from "../components/ui/badge";
import Button from "../components/ui/button";
import OperationLoader from "../components/system/OperationLoader";
import Modal from "../components/shared/Modal";
import ProfileAvatar from "../components/profile/ProfileAvatar";
import CoachPlanModal from "../components/coach/CoachPlanModal";
import CoachPlanActivationDialog from "../components/coach/CoachPlanActivationDialog";
import { formatPlanStartDate } from "../utils/trainingPlanDates";
import { getLocalPlanDate } from "../utils/quickPlan";
import CoachHome from "../components/coach/CoachHome";
import CoachNotifications from "../components/coach/CoachNotifications";
import {
  AthletePhotoCard,
  CoachAthleteHeader,
  CoachAthleteSummary,
  CoachAthleteFollowUp,
} from "../components/coach/CoachAthleteProfile";
import {
  CoachAthleteRow,
  CoachPagination,
} from "../components/coach/CoachRoster";
import { SessionHistory } from "./TrainingAdmin";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../context/UserContext";
import { useRoutines } from "../context/RoutineContext";
import { api } from "../services/api";
import {
  canAccessActiveTraining,
  readActiveTrainingSnapshot,
} from "../utils/activeTraining";

const storeCoachRoutineIntent = (plan, slot) => {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem("training_plan_routine_intent", JSON.stringify({
    routineId: slot.routineId,
    planId: plan._id || plan.id,
    slotId: slot.slotId,
    createdAt: Date.now(),
  }));
};

const COACH_FOLLOW_UP_INTENT_KEY = "rirfit_coach_follow_up_intent";

const followUpDestination = (notice) => {
  switch (notice?.type || notice?.code) {
    case "intake_submitted":
    case "intake_pending":
      return { view: "summary", intake: true };
    case "critical_check_in":
    case "recovery":
      return { view: "insights", detail: { type: "checkIns", recordId: notice.entityId } };
    case "final_assessment_submitted":
    case "final_evaluation_received":
      return { view: "insights", detail: { type: "assessments", recordId: notice.entityId } };
    case "plan_review_due":
    case "plan_draft":
    case "final_evaluation_pending":
    case "no_plan":
    case "plan_ending":
      return { view: "plan", planId: notice.planId };
    case "low_adherence":
      return { view: "insights", adherence: true };
    case "inactive":
      return { view: "messages" };
    default:
      return { view: "summary" };
  }
};

const COACH_PLAN_ASSIGNMENT_KEY = "rirfit_coach_plan_assignment";
const COACH_REQUESTED_VIEW_KEY = "rirfit_coach_requested_view";
const COACH_REQUESTED_PLAN_KEY = "rirfit_coach_requested_plan";
const COACH_PLAN_TEMPLATE_ASSIGNMENT_KEY =
  "rirfit_coach_plan_template_assignment";
const TRAINING_ROUTINE_EDIT_TARGET_KEY = "training_routine_edit_target";
const COACH_ROUTINE_OWNER_KEY = "rirfit_coach_routine_owner";
const COACH_ROUTINE_OWNER_NAME_KEY = "rirfit_coach_routine_owner_name";
const COACH_ROUTINE_RETURN_PLAN_KEY = "rirfit_coach_routine_return_plan";

const formatDate = (value) => {
  if (!value) return "Sin entrenamientos";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? "Sin entrenamientos"
    : date.toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
      });
};

const getPlanEndDate = (plan) => {
  if (plan?.endDate) return plan.endDate;
  if (!plan?.startDate) return "";
  const end = new Date(plan.startDate);
  end.setUTCDate(end.getUTCDate() + Number(plan.durationWeeks || 1) * 7 - 1);
  return end;
};
const getPlanTimeProgress = (plan, now = new Date()) => {
  if (!plan?.startDate) {
    return { percentage: 0, message: "Sin fecha de inicio" };
  }
  const start = new Date(plan.startDate);
  const end = new Date(getPlanEndDate(plan));
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  const endExclusive = new Date(end);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  const totalMs = Math.max(1, endExclusive.getTime() - start.getTime());
  const elapsedMs = Math.min(
    totalMs,
    Math.max(0, now.getTime() - start.getTime()),
  );
  const percentage = Math.round((elapsedMs / totalMs) * 100);

  if (now < start) {
    const days = Math.max(
      1,
      Math.ceil((start.getTime() - now.getTime()) / 86400000),
    );
    return {
      percentage,
      message: `Comienza en ${days} ${days === 1 ? "dia" : "dias"}`,
    };
  }
  if (now >= endExclusive) {
    return { percentage: 100, message: "Periodo finalizado" };
  }
  const days = Math.max(
    1,
    Math.ceil((endExclusive.getTime() - now.getTime()) / 86400000),
  );
  return {
    percentage,
    message: `${days} ${days === 1 ? "dia restante" : "dias restantes"}`,
  };
};
const DAY_NAMES = ["Lun", "Mar", "Mie", "Jue", "Vie", "Sab", "Dom"];
const PLAN_STATUS_LABELS = {
  active: "En curso",
  scheduled: "Programado",
  draft: "Inactiva",
  paused: "Desactivada",
  completed: "Finalizado",
  expired: "Vencido sin iniciar",
  cancelled: "Archivado",
};

const compactName = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Alumno";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
};

function AthleteRow({ athlete, selected, blocked = false, onClick }) {
  return (
    <CoachAthleteRow
      athlete={athlete}
      selected={selected}
      blocked={blocked}
      onClick={onClick}
      detail={athleteListDetail(athlete)}
    />
  );
}

const athleteListDetail = (athlete) => {
  const alertTitle = athlete.alerts?.[0]?.title;
  if (alertTitle) return alertTitle;

  const lastTraining = relativeTrainingDate(athlete.lastTraining?.date);
  const adherence = Number(athlete.adherence?.percentage || 0);
  if (lastTraining === "Hoy") {
    return adherence ? `Entrenó hoy · ${adherence}% adherencia` : "Entrenó hoy";
  }
  if (lastTraining) {
    return `Último entrenamiento ${lastTraining.toLowerCase()}`;
  }
  if (!Number(athlete.routineCount || 0)) return "Sin plan asignado";
  return "Sin entrenamientos registrados";
};

function MobileAthleteCard({ athlete, blocked = false, onClick }) {
  return (
    <CoachAthleteRow
      athlete={athlete}
      blocked={blocked}
      onClick={onClick}
      detail={athleteListDetail(athlete)}
    />
  );
}

function PortfolioOverview({ portfolio, onSelectAthlete }) {
  const summary = portfolio?.summary || {};
  const alerts = portfolio?.alerts || [];
  const metrics = [
    ["Atletas", summary.athletes || 0, Users],
    ["Requieren atencion", summary.attention || 0, AlertTriangle],
    ["Sesiones esta semana", summary.sessionsThisWeek || 0, BarChart3],
    ["Adherencia global", summary.adherence == null ? "—" : `${summary.adherence}%`, Target],
  ];
  return (
    <section className="min-w-0 space-y-5">
      <div>
        <p className="text-[10px] font-black uppercase text-[#181918] dark:text-[#eeeae2]">
          Coach Pro
        </p>
        <h2 className="mt-1 text-2xl font-black uppercase">
          Centro de control
        </h2>
        <p className="mt-2 text-sm font-semibold text-[color:var(--text-muted)]">
          Prioridades calculadas con actividad, planificacion y recuperacion
          reciente.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {metrics.map(([label, value, Icon]) => (
          <article
            key={label}
            className="border border-[color:var(--border)] bg-[color:var(--card)] p-4"
          >
            <Icon className="h-4 w-4 text-[#181918] dark:text-[#eeeae2]" />
            <p className="mt-4 text-2xl font-black">{value}</p>
            <p className="mt-1 text-[10px] font-black uppercase text-[color:var(--text-muted)]">
              {label}
            </p>
          </article>
        ))}
      </div>
      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase">Alertas prioritarias</h3>
          <span className="text-xs font-black text-[color:var(--text-muted)]">
            {alerts.length}
          </span>
        </div>
        <div className="divide-y divide-[color:var(--border)] border-y border-[color:var(--border)]">
          {alerts.length ? (
            alerts.slice(0, 8).map((alert, index) => (
              <button
                key={`${alert.athleteId}-${alert.code}-${index}`}
                type="button"
                onClick={() => onSelectAthlete(alert.athleteId)}
                className="grid min-h-16 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-2 py-3 text-left hover:bg-[color:var(--card)] sm:px-3"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${alert.severity === "high" ? "bg-red-500" : "bg-amber-400"}`}
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-black">
                    {alert.athleteName}
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-semibold text-[color:var(--text-muted)]">
                    {alert.title}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-[color:var(--text-muted)]" />
              </button>
            ))
          ) : (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[color:var(--text)]" />
              <p className="mt-2 text-sm font-black">Todo bajo control</p>
              <p className="mt-1 text-xs font-semibold text-[color:var(--text-muted)]">
                No hay alertas que requieran intervencion.
              </p>
            </div>
          )}
        </div>
      </section>
    </section>
  );
}

const daysSince = (value) => {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
};

const relativeTrainingDate = (value) => {
  const elapsed = daysSince(value);
  if (elapsed === null) return "";
  if (elapsed === 0) return "Hoy";
  if (elapsed === 1) return "Ayer";
  return `Hace ${elapsed} días`;
};

const localDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

const compactDuration = (seconds = 0) => {
  const totalMinutes = Math.max(0, Math.round(Number(seconds || 0) / 60));
  if (!totalMinutes) return "Sin tiempo";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours
    ? `${hours} h ${minutes ? `${minutes} min` : ""}`.trim()
    : `${minutes} min`;
};

const goalLabel = (value = "") => {
  const normalized = String(value || "").trim();
  if (!normalized) return "Objetivo sin definir";
  const labels = {
    strength: "Ganar fuerza",
    muscle_gain: "Ganar masa muscular",
    hypertrophy: "Ganar masa muscular",
    fat_loss: "Reducir grasa",
    endurance: "Mejorar resistencia",
    general_fitness: "Mejorar su condición",
    maintenance: "Mantenimiento",
    mantenimiento: "Mantenimiento",
    volumen: "Ganar masa muscular",
    definicion: "Reducir grasa",
  };
  return labels[normalized.toLowerCase()] || normalized;
};

const activityImageFor = (routineName = "") => {
  const name = String(routineName).toLowerCase();
  if (/upper|torso|superior/.test(name)) return "/images/routine-upper.webp";
  if (name.includes("push") || name.includes("empuje")) {
    return "/images/routine-push.webp";
  }
  if (name.includes("pull") || name.includes("tir")) {
    return "/images/routine-pull.webp";
  }
  return "/images/routine-lower-a.webp";
};

const intakeAnswerText = (answer) => {
  if (Array.isArray(answer?.value)) return answer.value.join(", ");
  return String(answer?.value || "").trim() || "Sin respuesta";
};

const experienceLabel = (value) =>
  ({
    beginner: "Principiante",
    intermediate: "Intermedio",
    advanced: "Avanzado",
  })[value] || "Sin definir";

function AthleteIntakeReview({ athlete, hasPlan, onBack, onCreatePlan }) {
  const submitted = Boolean(
    athlete?.coachIntake?.status === "submitted" &&
    athlete?.coachIntake?.submittedAt,
  );
  const answers = athlete?.coachIntake?.answers || [];
  const healthAnswers = answers.filter((answer) =>
    /medical|condition|injur|lesi|dolor|salud/i.test(
      `${answer.key} ${answer.label}`,
    ),
  );
  const equipmentAnswers = answers.filter((answer) =>
    /equipment|equipamiento|material|gimnasio/i.test(
      `${answer.key} ${answer.label}`,
    ),
  );
  const otherAnswers = answers.filter(
    (answer) =>
      !healthAnswers.includes(answer) && !equipmentAnswers.includes(answer),
  );
  const healthSummary =
    athlete?.profile?.healthNotes ||
    healthAnswers.map(intakeAnswerText).filter(Boolean).join(" · ") ||
    (submitted ? "Sin restricciones declaradas" : "Por confirmar en la evaluación");
  const equipmentSummary =
    equipmentAnswers.map(intakeAnswerText).filter(Boolean).join(" · ") ||
    "Por confirmar";

  return (
    <div className="fixed inset-0 z-[85] flex h-dvh flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--text)]">
      <header className="shrink-0 border-b border-[color:var(--border)]">
        <div className="mx-auto grid min-h-16 w-full max-w-lg grid-cols-[48px_minmax(0,1fr)_48px] items-center px-5 sm:min-h-20">
          <button
            type="button"
            onClick={onBack}
            className="grid h-11 w-11 place-items-center rounded-full"
            aria-label="Volver al perfil"
          >
            <ArrowLeft className="h-6 w-6" strokeWidth={1.8} />
          </button>
          <h1 className="truncate text-center text-lg font-semibold tracking-[-0.03em]">
            Evaluación de {compactName(athlete?.name)}
          </h1>
          <span />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-lg space-y-5 px-5 py-5">
          <div
            className={`flex items-center justify-center gap-2 rounded-[16px] px-4 py-3 text-sm font-semibold ${submitted ? "bg-[#e9f7ec] text-[#2b7f43]" : "bg-amber-50 text-amber-800"}`}
          >
            {submitted ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
            {submitted
              ? "Evaluación inicial completada"
              : "Evaluación pendiente"}
          </div>

          <header>
            <h2 className="text-3xl font-semibold tracking-[-0.05em]">
              Resumen para planificar
            </h2>
            <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
              {submitted
                ? "Datos base y respuestas proporcionadas por el alumno."
                : "El alumno todavía no ha enviado sus respuestas. Los datos de su perfil están disponibles abajo."}
            </p>
          </header>

          <section className="grid gap-2">
            {[
              [Target, "Objetivo", goalLabel(athlete?.profile?.goal)],
              [
                BarChart3,
                "Experiencia",
                experienceLabel(athlete?.profile?.experienceLevel),
              ],
              [
                CalendarDays,
                "Disponibilidad",
                `${athlete?.profile?.weeklyFrequency || "—"} días por semana`,
              ],
              [Dumbbell, "Equipamiento", equipmentSummary],
              [AlertTriangle, "Salud y restricciones", healthSummary],
              [
                Activity,
                "Datos iniciales",
                `${athlete?.profile?.weight || "—"} kg · ${athlete?.profile?.height || "—"} cm`,
              ],
            ].map(([Icon, label, value]) => (
              <article
                key={label}
                className="flex min-h-20 items-center gap-3 rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[color:var(--surface-subtle)]">
                  <Icon className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-[color:var(--text-muted)]">
                    {label}
                  </span>
                  <strong className="mt-1 block text-sm font-semibold">
                    {value}
                  </strong>
                </span>
              </article>
            ))}
          </section>

          {otherAnswers.length ? (
            <section>
              <h3 className="text-xl font-semibold tracking-[-0.03em]">
                Respuestas del formulario
              </h3>
              <div className="mt-3 overflow-hidden rounded-[20px] border border-[color:var(--border)] bg-[color:var(--card)]">
                {otherAnswers.map((answer) => (
                  <article
                    key={answer.key}
                    className="border-b border-[color:var(--detail-row-divider)] p-4 last:border-b-0"
                  >
                    <p className="text-[11px] font-medium text-[color:var(--text-muted)]">
                      {answer.label}
                    </p>
                    <p className="mt-1 text-sm font-medium leading-6">
                      {intakeAnswerText(answer)}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
      <footer className="shrink-0 border-t border-[color:var(--border)] bg-[color:var(--bg)] px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto w-full max-w-lg">
          {!hasPlan && submitted ? (
            <button
              type="button"
              onClick={onCreatePlan}
              className="h-12 w-full rounded-[14px] bg-[#181918] text-sm font-semibold text-white dark:bg-[#eeeae2] dark:text-black"
            >
              Crear planificación desde la evaluación
            </button>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="h-12 w-full rounded-[14px] border border-[color:var(--border-strong)] text-sm font-semibold"
            >
              Volver al perfil
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

const shortPlanDate = (value) => {
  if (!value) return "Sin fecha";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return date
    .toLocaleDateString("es-ES", { day: "numeric", month: "short" })
    .replace(".", "");
};

function MobileAthletePlanView({
  overview,
  activePlan,
  activePlanTimeProgress,
  detailMode = false,
  onCreatePlan,
  planControls,
  onOpenRoutine,
}) {
  const isLivePlan = activePlan?.status === "active";
  const planStatusLabel = PLAN_STATUS_LABELS[activePlan?.status] || "Activo";
  const todayKey = localDateKey();
  const today = new Date(`${todayKey}T12:00:00`);
  const planStart = activePlan?.startDate
    ? new Date(`${String(activePlan.startDate).slice(0, 10)}T12:00:00`)
    : null;
  const currentWeek = planStart
    ? Math.max(
        1,
        Math.min(
          Number(activePlan?.durationWeeks || 1),
          Math.floor((today.getTime() - planStart.getTime()) / 604800000) + 1,
        ),
      )
    : 1;
  const endDate = activePlan ? getPlanEndDate(activePlan) : "";
  const reviewDate = activePlan?.review?.dueDate;
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const routineById = new Map(
    (overview?.routines || []).map((routine) => [
      String(routine._id || routine.id),
      routine,
    ]),
  );
  const trainings = overview?.recentTrainings || [];
  const trainingDays = (activePlan?.weeklySchedule || []).filter(
    (day) => day.type === "training",
  );
  const scheduleRows = trainingDays.map((day, index) => {
    const date = new Date(monday);
    const fixedDayIndex = Math.min(
      7,
      Math.max(1, Number(day.dayIndex || index + 1)),
    );
    date.setDate(monday.getDate() + fixedDayIndex - 1);
    const dateKey = localDateKey(date);
    const routine = routineById.get(String(day.routineId || ""));
    const routineName = routine?.name || day.focus || "Rutina sin asignar";
    const completed = trainings.some(
      (training) =>
        String(training.date || "").slice(0, 10) === dateKey &&
        (!day.routineId ||
          String(training.routineId || "") === String(day.routineId) ||
          String(training.routineName || "").toLowerCase() ===
            routineName.toLowerCase()),
    );
    return { day, date, dateKey, routine, routineName, completed };
  });
  const weekCount = Math.max(1, Number(activePlan?.durationWeeks || 1));

  if (!activePlan) {
    return (
      <section className="pb-5 pt-5 lg:hidden">
        <h2 className="text-[25px] font-bold tracking-[-0.05em]">
          Plan actual
        </h2>
        <div className="athlete-plan-empty mt-4">
          <img
            src="/images/daily-plan-ready-card.webp"
            alt=""
            width={512}
            height={512}
          />
          <p className="text-xl font-semibold">Sin plan activo</p>
          <p className="mt-2 text-sm text-white/65">
            Crea una planificación para organizar sus entrenamientos.
          </p>
          <button
            type="button"
            onClick={onCreatePlan}
            className="mt-5 h-11 rounded-[12px] bg-white px-5 text-sm font-semibold text-black"
          >
            Crear plan
          </button>
        </div>
        {planControls}
      </section>
    );
  }

  return (
    <div className={`pb-5 lg:hidden ${detailMode ? "pt-3" : "pt-5"}`}>
      <section>
        {!detailMode ? (
          <h2 className="text-[25px] font-bold tracking-[-0.05em]">
            {isLivePlan ? "Plan actual" : "Planificación"}
          </h2>
        ) : null}
        <div
          className={`athlete-plan-cover ${detailMode ? "mt-0" : "mt-3"}`}
        >
          <img
            src="/images/daily-plan-ready-card.webp"
            alt=""
            width={512}
            height={512}
          />
          <span className="min-w-0 pr-4">
            <strong className="block truncate text-[21px] font-semibold tracking-[-0.035em]">
              {activePlan.name}
            </strong>
            <span className="mt-1 block text-[14px] text-white/70">
              {isLivePlan
                ? `Semana ${currentWeek} de ${weekCount}`
                : activePlan.status === "scheduled"
                  ? `Comienza el ${shortPlanDate(activePlan.startDate)}`
                  : planStatusLabel}
            </span>
            {isLivePlan ? (
              <span className="mt-3 flex items-center gap-3">
                <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/20">
                  <span
                    className="block h-full rounded-full bg-white"
                    style={{
                      width: `${activePlanTimeProgress?.percentage || 0}%`,
                    }}
                  />
                </span>
                <span className="text-[15px] font-medium">
                  {activePlanTimeProgress?.percentage || 0}%
                </span>
              </span>
            ) : null}
          </span>
          <span className="flex h-full flex-col items-center justify-center border-l border-white/15 pl-5 text-center">
            <strong className="text-2xl">{weekCount}</strong>
            <small>{weekCount === 1 ? "semana" : "semanas"}</small>
            {endDate && <span className="mt-2 text-[14px] text-white/80">
              Finaliza el {shortPlanDate(endDate)}
            </span>}
          </span>
        </div>
      </section>
      {planControls}

      <section className="mt-4">
        <h3 className="text-[22px] font-semibold tracking-[-0.04em]">
          Semanas
        </h3>
        <div className="mt-4 flex items-center overflow-x-auto px-2 pb-1">
          {Array.from({ length: weekCount }, (_, index) => index + 1).map(
            (week, index) => {
              const completed = week < currentWeek;
              const current = week === currentWeek;
              return (
                <div key={week} className="flex min-w-0 flex-1 items-center">
                  <span className="relative shrink-0">
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-full text-[18px] ${
                        current
                          ? "bg-[#1b1c1b] font-semibold text-white"
                          : completed
                            ? "bg-[#dcefe1] text-[#152019]"
                            : "bg-[color:var(--surface-subtle)] text-[color:var(--text)]"
                      }`}
                    >
                      {week}
                    </span>
                    {completed ? (
                      <span className="absolute -bottom-2 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full border-2 border-[color:var(--bg)] bg-[#181918] text-white dark:bg-[#eeeae2] dark:text-black">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                      </span>
                    ) : null}
                  </span>
                  {index < weekCount - 1 ? (
                    <span className="mx-2 h-px min-w-5 flex-1 bg-[color:var(--border-strong)]" />
                  ) : null}
                </div>
              );
            },
          )}
        </div>
      </section>

      <section className="mt-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-[24px] font-bold tracking-[-0.045em]">
            {detailMode ? `Semana ${currentWeek}` : "Esta semana"}
          </h3>
        </div>
        <div
          className={
            detailMode
              ? "mt-1 grid gap-2"
              : "divide-y divide-[color:var(--border)] border-y border-[color:var(--border)]"
          }
        >
          {scheduleRows.map(
            ({ day, date, routine, routineName, completed }) => (
              <button
                key={day.slotId || day.dayIndex}
                type="button"
                disabled={
                  !isLivePlan ||
                  !day.routineId ||
                  !routine ||
                  routine.isAvailableForTraining === false ||
                  routine.isArchived
                }
                aria-label={
                  isLivePlan && day.routineId
                    ? `Registrar entrenamiento de ${routineName}`
                    : routineName
                }
                onClick={() => onOpenRoutine(day)}
                className={`grid min-h-[74px] w-full grid-cols-[64px_54px_minmax(0,1fr)_32px] items-center gap-3 text-left ${
                  detailMode
                    ? "rounded-[14px] border border-[color:var(--border)] bg-[color:var(--card)] px-2 py-1"
                    : "py-1"
                }`}
              >
                <img
                  src={activityImageFor(routineName)}
                  alt=""
                  className="h-16 w-16 rounded-[12px] object-cover"
                />
                <span className="border-r border-[color:var(--border)] pr-3 text-center">
                  <span className="block text-[11px] font-medium uppercase text-[color:var(--text-muted)]">
                    {date
                      .toLocaleDateString("es-ES", { weekday: "short" })
                      .replace(".", "")}
                  </span>
                  <strong className="mt-0.5 block text-[19px] font-semibold">
                    {date.getDate()}
                  </strong>
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-[18px] font-semibold uppercase tracking-[-0.02em]">
                    {routineName}
                  </strong>
                  <span
                    className={`mt-1 block truncate text-[14px] ${completed ? "text-[color:var(--text)]" : "text-[color:var(--text-muted)]"}`}
                  >
                    {completed
                      ? "Completado"
                      : routine
                        ? `${routine.exercises?.length || 0} ejercicios${isLivePlan ? " · Registrar sesión" : ""}`
                        : "Rutina pendiente"}
                  </span>
                </span>
                {completed ? (
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-[#181918] text-white dark:bg-[#eeeae2] dark:text-black">
                    <Check className="h-5 w-5" strokeWidth={2.6} />
                  </span>
                ) : (
                  <ChevronRight
                    className="h-6 w-6 text-[color:var(--text)]"
                    strokeWidth={1.8}
                  />
                )}
              </button>
            ),
          )}
          {!scheduleRows.length ? (
            <div className="py-8 text-center text-sm text-[color:var(--text-muted)]">
              Este plan no tiene entrenamientos configurados.
            </div>
          ) : null}
        </div>
      </section>

      {reviewDate && (
      <div
        className={`mt-3 flex min-h-[56px] items-center gap-4 ${
          detailMode
            ? "rounded-[14px] border border-[color:var(--border)] bg-[color:var(--card)] px-4"
            : "border-b border-[color:var(--border)]"
        }`}
      >
        <CalendarDays
          className="h-6 w-6 text-[color:var(--text-muted)]"
          strokeWidth={1.7}
        />
        <span className="flex-1 text-[16px] font-medium">Próxima revisión</span>
        <strong className="text-[16px] font-medium">
          {shortPlanDate(reviewDate)}
        </strong>
        {detailMode ? (
          <ChevronRight className="h-5 w-5" strokeWidth={1.8} />
        ) : null}
      </div>
      )}
    </div>
  );
}

const historyDateLabel = (value) => {
  const key = String(value || "").slice(0, 10);
  if (!key) return "Sin fecha";
  if (key === localDateKey()) return "Hoy";
  const date = new Date(`${key}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return date
    .toLocaleDateString("es-ES", { day: "numeric", month: "short" })
    .replace(".", "");
};

function MobileAthleteHistoryView({
  trainings,
  checkIns,
  planAdherence,
  loading,
  checkInsLoading,
  trainingError,
  checkInError,
  onRetry,
  onOpenTraining,
}) {
  const [showAllSessions, setShowAllSessions] = useState(false);
  const sortedTrainings = useMemo(
    () =>
      [...(trainings || [])].sort((left, right) =>
        String(right.date || right.createdAt || "").localeCompare(
          String(left.date || left.createdAt || ""),
        ),
      ),
    [trainings],
  );
  const totalSeconds = sortedTrainings.reduce(
    (total, training) =>
      total +
      Number(training.durationOverrideSeconds ?? training.durationSeconds ?? 0),
    0,
  );
  const today = new Date(`${getLocalPlanDate()}T12:00:00`);
  const periodStart = new Date(today);
  periodStart.setDate(today.getDate() - 27);
  const adherence = planAdherence?.percentage ?? null;
  const weeklyCounts = [0, 0, 0, 0];
  sortedTrainings.forEach((training) => {
    const date = new Date(
      `${String(training.date || training.createdAt || "").slice(0, 10)}T12:00:00`,
    );
    if (Number.isNaN(date.getTime())) return;
    const elapsedDays = Math.floor(
      (date.getTime() - periodStart.getTime()) / 86400000,
    );
    if (elapsedDays >= 0 && elapsedDays < 28) {
      weeklyCounts[Math.floor(elapsedDays / 7)] += 1;
    }
  });
  const chartMax = Math.max(6, Math.ceil(Math.max(...weeklyCounts, 0) / 2) * 2);
  const chartTicks = [
    chartMax,
    Math.round((chartMax * 2) / 3),
    Math.round(chartMax / 3),
    0,
  ];
  const weekLabels = weeklyCounts.map((_, index) => {
    const start = new Date(periodStart);
    start.setDate(periodStart.getDate() + index * 7);
    return start.toLocaleDateString("es-BO", {
      day: "numeric",
      month: "short",
    });
  });
  const visibleSessions = showAllSessions
    ? sortedTrainings
    : sortedTrainings.slice(0, 3);

  return (
    <div className="athlete-history pb-5 pt-4">
      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[25px] font-bold tracking-[-0.05em]">
            Últimos 28 días
          </h2>
          <span className="grid h-11 w-11 place-items-center rounded-[12px] border border-[color:var(--border-strong)]">
            <CalendarDays className="h-6 w-6" strokeWidth={1.8} />
          </span>
        </div>

        {trainingError ? (
          <div className="mt-4">
            <p role="alert">No se pudieron cargar los entrenamientos.</p>
            <Button variant="ghost" onClick={onRetry}>Reintentar</Button>
          </div>
        ) : loading ? (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[0, 1, 2].map((item) => (
              <span
                key={item}
                className="h-14 animate-pulse rounded-[12px] bg-[color:var(--surface-subtle)]"
              />
            ))}
          </div>
        ) : (
          <div className="mt-3 grid min-h-[58px] grid-cols-3 divide-x divide-[color:var(--border)] text-center">
            <div className="px-2">
              <strong className="block text-[23px] font-bold tracking-[-0.04em]">
                {sortedTrainings.length}
              </strong>
              <span className="mt-1 block text-[13px] text-[color:var(--text-muted)]">
                Entrenos
              </span>
            </div>
            <div className="px-2">
              <strong className="block text-[23px] font-bold tracking-[-0.04em]">
                {adherence === null ? "--" : `${adherence}%`}
              </strong>
              <span className="mt-1 block text-[13px] text-[color:var(--text-muted)]">
                Adherencia
              </span>
            </div>
            <div className="px-2">
              <strong className="block whitespace-nowrap text-[20px] font-bold tracking-[-0.04em]">
                {compactDuration(totalSeconds)}
              </strong>
              <span className="mt-1 block text-[13px] text-[color:var(--text-muted)]">
                Tiempo
              </span>
            </div>
          </div>
        )}
      </section>

      {!trainingError && !loading && (
        <>
          <section className="mt-4 border-t border-[color:var(--border)] pt-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-[23px] font-bold tracking-[-0.045em]">
                Actividad semanal
              </h3>
              <span className="inline-flex items-center gap-2 text-[14px] text-[color:var(--text-muted)]">
                <span className="h-3 w-3 rounded-full bg-[#181918] dark:bg-[#eeeae2]" />
                Realizados
              </span>
            </div>
            <div className="mt-2 grid grid-cols-[24px_minmax(0,1fr)] gap-2">
              <div className="flex h-[88px] flex-col justify-between text-[11px] text-[color:var(--text-muted)]">
                {chartTicks.map((tick) => (
                  <span key={tick}>{tick}</span>
                ))}
              </div>
              <div className="relative h-[88px] border-b border-l border-[color:var(--border-strong)]">
                {[0, 1, 2].map((line) => (
                  <span
                    key={line}
                    className="absolute left-0 right-0 h-px bg-[color:var(--border)]"
                    style={{ top: `${line * 33.333}%` }}
                  />
                ))}
                <div className="absolute inset-x-0 bottom-0 top-0 flex items-end justify-around px-3">
                  {weeklyCounts.map((count, index) => (
                    <div
                      key={index}
                      className="relative flex h-full w-12 items-end justify-center"
                      title={`${weekLabels[index]}: ${count} entrenamientos`}
                    >
                      <span
                        className="w-9 rounded-t-[4px] bg-[#181918] dark:bg-[#eeeae2]"
                        style={{
                          height: `${count ? Math.max(8, (count / chartMax) * 68) : 0}px`,
                        }}
                      />
                      <span className="absolute -bottom-5 text-[12px] text-[color:var(--text-muted)]">
                        {weekLabels[index]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="mt-5 border-t border-[color:var(--border)] pt-3">
            <div className="flex h-10 items-center justify-between gap-4">
              <h3 className="text-[24px] font-bold tracking-[-0.045em]">
                Sesiones
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (sortedTrainings.length > 3) {
                    setShowAllSessions((current) => !current);
                  }
                }}
                aria-disabled={sortedTrainings.length <= 3}
                className="inline-flex h-10 items-center gap-1 text-[16px] font-medium"
              >
                {showAllSessions ? "Ver menos" : "Ver todas"}
                <ChevronRight className="h-5 w-5" strokeWidth={1.8} />
              </button>
            </div>
            <div className="divide-y divide-[color:var(--border)] border-b border-[color:var(--border)]">
              {visibleSessions.map((training) => (
                <button
                  key={training._id || training.id}
                  type="button"
                  onClick={() => onOpenTraining(training)}
                  className="grid min-h-[64px] w-full grid-cols-[80px_minmax(0,1fr)_auto_22px] items-center gap-3 py-1 text-left"
                >
                  <img
                    src={activityImageFor(training.routineName)}
                    alt=""
                    className="h-14 w-20 rounded-[10px] object-cover"
                  />
                  <span className="min-w-0">
                    <strong className="block truncate text-[17px] font-semibold uppercase tracking-[-0.02em]">
                      {training.routineName || "Entrenamiento"}
                    </strong>
                    <span className="mt-1 block truncate text-[13px] text-[color:var(--text-muted)]">
                      {historyDateLabel(training.date || training.createdAt)} ·{" "}
                      {compactDuration(
                        training.durationOverrideSeconds ??
                          training.durationSeconds ??
                          0,
                      )}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[color:var(--text-muted)]">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-[#181918] text-white dark:bg-[#eeeae2] dark:text-black">
                      <Check className="h-4 w-4" strokeWidth={2.7} />
                    </span>
                    <span className="hidden min-[430px]:inline">Completado</span>
                  </span>
                  <ChevronRight className="h-5 w-5" strokeWidth={1.8} />
                </button>
              ))}
              {!loading && !visibleSessions.length ? (
                <p className="py-7 text-center text-sm text-[color:var(--text-muted)]">
                  No hay sesiones registradas en los últimos 28 días.
                </p>
              ) : null}
            </div>
          </section>

        </>
      )}

      <div className="flex min-h-[48px] items-center gap-4 border-b border-[color:var(--border)]">
        <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-[color:var(--text-muted)] text-[color:var(--text-muted)]">
          <Check className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="flex-1 text-[15px] font-medium">
          {checkInError ? (
            <span role="alert">No se pudieron cargar los check-ins.</span>
          ) : checkInsLoading ? (
            "Cargando check-ins…"
          ) : (
            `${checkIns?.length || 0} check-ins registrados`
          )}
        </span>
        {checkInError && <Button variant="ghost" onClick={onRetry}>Reintentar</Button>}
      </div>
    </div>
  );
}

const invitationDeadline = new Intl.DateTimeFormat("es-BO", {
  day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", timeZone: "America/La_Paz",
});

const readInvitationLinks = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
};

const storeInvitationLinks = (key, links) => {
  try {
    localStorage.setItem(key, JSON.stringify(links));
  } catch {
    // The newly generated link can still be shared from the open panel.
  }
};

function CoachInvitationPanel({
  invitations,
  loading,
  error,
  busy,
  onClose,
  onCopy,
  onWhatsApp,
  onRevoke,
  onCreate,
  onRetry,
}) {
  return (
    <section className="mt-4 rounded-[22px] border border-[color:var(--border)] bg-[color:var(--card)] p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold tracking-tight">Invitar alumno</h3>
        <Button variant="ghost" size="icon" aria-label="Cerrar invitaciones" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </Button>
      </div>
      <Button className="w-full sm:w-auto" onClick={onCreate} disabled={busy || loading}>
        {busy === "create" ? "Generando…" : "Generar enlace"}
      </Button>
      {loading && <p className="mt-3 text-sm text-[color:var(--text-muted)]" role="status">Cargando invitaciones…</p>}
      {error && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-[color:var(--danger)]" role="status">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>Actualizar invitaciones</Button>
        </div>
      )}
      {!error && !loading && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold">Invitaciones pendientes</h4>
          {!invitations.length && <p className="mt-1 text-sm text-[color:var(--text-muted)]">Todavía no hay enlaces pendientes.</p>}
          {invitations.map((invitation) => (
            <article key={invitation.id} className="mt-3 space-y-2 rounded-xl border border-[color:var(--border)] p-3">
              <p className="text-sm font-medium">
                Vence el {invitationDeadline.format(new Date(invitation.expiresAt))} · Un solo uso
              </p>
              {invitation.invitationUrl ? (
                <>
                  <input
                    readOnly
                    value={invitation.invitationUrl}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="Enlace de invitación"
                    className="w-full min-w-0 truncate rounded-lg bg-[color:var(--surface-subtle)] px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => onCopy(invitation)}>Copiar enlace</Button>
                    <Button variant="outline" size="sm" onClick={() => onWhatsApp(invitation)}>WhatsApp</Button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[color:var(--text-muted)]">El enlace se generó en otro navegador o ya no está disponible aquí.</p>
              )}
              <Button variant="ghost" size="sm" className="!text-[color:var(--danger)]" disabled={busy} onClick={() => onRevoke(invitation)}>
                Revocar invitación
              </Button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function CoachDataError({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="my-5 rounded-2xl border border-red-400 bg-[color:var(--card)] p-5"
    >
      <h2 className="font-semibold">No se pudo actualizar el panel</h2>
      <p className="mt-2 text-sm text-[color:var(--text-muted)]">{message}</p>
      <Button onClick={onRetry} className="mt-4">
        Reintentar carga
      </Button>
    </div>
  );
}

const resolveWeeklyReportWorkload = (report = {}) =>
  (report.workload?.basis?.label && report.workload?.basis?.unit && Number.isFinite(report.workload.current))
    ? report.workload
    : {
    basis: {
      metric: "external_volume",
      label: "Carga externa",
      unit: "kg",
    },
    current: Number(report.current?.volume || 0),
    previous: Number(report.previous?.volume || 0),
    changePercent: report.comparison?.volumePercent ?? null,
  };

const isWeeklyReport = (value) => Boolean(
  typeof value?.athlete?.name === "string" &&
  typeof value.period?.from === "string" &&
  typeof value.period?.to === "string" &&
  typeof value.adherence?.available === "boolean" &&
  Number.isFinite(value.current?.sets) &&
  value.comparison &&
  typeof value.recommendation === "string" &&
  Array.isArray(value.alerts),
);

const comparisonLabel = (value) =>
  typeof value === "number" ? `${value >= 0 ? "+" : ""}${value}% vs. anterior` : "Sin base de comparación";

const reportAdherenceDetail = (report) => {
  if (report.adherence.available) return `${report.adherence.completed}/${report.adherence.target} sesiones`;
  if (report.adherenceBasis === "no_plan") return "Sin plan activo";
  if (report.adherenceBasis === "cycle") return "Ciclo sin días fijos";
  return "Sin sesiones programadas en este periodo";
};

function WeeklyReportPanel({
  report,
  loading,
  error,
  onRefresh,
  onCopy,
  onGenerateDraft,
  draftLoading,
}) {
  if (loading)
    return (
      <OperationLoader
        active
        delayMs={0}
        mode="inline"
        title="Generando informe"
        description="Comparando adherencia, carga y recuperacion."
      />
    );
  if (!report)
    return (
      <section className="border-y border-[color:var(--border)] py-10 text-center">
        <FileText className="mx-auto h-8 w-8 text-[color:var(--text-muted)]" />
        <p className="mt-3 text-sm font-semibold" role={error ? "status" : undefined}>
          {error || "El informe semanal aún no está disponible."}
        </p>
        <Button onClick={onRefresh} className="mt-4">
          {error ? "Reintentar informe" : "Generar informe"}
        </Button>
      </section>
    );
  const workload = resolveWeeklyReportWorkload(report);
  const metrics = [
    [
      "Adherencia",
      report.adherence.available === false
        ? "--"
        : `${report.adherence.percentage}%`,
      reportAdherenceDetail(report),
    ],
    [
      workload.basis.label,
      `${Math.round(workload.current).toLocaleString("es-BO")} ${workload.basis.unit}`,
      comparisonLabel(workload.changePercent),
    ],
    [
      "Series",
      report.current.sets,
      comparisonLabel(report.comparison.setsPercent),
    ],
    [
      "Fuera del plan",
      Number.isFinite(report.outsidePlan) ? report.outsidePlan : "—",
      "Sesiones registradas",
    ],
    [
      "Recuperación",
      Number.isFinite(report.readiness?.score) ? report.readiness.score : "—",
      report.readiness
        ? `${report.readiness.stale ? "Registro anterior" : "Último check-in"} · ${formatDate(report.readiness.dateKey)}`
        : "Sin check-in",
    ],
  ];
  return (
    <section className="mt-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase text-[#181918] dark:text-[#eeeae2]">
            Informe semanal
          </p>
          <h3 className="mt-1 text-xl font-black uppercase">
            {formatDate(report.period.from)} al {formatDate(report.period.to)}
          </h3>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onCopy}>
            <Copy className="mr-2 h-3.5 w-3.5" />
            Copiar
          </Button>
          <Button variant="outline" size="sm" onClick={onRefresh}>
            Actualizar
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {metrics.map(([label, value, detail]) => (
          <article
            key={label}
            className="border border-[color:var(--border)] bg-[color:var(--card)] p-3"
          >
            <p className="text-[10px] font-black uppercase text-[color:var(--text-muted)]">
              {label}
            </p>
            <p className="mt-2 text-xl font-black">{value}</p>
            <p className="mt-1 text-[10px] font-semibold text-[color:var(--text-muted)]">
              {detail}
            </p>
          </article>
        ))}
      </div>
      {Array.isArray(report.missedSessions) && report.missedSessions.length > 0 && (
        <section aria-label="Sesiones sin registrar" className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] px-4 py-3">
          <h3 className="text-sm font-semibold">Sesiones sin registrar</h3>
          <ul className="mt-2 divide-y divide-[color:var(--border)]">
            {report.missedSessions.map((session) => (
              <li key={session.date} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span>{session.focus}</span>
                <time className="shrink-0 text-xs text-[color:var(--text-muted)]" dateTime={session.date}>{formatDate(session.date)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
      <article className="border-l-4 border-[color:var(--accent)] bg-[color:var(--accent)] p-4 text-[color:var(--accent-contrast)]">
        <p className="text-[10px] font-black uppercase text-current/75">
          Recomendacion
        </p>
        <p className="mt-2 text-sm font-bold">{report.recommendation}</p>
      </article>
      {report.alerts.length ? (
        <div className="divide-y divide-[color:var(--border)] border-y border-[color:var(--border)]">
          {report.alerts.filter((alert) => typeof alert?.title === "string" && typeof alert?.detail === "string").map((alert) => (
            <div key={alert.code} className="flex gap-3 py-3">
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${alert.severity === "high" ? "text-red-500" : "text-amber-500"}`}
              />
              <div>
                <p className="text-sm font-black">{alert.title}</p>
                <p className="mt-0.5 text-xs font-semibold text-[color:var(--text-muted)]">
                  {alert.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <Button
        onClick={onGenerateDraft}
        disabled={draftLoading}
        className="h-12 w-full gap-2 text-xs font-black uppercase sm:w-auto"
      >
        <Sparkles className="h-4 w-4" />
        {draftLoading ? "Preparando borrador..." : "Crear borrador asistido"}
      </Button>
    </section>
  );
}

export default function CoachDashboard({
  onNavigate = () => {},
  onSelectCoachAthlete = () => {},
  coachAthlete = null,
  pageId = "trainer",
}) {
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const onSelectCoachAthleteRef = useRef(onSelectCoachAthlete);
  const { routines: availableRoutines } = useRoutines();
  const [planCatalog, setPlanCatalog] = useState({ plans: [], routines: [] });
  const templates = useMemo(() => {
    const userId = String(user?.id || user?._id || "");
    const candidates = [
      ...availableRoutines.filter((routine) => {
        if (user?.role === "Admin") {
          return String(routine.ownerId || userId) === userId;
        }
        return (
          routine.kind === "template" ||
          (!routine.kind &&
            !routine.trainingPlanId &&
            !routine.assignedByCoachId)
        );
      }),
      ...(planCatalog.routines || []),
    ];
    return [
      ...new Map(
        candidates.map((routine) => [
          String(routine.id || routine._id),
          routine,
        ]),
      ).values(),
    ];
  }, [availableRoutines, planCatalog.routines, user]);
  const [athletes, setAthletes] = useState([]);
  const [portfolio, setPortfolio] = useState(null);
  const activeSession = useMemo(() => {
    const snapshot = readActiveTrainingSnapshot();
    return canAccessActiveTraining(snapshot, user, coachAthlete)
      ? snapshot
      : null;
  }, [coachAthlete, user]);
  const activeAthleteId = String(activeSession?.ownerId || "");
  const [selectedId, updateSelectedId] = useState(() => {
    if (activeSession) return activeAthleteId;
    if (pageId !== "coach_athletes" || typeof window === "undefined") {
      return "";
    }
    return window.sessionStorage.getItem("rirfit_coach_selected_athlete") || "";
  });
  const selectedIdRef = useRef(selectedId);
  const pendingPlanRef = useRef(null);
  const [overviewError, setOverviewError] = useState("");
  const [overviewAttempt, setOverviewAttempt] = useState(0);
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState("");
  const [athleteFilter, setAthleteFilter] = useState("all");
  const [athleteSort, setAthleteSort] = useState("priority");
  const [athletePage, setAthletePage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [initialPlanTemplateId, setInitialPlanTemplateId] = useState("");
  const [editingPlan, setEditingPlan] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [planActionId, setPlanActionId] = useState("");
  const [athleteView, setAthleteView] = useState("summary");
  const [planDetailMode, setPlanDetailMode] = useState(false);
  const [latestCheckIn, setLatestCheckIn] = useState(null);
  const [historyTrainings, setHistoryTrainings] = useState([]);
  const [historyCheckIns, setHistoryCheckIns] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [checkInsLoading, setCheckInsLoading] = useState(true);
  const [historyErrors, setHistoryErrors] = useState({});
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [coachWelcome, setCoachWelcome] = useState(() =>
    typeof window !== "undefined"
      ? window.sessionStorage.getItem("rirfit_coach_welcome") === "1"
      : false,
  );
  const [invitations, setInvitations] = useState([]);
  const [invitationLoading, setInvitationLoading] = useState(false);
  const [invitationError, setInvitationError] = useState("");
  const [invitationBusy, setInvitationBusy] = useState("");
  const invitationLinksKey = `rirfit_invitation_links_${user?.id || user?._id || "coach"}`;
  const [reportResult, setReportResult] = useState(null);
  const currentReport = reportResult?.athleteId === selectedId ? reportResult : null;
  const weeklyReport = currentReport?.data || null;
  const [reportLoading, setReportLoading] = useState(false);
  const [reportAttempt, setReportAttempt] = useState(0);
  const [draftLoading, setDraftLoading] = useState(false);
  const [planDraft, setPlanDraft] = useState(null);
  const [intakeReviewOpen, setIntakeReviewOpen] = useState(false);
  const [requestedFollowUp, setRequestedFollowUp] = useState(null);
  const [adherenceRequested, setAdherenceRequested] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [planAssignedNotice, setPlanAssignedNotice] = useState(null);
  const [planToActivate, setPlanToActivate] = useState(null);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [activatingPlan, setActivatingPlan] = useState(false);
  const [activationError, setActivationError] = useState("");
  const [planCreationSource, setPlanCreationSource] = useState("");

  const selectionVersion = useRef(0);
  const setSelectedId = useCallback((id) => {
    if (selectedIdRef.current === id) return;
    selectedIdRef.current = id;
    pendingPlanRef.current = null;
    selectionVersion.current += 1;
    setCreatingPlan(false);
    setEditingPlan(null);
    setPlanDraft(null);
    setDraftLoading(false);
    setIntakeReviewOpen(false);
    setRequestedFollowUp(null);
    setAdherenceRequested(false);
    setPlanDetailMode(false);
    setInitialPlanTemplateId("");
    setPlanAssignedNotice(null);
    setPlanCreationSource("");
    setPlanToActivate(null);
    setPendingStatusChange(null);
    setActivationError("");
    setOverview(null);
    setOverviewError("");
    setAthleteView("summary");
    setSelectedPlanId("");
    setReportResult(null);
    updateSelectedId(id);
  }, []);

  const openAthleteMessages = useCallback((id) => {
    window.sessionStorage.setItem("rirfit_message_peer", String(id));
    onNavigate("coach_messages");
  }, [onNavigate]);

  const openFollowUpDestination = useCallback((destination, athleteId) => {
    if (destination.view === "messages") {
      openAthleteMessages(athleteId);
      return;
    }
    setAthleteView(destination.view);
    setRequestedFollowUp(destination.detail || null);
    setAdherenceRequested(Boolean(destination.adherence));
    if (destination.intake) setIntakeReviewOpen(true);
    if (destination.view === "plan") setSelectedPlanId(String(destination.planId || ""));
  }, [openAthleteMessages]);

  const openAthleteFromNotice = (athleteId, notice) => {
    const id = String(athleteId);
    if (activeAthleteId && id !== activeAthleteId) {
      toast.info("Finaliza o cancela la sesión supervisada antes de abrir otro alumno.");
      return;
    }
    setSelectedId(id);
    openFollowUpDestination(followUpDestination(notice), id);
  };

  useEffect(() => {
    if (pageId !== "coach_athletes" || !selectedId) return;
    try {
      const pending = JSON.parse(window.sessionStorage.getItem(COACH_FOLLOW_UP_INTENT_KEY) || "null");
      window.sessionStorage.removeItem(COACH_FOLLOW_UP_INTENT_KEY);
      if (pending?.athleteId === String(selectedId)) openFollowUpDestination(pending.destination, selectedId);
    } catch {
      // An invalid navigation intent can be ignored.
    }
  }, [openFollowUpDestination, pageId, selectedId]);

  useEffect(() => {
    onSelectCoachAthleteRef.current = onSelectCoachAthlete;
  }, [onSelectCoachAthlete]);

  useEffect(() => {
    if (!coachWelcome || typeof window === "undefined") return;
    window.sessionStorage.removeItem("rirfit_coach_welcome");
  }, [coachWelcome]);

  useEffect(() => {
    if (pageId !== "coach_athletes" || typeof window === "undefined") return;
    window.sessionStorage.removeItem("rirfit_coach_selected_athlete");
  }, [pageId]);

  const loadAthletes = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setLoading(true);
        const data = await api.getCoachPortfolio();
        setPortfolio(data);
        const nextAthletes = Array.isArray(data?.athletes) ? data.athletes : [];
        setAthletes(nextAthletes);
        setOverview((current) => {
          if (!current?.athlete) return current;
          const fresh = nextAthletes.find(
            (athlete) =>
              String(athlete.id || athlete._id) ===
              String(current.athlete.id || current.athlete._id),
          );
          return fresh
            ? {
                ...current,
                athlete: {
                  ...current.athlete,
                  name: fresh.name,
                  profile: { ...current.athlete.profile, ...fresh.profile },
                },
              }
            : current;
        });
        setLoadError("");
      } catch (err) {
        setLoadError(
          err.message ||
            "No se pudieron cargar los alumnos. Inténtalo de nuevo.",
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadAthletes();
    if (user?.role === "Admin") {
      api
        .getCoachPlanCatalog()
        .then((catalog) =>
          setPlanCatalog({
            plans: Array.isArray(catalog?.plans) ? catalog.plans : [],
            routines: Array.isArray(catalog?.routines) ? catalog.routines : [],
          }),
        )
        .catch((err) =>
          toast.error(
            err.message || "No se pudo cargar tu catálogo de planificaciones",
          ),
        );
    } else if (user?.role === "Entrenador") {
      api
        .getPlanTemplates()
        .then((plans) =>
          setPlanCatalog({
            plans: Array.isArray(plans) ? plans : [],
            routines: [],
          }),
        )
        .catch((err) =>
          toast.error(
            err.message || "No se pudieron cargar tus plantillas de planes",
          ),
        );
    } else {
      setPlanCatalog({ plans: [], routines: [] });
    }
  }, [loadAthletes, user?.role, pageId]);

  useEffect(() => {
    let refreshing = false;
    const refresh = async () => {
      if (refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        await loadAthletes({ silent: true });
      } finally {
        refreshing = false;
      }
    };
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadAthletes]);

  const loadInvitations = useCallback(async () => {
    setInvitationLoading(true);
    setInvitationError("");
    try {
      const pending = await api.getCoachInvitations();
      if (!Array.isArray(pending)) throw new Error("Respuesta inválida");
      const available = pending.filter((item) => item?.id && Number.isFinite(Date.parse(item.expiresAt)));
      const savedLinks = readInvitationLinks(invitationLinksKey);
      const activeLinks = Object.fromEntries(
        available.filter((item) => savedLinks[item.id]).map((item) => [item.id, savedLinks[item.id]]),
      );
      storeInvitationLinks(invitationLinksKey, activeLinks);
      setInvitations(available.map((item) => ({ ...item, invitationUrl: activeLinks[item.id] })));
    } catch {
      setInvitationError("No se pudieron cargar las invitaciones pendientes.");
    } finally {
      setInvitationLoading(false);
    }
  }, [invitationLinksKey]);

  useEffect(() => {
    if (inviteOpen) void loadInvitations();
  }, [inviteOpen, loadInvitations]);

  const createInvitation = async () => {
    setInvitationBusy("create");
    try {
      const invitation = await api.createCoachInvitation();
      storeInvitationLinks(invitationLinksKey, {
        ...readInvitationLinks(invitationLinksKey),
        [invitation.id]: invitation.invitationUrl,
      });
      setInvitationError("");
      setInvitations((pending) => [invitation, ...pending]);
    } catch (error) {
      toast.error(error.message || "No pudimos generar el enlace.");
    } finally {
      setInvitationBusy("");
    }
  };

  const copyInvitation = async (invitation) => {
    try {
      await navigator.clipboard.writeText(invitation.invitationUrl);
      toast.success("Enlace copiado");
    } catch {
      toast.error("Selecciona el enlace y cópialo manualmente.");
    }
  };

  const openWhatsAppInvitation = (invitation) => {
    const message = encodeURIComponent(
      `${user?.name || "Tu coach"} te invitó a entrenar en Rirfit. Abre el enlace para aceptar: ${invitation.invitationUrl}`,
    );
    window.open(`https://wa.me/?text=${message}`, "_blank", "noopener,noreferrer");
  };

  const revokeInvitation = async (invitation) => {
    setInvitationBusy(invitation.id);
    try {
      await api.revokeCoachInvitation(invitation.id);
      const links = readInvitationLinks(invitationLinksKey);
      delete links[invitation.id];
      storeInvitationLinks(invitationLinksKey, links);
      setInvitations((pending) => pending.filter((item) => item.id !== invitation.id));
      toast.success("Invitación revocada");
    } catch (error) {
      toast.error(error.message || "No pudimos revocar la invitación.");
    } finally {
      setInvitationBusy("");
    }
  };

  const invitationPanel = inviteOpen && (
    <CoachInvitationPanel
      invitations={invitations}
      loading={invitationLoading}
      error={invitationError}
      busy={invitationBusy}
      onClose={() => setInviteOpen(false)}
      onCopy={copyInvitation}
      onWhatsApp={openWhatsAppInvitation}
      onRevoke={revokeInvitation}
      onCreate={createInvitation}
      onRetry={loadInvitations}
    />
  );

  const releaseAthlete = async () => {
    if (!selectedAthlete || activeSession) return;
    if (
      !window.confirm(
        `${selectedAthlete.name} volverá al modo independiente. Sus datos y rutinas se conservarán.`,
      )
    ) {
      return;
    }
    try {
      await api.releaseCoachAthlete(selectedId);
      setSelectedId("");
      setOverview(null);
      onSelectCoachAthlete(null);
      await loadAthletes({ silent: true });
      toast.success("Atleta desvinculado");
    } catch (err) {
      toast.error(err.message || "No se pudo desvincular al atleta");
    }
  };

  useEffect(() => {
    if (loading || !selectedId) return;
    const stillAssigned = athletes.some(
      (athlete) => String(athlete.id || athlete._id) === String(selectedId),
    );
    if (stillAssigned) return;
    setSelectedId("");
    setOverview(null);
    onSelectCoachAthlete(null);
  }, [athletes, loading, onSelectCoachAthlete, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setOverview(null);
      setSelectedPlanId("");
      setPlanDetailMode(false);
      setInitialPlanTemplateId("");
      setReportResult(null);
      setLatestCheckIn(null);
      setHistoryTrainings([]);
      setHistoryCheckIns([]);
      setIntakeReviewOpen(false);
      setPlanAssignedNotice(null);
      setPlanCreationSource("");
      return;
    }

    let active = true;
    const controller = new AbortController();
    setOverviewError("");
    setLoadingOverview(true);
    api
      .getCoachAthleteOverview(selectedId, { signal: controller.signal })
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setLatestCheckIn(data?.followUpRecords?.checkIns?.[0] || null);
      })
      .catch((err) => {
        if (!active) return;
        setOverview(null);
        setOverviewError(err.message || "No se pudo cargar el perfil del alumno.");
      })
      .finally(() => active && setLoadingOverview(false));
    return () => {
      active = false;
      controller.abort();
    };
  }, [overviewAttempt, selectedId]);

  useEffect(() => {
    if (
      !selectedId ||
      !overview ||
      !["Admin", "Entrenador"].includes(user?.role) ||
      typeof window === "undefined"
    )
      return;
    const wantsAssignment =
      window.sessionStorage.getItem(COACH_PLAN_ASSIGNMENT_KEY) === "1";
    const requestedView = window.sessionStorage.getItem(
      COACH_REQUESTED_VIEW_KEY,
    );
    if (!wantsAssignment && requestedView !== "plan") return;

    window.sessionStorage.removeItem(COACH_PLAN_ASSIGNMENT_KEY);
    window.sessionStorage.removeItem(COACH_REQUESTED_VIEW_KEY);
    setAthleteView("plan");
    setPlanDetailMode(
      window.sessionStorage.getItem("rirfit_coach_plan_detail_active") === "1",
    );
    window.sessionStorage.removeItem("rirfit_coach_plan_detail_active");
    const requestedPlanId = window.sessionStorage.getItem(
      COACH_REQUESTED_PLAN_KEY,
    );
    window.sessionStorage.removeItem(COACH_REQUESTED_PLAN_KEY);
    if (requestedPlanId) setSelectedPlanId(requestedPlanId);
    if (!wantsAssignment) return;
    setInitialPlanTemplateId(
      window.sessionStorage.getItem(COACH_PLAN_TEMPLATE_ASSIGNMENT_KEY) || "",
    );
    window.sessionStorage.removeItem(COACH_PLAN_TEMPLATE_ASSIGNMENT_KEY);
    setEditingPlan(null);
    setPlanDraft(null);
    setCreatingPlan(true);
  }, [overview, selectedId, user?.role]);

  useEffect(() => {
    if (athleteView !== "activity" || !selectedId) return undefined;
    let active = true;
    const to = localDateKey();
    const fromDate = new Date(`${to}T12:00:00`);
    fromDate.setDate(fromDate.getDate() - 27);
    setHistoryLoading(true);
    setCheckInsLoading(true);
    setHistoryErrors({});
    setHistoryTrainings([]);
    setHistoryCheckIns([]);
    api.getTrainings({
      athleteId: selectedId,
      from: localDateKey(fromDate),
      to,
      page: 1,
      limit: 90,
    })
      .then((response) => {
        if (!active) return;
        setHistoryTrainings(Array.isArray(response) ? response : response?.items || []);
      })
      .catch(() => {
        if (active) setHistoryErrors((errors) => ({ ...errors, trainings: true }));
      })
      .finally(() => active && setHistoryLoading(false));

    api.getCheckIns(selectedId)
      .then((response) => {
        if (active) setHistoryCheckIns(response?.checkIns || []);
      })
      .catch(() => {
        if (active) setHistoryErrors((errors) => ({ ...errors, checkIns: true }));
      })
      .finally(() => active && setCheckInsLoading(false));

    return () => {
      active = false;
    };
  }, [athleteView, selectedId, historyAttempt]);

  useEffect(() => {
    if (athleteView !== "insights" || !selectedId) return;
    let active = true;
    setReportLoading(true);
    api
      .getCoachWeeklyReport(selectedId)
      .then((data) => {
        if (!isWeeklyReport(data)) throw new Error("El informe semanal llegó incompleto.");
        if (active) setReportResult({ athleteId: selectedId, data });
      })
      .catch((error) => {
        if (active) setReportResult({ athleteId: selectedId, error: error.message || "No se pudo cargar el informe semanal." });
      })
      .finally(() => active && setReportLoading(false));
    return () => {
      active = false;
    };
  }, [athleteView, selectedId, reportAttempt]);

  const filteredAthletes = useMemo(() => {
    const query = search.trim().toLowerCase();
    const priorityWeight = { high: 0, medium: 1, normal: 2 };
    return athletes
      .filter((athlete) => {
        if (athleteFilter === "attention") {
          return ["high", "medium"].includes(athlete.priority);
        }
        if (athleteFilter === "on_track") {
          return !athlete.priority || athlete.priority === "normal";
        }
        return true;
      })
      .filter(
        (athlete) =>
          !query ||
          `${athlete.name} ${athlete.email}`.toLowerCase().includes(query),
      )
      .sort((left, right) => {
        if (athleteSort === "name") {
          return String(left.name || "").localeCompare(
            String(right.name || ""),
          );
        }
        return (
          (priorityWeight[left.priority] ?? 3) -
            (priorityWeight[right.priority] ?? 3) ||
          String(right.lastTraining?.date || "").localeCompare(
            String(left.lastTraining?.date || ""),
          ) ||
          String(left.name || "").localeCompare(String(right.name || ""))
        );
      });
  }, [athleteFilter, athleteSort, athletes, search]);
  const athletePageSize = 8;
  const currentAthletePage = Math.min(
    athletePage,
    Math.max(1, Math.ceil(filteredAthletes.length / athletePageSize)),
  );
  const visibleAthletes = filteredAthletes.slice(
    (currentAthletePage - 1) * athletePageSize,
    currentAthletePage * athletePageSize,
  );
  const attentionAthletes = athletes.filter((athlete) =>
    ["high", "medium"].includes(athlete.priority),
  ).length;
  const onTrackAthletes = athletes.filter(
    (athlete) => !athlete.priority || athlete.priority === "normal",
  ).length;

  const selectedAthlete = athletes.find(
    (athlete) => (athlete.id || athlete._id) === selectedId,
  );
  const selectedPlan = overview?.plans?.find(
    (plan) => String(plan._id || plan.id) === String(selectedPlanId),
  );
  const orderedPlans = [...(overview?.plans || [])].sort((a, b) => {
    const statusOrder = {
      active: 0,
      scheduled: 1,
      draft: 2,
      paused: 3,
      completed: 4,
      expired: 5,
      cancelled: 6,
    };
    return (
      (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99) ||
      new Date(b.startDate || 0).getTime() -
        new Date(a.startDate || 0).getTime()
    );
  });
  const activePlan =
    selectedPlan ||
    overview?.plans?.find((plan) => plan.status === "active") ||
    overview?.plans?.find((plan) => plan.status === "scheduled") ||
    overview?.plans?.find((plan) => plan.status === "draft") ||
    overview?.plans?.find((plan) => plan.status === "paused") ||
    null;
  const activePlanTimeProgress = activePlan ? getPlanTimeProgress(activePlan) : null;
  const canEditCurrentPlan = activePlan && !["completed", "expired", "cancelled"].includes(activePlan.status);
  const activeTrainingPlan = overview?.plans?.find(
    (plan) => plan.status === "active",
  );
  const summaryPlan = activeTrainingPlan || orderedPlans.find((plan) => plan.status === "scheduled");
  const actionAlerts = selectedAthlete?.alerts || [];
  const markReview = async (plan) => {
    if (reviewSaving) return;
    setReviewSaving(true);
    try {
      await api.markCoachPlanReviewed(selectedId, plan._id || plan.id, plan.review.dueDate);
      setOverviewAttempt((attempt) => attempt + 1);
      void loadAthletes({ silent: true });
      toast.success("Revisión registrada");
    } catch (error) {
      toast.error(error.message || "No se pudo registrar la revisión.");
    } finally {
      setReviewSaving(false);
    }
  };

  const activePlanTrainingDays = (activePlan?.weeklySchedule || []).filter(
    (day) => day.type === "training",
  );
  const missingPlanRoutineCount = activePlanTrainingDays.filter(
    (day) => !day.routineId,
  ).length;
  const currentDayIndex = new Date(`${getLocalPlanDate()}T12:00:00Z`).getUTCDay() || 7;
  const recommendedPlanDay = activeTrainingPlan
    ? activeTrainingPlan.scheduleMode === "fixed"
      ? (activeTrainingPlan.weeklySchedule || []).find(
          (day) =>
            Number(day.dayIndex) === currentDayIndex &&
            day.type === "training" &&
            day.routineId,
        )
      : (activeTrainingPlan.weeklySchedule || [])[
          Number(activeTrainingPlan.cycleProgress?.currentIndex || 0)
        ]
    : null;
  const routineNameById = new Map(
    (overview?.routines || []).map((routine) => [
      String(routine._id || routine.id),
      routine.name,
    ]),
  );
  const trainableRoutines = (overview?.routines || []).filter(
    (routine) =>
      routine.isAvailableForTraining !== false && routine.isArchived !== true,
  );

  const currentScheduledPlan = overview?.plans?.find((plan) => plan.status === "scheduled");
  const activationNotice = (plan) => ({
    title: plan.status === "scheduled" ? "Planificación programada" : "Planificación activa",
    description: plan.status === "scheduled"
      ? `«${plan.name}» comenzará el ${formatPlanStartDate(plan.startDate)}.`
      : `«${plan.name}» ya está disponible en Entrenar.`,
  });

  const savePlan = async (
    payload,
    { activate = false, notifyAthlete = true } = {},
  ) => {
    try {
      const athleteId = selectedId;
      const version = selectionVersion.current;
      const existingPlanId = editingPlan?._id || editingPlan?.id || pendingPlanRef.current;
      const fields = { ...payload, branch: "general" };
      let saved = existingPlanId
        ? await api.updateCoachPlan(athleteId, existingPlanId, fields)
        : await api.createCoachPlan(athleteId, fields);
      if (selectionVersion.current !== version) return saved;
      const planId = String(saved._id || saved.id);
      pendingPlanRef.current = planId;
      if (activate) {
        saved = await api.updateCoachPlanStatus(athleteId, planId, "active", notifyAthlete);
      }
      if (selectionVersion.current !== version) return saved;
      pendingPlanRef.current = null;
      setSelectedPlanId(planId);
      setOverviewAttempt((attempt) => attempt + 1);
      void loadAthletes({ silent: true });
      setCreatingPlan(false);
      setEditingPlan(null);
      setPlanDraft(null);
      setPlanCreationSource("");
      if (activate) {
        setAthleteView("summary");
        setPlanDetailMode(false);
        setPlanAssignedNotice(activationNotice(saved));
      } else if (saved.status === "draft") {
        setAthleteView("plan");
      }
      const notice = activate ? activationNotice(saved) : {
        title: "Planificación guardada",
        description: `«${saved.name}» quedó como ${PLAN_STATUS_LABELS[saved.status]?.toLowerCase() || "plan guardado"}.`,
      };
      toast.success(notice.title, { description: notice.description });
      return saved;
    } catch (err) {
      toast.error(err.message || "No se pudo crear el plan");
      throw err;
    }
  };

  const updatePlanStatus = async (plan, status) => {
    const version = selectionVersion.current;
    if (status === "active") {
      if (activatingPlan) return;
      setActivatingPlan(true);
      setActivationError("");
    }
    try {
      const saved = await api.updateCoachPlanStatus(
        selectedId,
        plan._id || plan.id,
        status,
      );
      if (selectionVersion.current !== version) return;
      setOverviewAttempt((attempt) => attempt + 1);
      void loadAthletes({ silent: true });
      if (status === "active") {
        const notice = activationNotice(saved);
        setPlanToActivate(null);
        setPlanAssignedNotice(notice);
        toast.success(notice.title, { description: notice.description });
      } else {
        toast.success(status === "completed" ? "Plan finalizado" : "Plan desactivado");
      }
      return true;
    } catch (error) {
      if (selectionVersion.current !== version) return;
      if (status === "active") setActivationError(error.message || "No se pudo activar el plan.");
      else toast.error(error.message || "No se pudo actualizar el plan");
    } finally {
      if (status === "active") setActivatingPlan(false);
    }
  };

  const removeCoachPlan = async (plan) => {
    const planId = String(plan._id || plan.id);
    if (planActionId) return;
    const deletesPermanently = plan.status === "draft";
    const confirmation = deletesPermanently
      ? `¿Eliminar definitivamente ${plan.name}? Sus rutinas sin historial también se eliminarán.`
      : `Archivar ${plan.name}? Dejara de aparecer entre las planificaciones disponibles.`;
    if (!window.confirm(confirmation)) return;

    setPlanActionId(planId);
    try {
      const result = await api.deleteCoachPlan(selectedId, planId);
      setOverview(await api.getCoachAthleteOverview(selectedId));
      setSelectedPlanId("");
      await loadAthletes({ silent: true });
      toast.success(
        result.disposition === "deleted"
          ? "Planificación eliminada"
          : "Plan archivado",
        {
          description:
            result.disposition === "deleted"
              ? "La planificación inactiva y sus rutinas asociadas fueron eliminadas."
              : "El historial registrado se mantiene disponible.",
        },
      );
    } catch (err) {
      toast.error(err.message || "No se pudo retirar el plan");
    } finally {
      setPlanActionId("");
    }
  };

  const renderPlanActions = (plan, { mobile = false } = {}) => {
    if (["completed", "expired", "cancelled"].includes(plan.status)) return null;
    const missingRoutines = plan.weeklySchedule?.some(
      (day) => day.type === "training" && !day.routineId,
    );
    return (
      <details className="overflow-menu relative shrink-0">
        <summary
          className={mobile
            ? "flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 rounded-xl border border-[color:var(--border)] px-3 text-sm font-medium [&::-webkit-details-marker]:hidden"
            : "overflow-menu-trigger touch-manipulation cursor-pointer list-none [&::-webkit-details-marker]:hidden"}
          aria-label="Opciones del plan"
          title="Opciones del plan"
        >
          {mobile ? <>Acciones <ChevronDown size={16} aria-hidden="true" /></> : <MoreVertical className="h-5 w-5" aria-hidden="true" />}
        </summary>
        <div className="overflow-menu-panel absolute right-0 top-12 z-50 w-60 max-w-[calc(100vw-3rem)]">
          {!mobile ? (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget
                  .closest("details")
                  ?.removeAttribute("open");
                setEditingPlan(plan);
              }}
              className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-bold hover:bg-[color:var(--bg)]"
            >
              <Pencil className="h-4 w-4" /> Editar plan
            </button>
          ) : null}
          {["draft", "paused"].includes(
            plan.status,
          ) ? (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget
                  .closest("details")
                  ?.removeAttribute("open");
                if (missingRoutines) {
                  setEditingPlan(plan);
                  return;
                }
                setActivationError("");
                setPlanToActivate(plan);
              }}
              className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-bold hover:bg-[color:var(--bg)]"
            >
              <Play className="h-4 w-4" />
              {missingRoutines
                ? "Completar rutinas"
                : String(plan.startDate).slice(0, 10) > getLocalPlanDate()
                  ? "Programar planificación"
                  : "Activar planificación"}
            </button>
          ) : null}
          {["active", "scheduled"].includes(
            plan.status,
          ) ? (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget
                  .closest("details")
                  ?.removeAttribute("open");
                setPendingStatusChange({ plan, status: "paused" });
              }}
              className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-bold hover:bg-[color:var(--bg)]"
            >
              <PauseCircle className="h-4 w-4" />
              Desactivar planificación
            </button>
          ) : null}
          {plan.status === "active" ? (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget
                  .closest("details")
                  ?.removeAttribute("open");
                setPendingStatusChange({ plan, status: "completed" });
              }}
              className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-bold text-[color:var(--text)] hover:bg-[color:var(--surface-subtle)]"
            >
              <CheckCircle2 className="h-4 w-4" />{" "}
              Finalizar plan
            </button>
          ) : null}
          {["draft", "scheduled", "paused"].includes(
            plan.status,
          ) ? (
            <button
              type="button"
              disabled={Boolean(planActionId)}
              onClick={(event) => {
                event.currentTarget
                  .closest("details")
                  ?.removeAttribute("open");
                removeCoachPlan(plan);
              }}
              className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-500/10"
            >
              <Trash2 className="h-4 w-4" />
              {plan.status === "draft"
                ? "Eliminar planificación"
                : "Archivar plan"}
            </button>
          ) : null}
        </div>
      </details>
    );
  };

  const startTraining = (requestedPlanDay) => {
    const intendedPlanDay = (activeTrainingPlan?.weeklySchedule || []).find(
      (day) =>
        day.type === "training" &&
        String(day.routineId || "") ===
          String(requestedPlanDay?.routineId || "") &&
        (requestedPlanDay?.slotId
          ? String(day.slotId || "") === String(requestedPlanDay.slotId)
          : Number(day.dayIndex) === Number(requestedPlanDay?.dayIndex)),
    );
    if (
      !selectedAthlete ||
      !intendedPlanDay?.routineId ||
      !trainableRoutines.some(
        (routine) =>
          String(routine._id || routine.id) ===
          String(intendedPlanDay.routineId),
      )
    )
      return;
    const selected = onSelectCoachAthlete({
      id: selectedId,
      name: selectedAthlete.name,
      email: selectedAthlete.email,
    });
    if (selected === false) {
      toast.info("Ya existe una sesión supervisada en curso", {
        description: "Finalízala o cancélala antes de cambiar de atleta.",
      });
      return;
    }
    storeCoachRoutineIntent(activeTrainingPlan, intendedPlanDay);
    toast.success("Sesión preparada", {
      description: `Registrarás el entrenamiento de ${selectedAthlete.name}.`,
    });
    onNavigate("registrar");
  };

  const openHistoryTraining = (training) => {
    const trainingId = training?._id || training?.id;
    if (!selectedAthlete || !trainingId) return;
    const selected = onSelectCoachAthlete({
      id: selectedId,
      name: selectedAthlete.name,
      email: selectedAthlete.email,
    });
    if (selected === false) {
      toast.info("Ya existe una sesión supervisada en curso", {
        description: "Finalízala o cancélala antes de cambiar de alumno.",
      });
      return;
    }
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
      localStorage.setItem("view_training_id", trainingId);
      if (training.date) {
        localStorage.setItem("view_training_date", training.date);
      }
    }
    onNavigate("registrar", { trainingView: true });
  };

  const copyWeeklyReport = async () => {
    if (!weeklyReport) return;
    const workload = resolveWeeklyReportWorkload(weeklyReport);
      const text = [
      `Informe semanal - ${weeklyReport.athlete.name}`,
      `${weeklyReport.period.from} al ${weeklyReport.period.to}`,
      weeklyReport.adherence.available === false
        ? `Adherencia: ${reportAdherenceDetail(weeklyReport)}`
        : `Adherencia: ${weeklyReport.adherence.percentage}% (${weeklyReport.adherence.completed}/${weeklyReport.adherence.target})`,
      `${workload.basis.label}: ${Math.round(workload.current).toLocaleString("es-BO")} ${workload.basis.unit} · ${comparisonLabel(workload.changePercent)}`,
      `Sesiones fuera del plan: ${weeklyReport.outsidePlan ?? "—"}`,
      `Series: ${weeklyReport.current.sets}`,
      `Recomendacion: ${weeklyReport.recommendation}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Informe copiado");
    } catch {
      toast.error("No se pudo copiar el informe");
    }
  };

  const generatePlanDraft = async () => {
    if (!selectedId || draftLoading) return;
    const athleteId = selectedId;
    const version = selectionVersion.current;
    try {
      setDraftLoading(true);
      const result = await api.generateCoachPlanDraft(
        athleteId,
        activeTrainingPlan?.frequencyTarget || 3,
      );
      if (selectionVersion.current !== version) return;
      setPlanDraft(result);
      setCreatingPlan(true);
      toast.success("Borrador preparado", {
        description:
          result.rationale?.[0] ||
          "Revisa y ajusta la propuesta antes de guardarla.",
      });
    } catch (err) {
      if (selectionVersion.current !== version) return;
      toast.error(err.message || "No se pudo preparar el borrador");
    } finally {
      if (selectionVersion.current === version) setDraftLoading(false);
    }
  };

  const reportPanel = (
    <WeeklyReportPanel
      report={weeklyReport}
      loading={reportLoading}
      error={currentReport?.error}
      onRefresh={() => setReportAttempt((attempt) => attempt + 1)}
      onCopy={copyWeeklyReport}
      onGenerateDraft={generatePlanDraft}
      draftLoading={draftLoading}
    />
  );

  if (!loading && loadError && !athletes.length) {
    return (
      <main className="mx-auto w-full max-w-4xl pb-24 text-[color:var(--text)]">
        <h1 className="app-page-title">
          {pageId === "trainer" ? "Inicio coach" : "Mis alumnos"}
        </h1>
        <CoachDataError message={loadError} onRetry={() => loadAthletes()} />
      </main>
    );
  }

  if (pageId === "trainer" && ["Admin", "Entrenador"].includes(user?.role)) {
    return (
      <CoachHome
        athletes={athletes}
        portfolio={portfolio}
        loading={loading}
        profile={profile}
        describeAthlete={athleteListDetail}
        errorContent={
          loadError ? (
            <CoachDataError
              message={loadError}
              onRetry={() => loadAthletes()}
            />
          ) : null
        }
        onReload={() => loadAthletes()}
        user={user}
        onInvite={() => {
          setInviteOpen((current) => !current);
          setCoachWelcome(false);
        }}
        invitationPanel={invitationPanel}
        onNavigate={onNavigate}
        onOpenAthlete={(athleteId, notice) => {
          if (activeAthleteId && String(athleteId) !== activeAthleteId) {
            toast.info("Finaliza o cancela la sesión supervisada antes de abrir otro alumno.");
            return;
          }
          const destination = followUpDestination(notice);
          if (destination.view === "messages") {
            openAthleteMessages(athleteId);
            return;
          }
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem(COACH_FOLLOW_UP_INTENT_KEY, JSON.stringify({
              athleteId: String(athleteId), destination,
            }));
            window.sessionStorage.setItem(
              "rirfit_coach_selected_athlete",
              String(athleteId),
            );
          }
          onNavigate("coach_athletes");
        }}
      />
    );
  }

  return (
    <main className="coach-directory dashboard-shell routines-shell mx-auto w-full max-w-[1440px] pb-24 text-[color:var(--text)] sm:pb-12">
      {!selectedId ? (
        <header className="flex items-center justify-between gap-4 app-page-header lg:hidden">
          <h1 className="app-page-title">
            Alumnos
          </h1>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => loadAthletes()}
              disabled={loading}
              aria-label="Actualizar alumnos"
              className="grid h-11 w-8 place-items-center text-[color:var(--text-muted)]"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
            </button>
            <CoachNotifications
              athletes={athletes}
              onOpenAthlete={openAthleteFromNotice}
            />
            <button
              type="button"
              onClick={() => onNavigate("perfil")}
              className="rounded-full ring-offset-2 ring-offset-[color:var(--bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--text)]"
              aria-label="Abrir perfil"
            >
              <ProfileAvatar
                photoId={profile?.avatarPhotoId || user?.profile?.avatarPhotoId}
                avatarId={profile?.avatarId || user?.profile?.avatarId}
                gender={profile?.gender || user?.profile?.gender}
                name={user?.name}
                className="h-12 w-12 rounded-full border border-[color:var(--border)] bg-[color:var(--card)] text-sm font-semibold"
              />
            </button>
          </div>
        </header>
      ) : null}

      <header
        className={`app-page-header hidden items-end justify-between gap-4 border-b border-[color:var(--border)] pb-4 ${selectedId ? "" : "lg:flex"}`}
      >
        <div>
          <p className="text-[10px] font-black uppercase text-[#181918] dark:text-[#eeeae2]">
            Coach · {athletes.length}{" "}
            {athletes.length === 1 ? "atleta" : "atletas"}
          </p>
          <h1 className="app-page-title">
            Mis atletas
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadAthletes()}
            disabled={loading}
            aria-label="Actualizar alumnos"
            className="grid h-11 w-11 place-items-center text-[color:var(--text-muted)]"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
          <CoachNotifications athletes={athletes} onOpenAthlete={openAthleteFromNotice} />
          <Button
            variant="outline"
            className="h-11 gap-2 rounded-md px-3 text-xs font-black uppercase dark:rounded-[3px]"
            onClick={() => setInviteOpen((current) => !current)}
          >
            <Link2 className="h-4 w-4" />
            <span className="sm:hidden">Invitar</span>
            <span className="hidden sm:inline">Invitar atleta</span>
          </Button>
        </div>
      </header>

      {!selectedId ? (
        <section className="mt-4 px-1 lg:hidden">
          <div className="grid grid-cols-[minmax(0,1fr)_48px] gap-2">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--text-muted)]"
                strokeWidth={1.7}
              />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setAthletePage(1);
                }}
                placeholder="Buscar alumno"
                aria-label="Buscar alumno"
                className="h-12 w-full rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] pl-10 pr-3 text-[14px] font-normal outline-none placeholder:text-[color:var(--text-muted)] focus:border-[color:var(--border-strong)]"
              />
            </label>
            <button
              type="button"
              onClick={() => setInviteOpen((current) => !current)}
              className="grid h-12 w-12 place-items-center rounded-xl bg-[#181918] text-white transition-transform active:scale-95 dark:bg-[#f2f1ec] dark:text-[#151515]"
              aria-label="Invitar alumno"
            >
              <Plus className="h-6 w-6" strokeWidth={1.7} />
            </button>
          </div>

          <div
            className="mt-4 grid grid-cols-3 gap-2"
            role="group"
            aria-label="Filtrar alumnos"
          >
            {[
              { id: "all", label: "Todos", count: athletes.length },
              { id: "attention", label: "Atención", count: attentionAthletes },
              { id: "on_track", label: "Sin alertas", count: onTrackAthletes },
            ].map((filter) => {
              const selected = athleteFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setAthleteFilter(filter.id);
                    setAthletePage(1);
                  }}
                  className={`flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-2 text-[13px] transition-all active:scale-[0.98] ${
                    selected
                      ? "bg-[#181918] font-semibold text-white shadow-[0_8px_20px_rgba(20,20,20,0.12)] dark:bg-[#f2f1ec] dark:text-[#151515]"
                      : "bg-[color:var(--surface-subtle)] font-medium text-[color:var(--text-muted)]"
                  }`}
                >
                  <span className="truncate">{filter.label}</span>
                  <span
                    className={
                      selected
                        ? "text-white/70 dark:text-black/55"
                        : "text-[color:var(--text-muted)]"
                    }
                  >
                    {filter.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {coachWelcome ? (
        <section className="mt-4 overflow-hidden rounded-[22px] bg-[#181918] px-5 py-5 text-white shadow-[0_22px_55px_rgba(0,0,0,0.16)] dark:bg-[#eeeae2] dark:text-black sm:px-6 sm:py-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <span className="grid h-10 w-10 place-items-center rounded-full border border-current/20 bg-white/10 dark:bg-black/5">
                <Sparkles className="h-4 w-4" />
              </span>
              <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-current/60">
                Tu espacio profesional está listo
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
                Empieza con tu primer alumno.
              </h2>
              <p className="mt-2 text-sm font-normal leading-6 text-current/70">
                Comparte un enlace de invitación para que el alumno se registre
                y se una a tu equipo.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:min-w-48">
              <button
                type="button"
                onClick={() => {
                  setInviteOpen(true);
                  setCoachWelcome(false);
                }}
                className="h-11 rounded-full bg-white px-5 text-xs font-bold text-black dark:bg-black dark:text-white"
              >
                Invitar alumno
              </button>
              <button
                type="button"
                onClick={() => setCoachWelcome(false)}
                className="h-11 rounded-full border border-current/25 px-5 text-xs font-bold"
              >
                Explorar mi panel
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {invitationPanel}

      {loadError ? (
        <CoachDataError message={loadError} onRetry={() => loadAthletes()} />
      ) : null}
      {loading ? (
        <div className="min-h-72 border-y border-[color:var(--border)]">
          <OperationLoader
            active
            delayMs={0}
            mode="inline"
            title="Cargando atletas"
            description="Sincronizando atletas vinculados y asignaciones."
          />
        </div>
      ) : !athletes.length ? (
        <section className="grid min-h-96 place-items-center text-center">
          <div className="max-w-sm">
            <Users className="theme-accent-text mx-auto h-10 w-10" />
            <h2 className="mt-4 text-xl font-black">Aún no tienes atletas</h2>
            <p className="mt-2 text-sm font-semibold text-[color:var(--text-muted)]">
              Comparte un enlace de invitación. El alumno podrá registrarse y
              aparecerá aquí cuando acepte unirse a tu equipo.
            </p>
            <Button className="mt-5 gap-2" onClick={() => setInviteOpen(true)}>
              <Link2 className="h-4 w-4" /> Invitar alumno
            </Button>
          </div>
        </section>
      ) : (
        <div className="mt-3 grid gap-5 lg:mt-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:gap-7">
          <aside
            className={`${selectedId ? "hidden lg:block" : "block"} lg:sticky lg:top-4 lg:h-[calc(100dvh-7rem)] lg:border-r lg:border-[color:var(--border)] lg:pr-4`}
          >
            <div className="lg:hidden">
              <div className="mb-4 flex items-center justify-between gap-4 px-1">
                <h2 className="min-w-0 truncate text-[20px] font-semibold tracking-[-0.03em]">
                  {athleteFilter === "attention"
                    ? "Requieren atención"
                    : athleteFilter === "on_track"
                      ? "Alumnos sin alertas"
                      : "Todos los alumnos"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setAthletePage(1);
                    setAthleteSort((current) =>
                      current === "priority" ? "name" : "priority",
                    );
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[color:var(--surface-subtle)]"
                  aria-label={
                    athleteSort === "priority"
                      ? "Ordenar alfabéticamente"
                      : "Ordenar por prioridad"
                  }
                  title={
                    athleteSort === "priority"
                      ? "Ordenar alfabéticamente"
                      : "Ordenar por prioridad"
                  }
                >
                  <ListFilter className="h-6 w-6" strokeWidth={1.7} />
                  <ArrowDown className="-ml-1 h-5 w-5" strokeWidth={1.8} />
                </button>
              </div>
              <div className="coach-directory-list">
                {visibleAthletes.map((athlete) => {
                  const id = athlete.id || athlete._id;
                  return (
                    <MobileAthleteCard
                      key={id}
                      athlete={athlete}
                      blocked={
                        Boolean(activeAthleteId) &&
                        String(id) !== activeAthleteId
                      }
                      onClick={() => {
                        if (activeAthleteId && String(id) !== activeAthleteId) {
                          toast.info("Hay una sesión supervisada en curso", {
                            description:
                              "Finalízala o cancélala antes de abrir otro alumno.",
                          });
                          return;
                        }
                        setSelectedId(id);
                      }}
                    />
                  );
                })}
                {!filteredAthletes.length ? (
                  <div className="rounded-[22px] border border-[color:var(--border)] bg-[color:var(--card)] px-5 py-10 text-center">
                    <p className="text-base font-semibold">Sin coincidencias</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Prueba otro nombre o cambia el filtro.
                    </p>
                  </div>
                ) : null}
              </div>
              <CoachPagination
                count={filteredAthletes.length}
                page={currentAthletePage}
                pageSize={athletePageSize}
                onChange={setAthletePage}
              />
            </div>

            <div className="hidden lg:block">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[11px] font-black uppercase text-[color:var(--text-muted)]">
                  Seleccionar atleta
                </p>
                <span className="text-xs font-black">
                  {filteredAthletes.length}
                </span>
              </div>
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--text-muted)]" />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setAthletePage(1);
                  }}
                  placeholder="Buscar atleta"
                  className="theme-accent-focus h-11 w-full rounded-md border border-[color:var(--border)] bg-[color:var(--card)] pl-10 pr-3 text-sm font-semibold outline-none dark:rounded-[3px]"
                />
              </label>
              <div className="mt-2 max-h-[calc(100dvh-11rem)] space-y-1 overflow-y-auto pr-1">
                {visibleAthletes.map((athlete) => {
                  const id = athlete.id || athlete._id;
                  return (
                    <AthleteRow
                      key={id}
                      athlete={athlete}
                      selected={selectedId === id}
                      blocked={
                        Boolean(activeAthleteId) &&
                        String(id) !== activeAthleteId
                      }
                      onClick={() => {
                        if (activeAthleteId && String(id) !== activeAthleteId) {
                          toast.info("Hay una sesión supervisada en curso", {
                            description:
                              "Finalízala o cancélala antes de abrir otro atleta.",
                          });
                          return;
                        }
                        setSelectedId(id);
                      }}
                    />
                  );
                })}
                {!filteredAthletes.length ? (
                  <div className="border-y border-[color:var(--border)] py-8 text-center">
                    <p className="text-sm font-black">Sin coincidencias</p>
                    <p className="mt-1 text-xs font-semibold text-[color:var(--text-muted)]">
                      Busca por nombre o correo.
                    </p>
                  </div>
                ) : null}
              </div>
              <CoachPagination
                count={filteredAthletes.length}
                page={currentAthletePage}
                pageSize={athletePageSize}
                onChange={setAthletePage}
              />
            </div>
          </aside>

          {!selectedId ? (
            <div className="hidden lg:block">
              <PortfolioOverview
                portfolio={portfolio}
                onSelectAthlete={setSelectedId}
              />
            </div>
          ) : overviewError && !loadingOverview ? (
            <div>
              <Button variant="ghost" onClick={() => setSelectedId("")}>Volver a alumnos</Button>
              <CoachDataError
                message={overviewError}
                onRetry={() => setOverviewAttempt((attempt) => attempt + 1)}
              />
            </div>
          ) : loadingOverview || !overview ? (
            <div className="min-h-96 border-y border-[color:var(--border)]">
              <OperationLoader
                active
                delayMs={0}
                mode="inline"
                title="Cargando progreso"
                description="Consultando planificacion, actividad y metricas del atleta."
              />
            </div>
          ) : (
            <section className="coach-athlete-profile min-w-0">
              <CoachAthleteHeader
                athlete={overview.athlete}
                goal={goalLabel(overview.athlete.profile?.goal)}
                lastTraining={
                  overview.recentTrainings?.[0]?.date ||
                  overview.athlete.lastTraining?.date
                }
                activeSession={activeSession}
                title={planDetailMode ? "Plan del alumno" : "Perfil del alumno"}
                planDetail={planDetailMode}
                onBack={() => {
                  if (planDetailMode) {
                    setPlanDetailMode(false);
                    onNavigate("rutinas");
                  } else {
                    setSelectedId("");
                    if (!activeSession) onSelectCoachAthlete(null);
                  }
                }}
                onMessage={() => openAthleteMessages(selectedId)}
                onEditPlan={athleteView === "plan" && selectedPlan ? undefined : () => {
                  if (canEditCurrentPlan) setEditingPlan(activePlan);
                  else setCreatingPlan(true);
                }}
                hideMobilePlanAction={athleteView === "plan"}
                planActionLabel={canEditCurrentPlan ? "Editar plan" : "Crear plan"}
                onRelease={releaseAthlete}
              />

              <div
                className={`athlete-profile-tabs ${planDetailMode ? "max-lg:hidden" : ""}`}
                role="tablist"
                aria-label="Informacion del alumno"
              >
                {[
                  { id: "summary", label: "Resumen" },
                  { id: "plan", label: "Plan" },
                  { id: "insights", label: "Seguimiento" },
                  { id: "activity", label: "Historial" },
                ].map((item) => (
                  <button
                    type="button"
                    role="tab"
                    key={item.id}
                    aria-selected={athleteView === item.id}
                    onClick={() => {
                      setAdherenceRequested(false);
                      setAthleteView(item.id);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {athleteView === "summary" && actionAlerts.length > 0 && (
                <section aria-label="Por revisar" className="mt-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-4">
                  <h2 className="text-base font-semibold">Por revisar</h2>
                  <ul className="mt-2 divide-y divide-[color:var(--border)]">
                    {actionAlerts.map((alert) => (
                      <li key={`${alert.code || alert.title}-${alert.entityId || alert.planId || ""}`}>
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-sm"
                          onClick={() => {
                            const destination = followUpDestination(alert);
                            openFollowUpDestination(
                              destination.view === "summary" && !destination.intake ? { view: "activity" } : destination,
                              selectedId,
                            );
                          }}
                        >
                          <span className="min-w-0">
                            <span className="block font-medium">{alert.title}</span>
                            {alert.detail && <span className="mt-0.5 block text-xs text-[color:var(--text-muted)]">{alert.detail}</span>}
                          </span>
                          <ChevronRight className="shrink-0" size={16} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {athleteView === "summary" ? (
                <>
                  {planAssignedNotice ? (
                    <div className="mt-4 flex items-center gap-3 rounded-[18px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 text-[color:var(--text)]">
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <strong className="block text-sm font-semibold">
                          {planAssignedNotice.title}
                        </strong>
                        <span className="mt-1 block truncate text-xs opacity-75">
                          {planAssignedNotice.description}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlanAssignedNotice(null)}
                        className="grid h-9 w-9 place-items-center rounded-full"
                        aria-label="Cerrar aviso"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                  <CoachAthleteSummary
                    overview={overview}
                    activePlan={summaryPlan}
                    activePlanTimeProgress={summaryPlan ? getPlanTimeProgress(summaryPlan) : null}
                    recommendedPlanDay={recommendedPlanDay}
                    routineNameById={routineNameById}
                    latestCheckIn={latestCheckIn}
                    activityImageFor={activityImageFor}
                    onOpenNutrition={() => {
                      onSelectCoachAthlete({
                        id: String(selectedId),
                        name: overview.athlete.name,
                      });
                      onNavigate("nutricion");
                    }}
                    onOpenPlan={() => setAthleteView("plan")}
                    onOpenHistory={() => setAthleteView("activity")}
                    onReviewIntake={() => setIntakeReviewOpen(true)}
                    onCreatePlan={() => setCreatingPlan(true)}
                  />
                </>
              ) : null}

              {athleteView === "plan" ? (
                <>
                  {activePlan?.review?.inWindow && (
                    <section aria-label="Revisión de planificación" className="my-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--border)] p-3">
                      <p className="text-sm font-medium">
                        {activePlan.review.daysRemaining < 0 ? "Revisión atrasada" : "Revisión programada"} · {shortPlanDate(activePlan.review.dueDate)}
                      </p>
                      <Button variant="outline" size="sm" disabled={reviewSaving} onClick={() => markReview(activePlan)}>
                        {reviewSaving ? "Registrando…" : "Marcar como revisada"}
                      </Button>
                    </section>
                  )}
                  <MobileAthletePlanView
                    overview={overview}
                    activePlan={activePlan}
                    activePlanTimeProgress={activePlanTimeProgress}
                    detailMode={planDetailMode}
                    onCreatePlan={() => setCreatingPlan(true)}
                    planControls={(
                      <div className="relative mt-3 space-y-3">
                        {canEditCurrentPlan && (
                          <div className="grid grid-cols-2 gap-2">
                            <Button className="min-h-11 rounded-xl" onClick={() => setEditingPlan(activePlan)}>Editar plan</Button>
                            {renderPlanActions(activePlan, { mobile: true })}
                          </div>
                        )}
                        {orderedPlans.length > 0 && (
                          <details className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] px-3">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                              Ver planificaciones <ChevronDown size={16} aria-hidden="true" />
                            </summary>
                            <ul className="divide-y divide-[color:var(--border)] border-t border-[color:var(--border)]">
                              {orderedPlans.map((plan) => {
                                const id = String(plan._id || plan.id);
                                const isSelected = id === String(activePlan?._id || activePlan?.id || "");
                                return (
                                  <li key={id}>
                                    <button type="button" aria-current={isSelected ? "true" : undefined} onClick={() => setSelectedPlanId(id)} className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm ${isSelected ? "bg-[color:var(--surface-subtle)]" : ""}`}>
                                      <span className="min-w-0 break-words font-medium">{plan.name}</span>
                                      <Badge variant={plan.status}>{PLAN_STATUS_LABELS[plan.status] || plan.status}</Badge>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                            {activePlan && <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => setCreatingPlan(true)}>Nueva planificación</button>}
                          </details>
                        )}
                      </div>
                    )}
                    onOpenRoutine={(day) => startTraining(day)}
                  />
                  <div className="hidden lg:block">
                    <section className="mt-5 flex items-center justify-between gap-3 border-b border-[color:var(--border)] pb-3">
                      <div className="min-w-0">
                        <p className="theme-accent-text text-[11px] font-black uppercase">
                          {selectedPlanId
                            ? "Detalle de planificación"
                            : "Programas del atleta"}
                        </p>
                        <h3 className="mt-1 truncate text-xl font-black">
                          {selectedPlanId
                            ? activePlan?.name
                            : "Planificaciones"}
                        </h3>
                        {!selectedPlanId && orderedPlans.length ? (
                          <p className="mt-1 text-xs font-semibold text-[color:var(--text-muted)]">
                            {orderedPlans.length}{" "}
                            {orderedPlans.length === 1
                              ? "planificación"
                              : "planificaciones"}
                          </p>
                        ) : null}
                      </div>
                      {selectedPlanId ? (
                        <button
                          type="button"
                          onClick={() => setSelectedPlanId("")}
                          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-[color:var(--border)] bg-[color:var(--card)] px-3 text-xs font-black uppercase dark:rounded-[3px]"
                        >
                          <ArrowLeft className="h-4 w-4" /> Todas
                        </button>
                      ) : (
                        <Button
                          className="h-11 shrink-0 gap-2 rounded-md px-3 text-xs font-black uppercase dark:rounded-[3px]"
                          onClick={() => setCreatingPlan(true)}
                        >
                          <CalendarPlus className="h-4 w-4" /> Nueva
                        </Button>
                      )}
                    </section>

                    {!selectedPlanId && orderedPlans.length ? (
                      <section className="athlete-plan-catalog">
                        {orderedPlans.map((plan) => {
                          const id = String(plan._id || plan.id);
                          const trainingDays = (
                            plan.weeklySchedule || []
                          ).filter((day) => day.type === "training");
                          const configured = trainingDays.filter(
                            (day) => day.routineId,
                          ).length;
                          const progress = getPlanTimeProgress(plan);
                          return (
                            <AthletePhotoCard
                              key={id}
                              image="/images/daily-plan-ready-card.webp"
                              eyebrow={
                                PLAN_STATUS_LABELS[plan.status] || plan.status
                              }
                              title={plan.name}
                              description={`${plan.durationWeeks} semanas · ${configured}/${trainingDays.length} rutinas`}
                              onClick={() => setSelectedPlanId(id)}
                              className="athlete-plan-catalog-card"
                            >
                              <span
                                className="athlete-photo-card__progress"
                                role="progressbar"
                                aria-label={`Progreso temporal de ${plan.name}`}
                                aria-valuenow={progress.percentage}
                                aria-valuemin={0}
                                aria-valuemax={100}
                              >
                                <i
                                  style={{ width: `${progress.percentage}%` }}
                                />
                              </span>
                            </AthletePhotoCard>
                          );
                        })}
                      </section>
                    ) : null}

                    {activePlan && selectedPlanId ? (
                      <section className="mt-4 border-y border-[color:var(--border)] py-5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <Badge variant={activePlan.status}>
                              {PLAN_STATUS_LABELS[activePlan.status] ||
                                activePlan.status}
                            </Badge>
                            <p className="mt-1 text-xs font-semibold text-[color:var(--text-muted)]">
                              {activePlan.goal} · {activePlan.durationWeeks}{" "}
                              semanas ·{" "}
                              {activePlan.scheduleMode === "fixed"
                                ? "Semana recurrente"
                                : "Ciclo libre"}
                            </p>
                          </div>
                          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                            <span className="theme-accent-text text-xs font-black">
                              {activePlanTrainingDays.length -
                                missingPlanRoutineCount}
                              /{activePlanTrainingDays.length} rutinas
                            </span>
                            {renderPlanActions(activePlan)}
                          </div>
                        </div>
                        <div className="mt-4">
                          <div className="flex items-center justify-between gap-3 text-[11px] font-bold">
                            <span className="truncate text-[color:var(--text-muted)]">
                              {formatDate(activePlan.startDate)} -{" "}
                              {formatDate(getPlanEndDate(activePlan))}
                            </span>
                            <span className="shrink-0">
                              {activePlanTimeProgress.message} ·{" "}
                              <strong className="theme-accent-text">
                                {activePlanTimeProgress.percentage}%
                              </strong>
                            </span>
                          </div>
                          <div
                            className="mt-2 h-1.5 overflow-hidden bg-[color:var(--border)]"
                            role="progressbar"
                            aria-label="Progreso temporal de la planificación"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow={activePlanTimeProgress.percentage}
                          >
                            <div
                              className="theme-accent-solid h-full border-0 transition-all"
                              style={{
                                width: `${activePlanTimeProgress.percentage}%`,
                              }}
                            />
                          </div>
                        </div>
                        {activePlanTrainingDays.length ? (
                          <div className="mt-4">
                            <div className="flex items-center justify-between gap-3 text-[10px] font-black uppercase text-[color:var(--text-muted)]">
                              <span>Configuración del plan</span>
                              <span>
                                {missingPlanRoutineCount
                                  ? `${missingPlanRoutineCount} pendientes`
                                  : "Completo"}
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden bg-[color:var(--border)]">
                              <div
                                className="h-full bg-[#181918] transition-all dark:bg-[#eeeae2]"
                                style={{
                                  width: `${Math.round(
                                    ((activePlanTrainingDays.length -
                                      missingPlanRoutineCount) /
                                      activePlanTrainingDays.length) *
                                      100,
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        ) : null}
                        <div className="mt-4 divide-y divide-[color:var(--border)] border-y border-[color:var(--border)]">
                          {(activePlan.weeklySchedule || []).map(
                            (day, index) => (
                              <article
                                key={day.slotId || day.dayIndex || index}
                                className="flex min-h-[72px] items-center gap-3 bg-[color:var(--card)] px-2 py-3 sm:px-3"
                              >
                                <img
                                  src={
                                    day.type === "training"
                                      ? activityImageFor(
                                          routineNameById.get(
                                            String(day.routineId),
                                          ) || day.focus,
                                        )
                                      : "/images/dashboard-rest-recovery.webp"
                                  }
                                  alt=""
                                  width={48}
                                  height={48}
                                  className="h-12 w-12 shrink-0 rounded-xl object-cover"
                                  loading="lazy"
                                />
                                <div className="w-14 shrink-0 border-r border-[color:var(--border)] pr-3 text-center">
                                  <p className="text-xs font-black uppercase text-[color:var(--text-muted)]">
                                    {activePlan.scheduleMode !== "fixed"
                                      ? `Día ${index + 1}`
                                      : DAY_NAMES[
                                          Math.max(
                                            0,
                                            Math.min(
                                              6,
                                              Number(
                                                day.dayIndex ||
                                                  day.order ||
                                                  index + 1,
                                              ) - 1,
                                            ),
                                          )
                                        ]}
                                  </p>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate text-sm font-black ${day.type === "training" ? "text-[color:var(--text)]" : "text-[color:var(--text-muted)]"}`}
                                  >
                                    {day.type === "rest"
                                      ? "Descanso completo"
                                      : day.type === "recovery"
                                        ? "Recuperación activa"
                                        : routineNameById.get(
                                            String(day.routineId),
                                          ) ||
                                          day.focus ||
                                          "Rutina sin asignar"}
                                  </p>
                                  <p className="mt-1 truncate text-[11px] font-semibold text-[color:var(--text-muted)]">
                                    {day.type === "rest"
                                      ? "Recuperación"
                                      : day.type === "recovery"
                                        ? "Movilidad y actividad ligera"
                                        : day.routineId
                                          ? day.focus || "Entrenamiento"
                                          : "Edita la planificación para asignar una rutina"}
                                  </p>
                                </div>
                                {day.type === "training" && !day.routineId ? (
                                  <Badge variant="pending">Pendiente</Badge>
                                ) : null}
                                {activePlan.status === "active" &&
                                day.type === "training" &&
                                trainableRoutines.some(
                                  (routine) =>
                                    String(routine._id || routine.id) ===
                                    String(day.routineId),
                                ) ? (
                                  <button
                                    type="button"
                                    onClick={() => startTraining(day)}
                                    aria-label={`Registrar entrenamiento de ${routineNameById.get(String(day.routineId)) || day.focus}`}
                                    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-[color:var(--border)] px-3 text-xs font-medium"
                                  >
                                    <Play className="h-4 w-4" /> Registrar
                                    sesión
                                  </button>
                                ) : null}
                              </article>
                            ),
                          )}
                        </div>
                        {activePlan.notes ? (
                          <p className="mt-3 text-xs font-semibold text-[color:var(--text-muted)]">
                            {activePlan.notes}
                          </p>
                        ) : null}
                      </section>
                    ) : !orderedPlans.length ? (
                      <section className="athlete-plan-empty mt-4">
                        <img
                          src="/images/daily-plan-ready-card.webp"
                          alt=""
                          width={512}
                          height={512}
                        />
                        <div>
                          <h3 className="text-sm font-black">
                            Aún no tiene una planificación
                          </h3>
                          <p className="mt-1 text-xs font-semibold text-white/75">
                            Crea una planificación para organizar sus días y
                            rutinas.
                          </p>
                        </div>
                      </section>
                    ) : null}
                  </div>
                </>
              ) : null}

              <div className={athleteView === "activity" ? "" : "mt-6"}>
                {athleteView === "activity" ? (
                  <>
                    <MobileAthleteHistoryView
                      trainings={historyTrainings}
                      checkIns={historyCheckIns}
                      planAdherence={overview.recentAdherence}
                      loading={historyLoading}
                      checkInsLoading={checkInsLoading}
                      trainingError={historyErrors.trainings}
                      checkInError={historyErrors.checkIns}
                      onRetry={() => setHistoryAttempt((attempt) => attempt + 1)}
                      onOpenTraining={openHistoryTraining}
                    />
                    <details className="athlete-profile-panel athlete-profile-advanced hidden lg:block">
                      <summary>Explorar todas las sesiones</summary>
                      <SessionHistory
                        key={selectedId}
                        embedded
                        ownerId={selectedId}
                        ownerName={selectedAthlete.name}
                        onNavigate={onNavigate}
                        prepareTrainingContext={() =>
                          onSelectCoachAthlete({
                            id: selectedId,
                            name: selectedAthlete.name,
                            email: selectedAthlete.email,
                          })
                        }
                      />
                    </details>
                  </>
                ) : null}
                {athleteView === "insights" ? (
                  <>
                    {adherenceRequested && reportPanel}
                    <CoachAthleteFollowUp
                      overview={overview}
                      latestCheckIn={latestCheckIn}
                      requestedDetail={requestedFollowUp}
                      onCloseRequestedDetail={() => setRequestedFollowUp(null)}
                    />
                    {!adherenceRequested && reportPanel}
                  </>
                ) : null}
              </div>
            </section>
          )}
        </div>
      )}

      {intakeReviewOpen && overview?.athlete ? (
        <AthleteIntakeReview
          athlete={overview.athlete}
          hasPlan={Boolean(activePlan)}
          onBack={() => setIntakeReviewOpen(false)}
          onCreatePlan={() => {
            setIntakeReviewOpen(false);
            setPlanCreationSource("evaluation");
            setCreatingPlan(true);
          }}
        />
      ) : null}

      {pendingStatusChange && (
        <Modal
          portal
          size="small"
          title={pendingStatusChange.status === "completed" ? "Finalizar plan" : "Desactivar planificación"}
          onClose={() => { if (!planActionId) setPendingStatusChange(null); }}
          footer={(
            <>
              <Button variant="outline" disabled={Boolean(planActionId)} onClick={() => setPendingStatusChange(null)}>Volver</Button>
              <Button disabled={Boolean(planActionId)} onClick={async () => {
                const { plan, status } = pendingStatusChange;
                setPlanActionId(String(plan._id || plan.id));
                try {
                  if (await updatePlanStatus(plan, status)) setPendingStatusChange(null);
                } finally {
                  setPlanActionId("");
                }
              }}>
                {planActionId ? "Guardando…" : pendingStatusChange.status === "completed" ? "Finalizar plan" : "Desactivar"}
              </Button>
            </>
          )}
        >
          <p className="text-sm leading-relaxed">
            «{pendingStatusChange.plan.name}» dejará de estar disponible para entrenar. El historial del alumno se conserva.
            {pendingStatusChange.status === "paused" && " Podrás reactivar el plan más adelante."}
          </p>
        </Modal>
      )}

      {planToActivate && (
        <CoachPlanActivationDialog
          plan={planToActivate}
          athlete={overview?.athlete || selectedAthlete}
          currentPlan={activeTrainingPlan}
          scheduledPlan={currentScheduledPlan}
          missingRoutines={planToActivate.weeklySchedule?.filter((slot) => slot.type === "training" && !slot.routineId).length || 0}
          saving={activatingPlan}
          error={activationError}
          onConfirm={() => updatePlanStatus(planToActivate, "active")}
          onClose={() => setPlanToActivate(null)}
        />
      )}

      {(creatingPlan || editingPlan || planDraft) && selectedAthlete ? (
        <CoachPlanModal
          athletePlan
          athlete={overview?.athlete || selectedAthlete}
          templates={templates}
          assignedRoutines={overview?.routines || []}
          currentPlan={activeTrainingPlan}
          scheduledPlan={currentScheduledPlan}
          planTemplates={planCatalog.plans}
          initialPlanTemplateId={initialPlanTemplateId}
          initialSource={planCreationSource}
          initialData={editingPlan || planDraft?.plan}
          onEditRoutine={(routine, day) => {
            const routineId = String(
              day?.routineId || routine?.id || routine?._id || "",
            );
            if (!routineId) return;
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(
                TRAINING_ROUTINE_EDIT_TARGET_KEY,
                JSON.stringify({ routineId, savedAt: Date.now() }),
              );
            }
            if (typeof sessionStorage !== "undefined") {
              sessionStorage.setItem(COACH_ROUTINE_OWNER_KEY, selectedId);
              sessionStorage.setItem(
                COACH_ROUTINE_OWNER_NAME_KEY,
                String(selectedAthlete?.name || overview?.athlete?.name || ""),
              );
              const planId = String(
                editingPlan?._id ||
                  editingPlan?.id ||
                  activePlan?._id ||
                  activePlan?.id ||
                  "",
              );
              if (planId) {
                sessionStorage.setItem(COACH_ROUTINE_RETURN_PLAN_KEY, planId);
              } else {
                sessionStorage.removeItem(COACH_ROUTINE_RETURN_PLAN_KEY);
              }
            }
            onNavigate("rutinas");
          }}
          onSave={savePlan}
          onClose={() => {
            if (pendingPlanRef.current) setOverviewAttempt((attempt) => attempt + 1);
            pendingPlanRef.current = null;
            setCreatingPlan(false);
            setInitialPlanTemplateId("");
            setEditingPlan(null);
            setPlanDraft(null);
            setPlanCreationSource("");
          }}
        />
      ) : null}
    </main>
  );
}
