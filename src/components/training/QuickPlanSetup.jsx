import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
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
}) {
  const titleRef = useRef(null);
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
    if (!storageKey || createdPlan) return;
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
    if (createdPlan) titleRef.current?.focus();
  }, [createdPlan]);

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
    onClose();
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
        const rowClass = `quick-plan__row ${routineId ? "is-training" : isRest ? "is-rest" : "is-empty"}`;
        const content = (
          <>
            {routineId && (
              <RoutineThumbnail
                key={routineId}
                routine={routine || { name: label }}
              />
            )}
            <span className="quick-plan__weekday">{full}</span>
            <span className="quick-plan__day-name">
              {isRest && <Moon size={15} aria-hidden="true" />}
              {!routineId && !isRest && <Plus size={15} aria-hidden="true" />}
              {label}
            </span>
            {editable && routineId && (
              <ChevronRight size={17} aria-hidden="true" />
            )}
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
  const pickerOpen = editingDay !== null;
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

  if (suspended) return null;
  return (
    <Modal
      key={pickerOpen ? `day-${editingDay}` : "week"}
      mobilePage
      title={
        pickerOpen
          ? pickerDayName
          : createdPlan
            ? "Planificación creada"
            : "Nueva planificación"
      }
      onClose={close}
      initialFocus={() =>
        !pickerOpen && dayButtons.current.get(returnFocusDay.current)
      }
      size="small"
      dialogClassName={`quick-plan ${pickerOpen ? "quick-plan--picker" : ""}`}
      contentClassName={pickerOpen ? "quick-plan__picker-scroll" : ""}
      footer={
        pickerOpen ? (
          onCreateRoutine ? (
            <div className="quick-plan__footer">
              <Button
                variant="outline"
                className="h-11 w-full"
                onClick={onCreateRoutine}
              >
                <Plus size={16} aria-hidden="true" />
                Crear una rutina
              </Button>
            </div>
          ) : null
        ) : !createdPlan ? (
          <div className="quick-plan__footer">
            <p className="quick-plan__footer-summary">
              {selectedDays.length
                ? `${trainingLabel} · ${durationLabel}`
                : "Elige al menos un día"}
            </p>
            {activePlan && (
              <p>
                {future
                  ? "Al empezar, se pausará el plan que esté activo."
                  : `«${activePlan.name}» quedará en pausa. Su historial se conserva.`}
              </p>
            )}
            <Button
              className="quick-plan__primary h-12 w-full text-sm"
              disabled={saving || (!partialPlan && !valid)}
              onClick={submit}
            >
              {saving
                ? "Preparando tu plan…"
                : partialPlan
                  ? "Reintentar creación"
                  : "Crear planificación"}
              {!saving && !partialPlan && (
                <ArrowRight size={17} aria-hidden="true" />
              )}
            </Button>
          </div>
        ) : null
      }
    >
      <div className="quick-plan__content">
        {pickerOpen ? (
          <div className="quick-plan__picker">
            <div className="quick-plan__picker-heading">
              <h1>Elige una rutina</h1>
              <p>Puedes cambiarla después.</p>
              <div className="quick-plan__search">
                <Search size={18} aria-hidden="true" />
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
            </div>
            {pickerOption(null)}
            {pickerGroups
              .filter((group) => group.items.length)
              .map((group) => (
                <section
                  key={group.label}
                  className="quick-plan__choices"
                  aria-label={group.label}
                >
                  <h2>{group.label}</h2>
                  {group.items.map(pickerOption)}
                </section>
              ))}
            {!pickerGroups.some((group) => group.items.length) && (
              <div className="quick-plan__no-results">
                <p>
                  {routines.length
                    ? "No hay rutinas con ese nombre."
                    : "Todavía no tienes rutinas guardadas."}
                </p>
                {query && (
                  <button type="button" onClick={() => setQuery("")}>
                    Ver todas las rutinas
                  </button>
                )}
              </div>
            )}
          </div>
        ) : createdPlan ? (
          <>
            <span className="quick-plan__success-icon">
              <Check aria-hidden="true" />
            </span>
            <h1 ref={titleRef} tabIndex={-1}>
              Tu semana está lista.
            </h1>
            <p className="quick-plan__intro-text">
              {createdPlan.status === "scheduled"
                ? `Comienza el ${startDate.split("-").reverse().join("/")}.`
                : "Ya puedes empezar a entrenar."}
            </p>
            <h2 className="quick-plan__created-name">
              {createdPlan.name || name || suggestedName}
            </h2>
            <p className="quick-plan__summary">
              {trainingLabel} · {durationLabel}
            </p>
            {week(false)}
            <Button
              className="mt-5 h-12 w-full"
              onClick={() => onView(createdPlan)}
            >
              Ver mi plan <ArrowRight size={18} aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <div className="quick-plan__intro">
              <h1>Organiza tu semana</h1>
              <p>
                {routineToSchedule ? (
                  <>Elige los días para <strong>{routineToSchedule.name}</strong>.</>
                ) : addedRoutine && !routineIds.includes(addedRoutineId) ? (
                  `Elige un día para «${addedRoutine.name}».`
                ) : (
                  "Elige un día para añadir una rutina."
                )}
              </p>
            </div>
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
            <fieldset
              disabled={saving || Boolean(partialPlan)}
              className="quick-plan__fields"
            >
              <div className="quick-plan__week-heading">
                <h2>Tu semana</h2>
                <span>
                  {selectedDays.length}{" "}
                  {selectedDays.length === 1 ? "día" : "días"}
                </span>
              </div>
              {week(true)}
              <div className="quick-plan__week-footer">
                <p>Los días sin rutina quedan de descanso.</p>
              </div>
              <div className="quick-plan__settings quick-plan__identity">
                <label className="quick-plan__name">
                  Nombre del plan
                  <input
                    maxLength={100}
                    placeholder={suggestedName}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
              </div>
              <details className="quick-plan__schedule">
                <summary>
                  <CalendarDays size={18} aria-hidden="true" />
                  <span>
                    {startDate === getLocalPlanDate()
                      ? "Empieza hoy"
                      : startDate
                        ? `Desde ${startDate.split("-").reverse().join("/")}`
                        : "Elige inicio"}{" "}
                    · {durationLabel}
                  </span>
                  <strong>Editar</strong>
                </summary>
                <div className="quick-plan__settings">
                  <label>
                    Empieza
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
                </div>
              </details>
              <details className="quick-plan__options">
                <summary>
                  Más opciones <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="quick-plan__settings">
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
              {routines.length > 0 && onCreateRoutine && (
                <button
                  className="quick-plan__create-routine"
                  type="button"
                  onClick={onCreateRoutine}
                >
                  <Plus size={15} aria-hidden="true" /> Crear rutina
                </button>
              )}
            </fieldset>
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
            {invalidDate && (
              <p className="quick-plan__error">
                Elige hoy o una fecha futura en «Editar».
              </p>
            )}
            {missingRoutines && (
              <p className="quick-plan__notice">
                Reemplaza las rutinas que ya no están disponibles o deja esos
                días como descanso.
              </p>
            )}
            {scheduledPlan && (
              <p className="quick-plan__notice">
                {future
                  ? `«${scheduledPlan.name}» quedará en pausa al programar este plan.`
                  : `«${scheduledPlan.name}» sigue programado para su fecha de inicio.`}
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
            {error && (
              <p role="alert" className="quick-plan__error">
                {error}
              </p>
            )}
          </>
        )}
        <span className="quick-plan__sr-only" role="status" aria-live="polite">
          {announcement}
        </span>
      </div>
    </Modal>
  );
}
