export const visibleIntakeQuestions = (questions, answers) =>
  (Array.isArray(questions) ? questions : []).filter(
    (question) => question && (!question.visibleWhen ||
      answers[question.visibleWhen.key] === question.visibleWhen.value),
  );

const questionSignature = (question) => JSON.stringify([
  question.label,
  question.type,
  Boolean(question.required),
  question.detailPrompt || "",
  Boolean(question.detailRequired),
  question.visibleWhen || null,
  question.options || [],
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
