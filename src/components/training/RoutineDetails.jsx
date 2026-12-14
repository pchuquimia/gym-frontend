import { createPortal } from "react-dom";
import { ArrowLeft, Clock3, Dumbbell, Pencil, Target } from "lucide-react";
import { getPrimaryMuscleGroup, toArray } from "../../constants/exerciseTaxonomy";
import { getRoutineType, ROUTINE_LEVEL_LABELS, ROUTINE_TYPES } from "../../constants/routineTypes";
import { getExerciseImageUrl } from "../../utils/cloudinary";
import { estimateRoutineListMinutes, formatSessionDuration } from "../../utils/sessionDurationEstimate";
import ExerciseThumbnail from "../analytics/ExerciseThumbnail";
import ModalSurface from "../shared/ModalSurface";
import "./routine-details.css";

const normalize = (value = "") => String(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const getExerciseGroup = (exercise) =>
  getPrimaryMuscleGroup({ ...exercise, muscle: exercise.muscle || exercise.muscleGroup });

function groupExercises(exercises) {
  const groups = new Map();
  for (const exercise of exercises) {
    const name = getExerciseGroup(exercise) || "Sin grupo muscular";
    const key = normalize(name);
    if (!groups.has(key)) groups.set(key, { name, exercises: [] });
    groups.get(key).exercises.push(exercise);
  }
  return [...groups.values()];
}

export default function RoutineDetails({
  routine, exercises, types = ROUTINE_TYPES, levelLabels = ROUTINE_LEVEL_LABELS,
  onClose, onEdit, onStart, starting = false,
}) {
  const primaryExercises = exercises.filter(({ isExtra }) => !isExtra);
  const muscles = [...new Set(primaryExercises.map(getExerciseGroup).filter(Boolean))];
  const groups = groupExercises(exercises);
  const equipment = [...new Set(primaryExercises.flatMap((exercise) => toArray(exercise.equipment)))];
  const type = getRoutineType(routine, muscles, types);
  const cover = routine.coverImage || type?.image ||
    getExerciseImageUrl(primaryExercises.find((exercise) => getExerciseImageUrl(exercise)), { preset: "detail" }) ||
    "/images/routine-upper.webp";
  const minutes = primaryExercises.length
    ? Number(routine.estimatedMinutes) || estimateRoutineListMinutes({ ...routine, exercises: primaryExercises })
    : 0;
  const level = levelLabels[routine.level] || routine.level;
  const description = routine.description?.trim();
  const facts = [
    { Icon: Clock3, label: [minutes ? `Aprox. ${formatSessionDuration(minutes)}` : "", level].filter(Boolean).join(" · ") },
    { Icon: Target, label: muscles.join(", ") || type?.description },
    { Icon: Dumbbell, label: equipment.join(", ") },
  ];

  return createPortal(
    <ModalSurface title={routine.name} onClose={onClose} overlayClassName="routine-preview-backdrop">
      <div className="routine-preview">
        <div className="routine-preview__scroll">
          <section className="routine-preview__summary">
            <div className="routine-preview__cover">
              <img src={cover} alt="" />
            </div>
            <div className="routine-preview__bar">
              <button type="button" aria-label="Volver a rutinas" onClick={onClose} data-dialog-autofocus>
                <ArrowLeft size={23} aria-hidden="true" />
              </button>
              {onEdit && onStart && (
                <button type="button" aria-label="Editar rutina" onClick={onEdit}>
                  <Pencil size={20} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="routine-preview__content">
              <h1>{routine.name}</h1>
              <p className="routine-preview__type">
                {type?.label || muscles.join(" · ") || "Rutina de entrenamiento"}
              </p>
              <ul className="routine-preview__facts">
                {facts.filter(({ label }) => label).map(({ Icon, label }) => (
                  <li key={label}><Icon size={17} aria-hidden="true" /><span>{label}</span></li>
                ))}
              </ul>
              {description && !/^\d+ ejercicios?\.?$/i.test(description) &&
                <p className="routine-preview__description">{description}</p>}
            </div>
          </section>
          <section className="routine-preview__exercises">
            <div className="routine-preview__exercises-heading">
              <h2>Ejercicios</h2>
              {exercises.length > 0 && <span>{exercises.length} en total</span>}
            </div>
            {groups.map(({ name, exercises: group }) => (
              <div className="routine-preview__exercise-group" key={name}>
                <h3>{name}</h3>
                <ul>
                  {group.map((exercise, index) => {
                    const sets = Array.isArray(exercise.sets) ? exercise.sets.length : Number(exercise.sets);
                    const alternatives = exercise.alternatives?.length || 0;
                    const details = [
                      sets > 0 ? `${sets} ${sets === 1 ? "serie" : "series"}` : "",
                      exercise.reps ? `${exercise.reps} rep.` : "",
                      exercise.isExtra ? "Opcional" : "",
                      alternatives ? `${alternatives} ${alternatives === 1 ? "alternativa" : "alternativas"}` : "",
                    ].filter(Boolean).join(" · ");
                    return (
                      <li key={`${exercise.exerciseId || exercise.name}-${index}`}>
                        <ExerciseThumbnail
                          src={getExerciseImageUrl(exercise, { preset: "thumbnail" })}
                          className="routine-preview__exercise-image"
                        />
                        <div>
                          <strong>{exercise.name || exercise.exerciseName || "Ejercicio"}</strong>
                          {details && <p>{details}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {!groups.length && <p className="routine-preview__description">Todavía no hay ejercicios en esta rutina.</p>}
          </section>
        </div>
        <footer className="routine-preview__footer">
          <button type="button" onClick={onStart || onEdit || onClose} disabled={starting || Boolean(onStart && !exercises.length)}>
            {starting ? "Preparando rutina…" : onStart ? "Iniciar entrenamiento" : onEdit ? "Editar rutina" : "Volver"}
          </button>
        </footer>
      </div>
    </ModalSurface>,
    document.body,
  );
}
