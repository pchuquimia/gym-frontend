import { Check } from "lucide-react";
import ExerciseThumbnail from "../analytics/ExerciseThumbnail";
import { toArray } from "../../constants/exerciseTaxonomy";
import { getExerciseImageUrl } from "../../utils/cloudinary";

const getExerciseEquipmentLabel = (exercise) => {
  const equipment = toArray(exercise.equipment).filter(Boolean);
  return equipment.length ? equipment.slice(0, 2).join(" · ") : "Sin equipo";
};

export default function ExercisePickerOption({ option, selected, onToggle }) {
  const thumb = getExerciseImageUrl(option, { width: 320, height: 320 });

  return (
    <button
      type="button"
      onClick={() => onToggle(option.id)}
      aria-label={`${option.name}, ${option.muscle}, ${getExerciseEquipmentLabel(option)}`}
      aria-pressed={selected}
      className={`grid min-h-[112px] w-full grid-cols-[88px_minmax(0,1fr)_24px] items-center gap-3 px-3 py-3 text-left transition sm:grid-cols-[104px_minmax(0,1fr)_24px] ${selected ? "theme-accent-solid" : "bg-[color:var(--card)]"}`}
    >
      <div className="h-[88px] w-[88px] overflow-hidden rounded-2xl bg-[color:var(--surface-subtle)] sm:h-[104px] sm:w-[104px]">
        <ExerciseThumbnail
          src={thumb}
          alt=""
          fallback={(option.name || "?").charAt(0).toUpperCase()}
          className="h-full w-full text-xs font-semibold [&_img]:object-contain"
        />
      </div>
      <div className="min-w-0">
        <p
          className={`line-clamp-2 text-[15px] font-medium leading-[1.2] tracking-[-0.015em] ${selected ? "text-[color:var(--accent-contrast)]" : "text-[color:var(--text)]"}`}
        >
          {option.name}
        </p>
        <p
          className={`mt-1.5 truncate text-xs leading-4 ${selected ? "text-[color:var(--accent-contrast)] opacity-75" : "text-[color:var(--text-muted)]"}`}
        >
          {option.muscle} · {getExerciseEquipmentLabel(option)}
        </p>
      </div>
      <span
        className={`grid h-6 w-6 place-items-center rounded-full border transition ${
          selected
            ? "border-[color:var(--accent-contrast)] bg-[color:var(--accent-contrast)] text-[color:var(--accent)]"
            : "border-[color:var(--border)] text-transparent"
        }`}
      >
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </button>
  );
}
