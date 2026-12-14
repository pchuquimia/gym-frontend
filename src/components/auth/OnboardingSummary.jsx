import { Activity, Check, Laptop, UserRound } from "lucide-react";
import { bodyBuildLabel, bodyBuildPortrait } from "../../utils/onboardingBodyBuild";
import { birthDateParts, formatBirthDateKey, getBirthDateLimits } from "../../utils/onboardingBirthDate";
import { findHabitOption } from "../../utils/onboardingHabits";
import { calculateOnboardingBmi } from "../../utils/onboardingWeight";
import "./onboardingSummary.css";

const bmiSource = "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html";
const bands = ["Bajo peso", "Rango saludable", "Sobrepeso", "Obesidad"];
const shortBands = ["Bajo peso", "Saludable", "Sobrepeso", "Obesidad"];
const boundaries = [12, 18.5, 25, 30, 45];
const scaleStops = [
  [0, "#91d7fa"],
  [24, "#a4e6cc"],
  [46, "#c7ed99"],
  [65, "#f5e57b"],
  [83, "#fab98a"],
  [100, "#fa8274"],
];
const scaleGradient = `linear-gradient(90deg in srgb, ${scaleStops.map(([point, color]) => `${color} ${point}%`).join(", ")})`;
const number = new Intl.NumberFormat("es", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

function scaleColorAt(position) {
  const end = scaleStops.findIndex(([point], index) => index > 0 && point >= position);
  const [startPoint, startColor] = scaleStops[end - 1];
  const [endPoint, endColor] = scaleStops[end];
  const startShare = 100 * (endPoint - position) / (endPoint - startPoint);
  return `color-mix(in srgb, ${startColor} ${startShare}%, ${endColor})`;
}

export default function OnboardingSummary({ form, audience = "athlete" }) {
  const bmi = calculateOnboardingBmi(form.height, form.weight);
  const birthDate = birthDateParts(form.birthDate);
  const [year, month, day] = getBirthDateLimits().today;
  const adultReference = birthDate && form.birthDate <= formatBirthDateKey(year - 20, month, day);
  const hasAdultRanges = adultReference && bmi !== null;
  const band = bmi < 18.5 ? 0 : bmi < 25 ? 1 : bmi < 30 ? 2 : 3;
  const fraction = (bmi - boundaries[band]) / (boundaries[band + 1] - boundaries[band]);
  const marker = 25 * (band + Math.max(0, Math.min(1, fraction)));
  const healthyRange = hasAdultRanges && band === 1;
  const details = [
    { Icon: Laptop, title: "Estilo de vida", value: findHabitOption("dailyLifestyle", form.dailyLifestyle)?.summary || "Sin registrar" },
    { Icon: Activity, title: "Nivel de actividad", value: findHabitOption("activityLevel", form.activityLevel)?.summary || "Sin registrar" },
    { Icon: UserRound, title: "Tipo de cuerpo", value: bodyBuildLabel(form.bodyBuild) },
  ];
  const hasSex = form.sex === "female" || form.sex === "male";
  const portrait = hasSex && form.bodyBuild ? bodyBuildPortrait(form.sex, form.bodyBuild) : null;

  return (
    <div className="onboarding-summary" style={{ "--bmi-scale": scaleGradient }}>
      <section className="onboarding-summary__index" aria-label="Índice de masa corporal">
        <div className="onboarding-summary__index-heading">
          <h3>Índice de masa corporal</h3>
          {hasAdultRanges && <span>{bands[band]}</span>}
        </div>
        <div
          className={`onboarding-summary__chart${hasAdultRanges ? "" : " onboarding-summary__chart--unclassified"}`}
          style={{ "--bmi-position": `${hasAdultRanges ? marker : 50}%` }}
        >
          <p className="onboarding-summary__indicator">
            {audience === "coach" ? "IMC" : "Tu IMC"} <strong>{bmi === null ? "—" : number.format(bmi)}</strong>
          </p>
          <div className="onboarding-summary__scale" aria-hidden="true">
            {hasAdultRanges && <span className="onboarding-summary__marker" />}
          </div>
        </div>
        {hasAdultRanges && (
          <ul className="onboarding-summary__bands" aria-label="Rangos de referencia para adultos">
            {shortBands.map((label, index) => <li key={label} data-current={band === index}>{label}</li>)}
          </ul>
        )}
      </section>

      <div className="onboarding-summary__athlete">
        <dl>
          {details.map(({ Icon, title, value }) => (
            <div key={title} className="onboarding-summary__detail">
              <span aria-hidden="true"><Icon size={19} strokeWidth={1.65} /></span>
              <div><dt>{title}</dt><dd>{value}</dd></div>
            </div>
          ))}
        </dl>
        {portrait && <div className="onboarding-summary__portrait"><img src={portrait} alt="" /></div>}
      </div>

      {bmi !== null && (
        <aside
          className={`onboarding-summary__note${hasAdultRanges ? " onboarding-summary__note--classified" : ""}`}
          style={hasAdultRanges ? { "--bmi-note-color": scaleColorAt(marker) } : undefined}
        >
          {healthyRange && (
            <span className="onboarding-summary__note-icon" aria-hidden="true">
              <Check size={20} strokeWidth={1.9} />
            </span>
          )}
          <div>
            <strong>{healthyRange ? "IMC en rango saludable" : adultReference ? audience === "coach" ? "IMC inicial" : "Tu IMC actual" : "Referencia de IMC"}</strong>
            <p>{adultReference
              ? audience === "coach" ? "Calculado con la altura y el peso registrados." : "Calculado con tu altura y peso actuales."
              : birthDate
                ? "Antes de los 20 años, el IMC se interpreta según la edad y el sexo."
                : "La escala de colores corresponde a personas de 20 años o más."}</p>
          </div>
        </aside>
      )}
      <a className="onboarding-summary__source" href={bmiSource} target="_blank" rel="noreferrer">
        Fuente de referencia del IMC
      </a>
    </div>
  );
}
