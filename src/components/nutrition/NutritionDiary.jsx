import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { api } from "../../services/api";
import {
  nutritionDate,
  nutritionTimezone,
  nutritionSummary,
} from "./nutritionUtils";
import { useAuth } from "../../context/AuthContext";
import { DiaryOverview, DiaryCalendar, MealMacros } from "./DiaryOverview";
import FoodRow from "./FoodRow";
import { nutritionDayQuery } from "./nutritionDayQuery";
import NutritionGoals from "./NutritionGoals";
import NutritionProgressCard from "./NutritionProgressCard";
import MealEntry from "./MealEntry";
import Modal from "../shared/Modal";
import { RirfitLogo } from "../brand/BrandIdentity";
import "./nutritionDiary.css";
import "./diaryJournal.css";

const mealAppearance = (name, time) => {
  const normalized = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  let type;
  if (
    /merienda|snack|colacion|media manana|media tarde|tentempie/.test(
      normalized,
    )
  )
    type = "snack";
  else if (/desayuno|breakfast/.test(normalized)) type = "breakfast";
  else if (/almuerzo|comida|lunch/.test(normalized)) type = "lunch";
  else if (/cena|dinner/.test(normalized)) type = "dinner";
  else {
    const hour = Number.parseInt(time, 10);
    type = Number.isNaN(hour)
      ? "lunch"
      : hour < 11 && hour >= 5
        ? "breakfast"
        : hour >= 16 && hour < 19
          ? "snack"
          : hour >= 19 || hour < 5
            ? "dinner"
            : "lunch";
  }
  return `/images/nutrition/${type}.webp`;
};

export default function NutritionDiary({
  compact = false,
  onOpen,
  readOnly = false,
  dayData,
  initialDate,
  onBack,
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(
    () => initialDate || nutritionDate(),
  );
  const [removing, setRemoving] = useState(null);
  const [expanded, setExpanded] = useState("");
  const date = compact
    ? nutritionDate()
    : readOnly
      ? dayData?.dateKey || nutritionDate()
      : selectedDate;
  const timezone = nutritionTimezone();
  const query = useQuery({
    ...nutritionDayQuery(user, date, timezone),
    enabled: !readOnly,
  });
  const mutation = useMutation({
    mutationFn: ({ mealId, completed, foods, selectedFoodIndexes }) =>
      api.completeNutritionMeal({
        dateKey: date,
        timezone,
        planId: query.data.plan._id,
        mealId,
        completed,
        foods,
        selectedFoodIndexes,
      }),
    onSuccess: (data) => {
      client.setQueryData(
        nutritionDayQuery(user, data.dateKey, timezone).queryKey,
        data,
      );
      client.invalidateQueries({
        queryKey: ["nutrition-recent", user?.id || user?._id],
      });
      client.invalidateQueries({
        queryKey: ["nutrition-week", user?.id || user?._id],
      });
    },
  });
  const currentDay = readOnly ? dayData : query.data;
  const plan = currentDay?.plan;
  const meals = plan?.content?.meals || [];
  const doneIds = currentDay?.day?.completedMealIds || [];
  const completedCount = meals.filter((meal) =>
    doneIds.includes(meal.mealId),
  ).length;
  const consumed = currentDay?.day?.consumed || {};
  const personal = !readOnly && user?.role === "Admin";
  const selected = currentDay?.day?.selectedFoodIndexes || {};
  const goals = personal ? currentDay?.goals : undefined;
  const summary = nutritionSummary(meals, doneIds, consumed, selected, goals);

  const journal = !readOnly;
  const records = meals.map((meal) => {
    const done = doneIds.includes(meal.mealId);
    const saved = consumed[meal.mealId];
    const foods = saved || meal.foods;
    const indexes = selected[meal.mealId] || [];
    const checkedFoods = done
      ? foods
      : foods.filter((_, i) => indexes.includes(i));
    const pendingFoods =
      !done && (saved || indexes.length)
        ? foods.filter((_, i) => !indexes.includes(i))
        : [];
    return { meal, done, saved, foods, indexes, checkedFoods, pendingFoods };
  });
  const titleDate =
    date === nutritionDate()
      ? "Hoy"
      : new Date(`${date}T12:00:00`).toLocaleDateString("es-BO", {
          day: "numeric",
          month: "long",
        });
  const dayIsFuture = date > (currentDay?.today || nutritionDate());
  const changeDate = (key) => {
    setSelectedDate(key);
    setExpanded("");
    mutation.reset();
  };
  const canEdit = journal && currentDay?.canComplete && !dayIsFuture;
  const toggleFood = ({ meal, foods, done, indexes }, index) => {
    const next = foods.flatMap((_, i) =>
      (i === index) !== (done || indexes.includes(i)) ? [i] : [],
    );
    const complete = next.length === foods.length;
    mutation.mutate({
      mealId: meal.mealId,
      completed: complete,
      selectedFoodIndexes: complete ? undefined : next,
    });
  };
  const entryFor = (meal) =>
    canEdit && (
      <MealEntry
        key={[date, plan._id].join(":")}
        context={{ dateKey: date, timezone, planId: plan._id }}
        meal={meal}
        records={records}
        allowPhoto={!user?.isDemo}
        saving={mutation.isPending}
        recentFoods={meals.flatMap((item) => item.foods)}
        onSave={(mealId, items, selectedFoodIndexes) =>
          mutation.mutateAsync({
            mealId,
            completed: !selectedFoodIndexes,
            foods: items,
            selectedFoodIndexes,
          })
        }
      />
    );
  if (compact) {
    if (!plan || !meals.length || readOnly) return null;
    const nextMeal =
      meals.find((item) => !doneIds.includes(item.mealId)) || meals[0];
    return (
      <NutritionProgressCard
        summary={summary}
        image={mealAppearance(nextMeal.name, nextMeal.time)}
        onOpen={onOpen}
        records={records}
        personal={personal}
        goals={goals}
        onToggle={canEdit ? toggleFood : null}
        saving={mutation.isPending}
        error={mutation.error}
      >
        {entryFor(nextMeal)}
      </NutritionProgressCard>
    );
  }
  return (
    <section
      aria-label={readOnly ? "Alimentación del alumno" : "Mi alimentación"}
      className={journal ? "diet-plan diet-plan--journal" : "diet-plan"}
    >
      {readOnly ? (
        <header className="diet-plan__header">
          <h2>Plan de comidas</h2>
          <span className="diet-plan__period">
            {dayIsFuture ? `Desde ${titleDate}` : titleDate}
          </span>
        </header>
      ) : (
        <DiaryCalendar
          summary={plan ? summary : null}
          onBack={onBack}
          user={user}
          date={date}
          onSelect={changeDate}
          title={titleDate}
          recorded={
            currentDay
              ? Boolean(completedCount || Object.keys(selected).length)
              : null
          }
        />
      )}
      {!readOnly && query.isPending ? (
        <div role="status" className="diet-plan__state">
          <LoaderCircle size={21} className="animate-spin" /> Cargando tus
          comidas...
        </div>
      ) : !readOnly && query.isError ? (
        <div role="alert" className="diet-plan__state diet-plan__state--error">
          <p>No pudimos cargar tu alimentación. {query.error.message}</p>
          <button type="button" onClick={() => query.refetch()}>
            Reintentar alimentación
          </button>
        </div>
      ) : !plan ? (
        <div className="diet-plan__empty">
          <h3>Tu próximo paso empieza aquí</h3>
          <p>
            {dayIsFuture
              ? "Todavía no tienes comidas asignadas para este día."
              : "Tu coach aún no ha asignado un plan de alimentación para este día."}
          </p>
        </div>
      ) : (
        <>
          <DiaryOverview
            summary={summary}
            completedCount={completedCount}
            count={meals.length}
          >
            {personal && <NutritionGoals goals={goals} />}
          </DiaryOverview>
          <div className="diet-plan__meals">
            {records.map((record) => {
              const { meal, done, saved, foods, indexes, checkedFoods } =
                record;
              const open = journal || expanded === meal.mealId;
              const image = mealAppearance(meal.name, meal.time);
              const visibleFoods =
                saved || checkedFoods.length ? checkedFoods : foods;
              const saving =
                mutation.isPending &&
                mutation.variables?.mealId === meal.mealId;
              return (
                <article
                  key={meal.mealId}
                  aria-label={meal.name}
                  className={`diet-meal ${done ? "diet-meal--done" : ""}`}
                >
                  <div className="diet-meal__top">
                    {journal ? (
                      <div className="diet-meal__heading">
                        <h2>{meal.name}</h2>
                        <MealMacros foods={visibleFoods} />
                      </div>
                    ) : (
                      <div className="diet-meal__heading">
                        <button
                          type="button"
                          className="diet-meal__compact-toggle"
                          aria-label={`Ver alimentos de ${meal.name}`}
                          aria-expanded={open}
                          aria-controls={`diet-meal-${meal.mealId}`}
                          disabled={!foods.length}
                          onClick={() => setExpanded(open ? "" : meal.mealId)}
                        >
                          <span>
                            <strong>{meal.name}</strong>
                            <MealMacros foods={visibleFoods} />
                          </span>
                          {!!foods.length && (
                            <ChevronDown
                              size={15}
                              className={open ? "is-expanded" : ""}
                            />
                          )}
                        </button>
                      </div>
                    )}
                    {personal && !saved ? (
                      <RirfitLogo />
                    ) : readOnly ? (
                      <span
                        role="img"
                        aria-label={`${done ? "Completada" : "Pendiente"}: ${meal.name}`}
                        className={`diet-meal__status ${done ? "is-complete" : ""}`}
                      >
                        {done && <Check size={21} strokeWidth={2.5} />}
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={done}
                        aria-label={`${done ? "Desmarcar" : "Completar"} ${meal.name}`}
                        disabled={!canEdit || mutation.isPending}
                        title={`${done ? "Desmarcar" : "Completar"} ${meal.name}`}
                        className="journal-meal-toggle"
                        onClick={() =>
                          saved && done
                            ? setRemoving(meal)
                            : mutation.mutate({
                                mealId: meal.mealId,
                                completed: !done,
                              })
                        }
                      >
                        {saving ? (
                          <LoaderCircle size={21} className="animate-spin" />
                        ) : (
                          <RirfitLogo />
                        )}
                      </button>
                    )}
                  </div>
                  {readOnly && (
                    <button
                      className="diary-meal-preview"
                      type="button"
                      aria-label={"Detalles de " + meal.name}
                      disabled={!foods.length}
                      aria-expanded={open}
                      onClick={() => setExpanded(open ? "" : meal.mealId)}
                    >
                      <img
                        className="diet-meal__photo"
                        src={image}
                        alt={meal.name}
                        width={40}
                        height={40}
                      />
                      <span>
                        {!foods.length
                          ? "Sin registrar"
                          : open
                            ? (meal.time || meal.name) +
                              " · " +
                              foods.length +
                              (foods.length === 1 ? " alimento" : " alimentos")
                            : visibleFoods.map((f) => f.name).join(", ")}
                      </span>
                      {indexes.length > 0 && (
                        <small>
                          {indexes.length}/{foods.length}
                        </small>
                      )}
                    </button>
                  )}
                  {open && (foods.length > 0 || meal.notes) && (
                    <div
                      id={`diet-meal-${meal.mealId}`}
                      className="diet-meal__details"
                    >
                      <ul>
                        {foods.map((food, foodIndex) => (
                          <li key={foodIndex}>
                            <FoodRow
                              simple={journal}
                              food={food}
                              origin={saved ? "Personalizado" : "Del plan"}
                            />
                            {canEdit && (
                              <button
                                type="button"
                                className="diet-meal__food-check"
                                aria-pressed={
                                  done || indexes.includes(foodIndex)
                                }
                                aria-label={`Registrar ${food.name} en ${meal.name}`}
                                disabled={mutation.isPending}
                                onClick={() => toggleFood(record, foodIndex)}
                              >
                                <Check size={14} strokeWidth={3} />
                              </button>
                            )}
                            {readOnly &&
                              (done || indexes.includes(foodIndex)) && (
                                <Check
                                  size={17}
                                  color="var(--diet-green)"
                                  aria-label="Registrado"
                                  role="img"
                                />
                              )}
                          </li>
                        ))}
                      </ul>
                      {saved && meal.foods.length > 0 && (
                        <p className="diet-meal__notes">
                          <strong>Plan del coach</strong> ·{" "}
                          {meal.foods
                            .map(
                              (food) => food.name + " (" + food.quantity + ")",
                            )
                            .join(" · ")}
                        </p>
                      )}
                      {meal.notes && (
                        <p className="diet-meal__notes">{meal.notes}</p>
                      )}
                    </div>
                  )}
                  {entryFor(meal)}
                </article>
              );
            })}
          </div>
          {plan.content.notes && (
            <aside className="diet-plan__coach-note">
              <span>
                {readOnly
                  ? "Indicaciones del plan"
                  : "Indicaciones de tu coach"}
              </span>
              <p>{plan.content.notes}</p>
            </aside>
          )}
          {dayIsFuture && !readOnly && (
            <p className="diet-plan__notice">
              Puedes revisar este día. El registro se habilita cuando llegue la
              fecha.
            </p>
          )}
          {removing && (
            <Modal
              title={"Eliminar registro de " + removing.name}
              portal
              size="small"
              onClose={() => setRemoving(null)}
              footer={
                <button
                  type="button"
                  className="meal-entry-save"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate(
                      { mealId: removing.mealId, completed: false },
                      { onSuccess: () => setRemoving(null) },
                    )
                  }
                >
                  Eliminar registro
                </button>
              }
            >
              Se quitarán los alimentos registrados y sus macros de este día.
              {mutation.isError && <p role="alert">{mutation.error.message}</p>}
            </Modal>
          )}
          {mutation.isError && (
            <p
              role="alert"
              className="diet-plan__notice diet-plan__notice--error"
            >
              No se guardó el cambio. {mutation.error.message}{" "}
              <button type="button" onClick={() => query.refetch()}>
                Actualizar plan
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}
