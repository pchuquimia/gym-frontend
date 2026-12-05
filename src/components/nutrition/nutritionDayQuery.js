import { api } from "../../services/api";

export const nutritionDayQuery = (user, date, timezone) => ({
  queryKey: [
    "nutrition-day",
    user?.id || user?._id,
    String(user?.assignedTrainerId || ""),
    date,
    timezone,
  ],
  queryFn: ({ signal }) =>
    api.getNutritionDay({ dateKey: date, timezone }, { signal }),
  staleTime: 30_000,
  refetchInterval: 60_000,
  retry: 1,
});
