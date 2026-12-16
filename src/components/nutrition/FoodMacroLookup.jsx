import { useState } from "react";
import { Search } from "lucide-react";
import FoodRow from "./FoodRow";
import useFoodSearch from "./useFoodSearch";

export default function FoodMacroLookup({ label, onApply, autoFocus = false }) {
  const [input, setInput] = useState("");
  const { foods, loading, error, retry, empty } = useFoodSearch(input);
  return (
    <div className="nutrition-food-search">
      <label className="nutrition-search-input">
        <Search size={20} aria-hidden="true" />
        <input
          aria-label={`Buscar macros · ${label}`}
          autoFocus={autoFocus}
          value={input}
          maxLength={180}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          placeholder="Buscar un alimento"
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      {loading && (
        <p role="status" className="nutrition-search-status">
          Buscando alimentos…
        </p>
      )}
      {error && (
        <div role="alert" className="nutrition-search-error">
          <p>{error.message}</p>
          <button type="button" onClick={() => retry()}>
            Reintentar búsqueda
          </button>
        </div>
      )}
      {empty && <p className="nutrition-empty-search">Sin resultados</p>}
      {foods.map((food) => (
        <button
          key={food.nutritionSource.foodId}
          type="button"
          className="food-row-button"
          onClick={() => onApply(food)}
        >
          <FoodRow food={food} />
        </button>
      ))}
    </div>
  );
}
