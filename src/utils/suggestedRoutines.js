import { ROUTINE_TYPES } from "../constants/routineTypes";
import { buildExerciseFamilies } from "./exerciseDiscovery";

const templates = [
  { id: "full_body", families: ["leg-press|squat", "bench-press|push-up", "lat-pulldown|row"], priorities: ["legs", "chest", "arms", "core"] },
  { id: "push", families: ["bench-press|push-up", "shoulder-press|lateral-raise", "triceps-extension"], priorities: ["chest", "arms"] },
  { id: "pull", families: ["lat-pulldown|pull-up", "row", "biceps-curl"], priorities: ["arms"] },
  { id: "legs", families: ["leg-press|squat", "leg-curl|hip-thrust|deadlift", "calf-raise|leg-extension"], priorities: ["legs"] },
  { id: "core", families: ["plank", "crunch"], priorities: ["core"] },
];

export function buildSuggestedRoutines(catalog, profile, branch) {
  const available = catalog.filter((exercise) =>
    (exercise.id || exercise._id) &&
    (!branch || !exercise.branches?.length || exercise.branches.includes(branch) || exercise.branches.includes("general")),
  );
  const families = new Map(buildExerciseFamilies(available, { preferInferredFamily: true })
    .map(({ id, primary }) => [id, primary]));
  const priorities = profile?.musclePriorities || [];
  const level = ["intermediate", "advanced"].includes(profile?.experienceLevel)
    ? profile.experienceLevel
    : "beginner";
  const shortSession = Number(profile?.preferredSessionMinutes) > 0 && Number(profile.preferredSessionMinutes) <= 20;
  const sets = shortSession || level === "beginner" ? 2 : 3;

  return templates.flatMap(({ id, families: slots, priorities: focus }) => {
    const type = ROUTINE_TYPES.find((item) => item.id === id);
    const matches = slots.map((slot) => slot.split("|").map((family) => families.get(family)).find(Boolean));
    const exercises = matches.filter(Boolean);
    if (exercises.length < 2 || (id === "full_body" && exercises.length !== slots.length)) return [];
    return [{
      id: `suggested-${id}`,
      name: type.label,
      templateGroup: id,
      branch: branch || "general",
      level,
      description: type.description,
      suggested: true,
      priority: focus.filter((item) => priorities.includes(item)).length,
      exercises: exercises.map((exercise) => ({
        exerciseId: exercise.id || exercise._id,
        name: exercise.name,
        muscle: exercise.muscle,
        sets,
      })),
    }];
  }).sort((a, b) => b.priority - a.priority);
}
