import PropTypes from "prop-types";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "framer-motion";
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  Minus,
  Trophy,
} from "lucide-react";
import {
  getTrainingSetTrend,
  getTrainingSetTrendLabel,
} from "../../utils/trainingSetTrend";

const formatLiftLabel = (value) =>
  value
    .trim()
    .replace(/(\d)\s*kg/g, "$1 kg")
    .replace(/\s+x\s+/g, " × ");

export default function SetRow({
  setId,
  index,
  exerciseName,
  readOnly = false,
  seriesType = "serie",
  entries = [],
  prSummary = "",
  prBranchLabel = "",
  assisted = false,
  weightUnitLabel = "kg",
  weightLabel = "Peso",
  weightHintId,
  onChangeEntry,
  onToggleEntry,
  onRemove,
}) {
  const reduceMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const safeEntries = Array.isArray(entries) ? entries : [];
  const [prLift = "", ...prContext] = prSummary.split("|");
  const prValue = formatLiftLabel(prLift);
  const prDate = prContext.join(" · ").trim();
  const setDone =
    safeEntries.length > 0 ? safeEntries.every((entry) => entry.done) : false;
  const baseClasses =
    "max-w-full overflow-hidden rounded-lg dark:rounded-[4px] border border-[color:var(--border)] px-2 py-2 space-y-2";
  const stateClasses = setDone
    ? "bg-[#f0f0f0] dark:bg-[#1b1b1b] text-[color:var(--text-muted)]"
    : "bg-[color:var(--card)]";
  const normalizeDecimal = (val) => {
    if (val === "" || val === null || val === undefined) return "";
    return String(val).replace(",", ".");
  };
  const moveCaretToEnd = (event) => {
    const input = event.currentTarget;
    const placeCaret = () => {
      const end = String(input.value ?? "").length;
      input.setSelectionRange(end, end);
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(placeCaret);
    } else {
      placeCaret();
    }
  };

  return (
    <motion.div
      data-set-row
      data-set-id={setId}
      aria-hidden={!isPresent || undefined}
      inert={isPresent ? undefined : ""}
      layout={!reduceMotion}
      initial={reduceMotion ? false : { opacity: 0, height: 0, scale: 0.98 }}
      animate={{ opacity: 1, height: "auto", scale: 1 }}
      exit={
        reduceMotion
          ? { opacity: 0 }
          : { opacity: 0, height: 0, scale: 0.98, marginTop: 0 }
      }
      transition={{
        duration: reduceMotion ? 0 : 0.2,
        ease: [0.2, 0.8, 0.2, 1],
      }}
      className="training-set-row relative max-w-full rounded-lg dark:rounded-[4px]"
      style={{
        "--training-set-actions-width":
          onRemove && !readOnly ? "4.75rem" : "2.75rem",
      }}
    >
      <div
        data-set-content
        className={`training-set-row__content ${baseClasses} ${stateClasses}`}
      >
        <div className="training-set-row__header flex min-w-0 items-center justify-between gap-2 px-1 sm:px-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={`training-set-row__index flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                setDone
                  ? "bg-[#181918] text-white dark:bg-[#e2ff00] dark:text-black"
                  : "bg-[#1a1a1a] text-white dark:bg-[#252525]"
              }`}
            >
              {index}
            </span>
            {prSummary ? (
              <div className="training-set-row__pr">
                <Trophy
                  className="training-set-row__pr-icon"
                  size={16}
                  aria-hidden="true"
                />
                <span className="training-set-row__pr-label">Mejor marca</span>
                <strong className="training-set-row__pr-value">
                  {prValue}
                </strong>
                {prDate ? (
                  <span className="training-set-row__pr-date">{prDate}</span>
                ) : null}
                {prBranchLabel ? (
                  <span
                    className="training-set-row__pr-branch"
                    title={`Mejor marca registrada en ${prBranchLabel}`}
                  >
                    {prBranchLabel}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div className="space-y-2">
          {safeEntries.map((entry, entryIdx) => {
            const entryDone = Boolean(entry.done);
            const isSingleSeries = seriesType === "serie";
            const entryLabel = isSingleSeries ? null : `E${entryIdx + 1}`;
            const entryName = `${exerciseName}, serie ${index}${isSingleSeries ? "" : `, entrada ${entryIdx + 1}`}`;
            const [previousLift = "", ...previousContext] = (
              entry.previousText || ""
            ).split("|");
            const previousValue = formatLiftLabel(previousLift);
            const previousDate = previousContext.join(" · ").trim();
            const trend = getTrainingSetTrend({
              assisted,
              latestWeight: entry.previousWeight,
              earlierWeight: entry.previousCompareWeight,
              latestReps: entry.previousReps,
              earlierReps: entry.previousCompareReps,
            });
            const trendLabel = getTrainingSetTrendLabel(trend, assisted);
            const trendClass =
              trend === "up"
                ? "text-[#181918] dark:text-[#e2ff00]"
                : "text-[color:var(--text)]";
            const TrendIcon =
              trend === "up"
                ? ArrowUpRight
                : trend === "down"
                  ? ArrowDownRight
                  : trend === "mixed"
                    ? ArrowRightLeft
                    : null;
            return (
              <div
                key={entry.id || `${index}-${entryIdx}`}
                className={`training-set-entry ${
                  isSingleSeries
                    ? "training-set-entry--single grid-cols-[minmax(0,1fr)_68px_64px_var(--training-set-actions-width)] sm:grid-cols-[minmax(0,1fr)_88px_80px_var(--training-set-actions-width)]"
                    : "grid-cols-[28px_minmax(0,1fr)_68px_64px_var(--training-set-actions-width)] sm:grid-cols-[48px_minmax(0,1fr)_88px_80px_var(--training-set-actions-width)]"
                } grid max-w-full items-center gap-1.5 rounded-xl border border-[color:var(--border)] px-1.5 py-2 sm:gap-2 sm:px-2 ${
                  entryDone
                    ? "bg-[#f0f0f0] text-[color:var(--text-muted)] dark:bg-[#1b1b1b]"
                    : "bg-[color:var(--card)]"
                }`}
              >
                <div
                  className={`training-set-entry__series text-xs font-semibold text-[color:var(--text-muted)] ${
                    isSingleSeries ? "training-set-entry__series--single" : ""
                  }`}
                >
                  {entryLabel || index}
                </div>
                <div
                  className={`training-set-entry__previous flex min-w-0 items-center gap-1 text-[13px] ${trendClass}`}
                  title={
                    entry.previousText
                      ? `Última sesión: ${entry.previousText}${
                          trendLabel ? ` · ${trendLabel}` : ""
                        }`
                      : "Sin sesión anterior"
                  }
                >
                  <span className="flex min-w-0 flex-col leading-tight">
                    {entry.previousText ? (
                      <span className="training-set-entry__previous-label text-[10px] font-medium uppercase tracking-wide text-[color:var(--text-muted)]">
                        Última sesión
                      </span>
                    ) : null}
                    <span className="training-set-entry__previous-value flex min-w-0 items-center gap-1">
                      <span>{previousValue || "Sin sesión anterior"}</span>
                      {TrendIcon ? (
                        <TrendIcon
                          className="h-3 w-3 shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    {previousDate ? (
                      <span className="training-set-entry__previous-date">
                        {previousDate}
                      </span>
                    ) : null}
                  </span>
                </div>
                <label className="training-set-entry__field training-set-entry__field--weight grid h-10 min-w-0 grid-cols-[minmax(0,1fr)_1.25rem] items-center overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-1 dark:rounded-[3px]">
                  <input
                    className="min-w-0 bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*[.,]?[0-9]*"
                    value={entry.kg ?? ""}
                    readOnly={readOnly}
                    onFocus={moveCaretToEnd}
                    onClick={moveCaretToEnd}
                    onChange={(e) =>
                      onChangeEntry?.(
                        entry.id,
                        "kg",
                        normalizeDecimal(e.target.value),
                      )
                    }
                    placeholder="—"
                    aria-label={`${weightLabel} en kilogramos, ${entryName}`}
                    aria-describedby={weightHintId}
                  />
                  <span className="text-left text-[10px] font-black text-[color:var(--text-muted)]">
                    {weightUnitLabel}
                  </span>
                </label>
                <label className="training-set-entry__field training-set-entry__field--reps grid h-10 min-w-0 grid-cols-[minmax(0,1fr)_1.5rem] items-center overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-1 dark:rounded-[3px]">
                  <input
                    className="min-w-0 bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*[.,]?[0-9]*"
                    value={entry.reps ?? ""}
                    readOnly={readOnly}
                    onFocus={moveCaretToEnd}
                    onClick={moveCaretToEnd}
                    onChange={(e) =>
                      onChangeEntry?.(
                        entry.id,
                        "reps",
                        normalizeDecimal(e.target.value),
                      )
                    }
                    placeholder="—"
                    aria-label={`Repeticiones, ${entryName}`}
                  />
                  <span className="pr-1 text-left text-xs font-black text-[color:var(--text-muted)]">
                    rep
                  </span>
                </label>
                <div className="training-set-entry__actions flex min-w-0 items-center justify-start">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    disabled={readOnly}
                    onClick={() => onToggleEntry?.(entry.id)}
                    className="training-set-entry__check flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                    aria-label={
                      entryDone
                        ? `Marcar ${entryName} como pendiente`
                        : `Completar ${entryName}`
                    }
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border ${
                        entryDone
                          ? "border-[#181918] bg-[#181918] text-white dark:border-[#e2ff00] dark:bg-[#e2ff00] dark:text-black"
                          : "border-[color:var(--border-strong)] text-[color:var(--text-muted)]"
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {entryDone ? (
                          <motion.span
                            key="completed"
                            initial={
                              reduceMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.45, rotate: -12 }
                            }
                            animate={{ opacity: 1, scale: 1, rotate: 0 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            transition={{
                              duration: reduceMotion ? 0 : 0.18,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                          >
                            <Check className="h-4 w-4" />
                          </motion.span>
                        ) : (
                          <Check
                            key="pending"
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </AnimatePresence>
                    </span>
                  </motion.button>
                  {onRemove && !readOnly && entryIdx === 0 ? (
                    <button
                      type="button"
                      className="training-set-row__remove grid h-11 w-8 shrink-0 place-items-center rounded-lg text-[color:var(--text-muted)] transition-colors hover:bg-[color:var(--surface-subtle)] hover:text-[color:var(--danger)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--focus-ring)]"
                      aria-label={`Quitar serie ${index} de ${exerciseName}`}
                      title="Quitar serie"
                      onClick={(event) => onRemove(event.currentTarget)}
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

SetRow.propTypes = {
  setId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  index: PropTypes.number.isRequired,
  exerciseName: PropTypes.string.isRequired,
  readOnly: PropTypes.bool,
  seriesType: PropTypes.oneOf(["serie", "biserie", "triserie"]),
  entries: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      previousText: PropTypes.string.isRequired,
      previousWeight: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      previousCompareWeight: PropTypes.oneOfType([
        PropTypes.number,
        PropTypes.string,
      ]),
      previousReps: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      previousCompareReps: PropTypes.oneOfType([
        PropTypes.number,
        PropTypes.string,
      ]),
      kg: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      reps: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      done: PropTypes.bool.isRequired,
    }),
  ),
  prSummary: PropTypes.string,
  assisted: PropTypes.bool,
  prBranchLabel: PropTypes.string,
  weightUnitLabel: PropTypes.string,
  weightLabel: PropTypes.string,
  weightHintId: PropTypes.string,
  onChangeEntry: PropTypes.func.isRequired,
  onToggleEntry: PropTypes.func.isRequired,
  onRemove: PropTypes.func,
  optionsOpen: PropTypes.bool,
};
