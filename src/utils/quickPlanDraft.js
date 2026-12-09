// Retain older session drafts while moving new drafts to persistent device storage.
const stores = [() => localStorage, () => sessionStorage];

export const getQuickPlanDraftKey = (user) =>
  `rirfit_quick_plan_${user?.id || user?._id || "self"}`;

export const readQuickPlanDraft = (key) => {
  if (!key) return {};
  const drafts = stores.flatMap((getStore) => {
    try {
      const draft = JSON.parse(getStore().getItem(key));
      return draft && typeof draft === "object" && !Array.isArray(draft)
        ? [draft]
        : [];
    } catch {
      return [];
    }
  });
  // A session fallback can be newer if persistent storage ran out of space.
  return drafts.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0] || {};
};

export const listQuickPlanDrafts = (baseKey) => {
  const keys = new Set([baseKey]);
  for (const getStore of stores) {
    try {
      const storage = getStore();
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key?.startsWith(`${baseKey}:`)) keys.add(key);
      }
    } catch {
      /* The other store may still be available. */
    }
  }
  return [...keys].flatMap((key) => {
    const draft = readQuickPlanDraft(key);
    return Object.keys(draft).length ? [{ ...draft, key }] : [];
  }).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
};

export const newQuickPlanDraftKey = (baseKey) =>
  listQuickPlanDrafts(baseKey).some(({ key }) => key === baseKey)
    ? `${baseKey}:${globalThis.crypto.getRandomValues(new Uint32Array(4)).join("-")}`
    : baseKey;

export const getQuickPlanDraftLabel = (draft) =>
  draft.name?.trim() || draft.partialPlan?.name ||
  (draft.startDate ? `Inicio ${draft.startDate.split("-").reverse().join("/")}` : "Plan sin nombre");

export const clearQuickPlanDraft = (key) => {
  if (!key) return;
  stores.forEach((getStore) => {
    try {
      getStore().removeItem(key);
    } catch {
      /* Storage may be unavailable. */
    }
  });
};

export const saveQuickPlanDraft = (key, draft) => {
  if (!key) return false;
  const value = JSON.stringify({ ...draft, savedAt: Date.now() });
  for (const getStore of stores) {
    try {
      getStore().setItem(key, value);
      return true;
    } catch {
      /* Try the session fallback when persistent storage is unavailable. */
    }
  }
  return false;
};
