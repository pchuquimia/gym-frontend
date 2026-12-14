export default function QuestionnaireIcon({ name, value, className = "" }) {
  const level = Number(value);
  const asset = name === "level" && level
    ? `level-${level <= 2 ? 1 : level >= 4 ? 5 : 3}`
    : name;
  const badge = name === "calendar" && value;

  return (
    <span aria-hidden="true" className={`rirfit-question-icon ${className}`} data-questionnaire-icon={name} data-icon-value={value || undefined}>
      <img src={`/icons/rirfit-questionnaire/${asset}.png`} alt="" width={128} height={128} />
      {badge && <span className="rirfit-question-icon__badge">{value}</span>}
    </span>
  );
}
