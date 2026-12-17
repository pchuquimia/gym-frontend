import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";
import {
  Brush,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Heart,
  Milk,
  Plus,
  Search,
  X,
  ArrowLeft,
} from "lucide-react";
import { MealMethodBar } from "./MealMethods";
import FoodRow from "./FoodRow";
import useFoodSearch from "./useFoodSearch";
import { foodKey } from "./useMealLibrary";

const tabs = [
  ["search", "Base de datos", Milk],
  ["favorites", "Favoritos", Heart],
  ["created", "Creados", Brush],
];
const normalize = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

function FoodSection({ title, items, onSelect, limit, origin }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section>
      <h3>{title}</h3>
      {items.slice(0, expanded ? undefined : limit).map((food, i) => (
        <button
          type="button"
          className="food-row-button"
          key={i}
          onClick={() => onSelect(food)}
        >
          <FoodRow food={food} origin={origin} />
        </button>
      ))}
      {items.length > limit && (
        <button
          type="button"
          className="catalog-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Ver menos" : "Ver más"} <ChevronDown size={16} />
        </button>
      )}
    </section>
  );
}

export default function MealBrowser({
  mealName,
  query,
  setQuery,
  tab,
  setTab,
  onSelect,
  onManual,
  onBack,
  onMethod,
  onReuse,
  library,
  allowPhoto,
  foods,
  planning = false,
  pendingCount = 0,
  planned,
  step,
}) {
  const input = useRef(null);
  const [menu, setMenu] = useState(false);
  const searching = !!query.trim();
  const recipes = tab === "recipes";
  const database = tab === "search";
  const search = useFoodSearch(database ? query : "");
  const meals = library.history?.data?.meals || [];
  const matches = (food) => normalize(food.name).includes(normalize(query));
  const seen = new Set();
  const recent = meals
    .flatMap((meal) => meal.foods)
    .filter((food) => {
      const id = foodKey(food);
      if (seen.has(id)) return false;
      seen.add(id);
      return matches(food);
    });
  const personal = Array.isArray(library[tab])
    ? library[tab].filter(matches)
    : null;
  const toggleTab = (value) => {
    setMenu(false);
    setTab(value);
  };
  const collection = recipes
    ? meals.filter(
        (meal) =>
          meal.foods.some(matches) ||
          normalize(meal.name).includes(normalize(query)),
      )
    : meals;
  const showHistory = recipes || (database && !searching);
  const showMeals = !planning && showHistory && !step;
  const planFoods = [
    ...new Map(planned.map((food) => [foodKey(food), food])).values(),
  ];
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onBack();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="nutrition-dialog-overlay" />
        <Dialog.Content
          className="nutrition-dialog meal-browser"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (planning) input.current.focus();
            else e.currentTarget.focus();
          }}
          onEscapeKeyDown={(e) => {
            if (menu) {
              e.preventDefault();
              setMenu(false);
            }
          }}
        >
          <Dialog.Title className="sr-only">Agregar a {mealName}</Dialog.Title>
          <Dialog.Description className="sr-only">
            Elige un alimento para ajustar su cantidad.
          </Dialog.Description>
          <header>
            <div className="catalog-head">
              <div className="catalog-search">
                <div>
                  <Search size={19} strokeWidth={2.4} />
                  <input
                    ref={input}
                    aria-label={
                      planning
                        ? "Buscar macros · " + mealName
                        : "Buscar alimentos"
                    }
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setMenu(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    enterKeyHint="search"
                    placeholder={
                      recipes ? "Buscar en mis comidas" : "Buscar alimentos"
                    }
                    maxLength={180}
                  />
                  {query ? (
                    <button
                      type="button"
                      aria-label="Limpiar búsqueda"
                      onClick={() => {
                        setQuery("");
                        input.current.focus();
                      }}
                    >
                      <X size={13} strokeWidth={3} />
                    </button>
                  ) : (
                    <span className="catalog-country" aria-hidden="true" />
                  )}
                </div>
                {searching && !recipes && (
                  <button
                    type="button"
                    className="catalog-quick"
                    onClick={onManual}
                  >
                    <Plus /> Registro rápido <ChevronRight size={17} />
                  </button>
                )}
              </div>
              {!query && (
                <button
                  type="button"
                  aria-label="Más opciones"
                  aria-expanded={menu}
                  onClick={() => setMenu(!menu)}
                >
                  <Ellipsis size={25} />
                </button>
              )}
            </div>
            {menu && (
              <div className="catalog-menu">
                <button type="button" onClick={onManual}>
                  Crear alimento
                </button>
                {!planning && !!planned.length && !step && (
                  <button type="button" onClick={() => toggleTab("planned")}>
                    En tu plan
                  </button>
                )}
                {!!foods.length && !step && (
                  <button type="button" onClick={() => onMethod("review")}>
                    Editar lo que comí
                  </button>
                )}
                <button type="button" onClick={onBack}>
                  Cerrar
                </button>
              </div>
            )}
            {!recipes && (
              <div
                className={
                  planning ? "catalog-tabs catalog-tabs--plan" : "catalog-tabs"
                }
                role="group"
                aria-label="Catálogo"
              >
                {planning && !!planned.length && (
                  <button
                    type="button"
                    aria-pressed={tab === "planned"}
                    onClick={() => toggleTab("planned")}
                  >
                    En este plan
                  </button>
                )}
                {tabs.map(([key, label, Icon]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={tab === key}
                    onClick={() => toggleTab(key)}
                  >
                    <Icon size={15} fill="currentColor" /> {label}
                  </button>
                ))}
              </div>
            )}
          </header>
          <div
            className="catalog-scroll"
            key={tab + query}
            onClick={() => setMenu(false)}
          >
            {database && searching && allowPhoto && !step && (
              <div className="catalog-promo">
                <button type="button" onClick={() => onMethod("photo")}>
                  <img src="/images/nutrition/lunch.webp" alt="" />
                  <span>
                    Registra tu comida
                    <br /> con una foto
                  </span>
                  <strong>Probar</strong>
                </button>
              </div>
            )}
            {database && recent.length > 0 && (
              <FoodSection
                onSelect={onSelect}
                title={
                  searching
                    ? "Recientes (" + recent.length + ")"
                    : "Agregados recientemente"
                }
                items={recent}
                limit={searching ? 2 : 5}
              />
            )}
            {(tab === "planned" ||
              (database &&
                !searching &&
                planned.length > 0 &&
                !recent.length)) && (
              <FoodSection
                onSelect={onSelect}
                title="En tu plan"
                items={planFoods.filter(matches)}
                origin="Del plan"
                limit={5}
              />
            )}
            {database && searching && (
              <>
                {search.loading && <p role="status">Buscando…</p>}
                {search.error && (
                  <p role="alert">
                    {search.error.message}{" "}
                    <button type="button" onClick={() => search.retry()}>
                      Reintentar
                    </button>
                  </p>
                )}
                {search.empty && <p>Sin resultados en la base de datos.</p>}
                {query.trim().length < 3 && (
                  <p>Escribe al menos tres letras.</p>
                )}
                {search.foods.length > 0 && (
                  <FoodSection
                    onSelect={onSelect}
                    title={"Base de datos (" + search.foods.length + ")"}
                    items={search.foods}
                  />
                )}
              </>
            )}
            {personal && (
              <>
                {!planning && tab === "created" && !searching && (
                  <button
                    type="button"
                    className="method-more"
                    onClick={onManual}
                  >
                    <Plus size={18} /> Crear alimento
                  </button>
                )}
                {personal.length ? (
                  <FoodSection
                    onSelect={onSelect}
                    title={tab === "created" ? "Creados" : "Favoritos"}
                    items={personal}
                  />
                ) : (
                  <p>
                    {searching
                      ? "Sin resultados"
                      : tab === "created"
                        ? "Aún no has creado alimentos."
                        : "Toca el corazón de un alimento para guardarlo aquí."}
                  </p>
                )}
              </>
            )}
            {showMeals && (
              <section>
                <h3>{recipes ? "Mis comidas" : "Comidas recientes"}</h3>
                {library.history.isPending ? (
                  <p role="status">Cargando…</p>
                ) : library.history.isError ? (
                  <p>
                    No se pudo cargar el historial.{" "}
                    <button onClick={() => library.history.refetch()}>
                      Reintentar
                    </button>
                  </p>
                ) : !collection.length ? (
                  <p>No hay comidas recientes.</p>
                ) : (
                  collection
                    .slice(0, recipes ? undefined : 3)
                    .map((meal, i) => (
                      <details key={i} className="catalog-recipe">
                        <summary>
                          {meal.name} ·{" "}
                          {meal.dateKey.split("-").reverse().join("/")}{" "}
                          <ChevronDown size={16} />
                        </summary>
                        {meal.foods.map((food, j) => (
                          <button
                            type="button"
                            key={j}
                            className="food-row-button"
                            onClick={() => onSelect(food)}
                          >
                            <FoodRow food={food} />
                          </button>
                        ))}
                        {meal.foods.length + foods.length + pendingCount <=
                          30 && (
                          <button
                            type="button"
                            className="method-more"
                            onClick={() => onReuse(meal.foods)}
                          >
                            Usar esta comida
                          </button>
                        )}
                      </details>
                    ))
                )}
              </section>
            )}
          </div>
          <footer>
            {!step && (
              <MealMethodBar
                planning={planning}
                active={recipes ? "recipes" : "search"}
                allowPhoto={allowPhoto}
                onMethod={(key) => {
                  if (key === "recipes" || key === "search") {
                    toggleTab(key);
                    setQuery("");
                    if (key === "search") input.current.focus();
                  } else onMethod(key);
                }}
              />
            )}
            <div className="catalog-nav">
              <button type="button" onClick={onBack}>
                <ArrowLeft size={18} />
                {step ? "Volver" : "Plan"}
              </button>
              <strong>{mealName}</strong>
              {step ? (
                <span>{step}</span>
              ) : (
                <button
                  type="button"
                  onClick={foods.length ? () => onMethod("review") : onManual}
                >
                  {foods.length
                    ? "Ver (" + foods.length + ")"
                    : planning
                      ? "Crear alimento"
                      : "Crear"}{" "}
                  <ChevronRight size={16} />
                </button>
              )}
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
