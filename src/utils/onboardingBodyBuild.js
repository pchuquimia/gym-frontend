export const bodyBuildOptions = [
  { id: "slim", label: "Ectomorfo" },
  { id: "medium", label: "Mesomorfo" },
  { id: "broad", label: "Endomorfo" },
];

export const bodyBuildLabel = (id) => bodyBuildOptions.find((build) => build.id === id)?.label || "Sin registrar";

export const bodyBuildPortrait = (sex, id) =>
  `/images/avatars/rirfit-build-${sex === "female" ? "female" : "male"}-${id}.webp`;
