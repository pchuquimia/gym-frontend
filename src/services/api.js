import { getLocalPlanDate } from "../utils/quickPlan";
import { API_URL, axiosClient } from "./axiosConfig";
import {
  readCachedSystemCatalog,
  writeCachedSystemCatalog,
} from "./exerciseCatalogCache";

const EXERCISE_FIELDS =
  "name,localizedNames,nameEnglish,nameSpanish,slug,aliases,category,categories,bodyRegion,navigationRegion,primaryMuscleGroup,muscle,primaryMuscle,primaryMuscles,secondaryMuscles,stabilizerMuscles,movementPattern,movementPatterns,equipment,loadType,weightConfig,exerciseType,laterality,kineticChain,executionType,stability,position,difficulty,goals,mechanics,force,precautions,description,instructions,commonMistakes,branches,tags,type,ownerId,image,imagePublicId,media,thumb,supportsUnilateral,movementMode,source,classificationStatus,isActive,updatedAt,createdAt";

const localTodayKey = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

async function request(path, options = {}) {
  const { method = "GET", body, headers, ...config } = options;
  const response = await axiosClient.request({
    url: path,
    method,
    data: body ? JSON.parse(body) : undefined,
    headers,
    timeout: config.timeout ?? (method === "GET" ? 20_000 : 45_000),
    ...config,
  });
  return response.data;
}

export const api = {
  register: (payload) =>
    request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  googleLogin: (credential, options = {}) =>
    request("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential, ...options }),
    }),
  getDemoStatus: () => request("/api/auth/demo/status"),
  demoLogin: (role) =>
    request("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ role }),
      timeout: 60_000,
    }),
  forgotPassword: (payload) =>
    request("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resetPassword: (payload) =>
    request("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyEmail: (payload) =>
    request("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resendVerification: (payload) =>
    request("/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  devAdminLogin: () => request("/api/auth/dev-admin", { method: "POST" }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  // AuthContext handles verification failures and OAuth returns itself.
  me: () =>
    request("/api/auth/me", { timeout: 8_000, skipSessionExpiration: true }),
  getProfile: () => request("/api/auth/profile"),
  getProfileSummary: () => request("/api/auth/profile-summary"),
  updateAccount: (payload) =>
    request("/api/auth/account", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAccount: (payload) =>
    request("/api/auth/account", {
      method: "DELETE",
      body: JSON.stringify(payload),
    }),
  updateProfile: (payload) =>
    request("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  completeOnboarding: (payload) =>
    request("/api/auth/onboarding", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  selectOnboardingAccountType: (accountType) =>
    request("/api/auth/onboarding/account-type", {
      method: "PATCH",
      body: JSON.stringify({ accountType }),
    }),
  completeCoachOnboarding: (payload) =>
    request("/api/auth/onboarding/coach", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateSecurity: (payload) =>
    request("/api/auth/security", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  changePassword: (payload) =>
    request("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAuthSessions: () => request("/api/auth/sessions"),
  logoutAllSessions: () => request("/api/auth/logout-all", { method: "POST" }),

  requestCoachAccess: (payload) =>
    request("/api/users/coach-application", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reviewCoachApplication: (id, decision, reason = "") =>
    request(`/api/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ coachApplicationDecision: decision, reason }),
    }),
  getUsers: () => request("/api/users"),
  getAdminTestAccount: () => request("/api/users/test-account"),
  createAdminTestAccount: () => request("/api/users/test-account", { method: "POST" }),
  resetAdminTestAccount: (accountId) => request("/api/users/test-account/reset", {
    method: "POST",
    body: JSON.stringify({ accountId }),
  }),
  rotateAdminTestAccountAccess: (accountId) => request("/api/users/test-account/access", {
    method: "POST",
    body: JSON.stringify({ accountId }),
  }),
  updateUser: (id, payload) =>
    request(`/api/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateUserSubscription: (id, payload) =>
    request(`/api/users/${id}/subscription`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteUser: (id) => request(`/api/users/${id}`, { method: "DELETE" }),
  getAssignedClients: () => request("/api/users/clients"),
  searchFoodNutrition: (query, options = {}) =>
    request(
      `/api/nutrition/foods/search?${new URLSearchParams({ q: query })}`,
      options,
    ),
  getNutritionDay: (params = {}, options = {}) =>
    request(`/api/nutrition/day?${new URLSearchParams(params)}`, options),
  getRecentNutrition: (options = {}) => request("/api/nutrition/recent", options),
  getNutritionWeek: (start, { athleteId, ...options } = {}) =>
    request(`/api/nutrition/week?${new URLSearchParams({ start, ...(athleteId && { athleteId }) })}`, options),
  getFoodPortions: (foodId, options = {}) =>
    request(
      `/api/nutrition/foods/${encodeURIComponent(foodId)}/portions`,
      options,
    ),
  analyzeMeal: (payload, signal) =>
    request("/api/nutrition/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
      signal,
      timeout: 45_000,
    }),
  updateNutritionGoals: (goals) =>
    request("/api/nutrition/goals", { method: "PATCH", body: JSON.stringify({ goals }) }),
  completeNutritionMeal: (payload) =>
    request("/api/nutrition/day", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getCoachNutrition: (athleteId, params = {}, options = {}) =>
    request(
      `/api/nutrition/athletes/${athleteId}?${new URLSearchParams(params)}`,
      options,
    ),
  createNutritionPlan: (athleteId, payload) =>
    request(`/api/nutrition/athletes/${athleteId}/plans`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMessageConversations: (options = {}) => request("/api/messages", options),
  getConversationMessages: (peerId, { before, ...options } = {}) =>
    request(
      `/api/messages/${peerId}${before ? `?before=${encodeURIComponent(before)}` : ""}`,
      options,
    ),
  sendCoachMessage: (peerId, payload) =>
    request(`/api/messages/${peerId}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  markConversationRead: (peerId, messageIds) =>
    request(`/api/messages/${peerId}/read`, {
      method: "PATCH",
      body: JSON.stringify({ messageIds }),
    }),
  getCoachAthletes: () => request("/api/coach/athletes"),
  getCoachPlans: () => request("/api/coach/plans"),
  getCoachPortfolio: () =>
    request(`/api/coach/portfolio?today=${getLocalPlanDate()}`),
  getCoachNotifications: () => request("/api/coach/notifications"),
  markCoachNotificationsRead: () =>
    request("/api/coach/notifications/read", { method: "POST" }),
  getNotifications: () => request("/api/notifications"),
  markNotificationsRead: () =>
    request("/api/notifications/read", { method: "POST" }),
  getCoachPlanCatalog: () => request("/api/coach/plan-catalog"),
  getCoachLinkCode: () =>
    request("/api/coach/link-code?includeAthleteCount=false"),
  regenerateCoachLinkCode: () =>
    request("/api/coach/link-code/regenerate", { method: "POST" }),
  getCoachInvitation: (token) =>
    request(`/api/coach/invitations/${encodeURIComponent(token)}`),
  getCoachInvitations: () => request("/api/coach/invitations"),
  createCoachInvitation: () =>
    request("/api/coach/invitations", { method: "POST" }),
  revokeCoachInvitation: (invitationId) =>
    request(`/api/coach/invitations/${invitationId}`, { method: "DELETE" }),
  acceptCoachInvitation: (token, confirmTransfer = false) =>
    request(`/api/coach/invitations/${encodeURIComponent(token)}/accept`, {
      method: "POST",
      body: JSON.stringify({ confirmTransfer }),
    }),
  getCoachRelationship: () => request("/api/coach/relationship"),
  getCoachIntakeForm: () => request("/api/coach/intake-form"),
  getCoachWorkflowSettings: () => request("/api/coach/workflow-settings"),
  updateCoachWorkflowSettings: (payload) =>
    request("/api/coach/workflow-settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  connectCoach: (coachCode, confirmTransfer = false) =>
    request("/api/coach/relationship", {
      method: "POST",
      body: JSON.stringify({ coachCode, confirmTransfer }),
    }),
  disconnectCoach: () =>
    request("/api/coach/relationship", { method: "DELETE" }),
  releaseCoachAthlete: (athleteId) =>
    request(`/api/coach/athletes/${athleteId}/relationship`, {
      method: "DELETE",
    }),
  getCoachAthleteOverview: (athleteId, options = {}) =>
    request(`/api/coach/athletes/${athleteId}/overview?today=${getLocalPlanDate()}`, options),
  getCoachFollowUpHistory: (athleteId, type, filters, options = {}) =>
    request(`/api/coach/athletes/${athleteId}/follow-up/${type}?${new URLSearchParams(filters)}`, options),
  markCoachPlanReviewed: (athleteId, planId, dueDate) =>
    request(`/api/coach/athletes/${athleteId}/plans/${planId}/review`, {
      method: "POST", body: JSON.stringify({ dueDate }),
    }),
  getCoachWeeklyReport: (athleteId) =>
    request(
      `/api/coach/athletes/${athleteId}/weekly-report?today=${getLocalPlanDate()}`,
    ),
  generateCoachPlanDraft: (athleteId, frequency) =>
    request(`/api/coach/athletes/${athleteId}/plan-draft`, {
      method: "POST",
      body: JSON.stringify({ frequency, today: getLocalPlanDate() }),
    }),
  getCheckIns: (athleteId = "", { from, to } = {}) => {
    const query = new URLSearchParams();
    if (athleteId) query.set("athleteId", athleteId);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    return request(`/api/check-ins${query.size ? `?${query}` : ""}`);
  },
  getLatestCheckIn: (athleteId = "") =>
    request(
      `/api/check-ins/latest${athleteId ? `?athleteId=${athleteId}` : ""}`,
    ),
  saveCheckIn: (payload) =>
    request("/api/check-ins", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMeasurements: (athleteId = "") =>
    request(`/api/measurements${athleteId ? `?athleteId=${athleteId}` : ""}`),
  saveMeasurements: (payload) =>
    request("/api/measurements", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAssessments: (athleteId = "") =>
    request(`/api/assessments${athleteId ? `?athleteId=${athleteId}` : ""}`),
  saveFinalAssessment: (payload) =>
    request("/api/assessments/final", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getBillingSummary: () => request("/api/billing/me"),
  startBillingTrial: () => request("/api/billing/trial", { method: "POST" }),
  cancelBilling: () => request("/api/billing/cancel", { method: "POST" }),
  assignCoachRoutine: (athleteId, payload) =>
    request(`/api/coach/athletes/${athleteId}/routines`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  duplicateCoachRoutine: (athleteId, routineId, payload = {}) =>
    request(
      `/api/coach/athletes/${athleteId}/routines/${routineId}/duplicate`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  createCoachPlan: (athleteId, payload) =>
    request(`/api/coach/athletes/${athleteId}/plans`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCoachPlanStatus: (athleteId, planId, status, notifyAthlete = true) =>
    request(`/api/coach/athletes/${athleteId}/plans/${planId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, notifyAthlete }),
    }),
  updateCoachPlan: (athleteId, planId, payload) =>
    request(`/api/coach/athletes/${athleteId}/plans/${planId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteCoachPlan: (athleteId, planId) =>
    request(`/api/coach/athletes/${athleteId}/plans/${planId}`, {
      method: "DELETE",
    }),
  getTrainingPlans: (athleteId = "") =>
    request(`/api/plans${athleteId ? `?athleteId=${athleteId}` : ""}`),
  createTrainingPlan: (payload) =>
    request("/api/plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  extendTrainingPlan: (planId, payload) =>
    request(`/api/plans/${planId}/extend`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTrainingPlan: (planId, payload) =>
    request(`/api/plans/${planId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateTrainingPlanStatus: (planId, status) =>
    request(`/api/plans/${planId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  getPlanTemplates: () => request("/api/plan-templates"),
  createPlanTemplate: (payload) =>
    request("/api/plan-templates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePlanTemplate: (id, payload) =>
    request(`/api/plan-templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deletePlanTemplate: (id) =>
    request(`/api/plan-templates/${id}`, { method: "DELETE" }),
  assignRoutineToPlanSlot: (planId, slotId, routineId) =>
    request(`/api/plans/${planId}/slots/${slotId}/routine`, {
      method: "POST",
      body: JSON.stringify({ routineId }),
    }),
  advanceTrainingPlanCycle: (planId) =>
    request(`/api/plans/${planId}/cycle/advance`, { method: "POST" }),
  deleteTrainingPlan: (planId) =>
    request(`/api/plans/${planId}`, { method: "DELETE" }),

  getExercises: (params = {}, options = {}) => {
    const query = new URLSearchParams({
      limit: params.limit ?? 1000,
      fields: params.fields ?? EXERCISE_FIELDS,
      page: params.page ?? 1,
      meta: params.meta ?? false,
      q: params.q ?? "",
      branch: params.branch ?? "",
      muscle: params.muscle ?? "",
      category: params.category ?? "",
      excludeCategory: params.excludeCategory ?? "",
      bodyRegion: params.bodyRegion ?? "",
      navigationRegion: params.navigationRegion ?? "",
      primaryMuscleGroup: params.primaryMuscleGroup ?? "",
      movementPattern: params.movementPattern ?? "",
      equipment: params.equipment ?? "",
      exerciseType: params.exerciseType ?? "",
      laterality: params.laterality ?? "",
      kineticChain: params.kineticChain ?? "",
      executionType: params.executionType ?? "",
      stability: params.stability ?? "",
      position: params.position ?? "",
      difficulty: params.difficulty ?? "",
      goal: params.goal ?? "",
      ownerId: params.ownerId ?? "",
      type: params.type ?? "",
      sort: params.sort ?? "",
    }).toString();
    return request(`/api/exercises?${query}`, options);
  },
  getExerciseCatalogVersion: () =>
    request("/api/exercises/catalog/version", { skipAuth: true }),
  getSystemExerciseCatalog: (params = {}) => {
    const query = new URLSearchParams({
      fields: params.fields ?? EXERCISE_FIELDS,
      language: params.language ?? "es",
      version: params.version ?? "",
    });
    return request(`/api/exercises/catalog/system?${query}`, {
      skipAuth: true,
    });
  },
  getCustomExerciseCatalog: (params = {}) => {
    const query = new URLSearchParams({
      fields: params.fields ?? EXERCISE_FIELDS,
      ownerId: params.ownerId ?? "",
    });
    return request(`/api/exercises/catalog/custom?${query}`);
  },
  getVersionedExerciseCatalog: async (params = {}) => {
    const language = params.language === "en" ? "en" : "es";
    const fields = params.fields ?? EXERCISE_FIELDS;
    const [catalogVersion, customCatalog] = await Promise.all([
      api.getExerciseCatalogVersion(),
      api.getCustomExerciseCatalog({
        fields,
        ownerId: params.ownerId,
      }),
    ]);
    const cacheKey = `v1:${catalogVersion.version}:${language}:${fields}`;
    let systemCatalog = await readCachedSystemCatalog(cacheKey);
    if (!systemCatalog?.items) {
      systemCatalog = await api.getSystemExerciseCatalog({
        fields,
        language,
        version: catalogVersion.version,
      });
      await writeCachedSystemCatalog(cacheKey, systemCatalog);
    }
    const merged = new Map(
      (systemCatalog.items || []).map((exercise) => [
        String(exercise._id || exercise.id),
        exercise,
      ]),
    );
    (customCatalog.items || []).forEach((exercise) => {
      merged.set(String(exercise._id || exercise.id), exercise);
    });
    return [...merged.values()];
  },
  getExerciseFacets: (options = {}) =>
    request("/api/exercises/facets", options),
  getExercise: (id) => request(`/api/exercises/${id}`),
  createExercise: (payload) =>
    request("/api/exercises", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateExercise: (id, payload) =>
    request(`/api/exercises/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteExercise: (id) => request(`/api/exercises/${id}`, { method: "DELETE" }),
  getInactiveExercises: () => request("/api/exercises/admin/inactive"),
  restoreInactiveExercise: (id) =>
    request(`/api/exercises/admin/inactive/${encodeURIComponent(id)}/restore`, {
      method: "POST",
    }),
  permanentlyDeleteInactiveExercise: (id) =>
    request(`/api/exercises/admin/inactive/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getExerciseMigrationCandidates: () =>
    request("/api/exercises/admin/migrations"),
  migrateExerciseCatalogData: (payload) =>
    request("/api/exercises/admin/migrations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getExerciseMergeCandidates: () =>
    request("/api/exercises/admin/merge-candidates"),
  getExerciseMergeImpact: (id) =>
    request(`/api/exercises/admin/merge-impact/${id}`),
  mergeExercises: (payload) =>
    request("/api/exercises/admin/merge", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteLegacyExercise: (id) =>
    request(`/api/exercises/admin/legacy/${id}`, { method: "DELETE" }),
  getCodexImageRequests: (exerciseId, limit = 1) => {
    const query = new URLSearchParams({ exerciseId, limit }).toString();
    return request(`/api/exercises/admin/codex-image-requests?${query}`);
  },
  getExerciseImageWorkspace: (query = "") =>
    request(
      `/api/exercises/admin/image-workspace?${new URLSearchParams({ q: query })}`,
    ),
  createCodexImageBatch: (payload) =>
    request("/api/exercises/admin/codex-image-requests/batch", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCodexImageReviewQueue: (limit = 20) =>
    request(
      `/api/exercises/admin/codex-image-review-queue?${new URLSearchParams({ limit })}`,
    ),
  reviewCodexImageRequest: (requestId, decision, reason = "") =>
    request(`/api/exercises/admin/codex-image-requests/${requestId}/review`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    }),
  enqueueCodexExerciseImages: (limit) =>
    request("/api/exercises/admin/codex-image-requests/auto-enqueue", {
      method: "POST",
      body: JSON.stringify(limit ? { limit } : {}),
    }),
  createCodexImageRequest: (id, instruction) =>
    request(`/api/exercises/admin/${id}/codex-image-requests`, {
      method: "POST",
      body: JSON.stringify({ instruction }),
    }),
  discardCodexImageRequest: (requestId) =>
    request(`/api/exercises/admin/codex-image-requests/${requestId}`, {
      method: "DELETE",
    }),
  applyCodexImageRequest: (requestId) =>
    request(`/api/exercises/admin/codex-image-requests/${requestId}/apply`, {
      method: "POST",
    }),
  replaceExerciseImage: async (id, file) => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosClient.post(
      `/api/exercises/admin/${id}/image`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } },
    );
    return response.data;
  },
  uploadExerciseMedia: async (id, formData) => {
    const response = await axiosClient.post(
      `/api/exercises/${id}/media`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      },
    );
    return response.data;
  },

  getRoutines: (params = {}) => {
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
      ...(params.kind ? { kind: params.kind } : {}),
      ...(params.includeArchived ? { includeArchived: "true" } : {}),
    }).toString();
    return request(`/api/routines?${query}`);
  },
  createRoutine: (payload) =>
    request("/api/routines", { method: "POST", body: JSON.stringify(payload) }),
  updateRoutine: (id, payload) =>
    request(`/api/routines/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteRoutine: (id) => request(`/api/routines/${id}`, { method: "DELETE" }),
  restoreRoutine: (id) =>
    request(`/api/routines/${id}/restore`, { method: "PATCH" }),
  getPreference: (userId) =>
    request(`/api/preferences${userId ? `?userId=${userId}` : ""}`),
  setPreference: (payload) =>
    request("/api/preferences", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWeighIns: (params = {}) => {
    const query = new URLSearchParams({
      from: params.from ?? "",
      to: params.to ?? "",
      today: params.today ?? "",
      athleteId: params.athleteId ?? "",
    }).toString();
    return request(`/api/weigh-ins?${query}`);
  },
  saveWeighIn: (payload) =>
    request("/api/weigh-ins", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWeighIn: (id) => request(`/api/weigh-ins/${id}`, { method: "DELETE" }),

  getHydration: (params = {}) => {
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
      date: params.date ?? localTodayKey(),
      from: params.from ?? "",
      to: params.to ?? "",
    }).toString();
    return request(`/api/hydration?${query}`);
  },
  addHydration: (payload) =>
    request("/api/hydration", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  completeHydration: (payload) =>
    request("/api/hydration/complete", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateHydrationGoal: (payload) =>
    request("/api/hydration/goal", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteHydrationEntry: (id) =>
    request(`/api/hydration/${id}`, { method: "DELETE" }),

  getSessions: (params = {}) => {
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
      from: params.from ?? "",
      to: params.to ?? "",
      limit: params.limit ?? 500,
      fields: params.fields ?? "",
      meta: params.meta ?? false,
      cursor: params.cursor ?? "",
    }).toString();
    return request(`/api/sessions?${query}`);
  },
  createSession: (payload) =>
    request("/api/sessions", { method: "POST", body: JSON.stringify(payload) }),
  deleteSession: (id) => request(`/api/sessions/${id}`, { method: "DELETE" }),

  getTrainings: (params = {}) => {
    const query = new URLSearchParams({
      page: params.page ?? 1,
      limit: params.limit ?? 120,
      fields:
        params.fields ??
        "date,createdAt,routineId,routineName,progressScopeId,orderSignature,branch,durationSeconds,durationOverrideSeconds,workSeconds,restSeconds,pauseSeconds,timeEvents,exerciseDurations.exerciseId,exerciseDurations.durationSeconds,exerciseDurations.durationOverrideSeconds,exerciseDurations.workSeconds,exerciseDurations.restSeconds,totalVolume,volumeBreakdown,exercises.exerciseId,exercises.exerciseName,exercises.muscleGroup,exercises.primaryMuscleGroup,exercises.primaryMuscles,exercises.secondaryMuscles,exercises.stabilizerMuscles,exercises.equipment,exercises.loadType,exercises.weightBasis,exercises.barWeightKg,exercises.implementCount,exercises.order,exercises.plannedOrder,exercises.actualOrder,exercises.orderContext,exercises.movementMode,exercises.sets",
      from: params.from ?? "",
      to: params.to ?? "",
      routineId: params.routineId ?? "",
      progressScopeId: params.progressScopeId ?? "",
      includeTrainingPlanId: params.includeTrainingPlanId ?? "",
      excludeProgressScopeId: params.excludeProgressScopeId ?? "",
      athleteId: params.athleteId ?? "",
      meta: params.meta ?? false,
      cursor: params.cursor ?? "",
    }).toString();
    return request(`/api/trainings?${query}`, { timeout: 45_000 });
  },
  getTraining: (id, options) => request(`/api/trainings/${encodeURIComponent(id)}`, options),
  getExerciseHistory: (params = {}) => {
    const query = new URLSearchParams({
      exerciseId: params.exerciseId ?? "",
      exerciseName: params.exerciseName ?? "",
      athleteId: params.athleteId ?? "",
    }).toString();
    return request(`/api/trainings/exercise-history?${query}`, {
      timeout: 45_000,
    });
  },
  getExerciseHistoryCounts: (params = {}) => {
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
    }).toString();
    return request(`/api/trainings/exercise-counts?${query}`, {
      timeout: 45_000,
    });
  },
  migrateExerciseWeights: (payload) =>
    request("/api/trainings/exercise-weight-migration", {
      method: "POST",
      body: JSON.stringify(payload),
      timeout: 120_000,
    }),
  updateTraining: (id, payload) =>
    request(`/api/trainings/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateTrainingDuration: (id, durationSeconds) =>
    request(`/api/trainings/${id}/duration`, {
      method: "PATCH",
      body: JSON.stringify({ durationSeconds }),
    }),
  updateTrainingExerciseConfig: (trainingId, exerciseId, payload) =>
    request(
      `/api/trainings/${trainingId}/exercises/${encodeURIComponent(exerciseId)}/config`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),
  updateSessionExerciseConfig: (sessionId, payload) =>
    request(`/api/sessions/${sessionId}/config`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createTraining: (payload) =>
    request("/api/trainings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteTraining: (id) => request(`/api/trainings/${id}`, { method: "DELETE" }),
  getActiveTrainingDraft: (ownerId = "", local = null) => {
    const query = new URLSearchParams({ ownerId });
    if (local?.trainingRequestId) {
      query.set("localRequestId", local.trainingRequestId);
      const start = Array.isArray(local.timeEvents)
        ? local.timeEvents.find(event => event?.type === "session_start")?.at
        : null;
      if (start) {
        query.set("startedAt", start);
        query.set("sessionDate", local.sessionDate);
        query.set("routineId", local.selectedRoutineId);
      }
    }
    return request(`/api/training-drafts/active?${query}`, { timeout: 6_000 });
  },
  saveActiveTrainingDraft: (payload) =>
    request("/api/training-drafts/active", {
      method: "PUT",
      body: JSON.stringify(payload),
      timeout: 12_000,
    }),
  deleteActiveTrainingDraft: (
    ownerId = "",
    trainingRequestId = "",
    expectedUpdatedAt,
  ) => {
    const query = new URLSearchParams({ ownerId, trainingRequestId });
    if (expectedUpdatedAt !== undefined) {
      query.set("expectedUpdatedAt", expectedUpdatedAt || "");
    }
    return request(`/api/training-drafts/active?${query}`, {
      method: "DELETE",
      timeout: 8_000,
    });
  },
  getTrainingsSummary: (params = {}) => {
    const query = new URLSearchParams({
      from: params.from ?? "",
      to: params.to ?? "",
      routineId: params.routineId ?? "",
      athleteId: params.athleteId ?? "",
    }).toString();
    return request(`/api/trainings/summary?${query}`);
  },
  getRoutineTrainingCounts: (athleteId = "") =>
    request(
      `/api/trainings/routine-counts${athleteId ? `?athleteId=${athleteId}` : ""}`,
    ),
  getTrainingIntelligence: (athleteId = "") => {
    const query = new URLSearchParams({ today: localTodayKey() });
    if (athleteId) query.set("athleteId", athleteId);
    return request(`/api/analytics/intelligence?${query}`);
  },
  getDashboardBootstrap: (params = {}, options = {}) => {
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
      today: params.today ?? localTodayKey(),
    });
    return request(`/api/dashboard/bootstrap?${query}`, {
      timeout: 12_000,
      ...options,
    });
  },
  getDashboardBootstrapSection: (section, params = {}, options = {}) => {
    const normalizedSection = ["activity", "history", "analytics"].includes(
      section,
    )
      ? section
      : "core";
    const query = new URLSearchParams({
      athleteId: params.athleteId ?? "",
      today: params.today ?? localTodayKey(),
    });
    return request(`/api/dashboard/bootstrap/${normalizedSection}?${query}`, {
      timeout: 12_000,
      ...options,
    });
  },

  getPhotos: (params = {}) => {
    const options = typeof params === "string" ? { type: params } : params;
    const query = new URLSearchParams({
      type: options.type ?? "",
      view: options.view ?? "",
      athleteId: options.athleteId ?? "",
      includeProfile: options.includeProfile ?? false,
      page: options.page ?? 1,
      limit: options.limit ?? 50,
      meta: options.meta ?? false,
    }).toString();
    return request(`/api/photos?${query}`);
  },
  getPhotoSummary: (athleteId = "") =>
    request(`/api/photos/summary${athleteId ? `?athleteId=${athleteId}` : ""}`),
  getPhotoContent: async (contentUrl, { width, height } = {}) => {
    const response = await axiosClient.get(contentUrl, {
      params: { width, height },
      responseType: "blob",
    });
    return response.data;
  },
  createPhoto: (payload) =>
    request("/api/photos", { method: "POST", body: JSON.stringify(payload) }),
  updatePhoto: (id, payload) =>
    request(`/api/photos/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deletePhoto: (id) => request(`/api/photos/${id}`, { method: "DELETE" }),
  replacePhoto: async (id, formData) => {
    const response = await axiosClient.post(
      `${API_URL}/api/photos/${id}/replace`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } },
    );
    return response.data;
  },
  uploadPhoto: async (formData) => {
    const response = await axiosClient.post(
      `${API_URL}/api/photos/upload`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      },
    );
    return response.data;
  },
};
