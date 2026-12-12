import { bodyBuildOptions, bodyBuildPortrait } from "../../utils/onboardingBodyBuild";
import "./bodyBuildQuestion.css";

export default function BodyBuildQuestion({ sex, selected, onChange, disabled }) {
  const avatar = sex === "female" ? "female" : "male";
  return (
    <fieldset disabled={disabled} aria-label="Complexión" className="questionnaire-answers body-build-options">
      {bodyBuildOptions.map(({ id, label }) => (
        <label key={id} className="relative block min-w-0">
          <input type="radio" name="bodyBuild" value={id} checked={selected === id} onChange={() => onChange(id)}
            aria-label={label} className="peer sr-only" />
          <span className={`questionnaire-option body-build-option ${selected === id ? "is-selected" : ""}`}>
            <span className="questionnaire-option__copy">{label}</span>
            <span className={`body-build-option__portrait body-build-option__portrait--${avatar}`}>
              <img src={bodyBuildPortrait(sex, id)} alt="" />
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
