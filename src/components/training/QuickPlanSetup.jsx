import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Moon,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  getLocalPlanDate,
  getQuickPlanAssignments,
} from "../../utils/quickPlan";
import { suggestQuickPlanName } from "../../utils/quickPlanName";
import {
  clearQuickPlanDraft,
  readQuickPlanDraft,
  saveQuickPlanDraft,
} from "../../utils/quickPlanDraft";
import Modal from "../shared/Modal";
import MobilePageHeader from "../layout/MobilePageHeader";
import OperationLoader from "../system/OperationLoader";
import Button from "../ui/button";
import { Field, Input, Select, Textarea } from "../ui/field";
import DraftExitDialog from "./DraftExitDialog";
import RoutineThumbnail from "./RoutineThumbnail";
import { PlanDetailDayLabel, PlanDetailHero, RoutineListRow } from "./TrainingWorkspace";
import { estimateRoutineListMinutes } from "../../utils/sessionDurationEstimate";
import { getFixedSlotDate, getTrainingPlanDayDate } from "../../utils/trainingPlanDates";
import "./quick-plan-setup.css";

const WEEKDAYS = [
  [1, "Lunes"],
  [2, "Martes"],
  [3, "Miércoles"],
  [4, "Jueves"],
  [5, "Viernes"],
  [6, "Sábado"],
  [7, "Domingo"],
];
const GOAL_OPTIONS = [
  ["General", "Entrenamiento general"],
  ["Hipertrofia", "Ganar masa muscular"],
  ["Fuerza", "Ganar fuerza"],
  ["Salud y bienestar", "Salud y bienestar"],
];
const idOf = (item) => String(item?.id || item?._id || "");
const DURATION_OPTIONS = Array.from({ length: 52 }, (_, index) => index + 1);
const formatPlanDate = (date, startDate) => date.toLocaleDateString("es-BO", {
  day: "numeric", month: "short", timeZone: "UTC",
  ...(String(date.getUTCFullYear()) !== startDate.slice(0, 4) ? { year: "numeric" } : {}),
});
const initialWeek = (draft) =>
  draft.dayRoutines ||
  Object.fromEntries(
    getQuickPlanAssignments(
      draft.routineIds || [],
      draft.selectedDays || [],
      draft.overrides || {},
    )
      .filter((day) => day.routineId)
      .map((day) => [day.dayIndex, day.routineId]),
  );

export default function QuickPlanSetup({
  routines,
  onCreate,
  onClose,
  onView,
  onCreateRoutine,
  activePlan,
  scheduledPlan,
  storageKey,
  addedRoutineId,
  routineToScheduleId,
  suspended = false,
  loading = false,
}) {
  const titleRef = useRef(null);
  const nameHintId = useId();
  const notesHintId = useId();
  const scheduleSummaryId = useId();
  const detailsSummaryId = useId();
  const settingButtons = useRef({});
  const [editingSetting, setEditingSetting] = useState(null);
  const dayButtons = useRef(new Map());
  const [editingDay, setEditingDay] = useState(null);
  const [query, setQuery] = useState("");
  const [initial] = useState(() => readQuickPlanDraft(storageKey));
  const [draftSaved, setDraftSaved] = useState(null);
  const [exitConfirmationOpen, setExitConfirmationOpen] = useState(false);
  const [exitError, setExitError] = useState("");
  const [dayRoutines, setDayRoutines] = useState(() => initialWeek(initial));
  const [restDays, setRestDays] = useState(initial.restDays || []);
  const [durationWeeks, setDurationWeeks] = useState(
    initial.durationWeeks || 4,
  );
  const [startDate, setStartDate] = useState(
    initial.startDate || getLocalPlanDate(),
  );
  const [name, setName] = useState(initial.name || "");
  const [goal, setGoal] = useState(initial.goal || "General");
  const [level, setLevel] = useState(initial.level || "beginner");
  const [notes, setNotes] = useState(initial.notes || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [createdPlan, setCreatedPlan] = useState(null);
  const [createdRoutines, setCreatedRoutines] = useState([]);
  const [partialPlan, setPartialPlan] = useState(initial.partialPlan || null);
  const [requestId, setRequestId] = useState(initial.requestId || "");
  const [today, setToday] = useState(getLocalPlanDate);
  const canConfigure = routines.length > 0 || Boolean(partialPlan);
  const submitting = useRef(false);
  const consumedRoutine = useRef(null);
  const displayRoutines = createdPlan ? createdRoutines : routines;
  const addedRoutine = routines.find((item) => idOf(item) === addedRoutineId);
  const routineToSchedule = routines.find(
    (item) => idOf(item) === routineToScheduleId,
  );
  const personalRoutines = routines.filter(
    (routine) => !routine.trainingPlanId,
  );
  const planRoutines = routines.filter((routine) => routine.trainingPlanId);
  const selectedDays = WEEKDAYS.filter(([index]) => dayRoutines[index]).map(
    ([index]) => index,
  );
  const routineIds = [
    ...new Set(selectedDays.map((index) => dayRoutines[index])),
  ];
  const selected = routineIds
    .map((id) => displayRoutines.find((item) => idOf(item) === id))
    .filter(Boolean);
  const suggestedName = suggestQuickPlanName(selected);
  const future = startDate > today;
  const missingRoutines = selectedDays.some((index) => {
    const routineId = dayRoutines[index];
    const slot = partialPlan?.weeklySchedule?.find((day) => day.dayIndex === index);
    return !displayRoutines.some((item) => idOf(item) === routineId) &&
      !(slot?.routineId && [slot.routineId, slot.sourceRoutineId].includes(routineId));
  });
  const validDuration = Number.isInteger(durationWeeks) && durationWeeks >= 1 && durationWeeks <= 52;
  const parsedDate = new Date(`${startDate}T00:00:00Z`);
  const invalidDate = !startDate || startDate < today ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== startDate;
  const valid =
    selectedDays.length > 0 &&
    !missingRoutines &&
    !invalidDate &&
    validDuration &&
    notes.trim().length <= 1000;
  const actionLabel = future ? "Programar plan" : "Activar plan";
  const title = createdPlan ? "Planificación lista" : "Organiza tu semana";
  const planGoal = createdPlan?.goal || goal;
  const displayGoal = GOAL_OPTIONS.find(([value]) => value === planGoal)?.[1] || planGoal;
  const durationLabel = `${durationWeeks} ${durationWeeks === 1 ? "semana" : "semanas"}`;
  const trainingDayCount = createdPlan?.weeklySchedule?.filter((day) => day.type === "training").length ?? selectedDays.length;
  const trainingLabel = `${trainingDayCount} ${trainingDayCount === 1 ? "día" : "días"} de entrenamiento`;
  const endDate = !invalidDate && validDuration
    ? getTrainingPlanDayDate({ startDate }, 0, durationWeeks * 7 - 1)
    : null;
  const firstSession = !invalidDate && selectedDays.length
    ? new Date(Math.min(...selectedDays.map((dayIndex) =>
        getFixedSlotDate({ startDate }, 0, { dayIndex }).getTime(),
      )))
    : null;
  const datesPreview = endDate && [
    firstSession && `Primera sesión ${formatPlanDate(firstSession, startDate)}`,
    `Fin ${formatPlanDate(endDate, startDate)}`,
  ].filter(Boolean).join(" · ");
  const hasDraft = Boolean(
    name.trim() ||
    selectedDays.length ||
    restDays.length ||
    notes.trim() ||
    partialPlan ||
    durationWeeks !== 4 ||
    startDate !== today ||
    goal !== "General" ||
    level !== "beginner" ||
    requestId,
  );
  const draftSnapshot = useMemo(() => ({
    dayRoutines, restDays, durationWeeks, startDate, name, goal, level, notes, partialPlan, requestId,
  }), [dayRoutines, restDays, durationWeeks, startDate, name, goal, level, notes, partialPlan, requestId]);

  useEffect(() => {
    const refreshDate = () => setToday(getLocalPlanDate());
    const timer = window.setInterval(refreshDate, 15_000);
    window.addEventListener("focus", refreshDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDate);
    };
  }, []);

  useEffect(() => {
    if (!addedRoutine || consumedRoutine.current === addedRoutineId) return;
    consumedRoutine.current = addedRoutineId;
    if (editingDay !== null) setQuery(addedRoutine.name);
    setAnnouncement(
      `${addedRoutine.name} ya está disponible para elegirla en cualquier día.`,
    );
  }, [addedRoutine, addedRoutineId, editingDay]);

  useEffect(() => {
    if (!storageKey || createdPlan || loading) return;
    if (!hasDraft) {
      clearQuickPlanDraft(storageKey);
      return;
    }
    setDraftSaved(saveQuickPlanDraft(storageKey, draftSnapshot));
  }, [storageKey, createdPlan, loading, hasDraft, draftSnapshot]);

  useEffect(() => {
    if (suspended) return;
    if (createdPlan) titleRef.current?.focus();
  }, [createdPlan, suspended]);

  const closePicker = () => {
    setEditingDay(null);
    setQuery("");
  };
  const close = () => {
    if (saving) return;
    if (editingDay !== null) {
      closePicker();
      return;
    }
    if (editingSetting) {
      setEditingSetting(null);
      return;
    }
    if (!createdPlan && !loading && hasDraft) {
      setExitError("");
      setExitConfirmationOpen(true);
      return;
    }
    onClose(Boolean(createdPlan));
  };
  const saveDraftAndExit = () => {
    if (!saveQuickPlanDraft(storageKey, draftSnapshot)) {
      setExitError("No pudimos guardar el borrador. Puedes seguir editando e intentarlo de nuevo.");
      return;
    }
    onClose(false);
  };
  const discardDraftAndExit = () => {
    clearQuickPlanDraft(storageKey);
    onClose(false);
  };
  const assignDay = (index, routineId) => {
    setRestDays((current) =>
      routineId
        ? current.filter((day) => day !== index)
        : [...new Set([...current, index])],
    );
    setDayRoutines((current) => {
      const next = { ...current };
      if (routineId) next[index] = routineId;
      else delete next[index];
      return next;
    });
    setError("");
  };
  const submit = async () => {
    if (editingSetting || editingDay !== null) return;
    const currentDate = getLocalPlanDate();
    setToday(currentDate);
    if (!valid || startDate < currentDate || submitting.current) return;
    const operationId = requestId || Array.from(
      globalThis.crypto.getRandomValues(new Uint8Array(16)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    if (!requestId) {
      setRequestId(operationId);
      setDraftSaved(saveQuickPlanDraft(storageKey, { ...draftSnapshot, requestId: operationId }));
    }
    submitting.current = true;
    setSaving(true);
    setError("");
    setCreatedRoutines(routines);
    try {
      const plan = await onCreate({
        routineIds,
        selectedDays,
        overrides: dayRoutines,
        durationWeeks,
        startDate,
        name: name.trim() || suggestedName,
        goal,
        level,
        notes,
        existingDraft: partialPlan,
        requestId: operationId,
      });
      setCreatedPlan(plan);
      clearQuickPlanDraft(storageKey);
    } catch (failure) {
      if (failure?.draftPlan) setPartialPlan(failure.draftPlan);
      if (failure?.draftUnavailable) {
        setPartialPlan(null);
        setRequestId("");
      }
      setError(
        failure?.message ||
          "No pudimos crear la planificación. Inténtalo de nuevo.",
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };
  const chooseRoutine = (routineId) => {
    assignDay(editingDay, routineId);
    const full = WEEKDAYS.find(([index]) => index === editingDay)?.[1];
    const routine = routines.find((item) => idOf(item) === routineId);
    setAnnouncement(`${full}: ${routine?.name || "descanso"}.`);
    closePicker();
  };
  const week = (editable) => (
    <ul className="quick-plan__week plan-schedule__list plan-detail-calendar" aria-label="Tu semana">
      {WEEKDAYS.map(([index, full]) => {
        const savedSlot = createdPlan?.weeklySchedule?.find((day) => day.dayIndex === index);
        const routineId = savedSlot
          ? (savedSlot.type === "training" ? String(savedSlot.routineId || "") : "")
          : dayRoutines[index] || "";
        const routine = displayRoutines.find(
          (item) => idOf(item) === routineId || idOf(item) === String(savedSlot?.sourceRoutineId || ""),
        );
        const isRest = !routineId && (!editable || restDays.includes(index));
        const canAssignDirectly =
          editable && !routineId && !isRest && routineToSchedule;
        const label =
          routine?.name ||
          (routineId
            ? "Rutina no disponible"
            : isRest
              ? "Descanso"
              : canAssignDirectly
                ? "Programar"
                : "Añadir rutina");
        const rowClass = `quick-plan__row plan-schedule__day${routineId ? " is-training" : ""}`;
        const exerciseCount = routine?.exercises?.length ?? 0;
        const content = (
          <>
            <PlanDetailDayLabel label={full.slice(0, 3)} />
            <span className="quick-plan__day-copy">
              {routine && <RoutineThumbnail routine={routine} />}
              <span className="quick-plan__day-text">
                <span className="quick-plan__day-name">{label}</span>
                {routine && (
                  <span className="quick-plan__day-meta">
                    {exerciseCount} {exerciseCount === 1 ? "ejercicio" : "ejercicios"}
                    {" · "}{estimateRoutineListMinutes(routine)} min aprox.
                  </span>
                )}
              </span>
            </span>
            {editable &&
              (routineId || isRest ? (
                <ChevronRight size={16} aria-hidden="true" />
              ) : (
                <Plus size={16} aria-hidden="true" />
              ))}
          </>
        );
        return (
          <li key={index}>
            {editable ? (
              <button
                type="button"
                ref={(element) => {
                  if (element) dayButtons.current.set(index, element);
                  else dayButtons.current.delete(index);
                }}
                className={rowClass}
                aria-label={
                  canAssignDirectly
                    ? `${full}: Programar ${routineToSchedule.name}`
                    : `${full}: ${label}`
                }
                aria-haspopup={canAssignDirectly ? undefined : "dialog"}
                onClick={() => {
                  if (canAssignDirectly) {
                    assignDay(index, routineToScheduleId);
                    setAnnouncement(`${full}: ${routineToSchedule.name}.`);
                    return;
                  }
                  setEditingDay(index);
                  setQuery("");
                }}
              >
                {content}
              </button>
            ) : (
              <div className={rowClass}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
  const normalize = (value) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .trim();
  const matches = (item) => normalize(item.name).includes(normalize(query));
  const pickerGroups = [
    { label: "Mis rutinas", items: personalRoutines.filter(matches) },
    { label: "De mi planificación", items: planRoutines.filter(matches) },
  ];
  if (planRoutines.some((item) => idOf(item) === dayRoutines[editingDay]))
    pickerGroups.reverse();
  const pickerDayName = WEEKDAYS.find(([index]) => index === editingDay)?.[1];
  const pickerOption = (routine) => {
    const id = routine ? idOf(routine) : "";
    const isSelected = routine
      ? dayRoutines[editingDay] === id
      : !dayRoutines[editingDay] && restDays.includes(editingDay);
    const selection = isSelected ? <Check size={16} strokeWidth={2.5} aria-hidden="true" /> : null;
    if (routine) {
      return (
        <RoutineListRow
          key={id}
          routine={routine}
          exerciseCount={routine.exercises?.length ?? 0}
          estimatedMinutes={estimateRoutineListMinutes(routine)}
          label={routine.name}
          pressed={isSelected}
          onSelect={() => chooseRoutine(id)}
          action={selection}
        />
      );
    }
    return (
      <button
        type="button"
        className="quick-plan__rest"
        aria-pressed={isSelected}
        onClick={() => chooseRoutine(id)}
      >
        <Moon size={16} aria-hidden="true" />
        Descanso
        {selection}
      </button>
    );
  };

  const renderPicker = () => (
    <div className="quick-plan__picker">
      <div className="quick-plan__picker-actions">
        {pickerOption(null)}
        {onCreateRoutine && (
          <Button type="button" variant="ghost" onClick={onCreateRoutine}>
            <Plus size={16} aria-hidden="true" /> Crear rutina
          </Button>
        )}
      </div>
      <div className="quick-plan__search">
        <Search size={16} aria-hidden="true" />
        <Input
          type="search"
          aria-label="Buscar rutina"
          placeholder="Buscar rutina"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => setQuery("")}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="quick-plan__choice-list">
        {pickerGroups
          .filter((group) => group.items.length)
          .map((group) => (
            <section
              key={group.label}
              className="quick-plan__choices"
              aria-label={group.label}
            >
              <h4>{group.label}</h4>
              <div className="training-routine-list">{group.items.map(pickerOption)}</div>
            </section>
          ))}
        {!pickerGroups.some((group) => group.items.length) && (
          <p className="quick-plan__notice">No hay rutinas con ese nombre.</p>
        )}
      </div>
    </div>
  );

  if (suspended) return null;
  const weekDialog = (
    <Modal
      portal
      mobilePage
      overlayClassName="quick-plan-overlay"
      title={title}
      ariaHidden={exitConfirmationOpen || (!loading && (editingDay !== null || Boolean(editingSetting)))}
      header={
        <MobilePageHeader
          title={title}
          variant="detail"
          mobileOnly={false}
          onBack={close}
          className="quick-plan__header"
        />
      }
      onClose={close}
      size="small"
      dialogClassName="quick-plan"
      contentClassName="quick-plan__body"
      footerClassName="quick-plan__footer-shell"
      footer={
        !loading && (createdPlan || canConfigure) ? (
          <div className="quick-plan__footer">
            {createdPlan ? (
              <Button
                className="h-12 w-full"
                onClick={() => onView(createdPlan)}
              >
                Ver mi plan <ArrowRight size={17} aria-hidden="true" />
              </Button>
            ) : (
              <>
                {(error || invalidDate || missingRoutines || !validDuration || notes.trim().length > 1000) && (
                  <div className="quick-plan__validation">
                    <p role="alert" className="quick-plan__error">
                      {invalidDate
                        ? "Elige hoy o una fecha futura."
                        : !validDuration
                          ? "Elige una duración de 1 a 52 semanas."
                          : notes.trim().length > 1000
                            ? "Reduce las notas a 1.000 caracteres."
                            : missingRoutines
                              ? "Reemplaza las rutinas que ya no están disponibles."
                              : error}
                    </p>
                    {invalidDate && (
                      <Button type="button" variant="ghost" onClick={() => {
                        setStartDate(getLocalPlanDate());
                        setError("");
                      }}>
                        Usar hoy
                      </Button>
                    )}
                  </div>
                )}
                {activePlan && routines.length > 0 && (
                  <p className="quick-plan__notice">
                    {future
                      ? "Al empezar, se pausará el plan que esté activo."
                      : `«${activePlan.name}» quedará en pausa. Su historial se conserva.`}
                  </p>
                )}
                {scheduledPlan && future && (
                  <p className="quick-plan__notice">
                    «{scheduledPlan.name}» quedará en pausa al programar este
                    plan.
                  </p>
                )}
                <Button
                  className="h-12 w-full text-sm"
                  disabled={
                    saving || editingDay !== null || Boolean(editingSetting) || !valid
                  }
                  onClick={submit}
                >
                  {saving
                    ? "Guardando plan…"
                    : partialPlan
                      ? "Reintentar"
                      : actionLabel}
                  {!saving && !partialPlan && (
                    <ArrowRight size={17} aria-hidden="true" />
                  )}
                </Button>
              </>
            )}
          </div>
        ) : null
      }
    >
      <div className="quick-plan__content">
        {!loading && canConfigure && (
          <PlanDetailHero
            goal={displayGoal}
            status={createdPlan?.status || "draft"}
            statusLabel={createdPlan ? (createdPlan.status === "scheduled" ? "Programada" : "Activa") : "Borrador"}
          />
        )}
        {loading ? (
          <OperationLoader
            active
            mode="inline"
            title="Preparando tu semana"
            description="Cargando tus rutinas y planificaciones."
          />
        ) : createdPlan ? (
          <>
            <span className="quick-plan__success-icon">
              <Check aria-hidden="true" />
            </span>
            <h2
              ref={titleRef}
              tabIndex={-1}
              className="quick-plan__created-name"
            >
              {createdPlan.name || name || suggestedName}
            </h2>
            <p className="quick-plan__intro-text">
              {createdPlan.status === "scheduled"
                ? `Plan programado. Comienza el ${String(createdPlan.startDate || startDate).slice(0, 10).split("-").reverse().join("/")}.`
                : "Plan activo. Consulta tu próxima sesión en Entrenar."}
            </p>
            <p className="quick-plan__summary">
              {trainingLabel} · {createdPlan.durationWeeks || durationWeeks} {(createdPlan.durationWeeks || durationWeeks) === 1 ? "semana" : "semanas"}
            </p>
            {week(false)}
          </>
        ) : (
          <>
            {routines.length > 0 && (routineToSchedule || (addedRoutine && !routineIds.includes(addedRoutineId))) && (
              <div className="quick-plan__intro">
                <p>
                  {routineToSchedule ? (
                    <>
                      Elige los días para{" "}
                      <strong>{routineToSchedule.name}</strong>.
                    </>
                  ) : (
                    `Elige un día para «${addedRoutine.name}».`
                  )}
                </p>
              </div>
            )}
            {!canConfigure && (
              <div className="quick-plan__empty">
                <p>Primero crea una rutina con tus ejercicios.</p>
                {onCreateRoutine && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={onCreateRoutine}
                    disabled={saving || Boolean(partialPlan)}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Crear una rutina
                  </Button>
                )}
              </div>
            )}
            {canConfigure && (
              <fieldset
                disabled={saving}
                className="quick-plan__fields"
              >
                <header className="quick-plan__week-heading">
                  <h2>Tu semana</h2>
                  <span aria-live="polite">{trainingLabel}</span>
                  <p className="quick-plan__week-note">Los días sin rutina son de descanso.</p>
                </header>
                {week(true)}
              </fieldset>
            )}
            {canConfigure && (
              <section className="quick-plan__configuration" aria-label="Ajustes del plan">
                <button
                  ref={(node) => { settingButtons.current.schedule = node; }}
                  className="quick-plan__setting"
                  type="button"
                  aria-haspopup="dialog"
                  aria-label="Inicio y duración"
                  aria-describedby={scheduleSummaryId}
                  disabled={saving}
                  onClick={() => setEditingSetting("schedule")}
                >
                  <span className="quick-plan__setting-copy">
                    <strong>Inicio y duración</strong>
                    <span id={scheduleSummaryId}>
                      {invalidDate ? "Revisa la fecha de inicio" : startDate === today
                        ? "Empieza hoy"
                        : startDate.split("-").reverse().join("/")}
                      {validDuration && ` · ${durationLabel}`}
                    </span>
                    {datesPreview && <span className="quick-plan__dates-preview">{datesPreview}</span>}
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
                <button
                  ref={(node) => { settingButtons.current.details = node; }}
                  className="quick-plan__setting"
                  type="button"
                  aria-haspopup="dialog"
                  aria-label="Detalles del plan"
                  aria-describedby={detailsSummaryId}
                  disabled={saving}
                  onClick={() => setEditingSetting("details")}
                >
                  <span className="quick-plan__setting-copy">
                    <strong>Detalles del plan</strong>
                    <span id={detailsSummaryId}>{name.trim() || suggestedName}</span>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </section>
            )}
            {hasDraft && storageKey && (partialPlan || draftSaved !== null) && (
              <p className="quick-plan__draft-status" role={draftSaved === false ? "status" : undefined}>
                {draftSaved === false
                  ? "Los cambios recientes no se pudieron guardar como borrador."
                  : partialPlan
                    ? "Borrador en tu cuenta"
                    : "Borrador guardado automáticamente"}
              </p>
            )}
            {scheduledPlan && !future && (
              <p className="quick-plan__notice">
                «{scheduledPlan.name}» sigue programado para su fecha de inicio.
              </p>
            )}
          </>
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {announcement}
        </span>
      </div>
    </Modal>
  );
  return (
    <>
      {weekDialog}
      {exitConfirmationOpen && (
        <DraftExitDialog
          error={exitError}
          onSave={saveDraftAndExit}
          onDiscard={discardDraftAndExit}
          onContinue={() => setExitConfirmationOpen(false)}
        >
          Guarda tu semana para retomarla más tarde.
          {(partialPlan || requestId) && " Si ya se creó un plan en tu cuenta, seguirá disponible en Planificaciones."}
        </DraftExitDialog>
      )}
      {editingSetting && !loading && (
        <Modal
          portal
          size="small"
          title={editingSetting === "schedule" ? "Inicio y duración" : "Detalles del plan"}
          onClose={() => setEditingSetting(null)}
          returnFocus={() => settingButtons.current[editingSetting]}
          overlayClassName="quick-plan-day-overlay"
          dialogClassName="quick-plan-settings-dialog"
          contentClassName="quick-plan-settings-dialog__body"
          footerClassName="quick-plan-settings-dialog__footer"
          footer={
            <Button className="h-12 w-full" onClick={() => setEditingSetting(null)}>
              Listo
            </Button>
          }
        >
          {editingSetting === "schedule" ? (
            <>
              <div className="quick-plan__settings">
                <Field label="Fecha de inicio">
                  <Input
                    type="date"
                    min={today}
                    value={startDate}
                    onChange={(event) => {
                      setStartDate(event.target.value);
                      setError("");
                    }}
                  />
                </Field>
                <Field label="Duración">
                  <Select
                    value={validDuration ? durationWeeks : ""}
                    onChange={(event) => {
                      setDurationWeeks(Number(event.target.value));
                      setError("");
                    }}
                  >
                    {!validDuration && <option value="" disabled>Elige la duración</option>}
                    {DURATION_OPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {value} {value === 1 ? "semana" : "semanas"}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {invalidDate ? (
                <div className="quick-plan__validation quick-plan-settings-dialog__preview">
                  <p className="quick-plan__error">Elige hoy o una fecha futura.</p>
                  <Button type="button" variant="ghost" onClick={() => {
                    setStartDate(getLocalPlanDate());
                    setError("");
                  }}>
                    Usar hoy
                  </Button>
                </div>
              ) : datesPreview && (
                <p className="quick-plan-settings-dialog__preview" aria-live="polite">{datesPreview}</p>
              )}
            </>
          ) : (
            <div className="quick-plan__settings quick-plan__settings--details">
              <Field
                label="Nombre del plan"
                hint={!name.trim() ? <span id={nameHintId}>Se guardará como «{suggestedName}».</span> : undefined}
                className="quick-plan__wide-field"
              >
                <Input
                  aria-label="Nombre del plan"
                  aria-describedby={!name.trim() ? nameHintId : undefined}
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field label="Objetivo">
                <Select
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                >
                  {GOAL_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Nivel de entrenamiento">
                <Select
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                >
                  <option value="beginner">Principiante</option>
                  <option value="intermediate">Intermedio</option>
                  <option value="advanced">Avanzado</option>
                </Select>
              </Field>
              <Field
                label="Notas (opcional)"
                hint={<span id={notesHintId}>{notes.length.toLocaleString("es-BO")} de 1.000 caracteres</span>}
                className="quick-plan__wide-field"
              >
                <Textarea
                  aria-label="Notas (opcional)"
                  aria-describedby={notesHintId}
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </Field>
            </div>
          )}
        </Modal>
      )}
      {editingDay !== null && !loading && (
        <Modal
          portal
          size="small"
          title={`Rutina para el ${pickerDayName.toLocaleLowerCase("es")}`}
          onClose={closePicker}
          returnFocus={() => dayButtons.current.get(editingDay)}
          overlayClassName="quick-plan-day-overlay"
          dialogClassName="quick-plan-day-picker"
          contentClassName="quick-plan-day-picker__body"
        >
          {renderPicker()}
        </Modal>
      )}
    </>
  );
}
