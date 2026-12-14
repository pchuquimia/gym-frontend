export const coachIntakeDraftKey = (accountId, coachId) =>
  accountId && coachId
    ? `rirfit_onboarding_draft:coach:${encodeURIComponent(accountId)}:${encodeURIComponent(coachId)}`
    : null;

export const hasIntakeDraftProgress = (draft) =>
  Boolean(draft && (draft.intakeQuestionIndex > 0 || Object.keys(draft.intakeAnswers || {}).length));

export const hasSavedIntakeDraft = (user) => {
  const key = coachIntakeDraftKey(user?.id || user?._id, user?.assignedTrainerId || user?.coachIntake?.coachId);
  if (!key) return false;
  try {
    return hasIntakeDraftProgress(JSON.parse(window.localStorage.getItem(key)));
  } catch {
    return false;
  }
};

export const intakeChoiceValue = (answer) =>
  answer && typeof answer === "object" && !Array.isArray(answer) ? answer.value : answer;

export const formatIntakeAnswer = (value, detail) => {
  const primary = Array.isArray(value) ? value.join(", ") : String(value ?? "").trim();
  return [primary, detail?.trim()].filter(Boolean).join(" · ");
};

export const usesIntakeWeeklyFrequency = (question) =>
  question?.key === "weekly_availability" && question.type === "single_choice" &&
  question.options?.some((option) => /^([1-7]) días?(?: o más)?$|^Todos los días$/i.test(option));

export const usesIntakeSessionDuration = (question) =>
  question?.key === "session_duration" && question.type === "single_choice" &&
  question.options?.length > 0 && question.options.every((option) => /^(15|30|45|60|75|90) minutos(?: o más)?$/.test(option));

export const usesIntakeDailyLifestyle = (question) =>
  question?.key === "daily_activity" && question.type === "single_choice" &&
  question.options?.includes("Sedentaria") &&
  question.options.every((option) => ["Sedentaria", "Ligera", "Moderada", "Alta"].includes(option));

export const visibleIntakeQuestions = (questions, answers) =>
  (Array.isArray(questions) ? questions : []).filter(
    (question) => question && (!question.visibleWhen ||
      (question.visibleWhen.anyOf || [question.visibleWhen.value]).includes(intakeChoiceValue(answers[question.visibleWhen.key]))),
  );

export const toggleIntakeChoice = (values, option, exclusiveOptions = []) => {
  if (values.includes(option)) return values.filter((value) => value !== option);
  if (exclusiveOptions.includes(option)) return [option];
  return [...values.filter((value) => !exclusiveOptions.includes(value)), option];
};

const questionSignature = (question) => JSON.stringify([
  question.label,
  question.type,
  Boolean(question.required),
  question.detailPrompt || "",
  Boolean(question.detailRequired),
  question.visibleWhen || null,
  question.options || [],
  ...(question.exclusiveOptions?.length ? [question.exclusiveOptions] : []),
]);

export const intakeQuestionSignatures = (questions) =>
  Object.fromEntries(questions.map((question) => [question.key, questionSignature(question)]));

export const reconcileIntakeDraft = (draft, questions, version) => {
  const signatures = intakeQuestionSignatures(questions);
  const previous = draft.intakeQuestionSignatures;
  const answers = draft.intakeAnswers || {};
  const versionChanged = Boolean(draft.intakeSettingsVersion && draft.intakeSettingsVersion !== version);
  if (!previous && !versionChanged) {
    return { intakeQuestionSignatures: signatures };
  }
  const changed = versionChanged || !previous ||
    JSON.stringify(previous) !== JSON.stringify(signatures);
  if (!changed) return { intakeQuestionSignatures: signatures };

  const restored = Object.fromEntries(
    Object.entries(answers).filter(([key]) =>
      Object.hasOwn(signatures, key) && previous?.[key] === signatures[key],
    ),
  );
  const visible = visibleIntakeQuestions(questions, restored);
  const reviewKeys = questions
    .filter(({ key }) => previous?.[key] !== signatures[key] || !Object.hasOwn(restored, key))
    .map(({ key }) => key);
  const firstForReview = visible.findIndex(({ key }) => reviewKeys.includes(key));
  return {
    intakeQuestionSignatures: signatures,
    intakeAnswers: restored,
    intakeQuestionIndex: firstForReview < 0 ? visible.length : firstForReview,
    intakeReviewKeys: reviewKeys,
  };
};
