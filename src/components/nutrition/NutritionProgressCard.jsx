import { useState } from "react";
import { Check, ChevronRight, ListChecks } from "lucide-react";
import { displayNutrient } from "./foodPresentation";
import NutritionGoals from "./NutritionGoals";
import Modal from "../shared/Modal";
import FoodRow from "./FoodRow";
import "./nutritionProgressCard.css";

const reached = ({ planned, completed }) => planned > 0 && completed >= planned;
const kcalFormat = new Intl.NumberFormat("es-BO", { maximumFractionDigits: 0 });

function NutrientProgress({ nutrient }) {
  const { key, label, planned, completed, unit } = nutrient;
  const energy = key === "calories";
  const format = (value) =>
    energy && value != null ? kcalFormat.format(value) : displayNutrient(value);
  const amount = format(completed);
  const hasTarget = planned > 0;
  const percent =
    hasTarget && completed != null ? (100 * completed) / planned : null;
  const text = amount + (hasTarget ? " / " + format(planned) : "") + " " + unit;
  const progress = percent == null ? null : Math.min(100, Math.floor(percent));
  return (
    <div
      className={
        energy ? "nutrition-progress__energy" : "nutrition-progress__macro"
      }
      data-nutrient={key}
    >
      {!energy && <span>{key === "carbs" ? "Carbos" : label}</span>}
      <p>
        <strong>{amount}</strong>
        {hasTarget && <span> / {format(planned)}</span>} {unit}
      </p>
      {progress != null && (
        <>
          <div
            className={
              "nutrition-progress__track" +
              (reached(nutrient) ? " is-reached" : "")
            }
            role="progressbar"
            aria-label={label}
            aria-valuenow={progress}
            aria-valuetext={text}
          >
            <i style={{ width: Math.min(100, percent) + "%" }} />
          </div>
          {energy && (
            <small>
              {completed === planned
                ? "Meta alcanzada"
                : format(Math.abs(planned - completed)) +
                  (completed > planned
                    ? " kcal por encima"
                    : " kcal restantes")}
            </small>
          )}
        </>
      )}
      {energy && completed == null && <small>Faltan datos de calorías</small>}
    </div>
  );
}

export default function NutritionProgressCard({
  summary,
  image,
  onOpen,
  children,
  records,
  personal,
  goals,
  onToggle,
  saving,
  error,
}) {
  const [open, setOpen] = useState(false);
  const [energy, ...macros] = summary;
  const hasTarget = energy.planned > 0 && energy.completed != null;
  const percent = hasTarget
    ? Math.floor((100 * energy.completed) / energy.planned)
    : null;
  const items = records.filter((r) => r.foods.length);
  const count = items.reduce((n, r) => n + r.checkedFoods.length, 0);
  const total = items.reduce((n, r) => n + r.foods.length, 0);
  return (
    <section className="nutrition-progress" aria-label="Alimentación">
      <header>
        <h2>Alimentación</h2>
        {percent != null && (
          <span
            className={
              "nutrition-progress__percent" +
              (percent >= 100 ? " is-reached" : "")
            }
          >
            {percent === 100 && (
              <Check size={14} strokeWidth={3} aria-hidden="true" />
            )}
            {percent}%
          </span>
        )}
        <button
          className="nutrition-progress__open"
          type="button"
          aria-label="Abrir mi alimentación"
          onClick={onOpen}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="nutrition-progress__main">
        <img alt="" src={image} width={58} height={58} />
        <NutrientProgress nutrient={energy} />
        {children}
      </div>
      <div className="nutrition-progress__macros">
        {macros.map((item) => (
          <NutrientProgress key={item.key} nutrient={item} />
        ))}
      </div>
      {(personal || total > 0) && (
        <footer>
          {total > 0 && (
            <button
              className="nutrition-progress__checklist"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <ListChecks size={18} />
              <span>Marcar alimentos</span>
              <b>
                {count}/{total}
              </b>
              <ChevronRight size={16} />
            </button>
          )}
          {personal && <NutritionGoals goals={goals} />}
        </footer>
      )}
      {open && (
        <Modal
          title="Marcar alimentos"
          size="small"
          portal
          onClose={() => setOpen(false)}
          footer={
            <div className="nutrition-check-summary" aria-live="polite">
              <NutrientProgress nutrient={energy} />
              <button type="button" onClick={() => setOpen(false)}>
                Listo
              </button>
            </div>
          }
        >
          <div className="nutrition-check-items">
            {items.map((record) => (
              <section key={record.meal.mealId}>
                <h4>
                  {record.meal.name}
                  <span>
                    {record.checkedFoods.length} de {record.foods.length}
                  </span>
                </h4>
                {record.foods.map((food, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={saving || !onToggle}
                    aria-pressed={record.done || record.indexes.includes(i)}
                    aria-label={
                      "Registrar " + food.name + " en " + record.meal.name
                    }
                    onClick={() => onToggle(record, i)}
                  >
                    <FoodRow simple food={food} />
                    <Check size={22} strokeWidth={3} />
                  </button>
                ))}
              </section>
            ))}
            {error && (
              <p role="alert">No se guardó el cambio. {error.message}</p>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
