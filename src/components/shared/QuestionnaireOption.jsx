import { Check } from "lucide-react";
import QuestionnaireIcon from "./QuestionnaireIcon";
import "./questionnaire.css";

export default function QuestionnaireOption({ icon, iconValue, label, detail, selected, multiple }) {
  return (
    <>
      {icon && <QuestionnaireIcon name={icon} value={iconValue} className="questionnaire-option__icon" />}
      <span className="questionnaire-option__copy">
        <span>{label}</span>
        {detail && <small>{detail}</small>}
      </span>
      <span className={`questionnaire-option__state${multiple ? " is-multiple" : ""}`} aria-hidden="true">
        {selected && <Check size={14} strokeWidth={2.5} />}
      </span>
    </>
  );
}
