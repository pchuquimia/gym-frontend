import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import ProfileAvatar from "../profile/ProfileAvatar";
import { displayNutrient } from "./foodPresentation";
import {
  shiftNutritionDate,
  nutritionDate,
  nutrientTotal,
} from "./nutritionUtils";

const whole = new Intl.NumberFormat("es-BO", { maximumFractionDigits: 0 });
function CompactTotals({ summary }) {
  return (
    <div className="diary-totals" aria-hidden="true">
      {summary.map(({ key, completed, planned, unit }, i) => (
        <div key={key}>
          <span>{["kcal", "Proteína", "Carbos", "Grasas"][i]}</span>
          <strong>
            {completed == null ? "—" : whole.format(completed)}
            {planned != null && " / " + whole.format(planned)}
            {unit === "g" && " g"}
          </strong>
          <div className="diet-plan__macro-track">
            <i
              style={{
                width:
                  (planned > 0
                    ? Math.min(100, (100 * (completed ?? 0)) / planned)
                    : 0) + "%",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DiaryCalendar({
  athleteId,
  summary,
  date,
  user,
  onSelect,
  recorded,
  title,
  onBack,
}) {
  const header = useRef(null);
  const [pinned, setPinned] = useState(false);
  const hasSummary = Boolean(summary);
  useEffect(() => {
    if (!hasSummary) return;
    const calendar = header.current;
    // Use the sticky position, independent of the number of meals or presence of targets.
    const update = () => {
      const top = parseFloat(getComputedStyle(calendar).top);
      setPinned(calendar.getBoundingClientRect().top <= top + 1);
    };
    update();
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);
    const resize =
      typeof ResizeObserver !== "undefined" && new ResizeObserver(update);
    if (resize) resize.observe(calendar);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      if (resize) resize.disconnect();
    };
  }, [hasSummary]);
  const start = shiftNutritionDate(
    date,
    -((new Date(date + "T12:00:00").getDay() + 6) % 7),
  );
  const week = useQuery({
    queryKey: [
      "nutrition-week",
      user?.id || user?._id,
      user?.assignedTrainerId || "",
      start,
      athleteId || "self",
    ],
    queryFn: ({ signal }) => api.getNutritionWeek(start, { signal, athleteId }),
    staleTime: 30000,
    retry: false,
  });
  const days = new Set(week.data?.days || []);
  if (recorded != null) {
    if (recorded) days.add(date);
    else days.delete(date);
  }
  const weekLabel =
    days.size === 1
      ? "1 día registrado esta semana"
      : days.size + " días registrados esta semana";
  return (
    <header
      ref={header}
      className={"diary-calendar" + (pinned && summary ? " is-pinned" : "")}
    >
      <div className="diary-calendar__top">
        {onBack && (
          <div className="nutrition-athlete-page__heading diary-back">
            <button aria-label="Volver" type="button" onClick={onBack}>
              <ArrowLeft size={23} />
            </button>
            <h1 className="sr-only">Mi alimentación</h1>
          </div>
        )}
        <label className="diary-calendar__picker">
          {title}
          <ChevronDown size={17} strokeWidth={1.6} />
          <input
            type="date"
            aria-label="Elegir fecha"
            value={date}
            onClick={(event) => event.currentTarget.showPicker?.()}
            onChange={(e) => {
              if (e.target.value) onSelect(e.target.value);
            }}
          />
        </label>
        {date !== nutritionDate() && (
          <button
            type="button"
            className="diary-today"
            onClick={() => onSelect(nutritionDate())}
          >
            Hoy
          </button>
        )}
        <span
          className="diary-calendar__days"
          title={weekLabel}
          aria-label={weekLabel}
          role="img"
        >
          <span aria-hidden="true">🔥</span>
          {days.size}
        </span>
        <ProfileAvatar
          className="diary-avatar"
          photoId={user?.profile?.avatarPhotoId}
          avatarId={user?.profile?.avatarId}
          gender={user?.profile?.gender}
          name={user?.name}
        />
      </div>
      <div className="diary-calendar__week">
        <button
          type="button"
          aria-label="Día anterior"
          onClick={() => onSelect(shiftNutritionDate(date, -1))}
        >
          <ChevronLeft size={15} />
        </button>
        {["L", "M", "M", "J", "V", "S", "D"].map((label, i) => {
          const key = shiftNutritionDate(start, i);
          const day = new Date(key + "T12:00:00");
          return (
            <button
              type="button"
              key={key}
              aria-label={
                day.toLocaleDateString("es-BO", { dateStyle: "full" }) +
                (days.has(key) ? ", con registros" : "")
              }
              aria-pressed={date === key}
              onClick={() => onSelect(key)}
            >
              <span>{label}</span>
              {day.getDate()}
              <i className={days.has(key) ? "has-records" : ""} />
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Día siguiente"
          onClick={() => onSelect(shiftNutritionDate(date, 1))}
        >
          <ChevronRight size={15} />
        </button>
      </div>
      {summary && <CompactTotals summary={summary} />}
    </header>
  );
}

export function MealMacros({ foods }) {
  const calories = foods.length ? nutrientTotal(foods, "calories") : 0;
  return (
    <span className="diet-meal__meta">
      {calories != null && (
        <b>
          <Flame size={15} fill="currentColor" />
          {displayNutrient(calories)} kcal
        </b>
      )}
      {[
        ["protein", "P", "Proteínas"],
        ["carbs", "C", "Carbohidratos"],
        ["fat", "G", "Grasas"],
      ].map(([key, short, label]) => {
        const amount = foods.length ? nutrientTotal(foods, key) : 0;
        return amount == null ? null : (
          <span
            key={key}
            title={label}
            aria-label={label + " " + amount + " g"}
          >
            {Math.round(amount)} {short}
          </span>
        );
      })}
    </span>
  );
}

function EnergyArc({ total, goal }) {
  // Show the target in the middle, with reference ticks at 90% and 110%.
  const ratio = total / goal;
  const t = Math.max(
    0,
    Math.min(
      1,
      ratio < 0.9
        ? (ratio * 0.38) / 0.9
        : ratio <= 1.1
          ? 0.5 + (ratio - 1) * 1.2
          : 0.62 + ((ratio - 1.1) * 0.38) / 0.9,
    ),
  );
  const path = "M 6 28 Q 160 -10 314 28";
  const point = (p) => [6 + 308 * p, 28 - 76 * p * (1 - p)];
  const [x, y] = point(t);
  return (
    <div className="diary-arc" aria-hidden="true">
      <svg viewBox="0 0 320 51" fill="none" strokeLinecap="round">
        <path d={path} stroke="var(--diet-track)" strokeWidth="6" />
        {t > 0 && (
          <path
            d={path}
            stroke="var(--diet-green)"
            strokeWidth="6"
            pathLength="1"
            strokeDasharray={t + " 1"}
          />
        )}
        {[0.38, 0.62].map((p, i) => {
          const [tx, ty] = point(p);
          return (
            <g key={p}>
              <path
                d={`M${tx} ${ty - 6}v12`}
                stroke="var(--diet-card)"
                strokeWidth="9"
              />
              <path
                d={`M${tx} ${ty - 6}v12`}
                stroke={t >= p ? "var(--diet-green)" : "var(--diet-tick)"}
                strokeWidth="4"
              />
              <text
                x={tx + (i ? 6 : -6)}
                y="44"
                textAnchor="middle"
                fill="var(--diet-muted)"
                fontSize="13"
              >
                {Math.round(goal * (i ? 1.1 : 0.9))}
              </text>
            </g>
          );
        })}
        {t > 0 && (
          <g transform={`translate(${x} ${y})`}>
            <circle
              r={ratio >= 1 ? 10 : 6}
              fill="var(--diet-green)"
              stroke="var(--diet-card)"
              strokeWidth="2"
            />
            {ratio >= 1 && (
              <Check x="-6" y="-6" size={12} stroke="white" strokeWidth={3} />
            )}
          </g>
        )}
      </svg>
    </div>
  );
}

export function DiaryOverview({
  summary,
  completedCount,
  count,
  children,
  planning = false,
  empty = false,
}) {
  const [energy, ...macros] = planning
    ? summary.map((item) => ({
        ...item,
        completed: empty ? 0 : item.planned,
        planned: null,
      }))
    : summary;
  return (
    <div className="diet-plan__summary">
      <div className="diet-plan__energy-copy">
        <span>{planning ? "kcal al día" : "kcal"}</span>
        <p>
          <strong>{displayNutrient(energy.completed)}</strong>
          {energy.planned != null && " / " + displayNutrient(energy.planned)}
        </p>
      </div>
      {children}
      {energy.planned > 0 && energy.completed != null && (
        <EnergyArc total={energy.completed} goal={energy.planned} />
      )}
      <div className="diet-plan__macros">
        {macros.map(({ key, label, planned, completed }) => (
          <div key={key}>
            <span>{key === "carbs" ? "Carb." : label}</span>
            <p>
              {displayNutrient(completed)}
              {planned != null && " / " + displayNutrient(planned)} g
            </p>
            {planned > 0 && completed != null && (
              <div className="diet-plan__macro-track">
                <i
                  style={{
                    width:
                      Math.min(100, ((completed || 0) * 100) / planned) + "%",
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      {!planning && (
        <div
          role="progressbar"
          aria-label="Comidas completadas"
          aria-valuemin={0}
          aria-valuenow={completedCount}
          aria-valuemax={count}
          className={completedCount === count ? "diary-complete" : "sr-only"}
        >
          {completedCount === count
            ? "Todas las comidas completadas"
            : completedCount + " de " + count + " comidas"}
        </div>
      )}
    </div>
  );
}
