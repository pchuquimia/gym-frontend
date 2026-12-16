import { useEffect, useState } from "react";
import { scaleFoodPortion } from "./foodQuantity";
import { api } from "../../services/api";

const weightPattern =
  /\d+(?:[.,]\d+)?\s*(?:kilogramos?|kilos?|kg|gramos?|grs?|g)\b/i;
export default function useFoodSearch(text) {
  const input = text.trim();
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const enabled = input.length >= 3;
  const weighted = weightPattern.test(input);
  const count = !weighted && input.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);
  const query =
    weighted || /^(?:\d{8}|\d{12,14})$/.test(input)
      ? input
      : "100 g de " + (count ? count[2] : input);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api.searchFoodNutrition(query, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setResponse({ query, data });
      } catch (error) {
        if (!controller.signal.aborted) setResponse({ query, error });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled, attempt]);
  const lookup = response?.query === query ? response : null;
  const foods = enabled
    ? (lookup?.data?.foods ?? []).map(
        ({
          name,
          quantity,
          calories,
          protein,
          carbs,
          fat,
          nutritionSource,
          suggestedPortion,
        }) => {
          const food = {
            name,
            quantity,
            calories,
            protein,
            carbs,
            fat,
            nutritionSource,
          };
          const amount = count ? count[1].replace(",", ".") : "1";
          if (!weighted && suggestedPortion) {
            const scaled = scaleFoodPortion(food, amount, suggestedPortion);
            if (scaled.nutritionSource.grams) return { ...food, ...scaled };
          }
          return count ? { ...food, requestedCount: amount } : food;
        },
      )
    : [];
  return {
    foods,
    loading: enabled && !lookup,
    error: enabled && lookup?.error,
    retry: () => {
      setResponse(null);
      setAttempt((a) => a + 1);
    },
    empty: enabled && lookup?.data && !foods.length,
  };
}
