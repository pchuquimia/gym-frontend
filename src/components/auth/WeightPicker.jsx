import { birthDateParts, formatBirthDateKey, getBirthDateLimits } from "../../utils/onboardingBirthDate";
import { useLayoutEffect, useRef } from "react";
import { calculateOnboardingBmi, ONBOARDING_HEIGHT_LIMITS, ONBOARDING_WEIGHT_LIMITS, parseOnboardingHeight, parseOnboardingWeight } from "../../utils/onboardingWeight";
import "./weightPicker.css";

const ROW_HEIGHT = 42;
const { min, max } = ONBOARDING_WEIGHT_LIMITS;
const kilos = Array.from({ length: max - min + 1 }, (_, index) => min + index);
const heights = Array.from({ length: ONBOARDING_HEIGHT_LIMITS.max - ONBOARDING_HEIGHT_LIMITS.min + 1 }, (_, index) => ONBOARDING_HEIGHT_LIMITS.min + index);
const tenths = Array.from({ length: 10 }, (_, index) => index);
const formatBmi = new Intl.NumberFormat("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatWeight = new Intl.NumberFormat("es", { maximumFractionDigits: 8 });

function WeightWheel({ values, value, label, format = String, ariaValueText, disabled, onChange }) {
  const wheelRef = useRef(null);
  const alignedIndex = useRef(-1);
  const index = value - values[0];

  useLayoutEffect(() => {
    if (alignedIndex.current === index) return;
    alignedIndex.current = index;
    wheelRef.current.scrollTop = ROW_HEIGHT * index;
  }, [index]);

  function handleScroll(event) {
    if (disabled) return;
    const scrolledIndex = Math.min(values.length - 1, Math.max(0, Math.round(event.currentTarget.scrollTop / ROW_HEIGHT)));
    if (scrolledIndex === alignedIndex.current) return;
    alignedIndex.current = scrolledIndex;
    onChange(values[scrolledIndex]);
  }

  function handleKey(event) {
    let nextIndex;
    switch (event.key) {
      case "ArrowUp": nextIndex = index + 1; break;
      case "ArrowDown": nextIndex = index - 1; break;
      case "PageUp": nextIndex = index + 10; break;
      case "PageDown": nextIndex = index - 10; break;
      case "Home": nextIndex = 0; break;
      case "End": nextIndex = values.length - 1; break;
      case " ":
      case "Enter": nextIndex = index; break;
      default: return;
    }
    event.preventDefault();
    if (!disabled) onChange(values[Math.min(values.length - 1, Math.max(0, nextIndex))]);
  }

  return (
    <div ref={wheelRef} role="spinbutton" tabIndex={disabled ? -1 : 0} aria-label={label}
      aria-valuemin={values[0]} aria-valuemax={values.at(-1)} aria-valuenow={value} aria-valuetext={ariaValueText} aria-disabled={disabled}
      className="weight-wheel" onScroll={handleScroll} onKeyDown={handleKey}>
      {values.map((option) => (
        <div key={option} aria-hidden="true" data-weight-value={option}
          className={option === value ? "weight-wheel__row is-current" : "weight-wheel__row"}
          onClick={() => !disabled && onChange(option)}>
          {format(option)}
        </div>
      ))}
    </div>
  );
}

export function HeightPicker({ value, disabled, onChange, action }) {
  const height = parseOnboardingHeight(value);

  return (
    <div className="weight-picker">
      <output aria-label="Altura (cm)" className="weight-picker__reading">
        {height ?? "—"} <span>cm</span>
      </output>
      <div className="weight-picker__wheels weight-picker__wheels--single" style={{ "--weight-row-height": ROW_HEIGHT + "px" }}>
        <WeightWheel values={heights} value={Math.round(height ?? 170)} label="Centímetros"
          disabled={disabled} onChange={(option) => onChange(String(option))} />
        <span className="weight-picker__unit" aria-hidden="true">cm</span>
      </div>
      {value !== "" && height === null && (
        <p className="text-center text-sm text-[color:var(--danger)]">
          Elige una altura entre {ONBOARDING_HEIGHT_LIMITS.min} y {ONBOARDING_HEIGHT_LIMITS.max} cm.
        </p>
      )}
      <div className="weight-picker__action">{action}</div>
    </div>
  );
}

export default function WeightPicker({ value, height, initialWeight, target, disabled, onChange, action }) {
  const weight = parseOnboardingWeight(value);
  const displayedTenths = Math.round((weight ?? parseOnboardingWeight(initialWeight) ?? 70) * 10);
  const whole = Math.floor(displayedTenths / 10);
  const decimal = displayedTenths % 10;
  const hasError = value !== "" && weight === null;
  const bmi = calculateOnboardingBmi(height, value);
  const belowAdultReference = target && bmi !== null && bmi < 18.5;

  return (
    <div className="weight-picker">
      <output aria-label={target ? "Peso objetivo (kg)" : "Peso (kg)"} className="weight-picker__reading">
        {weight === null ? "—" : formatWeight.format(weight)} <span>kg</span>
      </output>
      <div role="group" aria-label="Selector de peso" aria-describedby={hasError ? "onboarding-weight-error" : undefined}
        className="weight-picker__wheels" style={{ "--weight-row-height": ROW_HEIGHT + "px" }}>
        <WeightWheel values={kilos} value={whole} label="Kilogramos" disabled={disabled}
          onChange={(nextWhole) => onChange(String(nextWhole === max ? max : nextWhole + decimal / 10))} />
        <WeightWheel values={whole === max ? [0] : tenths} value={decimal} label="Décimas de kilogramo"
          format={(option) => `,${option}`} disabled={disabled || whole === max}
          onChange={(nextDecimal) => onChange(String(whole + nextDecimal / 10))} />
        <span className="weight-picker__unit" aria-hidden="true">kg</span>
      </div>
      {parseOnboardingHeight(height) !== null && (
        <div className={`weight-picker__bmi${belowAdultReference ? " weight-picker__bmi--low" : ""}`}>
          <p>{bmi === null ? "Índice de masa corporal (IMC)" : target ? `IMC objetivo de ${formatBmi.format(bmi)}` : `Tu IMC es ${formatBmi.format(bmi)}`}</p>
          <p>{belowAdultReference
            ? "Por debajo de la referencia de 18,5 para personas de 20 años o más."
            : bmi === null ? "Elige un peso para calcularlo con tu altura." : "Calculado a partir de tu altura y el peso seleccionado."}</p>
        </div>
      )}
      {hasError && (
        <p id="onboarding-weight-error" className="text-center text-sm text-[color:var(--danger)]">
          Elige un peso entre {min} y {max} kg.
        </p>
      )}
      <div className="weight-picker__action">{action}</div>
    </div>
  );
}

const monthNames = new Intl.DateTimeFormat("es", { month: "long", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("es", { dateStyle: "long", timeZone: "UTC" });
const monthName = (month) => monthNames.format(new Date(Date.UTC(2000, month - 1, 1)));

export function BirthDatePicker({ value, disabled, onChange, action }) {
  const { minYear, today } = getBirthDateLimits();
  const parts = birthDateParts(value);
  const [year, month, day] = parts ?? [today[0] - 25, 1, 1];
  const lastMonth = year === today[0] ? today[1] : 12;
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastDay = year === today[0] && month === today[1] ? today[2] : daysInMonth(year, month);
  const rangeFrom = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index);

  function update(nextYear, nextMonth, nextDay) {
    const monthLimit = nextYear === today[0] ? today[1] : 12;
    const safeMonth = Math.min(nextMonth, monthLimit);
    const dayLimit = nextYear === today[0] && safeMonth === today[1]
      ? today[2] : daysInMonth(nextYear, safeMonth);
    onChange(formatBirthDateKey(nextYear, safeMonth, Math.min(nextDay, dayLimit)));
  }

  return (
    <div className="weight-picker">
      <output aria-label="Fecha de nacimiento" className="weight-picker__reading weight-picker__reading--date">
        {parts ? dateLabel.format(new Date(`${value}T00:00:00Z`)) : "—"}
      </output>
      <div role="group" aria-label="Selector de fecha de nacimiento"
        className="weight-picker__wheels weight-picker__wheels--date" style={{ "--weight-row-height": ROW_HEIGHT + "px" }}>
        <WeightWheel values={rangeFrom(1, lastDay)} value={day} label="Día" disabled={disabled}
          onChange={(option) => update(year, month, option)} />
        <WeightWheel values={rangeFrom(1, lastMonth)} value={month} label="Mes" format={monthName}
          ariaValueText={monthName(month)} disabled={disabled} onChange={(option) => update(year, option, day)} />
        <WeightWheel values={rangeFrom(minYear, today[0])} value={year} label="Año" disabled={disabled}
          onChange={(option) => update(option, month, day)} />
      </div>
      <div className="weight-picker__action">{action}</div>
    </div>
  );
}
