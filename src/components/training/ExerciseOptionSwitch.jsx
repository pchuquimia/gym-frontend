import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import PropTypes from "prop-types";

export default function ExerciseOptionSwitch({
  label,
  value,
  options,
  onChange,
}) {
  const switchId = useId();
  const reduceMotion = useReducedMotion();
  return (
    <div className="training-exercise-card__switch-setting">
      <div
        className="training-exercise-card__switch"
        role="group"
        aria-label={label}
      >
        {options.map(([key, text, accessibleName]) => (
          <button
            key={key}
            type="button"
            aria-label={accessibleName || text}
            title={accessibleName || text}
            aria-pressed={value === key}
            onClick={() => onChange(key)}
          >
            {value === key && (
              <motion.span
                className="training-exercise-card__switch-selection"
                layoutId={switchId}
                initial={false}
                transition={{ duration: reduceMotion ? 0 : 0.18 }}
                aria-hidden="true"
              />
            )}
            <span>{text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
ExerciseOptionSwitch.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)).isRequired,
  onChange: PropTypes.func.isRequired,
};
