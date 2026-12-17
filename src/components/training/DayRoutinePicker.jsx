import { useMemo } from "react";
import { Check, Moon, Pencil, Plus, Search, X } from "lucide-react";
import { getPrimaryMuscleGroup } from "../../constants/exerciseTaxonomy";
import { getRoutineType } from "../../constants/routineTypes";
import { formatMuscleGroup } from "../../utils/sessionAnalytics";
import { estimateRoutineListMinutes } from "../../utils/sessionDurationEstimate";
import { getExerciseImageUrl } from "../../utils/cloudinary";
import { Input } from "../ui/field";
import { RoutineListRow } from "./TrainingWorkspace";

const normalize = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

function describeRoutine(routine) {
  const exercises = routine.exercises || [];
  const groups = exercises
    .filter((item) => !item.isExtra)
    .map((item) =>
      getPrimaryMuscleGroup({
        ...item,
        muscle: item.muscle || item.muscleGroup,
      }),
    )
    .filter(Boolean);
  const muscles = [...new Set(groups.map(formatMuscleGroup))];
  const type = getRoutineType(routine, muscles);
  const name = normalize(routine.name);
  const focus = muscles.filter((muscle) => !name.includes(normalize(muscle)));
  const count = routine.totalExerciseCount ?? exercises.length;
  return {
    routine,
    id: String(routine.id || routine._id),
    count,
    minutes: count
      ? Number(routine.estimatedMinutes) || estimateRoutineListMinutes(routine)
      : 0,
    image:
      routine.coverImage ||
      routine.preview?.[0]?.url ||
      (!exercises.some((item) => !item.isExtra && getExerciseImageUrl(item))
        ? type?.image
        : undefined),
    focus:
      focus.slice(0, 2).join(" · ") +
      (focus.length > 2 ? ` +${focus.length - 2}` : ""),
    search: normalize(
      [
        routine.name,
        type?.label,
        ...muscles,
        ...exercises.map((item) => item.exerciseName || item.name),
      ].join(" "),
    ),
  };
}

export default function DayRoutinePicker({
  routines,
  days,
  dayRoutines,
  day,
  isRest,
  query,
  onQueryChange,
  onChoose,
  onCreate,
  custom,
  onCustomize,
}) {
  const catalog = useMemo(() => routines.map(describeRoutine), [routines]);
  const selected = custom ? null : dayRoutines[day];
  const search = normalize(query);
  const matches = catalog.filter((item) => item.search.includes(search));
  const groups = [
    {
      label: "Mis rutinas",
      items: matches.filter((item) => !item.routine.trainingPlanId),
    },
    {
      label: "De mi planificación",
      items: matches.filter((item) => item.routine.trainingPlanId),
    },
  ].filter((group) => group.items.length);
  // Keep the current selection in its source group, even with duplicate names.
  for (const group of groups) {
    const index = group.items.findIndex((item) => item.id === selected);
    if (index > 0) group.items.unshift(...group.items.splice(index, 1));
  }
  if (selected && groups[1]?.items[0].id === selected) groups.reverse();

  if (custom) {
    const current = describeRoutine(custom);
    if (current.search.includes(search)) {
      groups.unshift({ label: "Personalizada para este día", items: [current] });
    }
  }

  return (
    <div
      className={`quick-plan__picker${catalog.length > 4 ? " is-long" : ""}`}
    >
      <div className="quick-plan__search">
        <Search size={18} aria-hidden="true" />
        <Input
          type="search"
          aria-label="Buscar rutina"
          placeholder="Rutina, músculo o ejercicio"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => onQueryChange("")}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="quick-plan__choice-list" key={search}>
        {groups.map(({ label, items }) => (
          <section
            key={label}
            className="quick-plan__choices"
            aria-label={label}
          >
            <h4>
              {label} <span>{items.length}</span>
            </h4>
            <div className="training-routine-list">
              {items.map(({ id, routine, image, count, minutes, focus }) => {
                const otherDays = routine === custom ? [] : days
                  .filter(
                    ([index]) => index !== day && dayRoutines[index] === id,
                  )
                  .map(([, name]) =>
                    name.startsWith("Día ") ? name : name.slice(0, 3),
                  );
                return (
                  <RoutineListRow
                    key={id}
                    routine={routine}
                    image={image}
                    focus={focus}
                    usage={
                      otherDays.length
                        ? `En el plan · ${otherDays.join(", ")}`
                        : ""
                    }
                    exerciseCount={count}
                    estimatedMinutes={minutes}
                    label={routine.name}
                    pressed={routine === custom || selected === id}
                    onSelect={() => onChoose(id, routine === custom ? custom : undefined)}
                    action={
                      <span
                        className="quick-plan__pick-icon"
                        aria-hidden="true"
                      >
                        {routine === custom || selected === id ? (
                          <Check size={17} strokeWidth={2.5} />
                        ) : (
                          <Plus size={18} />
                        )}
                      </span>
                    }
                  >
                    {onCustomize && (
                      <button
                        className="quick-plan__edit-copy"
                        type="button"
                        aria-label={`${routine === custom ? "Editar personalización de" : "Personalizar"} ${routine.name}`}
                        onClick={() => onCustomize(routine)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        {routine === custom ? "Editar personalización" : "Personalizar"}
                      </button>
                    )}
                  </RoutineListRow>
                );
              })}
            </div>
          </section>
        ))}
        {!groups.length && (
          <p className="quick-plan__notice" role="status">
            {routines.length
              ? "No hay coincidencias. Prueba con otro músculo o ejercicio."
              : "Crea tu primera rutina para asignarla a este día."}
          </p>
        )}
      </div>
      <div className="quick-plan__picker-actions">
        <button
          type="button"
          className="quick-plan__rest"
          aria-pressed={isRest}
          onClick={() => onChoose("")}
        >
          {isRest ? (
            <Check size={17} aria-hidden="true" />
          ) : (
            <Moon size={17} aria-hidden="true" />
          )}
          Descanso
        </button>
        {onCreate && (
          <button type="button" onClick={onCreate}>
            <Plus size={17} aria-hidden="true" /> Crear rutina
          </button>
        )}
      </div>
    </div>
  );
}
