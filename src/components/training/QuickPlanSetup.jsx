import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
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
import OperationLoader from "../system/OperationLoader";
import Button from "../ui/button";
import RoutineThumbnail from "./RoutineThumbnail";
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
const idOf = (item) => String(item?.id || item?._id || "");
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
  const pickerTitleRef = useRef(null);
  const dayButtons = useRef(new Map());
  const returnFocusDay = useRef(null);
  const [editingDay, setEditingDay] = useState(null);
  const [query, setQuery] = useState("");
  const [initial] = useState(() => readQuickPlanDraft(storageKey));
  const [draftSaved, setDraftSaved] = useState(false);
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
  const future = startDate > getLocalPlanDate();
  const missingRoutines = selected.length !== routineIds.length;
  const invalidDate = !startDate || startDate < getLocalPlanDate();
  const valid =
    selectedDays.length > 0 &&
    !missingRoutines &&
    !invalidDate &&
    Number.isInteger(durationWeeks) &&
    durationWeeks >= 1 &&
    durationWeeks <= 52;
  const actionLabel = future ? "Programar plan" : "Activar plan";
  const durationLabel = `${durationWeeks} ${durationWeeks === 1 ? "semana" : "semanas"}`;
  const trainingLabel = `${selectedDays.length} ${selectedDays.length === 1 ? "día" : "días"} de entrenamiento`;
  const hasDraft = Boolean(
    name.trim() ||
    selectedDays.length ||
    restDays.length ||
    notes.trim() ||
    partialPlan ||
    durationWeeks !== 4 ||
    startDate !== getLocalPlanDate() ||
    goal !== "General" ||
    level !== "beginner",
  );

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
    setDraftSaved(
      saveQuickPlanDraft(storageKey, {
        dayRoutines,
        restDays,
        durationWeeks,
        startDate,
        name,
        goal,
        level,
        notes,
        partialPlan,
      }),
    );
  }, [
    storageKey,
    createdPlan,
    loading,
    hasDraft,
    dayRoutines,
    restDays,
    durationWeeks,
    startDate,
    name,
    goal,
    level,
    notes,
    partialPlan,
  ]);

  useEffect(() => {
    if (suspended) return;
    if (createdPlan) {
      titleRef.current?.focus();
    } else if (editingDay !== null) {
      pickerTitleRef.current?.focus();
    } else if (returnFocusDay.current !== null) {
      dayButtons.current.get(returnFocusDay.current)?.focus();
      returnFocusDay.current = null;
    }
  }, [createdPlan, editingDay, suspended]);

  const closePicker = () => {
    returnFocusDay.current = editingDay;
    setEditingDay(null);
    setQuery("");
  };
  const close = () => {
    if (saving) return;
    if (editingDay !== null) {
      closePicker();
      return;
    }
    onClose(Boolean(createdPlan));
  };
  const discardDraft = () => {
    if (saving) return;
    clearQuickPlanDraft(storageKey);
    onClose();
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
    if ((!valid && !partialPlan) || submitting.current) return;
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
      });
      setCreatedPlan(plan);
      clearQuickPlanDraft(storageKey);
    } catch (failure) {
      if (failure?.draftPlan) setPartialPlan(failure.draftPlan);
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
    <ul className="quick-plan__week" aria-label="Tu semana">
      {WEEKDAYS.map(([index, full]) => {
        const routineId = dayRoutines[index] || "";
        const routine = displayRoutines.find(
          (item) => idOf(item) === routineId,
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
        const rowClass = routineId
          ? "quick-plan__row is-training"
          : "quick-plan__row";
        const isEditingDay = editable && editingDay === index;
        const content = (
          <>
            <span className="quick-plan__weekday">{full}</span>
            <span className="quick-plan__day-name">{label}</span>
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
                aria-expanded={canAssignDirectly ? undefined : isEditingDay}
                aria-controls={
                  isEditingDay ? "quick-plan-routine-picker" : undefined
                }
                onClick={() => {
                  if (isEditingDay) {
                    closePicker();
                    return;
                  }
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
            {isEditingDay && renderPicker()}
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
    const count = (routine?.exercises || []).filter(
      (item) => !item.isExtra,
    ).length;
    return (
      <button
        key={id || "rest"}
        type="button"
        className={`quick-plan__choice ${isSelected ? "is-selected" : ""}`}
        aria-label={routine?.name || "Descanso"}
        aria-pressed={isSelected}
        onClick={() => chooseRoutine(id)}
      >
        <RoutineThumbnail routine={routine} />
        <span className="quick-plan__choice-name">
          <strong>{routine?.name || "Descanso"}</strong>
          <small>
            {routine
              ? `${count} ${count === 1 ? "ejercicio" : "ejercicios"}`
              : "Día sin entrenamiento"}
          </small>
        </span>
        <span className="quick-plan__choice-check" aria-hidden="true">
          {isSelected && <Check size={16} strokeWidth={2.5} />}
        </span>
      </button>
    );
  };

  const renderPicker = () => (
    <section
      id="quick-plan-routine-picker"
      className="quick-plan__picker"
      aria-labelledby="quick-plan-picker-title"
    >
      <div className="quick-plan__picker-heading">
        <h3 id="quick-plan-picker-title" tabIndex={-1} ref={pickerTitleRef}>
          Rutina para el {pickerDayName.toLocaleLowerCase("es")}
        </h3>
        <button
          type="button"
          aria-label="Cerrar selector"
          onClick={closePicker}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="quick-plan__search">
        <Search size={16} aria-hidden="true" />
        <input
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
              {group.items.map(pickerOption)}
            </section>
          ))}
        {!pickerGroups.some((group) => group.items.length) && (
          <p className="quick-plan__notice">No hay rutinas con ese nombre.</p>
        )}
        {!query.trim() && pickerOption(null)}
      </div>
      {onCreateRoutine && (
        <button
          type="button"
          className="quick-plan__create-routine"
          onClick={onCreateRoutine}
        >
          <Plus size={15} aria-hidden="true" /> Crear rutina
        </button>
      )}
    </section>
  );

  if (suspended) return null;
  return (
    <Modal
      portal
      mobilePage
      overlayClassName="quick-plan-overlay"
      title={createdPlan ? "Planificación lista" : "Organiza tu semana"}
      onClose={close}
      initialFocus={() => (editingDay !== null ? pickerTitleRef.current : null)}
      size="small"
      dialogClassName="quick-plan"
      contentClassName="quick-plan__body"
      footerClassName="quick-plan__footer-shell"
      footer={
        !loading && (createdPlan || routines.length > 0 || partialPlan) ? (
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
                {routines.length > 0 && (
                  <details className="quick-plan__schedule">
                    <summary>
                      <CalendarDays size={17} aria-hidden="true" />
                      <span>
                        {startDate === getLocalPlanDate()
                          ? "Empieza hoy"
                          : startDate
                            ? `Desde ${startDate.split("-").reverse().join("/")}`
                            : "Elige la fecha de inicio"}{" "}
                        · {durationLabel}
                      </span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <fieldset
                      disabled={saving || Boolean(partialPlan)}
                      className="quick-plan__settings"
                    >
                      <label>
                        Fecha de inicio
                        <input
                          type="date"
                          min={getLocalPlanDate()}
                          value={startDate}
                          onChange={(event) => setStartDate(event.target.value)}
                        />
                      </label>
                      <label>
                        Duración
                        <select
                          value={durationWeeks}
                          onChange={(event) =>
                            setDurationWeeks(Number(event.target.value))
                          }
                        >
                          {[1, 2, 4, 6, 8, 12, 16, 24, 52].map((value) => (
                            <option key={value} value={value}>
                              {value} {value === 1 ? "semana" : "semanas"}
                            </option>
                          ))}
                        </select>
                      </label>
                    </fieldset>
                  </details>
                )}
                {(error || invalidDate || missingRoutines) && (
                  <p role="alert" className="quick-plan__error">
                    {error ||
                      (invalidDate
                        ? "Elige hoy o una fecha futura."
                        : "Reemplaza las rutinas que ya no están disponibles.")}
                  </p>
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
                    saving || editingDay !== null || (!partialPlan && !valid)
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
                ? `Plan programado. Comienza el ${startDate.split("-").reverse().join("/")}.`
                : "Plan activo. Consulta tu próxima sesión en Entrenar."}
            </p>
            <p className="quick-plan__summary">
              {trainingLabel} · {durationLabel}
            </p>
            {week(false)}
          </>
        ) : (
          <>
            {routines.length > 0 && (
              <div className="quick-plan__intro">
                <p>
                  {routineToSchedule ? (
                    <>
                      Elige los días para{" "}
                      <strong>{routineToSchedule.name}</strong>.
                    </>
                  ) : addedRoutine && !routineIds.includes(addedRoutineId) ? (
                    `Elige un día para «${addedRoutine.name}».`
                  ) : (
                    "Elige un día para añadir una rutina."
                  )}
                </p>
              </div>
            )}
            {!routines.length && (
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
            {routines.length > 0 && (
              <fieldset
                disabled={saving || Boolean(partialPlan)}
                className="quick-plan__fields"
              >
                <div className="quick-plan__week-heading">
                  <p>Los días sin rutina son de descanso.</p>
                  <span aria-live="polite">{trainingLabel}</span>
                </div>
                {week(true)}
                <details className="quick-plan__options">
                  <summary>
                    Detalles del plan{" "}
                    <ChevronDown size={16} aria-hidden="true" />
                  </summary>
                  <div className="quick-plan__settings">
                    <label className="quick-plan__name">
                      Nombre del plan
                      <input
                        maxLength={100}
                        placeholder={suggestedName}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    </label>
                    <label>
                      Objetivo
                      <select
                        value={goal}
                        onChange={(event) => setGoal(event.target.value)}
                      >
                        <option>General</option>
                        <option>Hipertrofia</option>
                        <option>Fuerza</option>
                        <option>Salud y bienestar</option>
                      </select>
                    </label>
                    <label>
                      Nivel
                      <select
                        value={level}
                        onChange={(event) => setLevel(event.target.value)}
                      >
                        <option value="beginner">Principiante</option>
                        <option value="intermediate">Intermedio</option>
                        <option value="advanced">Avanzado</option>
                      </select>
                    </label>
                    <label className="quick-plan__name">
                      Notas
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                      />
                    </label>
                  </div>
                </details>
              </fieldset>
            )}
            {hasDraft && storageKey && (
              <div className="quick-plan__draft">
                <p>
                  {draftSaved
                    ? "Borrador guardado automáticamente."
                    : "No se pudo guardar el borrador en este dispositivo."}
                </p>
                {partialPlan && (
                  <p>
                    El plan en preparación seguirá disponible en tus
                    planificaciones.
                  </p>
                )}
                <button type="button" onClick={discardDraft} disabled={saving}>
                  Descartar borrador
                </button>
              </div>
            )}
            {scheduledPlan && !future && (
              <p className="quick-plan__notice">
                «{scheduledPlan.name}» sigue programado para su fecha de inicio.
              </p>
            )}
            {partialPlan && (
              <div className="quick-plan__notice">
                <strong>Tu borrador está guardado.</strong>
                <p>Reintenta para terminarlo sin crear otro plan.</p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onView(partialPlan)}
                >
                  Abrir borrador
                </button>
              </div>
            )}
          </>
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {announcement}
        </span>
      </div>
    </Modal>
  );
}
