import { BadgeCheck } from "lucide-react";
import { displayNutrient, foodEmoji } from "./foodPresentation";
import "./foodRow.css";

const caloriesFormat = new Intl.NumberFormat("es-BO", {
  maximumFractionDigits: 0,
});

function portionText({ amount, label }) {
  const plural =
    amount > 1 &&
    /^(ala|pechuga|taza|muslo|pierna|rebanada|cucharada|cucharadita|huevo|manzana|plátano|pieza|filete|porción)$/.test(
      label,
    )
      ? label === "porción"
        ? "porciones"
        : label + "s"
      : label;
  return displayNutrient(amount) + " " + plural;
}

export default function FoodRow({
  food,
  simple = false,
  origin = "Personalizado",
}) {
  const source = food.nutritionSource;
  const usda = source?.provider === "usda";
  const [name, preparation] = food.name.split(" · ");
  const label = usda
    ? preparation && preparation !== "Revisar preparación"
      ? preparation
      : "Genérico"
    : source?.provider === "photo"
      ? "Por foto"
      : origin;
  return (
    <span className="food-line">
      <span aria-hidden="true">{foodEmoji(name)}</span>
      <span>
        <span className="food-line-name">
          <span>{usda && !simple ? name : food.name}</span>
          {usda && !simple && (
            <BadgeCheck
              size={14}
              fill="#00cc87"
              stroke="#0d382a"
              aria-label="Catálogo USDA"
            />
          )}
        </span>
        {!simple && <small>{label}</small>}
      </span>
      <span>
        <span>
          {source?.portion ? portionText(source.portion) : food.quantity}
          {source?.portion && " (" + displayNutrient(source.grams) + " g)"}
        </span>
        {food.calories !== "" && food.calories != null && (
          <small>{caloriesFormat.format(food.calories)} kcal</small>
        )}
      </span>
    </span>
  );
}
