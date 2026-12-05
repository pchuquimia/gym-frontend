export const needsOnboarding = (user) =>
  ["Cliente", "Entrenador"].includes(user?.role) &&
  user?.onboarding?.status === "pending";

export const isCoachManagedClient = (user) =>
  user?.role === "Cliente" && user?.trainingMode === "coach_managed";

export const canUseCoachMessages = (user) =>
  user?.role === "Cliente"
    ? Boolean(user.assignedTrainerId)
    : ["Admin", "Entrenador"].includes(user?.role);

export const needsCoachIntake = (user) => {
  if (!isCoachManagedClient(user)) return false;
  const assignedCoachId = String(user?.assignedTrainerId || "");
  const intakeCoachId = String(user?.coachIntake?.coachId || "");
  return (
    !assignedCoachId ||
    user?.coachIntake?.status !== "submitted" ||
    !user?.coachIntake?.submittedAt ||
    intakeCoachId !== assignedCoachId
  );
};

export const getManagedAthleteJourneyStage = (
  user,
  activePlan = null,
  hasPendingPlanFollowUp = false,
  planning = null,
) => {
  if (!isCoachManagedClient(user)) return null;
  if (needsCoachIntake(user)) return "evaluation_pending";
  if (activePlan || planning?.status === "active" || hasPendingPlanFollowUp) {
    return "plan_assigned";
  }
  if (planning?.status === "scheduled") return "plan_scheduled";
  if (planning?.status === "draft") return "plan_drafting";
  return "evaluation_submitted";
};

export const getUserHome = (user) => {
  if (needsOnboarding(user)) {
    return isCoachManagedClient(user) ? "dashboard" : "onboarding";
  }
  if (user?.role === "Admin") return "dashboard";
  if (user?.role === "Entrenador") return "trainer";
  return "dashboard";
};

export const getNewAthleteDashboardStage = ({
  user,
  coachAthlete,
  managedAthleteStage,
  activePlan,
  activeTraining,
  routines = [],
  routinesLoading,
  routinesError,
  trainings = [],
}) => {
  if (
    user?.role !== "Cliente" ||
    isCoachManagedClient(user) ||
    coachAthlete ||
    managedAthleteStage ||
    activePlan ||
    activeTraining ||
    routinesLoading ||
    routinesError ||
    trainings.length
  ) {
    return null;
  }

  const hasTrainableRoutine = routines.some(
    (routine) =>
      routine.isAvailableForTraining !== false &&
      (Array.isArray(routine.exercises)
        ? routine.exercises.some((exercise) => !exercise.isExtra)
        : Number(routine.exerciseCount) > 0),
  );
  return hasTrainableRoutine ? "ready_to_train" : "no_routine";
};
