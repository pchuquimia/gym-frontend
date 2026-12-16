import { useEffect, useRef, useState } from "react";
import { ScanLine } from "lucide-react";
import { MealMacros } from "./DiaryOverview";
import { displayNutrient } from "./foodPresentation";

// Pick the nearest unoccupied label slot. Coordinates refer to the uncropped photo.
function layoutLabels(foods, width, height) {
  const placed = [];
  if (width < 210 || height < 100) return placed;
  const w = Math.min(121, Math.floor(width * 0.4)),
    h = 54;
  foods.forEach(({ position }, index) => {
    if (!position || placed.length === 4) return;
    const x = (width * position.x) / 100;
    const y = (height * position.y) / 100;
    const right = x > width / 2;
    const lefts = [8, width - w - 8];
    if (right) lefts.reverse();
    const tops = [8, height - h - 8, height / 2 - h / 2];
    tops.sort((a, b) => Math.abs(y - a - h / 2) - Math.abs(y - b - h / 2));
    for (const left of lefts) {
      for (const top of tops) {
        if (
          placed.some(
            (p) =>
              Math.abs(p.left - left) < w + 6 && Math.abs(p.top - top) < h + 6,
          )
        )
          continue;
        if (
          x > left - 10 &&
          x < left + w + 10 &&
          y > top - 10 &&
          y < top + h + 10
        )
          continue;
        placed.push({ index, x, y, left, top, w, h });
        return;
      }
    }
  });
  return placed;
}

export default function PhotoResult({ image, foods, onEdit, disabled }) {
  const box = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize(entry.contentRect),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const detected = foods
    .map((food, index) => ({ ...food, index }))
    .filter((food) => food.inPhoto);
  const positions = layoutLabels(detected, size.width, size.height);
  const names = detected.map((food) => food.name);
  const title = new Intl.ListFormat("es").format(names);
  return (
    <div className="plate-result">
      <div className="plate-frame" ref={box}>
        <img src={image} alt="Tu plato" />
        <svg className="plate-lines" aria-hidden="true">
          {positions.map((p) => (
            <g key={p.index}>
              <line
                x1={p.x}
                y1={p.y}
                x2={p.left + p.w / 2}
                y2={p.top + p.h / 2}
                strokeWidth="3"
                stroke="currentColor"
              />
              <circle
                cx={p.x}
                cy={p.y}
                r="5"
                stroke="currentColor"
                strokeWidth="3"
                fill="white"
              />
            </g>
          ))}
        </svg>
        {positions.map(({ left, top, w, h, index }) => {
          const food = detected[index];
          return (
            <button
              className="plate-tag"
              type="button"
              key={index}
              disabled={disabled}
              style={{ left, top, width: w, height: h }}
              aria-label={"Editar " + food.name + " en la foto"}
              onClick={() => onEdit(food.index)}
            >
              <strong>{food.name}</strong>
              {food.calories != null && (
                <span>{displayNutrient(food.calories)} kcal</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="plate-summary">
        <span>
          <ScanLine size={17} />
          {names.length === 1
            ? "1 alimento detectado"
            : names.length + " alimentos detectados"}
        </span>
        <h3>{title}</h3>
        <MealMacros foods={detected} />
      </div>
    </div>
  );
}
