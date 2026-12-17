import { useEffect, useState } from "react";
import { ArrowLeft, Heart, ChevronRight, Pencil, Trash2 } from "lucide-react";
import FoodRow from "./FoodRow";
import MealBrowser from "./MealBrowser";
import NutritionDialog from "./NutritionDialog";
import FoodMacroLookup from "./FoodMacroLookup";
import { scaleFoodPortion, scaleFoodQuantity } from "./foodQuantity";
import { api } from "../../services/api";
import { NUTRIENTS } from "./nutritionUtils";
import {
  blankNutritionFood,
  displayNutrient,
  foodEmoji,
} from "./foodPresentation";

export default function FoodEditorDialog({
  mealName,
  initialFood,
  recentFoods,
  onConfirm,
  onDelete,
  onClose,
  browser,
  journal = false,
  initialQuery = "",
  initialTab = "search",
  step = "",
}) {
  const [query, setQuery] = useState(initialQuery);
  const [draft, setDraft] = useState(() => ({
    ...blankNutritionFood(),
    ...initialFood,
  }));
  const [view, setView] = useState(initialFood ? "detail" : "search");
  const [tab, setTab] = useState(initialTab);
  const [portions, setPortions] = useState([]);
  const [portionsLoading, setPortionsLoading] = useState(
    Boolean(initialFood?.nutritionSource?.foodId),
  );
  const [portionsError, setPortionsError] = useState("");
  const [portionsRetry, setPortionsRetry] = useState(0);
  const [requestedCount, setRequestedCount] = useState(null);
  const [count, setCount] = useState(
    String(initialFood?.nutritionSource?.portion?.amount || 1),
  );
  const foodId = draft.nutritionSource?.foodId;
  const estimated = draft.nutritionSource?.provider === "photo";
  const [photoWeight, setPhotoWeight] = useState(
    String(initialFood?.nutritionSource?.grams ?? ""),
  );
  useEffect(() => {
    if (!foodId || view !== "detail") return;
    const controller = new AbortController();
    api
      .getFoodPortions(foodId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const options = data.portions || [];
        setPortions(options);
        if (requestedCount && options.length) {
          const portion = options.find((item) =>
            /grande|large/i.test(item.label),
          );
          setCount(requestedCount);
          if (portion)
            setDraft((previous) => ({
              ...previous,
              ...scaleFoodPortion(previous, requestedCount, portion),
            }));
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setPortionsError(
            error.message || "No se pudieron cargar las medidas",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setPortionsLoading(false);
      });
    return () => controller.abort();
  }, [foodId, portionsRetry, requestedCount, view]);
  const selectFood = ({ requestedCount: nextCount, ...food }) => {
    setPortions([]);
    setPortionsError("");
    setPortionsLoading(Boolean(food.nutritionSource?.foodId));
    setPortionsRetry((value) => value + 1);
    setRequestedCount(nextCount || null);
    setCount(String(food.nutritionSource?.portion?.amount || 1));
    setPhotoWeight(String(food.nutritionSource?.grams ?? ""));
    setDraft({ ...blankNutritionFood(), ...food });
    setView("detail");
  };
  const manual = () => {
    const text = query.trim();
    const parsed = text.match(
      /^(\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|unidades?)?)\s+(?:de\s+)?(.+)$/i,
    );
    setRequestedCount(null);
    setDraft({
      ...blankNutritionFood(),
      name: /^\d+$/.test(text) ? "" : (parsed?.[2] || text).slice(0, 120),
      quantity: parsed?.[1] || "",
    });
    setView("detail");
  };
  const submit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (
      draft.nutritionSource &&
      (draft.nutritionSource.grams == null ||
        (requestedCount && !draft.nutritionSource.portion))
    )
      return;
    const confirmed = {
      ...draft,
      name: draft.name.trim(),
      quantity: estimated
        ? draft.nutritionSource.grams + " g"
        : draft.quantity.trim(),
    };
    if (browser?.library && !confirmed.nutritionSource)
      browser.library.create(confirmed);
    onConfirm(confirmed);
  };
  const selectedPortion = draft.nutritionSource?.portion;
  const measureKey = (portion) => `${portion.gramWeight}:${portion.label}`;
  const availablePortions =
    selectedPortion &&
    !portions.some((item) => measureKey(item) === measureKey(selectedPortion))
      ? [selectedPortion, ...portions]
      : portions;
  if (browser && view === "search")
    return (
      <MealBrowser
        {...browser}
        mealName={mealName}
        step={step}
        planned={recentFoods}
        query={query}
        setQuery={setQuery}
        tab={tab}
        setTab={setTab}
        onSelect={selectFood}
        onManual={manual}
        onBack={onClose}
      />
    );
  return (
    <NutritionDialog
      journal={journal || browser?.planning}
      title={
        view === "search"
          ? "Agregar alimento"
          : initialFood
            ? "Editar alimento"
            : "Cantidad del alimento"
      }
      description={step ? mealName + " · " + step : mealName}
      onClose={
        browser && view === "detail" && !initialFood
          ? () => setView("search")
          : onClose
      }
    >
      {view === "search" ? (
        <div className="nutrition-dialog-body">
          {recentFoods.length > 0 && (
            <div
              className="nutrition-search-tabs"
              role="group"
              aria-label="Origen del alimento"
            >
              <button
                type="button"
                aria-pressed={tab === "search"}
                aria-controls="food-search-panel"
                id="food-search-tab"
                onClick={() => setTab("search")}
              >
                Buscar
              </button>
              <button
                type="button"
                aria-pressed={tab === "recent"}
                aria-controls="food-recent-panel"
                id="food-recent-tab"
                onClick={() => setTab("recent")}
              >
                En este plan
              </button>
            </div>
          )}
          {tab === "search" ? (
            <div id="food-search-panel" aria-labelledby="food-search-tab">
              <FoodMacroLookup
                label={mealName}
                onApply={selectFood}
                autoFocus
              />
            </div>
          ) : null}
          {tab === "recent" && (
            <div
              id="food-recent-panel"
              aria-labelledby="food-recent-tab"
              className="nutrition-recent-foods"
            >
              {recentFoods.length ? (
                recentFoods.map((food, index) => (
                  <button
                    type="button"
                    className="food-row-button"
                    key={index}
                    onClick={() => selectFood(food)}
                  >
                    <FoodRow food={food} origin="Del plan" />
                  </button>
                ))
              ) : (
                <p className="nutrition-empty-search">
                  Los alimentos que agregues al plan aparecerán aquí para volver
                  a utilizarlos.
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            className="nutrition-create-food"
            onClick={manual}
          >
            <span className="nutrition-create-icon">
              <Pencil size={18} />
            </span>
            <span>
              <strong>Crear alimento</strong>
              <small>Agregar una preparación o sus valores manualmente</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="nutrition-food-form">
          <div className="nutrition-dialog-body">
            {!initialFood && !browser && (
              <button
                type="button"
                className="nutrition-text-button"
                onClick={() => setView("search")}
              >
                <ArrowLeft size={16} />
                Volver a buscar
              </button>
            )}
            <div className="nutrition-selected-food">
              <span aria-hidden="true">{foodEmoji(draft.name)}</span>
              <div>
                <strong>{draft.name || "Nuevo alimento"}</strong>
                <small>
                  {estimated
                    ? "Estimación por foto"
                    : draft.nutritionSource
                      ? draft.nutritionSource.description &&
                        draft.nutritionSource.description !== draft.name
                        ? draft.nutritionSource.description
                        : "USDA"
                      : "Alimento personalizado"}
                </small>
              </div>
              {browser?.library &&
                draft.name.trim() &&
                draft.quantity.trim() &&
                (!draft.nutritionSource || draft.nutritionSource.grams) && (
                  <button
                    type="button"
                    className="nutrition-icon-button favorite-food"
                    aria-label="Favorito"
                    aria-pressed={browser.library.favorite(draft)}
                    onClick={() => browser.library.toggle(draft)}
                  >
                    <Heart
                      size={21}
                      fill={
                        browser.library.favorite(draft)
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>
                )}
            </div>
            {(!draft.nutritionSource || estimated) && (
              <label className="nutrition-label">
                Nombre del alimento
                <input
                  required
                  pattern={String.raw`.*\S.*`}
                  autoFocus={!draft.name}
                  maxLength={120}
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                />
              </label>
            )}
            {foodId && (
              <>
                <label className="nutrition-label">
                  Medida
                  <select
                    aria-label="Medida del alimento"
                    value={
                      selectedPortion ? measureKey(selectedPortion) : "weight"
                    }
                    onChange={(event) => {
                      const portion = availablePortions.find(
                        (item) => measureKey(item) === event.target.value,
                      );
                      setRequestedCount(null);
                      setDraft((previous) => ({
                        ...previous,
                        ...(portion
                          ? scaleFoodPortion(previous, count, portion)
                          : scaleFoodQuantity(
                              previous,
                              `${previous.nutritionSource.grams || 100} g`,
                            )),
                      }));
                    }}
                  >
                    <option value="weight">Peso en g o kg</option>
                    {availablePortions.map((portion) => (
                      <option
                        key={measureKey(portion)}
                        value={measureKey(portion)}
                      >
                        Unidad / porción: {portion.label} (
                        {displayNutrient(portion.gramWeight)} g)
                      </option>
                    ))}
                  </select>
                </label>
                {portionsLoading && (
                  <p role="status" className="nutrition-quantity-hint">
                    Cargando unidades y porciones…
                  </p>
                )}
                {requestedCount && !selectedPortion && (
                  <p className="nutrition-quantity-hint">
                    Buscaste {requestedCount} unidades. Elige una medida para
                    aplicar esa cantidad.{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => setRequestedCount(null)}
                    >
                      Introducir peso en su lugar
                    </button>
                  </p>
                )}
                {portionsError && (
                  <p role="alert" className="nutrition-quantity-hint">
                    {portionsError}{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        setPortionsError("");
                        setPortionsLoading(true);
                        setPortionsRetry((value) => value + 1);
                      }}
                    >
                      Reintentar medidas
                    </button>
                  </p>
                )}
                {!journal &&
                  !portionsLoading &&
                  !portionsError &&
                  !availablePortions.length && (
                    <p className="nutrition-quantity-hint">
                      Este alimento no tiene medidas por unidad en el catálogo.
                      Puedes usar su peso o crear un alimento con una cantidad
                      como «5 huevos» y macros opcionales.
                    </p>
                  )}
              </>
            )}
            <label className="nutrition-label nutrition-quantity-label">
              {estimated ? "Peso (g)" : "Cantidad"}
              <input
                autoFocus={Boolean(draft.name)}
                required
                maxLength={100}
                type={selectedPortion ? "number" : "text"}
                min={selectedPortion ? 0.001 : undefined}
                max={
                  selectedPortion
                    ? Math.min(50000, 5000 / selectedPortion.gramWeight)
                    : undefined
                }
                step={selectedPortion ? "any" : undefined}
                inputMode={estimated ? "decimal" : undefined}
                value={
                  estimated
                    ? photoWeight
                    : selectedPortion
                      ? count
                      : draft.quantity
                }
                aria-describedby={
                  draft.nutritionSource &&
                  (!journal || !draft.nutritionSource.grams)
                    ? "food-quantity-hint"
                    : undefined
                }
                placeholder={
                  estimated
                    ? "Ej. 150"
                    : selectedPortion
                      ? "Ej. 5"
                      : draft.nutritionSource
                        ? "200 g"
                        : "Ej. 5 huevos, 1 porción o 200 g"
                }
                pattern={
                  draft.nutritionSource?.grams === null
                    ? "(?!)"
                    : String.raw`.*\S.*`
                }
                title={
                  selectedPortion
                    ? "Indica cuántas unidades o porciones quieres agregar"
                    : draft.nutritionSource
                      ? "Indica una cantidad entre 0,1 y 5000 g, en gramos o kilogramos"
                      : undefined
                }
                onChange={(event) => {
                  const value = event.target.value;
                  if (estimated) setPhotoWeight(value);
                  if (selectedPortion) setCount(value);
                  setDraft((previous) => ({
                    ...previous,
                    ...(selectedPortion
                      ? scaleFoodPortion(previous, value, selectedPortion)
                      : scaleFoodQuantity(
                          previous,
                          estimated ? value + " g" : value,
                        )),
                  }));
                }}
              />
            </label>
            {(!journal || draft.nutritionSource) && (
              <div
                className="nutrition-food-macros"
                aria-label="Macros de la cantidad indicada"
                aria-live="polite"
              >
                {NUTRIENTS.map(({ key, label, unit }) => (
                  <div key={key}>
                    <strong>
                      {displayNutrient(draft[key])}
                      <small>{unit}</small>
                    </strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            )}
            {draft.nutritionSource &&
              (!journal || !draft.nutritionSource.grams) && (
                <p id="food-quantity-hint" className="nutrition-quantity-hint">
                  {estimated
                    ? draft.nutritionSource.grams == null
                      ? "Indica un peso entre 0,1 y 5000 g."
                      : "El peso ajusta los macros. Si es otro alimento, quítalo y agrega el correcto."
                    : selectedPortion
                      ? `${count || "0"} × ${selectedPortion.label}. Los macros se calculan para esta cantidad.`
                      : draft.nutritionSource.grams == null
                        ? "Escribe una cantidad válida en g o kg para recalcular."
                        : `Macros calculados para ${displayNutrient(draft.nutritionSource.grams)} g.`}
                  {foodId &&
                    !selectedPortion &&
                    " Puedes cambiar el peso o elegir una unidad en Medida."}
                </p>
              )}
            <details
              className="nutrition-macro-details"
              open={(!journal && !draft.nutritionSource) || undefined}
            >
              <summary>Editar calorías y macros</summary>
              <p>Valores para la cantidad indicada.</p>
              <div className="nutrition-macro-fields">
                {NUTRIENTS.map(({ key, label, unit }) => (
                  <label className="nutrition-label" key={key}>
                    {label} ({unit})
                    <input
                      aria-label={label}
                      type="number"
                      min={0}
                      max={10000}
                      step="0.01"
                      value={draft[key] ?? ""}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          [key]: event.target.value,
                          nutritionSource: null,
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
            {!journal && foodId && (
              <a
                className="nutrition-source-link"
                href={`https://fdc.nal.usda.gov/food-details/${draft.nutritionSource.foodId}/nutrients`}
                target="_blank"
                rel="noreferrer"
              >
                Ver información del alimento en USDA
              </a>
            )}
          </div>
          <footer className="nutrition-dialog-footer">
            {onDelete && (
              <button
                type="button"
                className="nutrition-icon-button nutrition-delete"
                aria-label="Eliminar alimento"
                onClick={onDelete}
              >
                <Trash2 size={20} />
              </button>
            )}
            <button
              className="nutrition-primary-button"
              type="submit"
              disabled={Boolean(
                draft.nutritionSource &&
                (draft.nutritionSource.grams == null ||
                  (requestedCount && !selectedPortion)),
              )}
            >
              {initialFood ? "Guardar cambios" : `Agregar a ${mealName}`}
            </button>
          </footer>
        </form>
      )}
    </NutritionDialog>
  );
}
