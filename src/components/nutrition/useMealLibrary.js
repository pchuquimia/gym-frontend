import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";

export const foodKey = (food) =>
  food.nutritionSource?.foodId || food.name.trim().toLowerCase();

export default function useMealLibrary() {
  const { user } = useAuth();
  const id = user?.id || user?._id;
  const history = useQuery({
    queryKey: ["nutrition-recent", id, user?.assignedTrainerId],
    queryFn: ({ signal }) => api.getRecentNutrition({ signal }),
    staleTime: 30000,
    retry: false,
  });
  const library = useSavedFoods(id);
  return { ...library, history };
}

export function useSavedFoods(id) {
  const key = "rirfit.meals." + id;
  const [library, setLibrary] = useState(() => {
    try {
      const data = id && JSON.parse(localStorage.getItem(key));
      if (Array.isArray(data?.favorites) && Array.isArray(data?.created))
        return data;
    } catch {
      /* Storage may be disabled. */
    }
    return { favorites: [], created: [] };
  });
  function update(next) {
    setLibrary(next);
    try {
      if (id) localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Available for this session. */
    }
  }
  function favorite(food) {
    return library.favorites.some((item) => foodKey(item) === foodKey(food));
  }
  function toggle({ position: _position, inPhoto: _inPhoto, ...food }) {
    const favorites = favorite(food)
      ? library.favorites.filter((item) => foodKey(item) !== foodKey(food))
      : [food, ...library.favorites];
    update({ ...library, favorites });
  }
  function create(food) {
    update({
      ...library,
      created: [
        food,
        ...library.created.filter((item) => foodKey(item) !== foodKey(food)),
      ].slice(0, 100),
    });
  }
  return { ...library, favorite, toggle, create };
}
