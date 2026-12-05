import ExerciseOptionSwitch from "./ExerciseOptionSwitch";
import PropTypes from "prop-types";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Repeat2,
  Settings2,
  Trash2,
} from "lucide-react";
import Card from "../ui/card";
import Button from "../ui/button";
import SetRow from "./SetRow";
import TrainingRemovalConfirmation from "./TrainingRemovalConfirmation";
import DetailModal from "../library/DetailModal";
import ExerciseThumbnail from "../analytics/ExerciseThumbnail";
import { api } from "../../services/api";
import { getExerciseImageUrl } from "../../utils/cloudinary";
import { parseLocalCalendarDate } from "../../utils/localCalendarDate";
import { formatRecordedValue } from "../../utils/trainingMetrics";
import {
  getEntryReps,
  getEntryWeight,
  getDraftSetEntries,
  hasTrainingValue,
  isEntryMarkedDone,
  parseTrainingNumber,
} from "../../utils/trainingSetData";
import {
  getTrainingWeightField,
  getWeightUnitLabel,
} from "../../utils/weightConfig";

const REMOVAL_WEIGHT_UNITS = {
  per_side: "kg por lado",
  per_implement: "kg por implemento",
  additional: "kg de lastre",
  assistance: "kg de asistencia",
};

const isEnteredSetEntry = (entry, set) =>
  !set.entries?.length ||
  entry.userEdited ||
  entry.completedAt ||
  isEntryMarkedDone(entry, set);

const setHasData = (set) =>
  getDraftSetEntries(set).some(
    (entry) =>
      isEnteredSetEntry(entry, set) &&
      (hasTrainingValue(getEntryWeight(entry)) ||
        hasTrainingValue(getEntryReps(entry)) ||
        isEntryMarkedDone(entry, set)),
  );

const formatInput = (value) => {
  const number = parseTrainingNumber(value);
  return number == null ? String(value).trim() : formatRecordedValue(number);
};

const describeSet = (set, weightUnit) => {
  const entries = getDraftSetEntries(set);
  const details = entries.flatMap((entry, index) => {
    if (!isEnteredSetEntry(entry, set)) return [];
    const weight = getEntryWeight(entry);
    const reps = getEntryReps(entry);
    const values = [
      hasTrainingValue(weight) && `${formatInput(weight)} ${weightUnit}`,
      hasTrainingValue(reps) && `${formatInput(reps)} reps`,
    ].filter(Boolean);
    if (!values.length) return [];
    const valuesLabel = values.join(" × ");
    return [
      entries.length > 1 ? `Entrada ${index + 1} · ${valuesLabel}` : valuesLabel,
    ];
  });
  return details.length
    ? details.join("\n")
    : "Se quitará la marca de completada.";
};

const formatShortDate = (value) => {
  const parsed = parseLocalCalendarDate(value);
  if (!parsed) return "";
  return parsed.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
  });
};

const getReferenceDateLabel = (exercise = {}) => {
  const dates = (exercise.sets || [])
    .flatMap((set) => set.entries || [])
    .map((entry) => entry.previousDate)
    .filter(Boolean)
    .map((date) => ({
      raw: date,
      time: parseLocalCalendarDate(date)?.getTime() ?? Number.NaN,
    }))
    .filter((date) => !Number.isNaN(date.time))
    .sort((a, b) => b.time - a.time);

  if (dates[0]) return formatShortDate(dates[0].raw);

  return (
    (exercise.sets || [])
      .flatMap((set) => set.entries || [])
      .map((entry) => entry.previousText)
      .find((text) => typeof text === "string" && text.includes("|"))
      ?.split("|")
      .pop()
      ?.trim() || ""
  );
};


export default function ExerciseCard({
  exercise,
  readOnly = false,
  showSeriesRemoval = false,
  executionPosition,
  open = false,
  onToggleOpen,
  onAddSet,
  onUpdateEntry,
  onToggleEntry,
  onRemoveSet,
  onRemoveExercise,
  onSeriesTypeChange = () => {},
  onMovementModeChange = () => {},
  onSetupNoteChange = () => {},
  onViewTracking = null,
  onSwapVariant = null,
  onActivate = null,
}) {
  const reduceMotion = useReducedMotion();
  const [showOptions, setShowOptions] = useState(false);
  const optionsPanelId = useId();
  const [removal, setRemoval] = useState(null);
  const [removeSeriesHere, setRemoveSeriesHere] = useState(false);
  const canRemoveSeries = (showSeriesRemoval || removeSeriesHere) && !readOnly;
  const optionsButtonRef = useRef(null);
  const removalTriggerRef = useRef(null);
  const [detailExercise, setDetailExercise] = useState(null);
  const currentImageSrc = getExerciseImageUrl(exercise, {
    preset: "thumbnail",
  });
  const [fetchedImage, setFetchedImage] = useState({
    exerciseId: "",
    src: "",
  });
  const imageSrc =
    currentImageSrc ||
    (fetchedImage.exerciseId === exercise.id ? fetchedImage.src : "");
  const seriesValue =
    exercise.seriesType === "triserie"
      ? "triserie"
      : exercise.seriesType === "biserie"
        ? "biserie"
        : "serie";
  const setFormats = new Set(exercise.sets.map((set) => set.seriesType || seriesValue));
  const selectedFormat = setFormats.size === 1 ? [...setFormats][0] : "";
  const supportsUnilateral = Boolean(exercise.supportsUnilateral);
  const movementMode =
    exercise.movementMode === "unilateral" ? "unilateral" : "bilateral";
  const hasVariants =
    Array.isArray(exercise.variants) && exercise.variants.length > 1;
  const variantTotal = hasVariants ? exercise.variants.length : 0;
  const variantPosition = hasVariants
    ? ((typeof exercise.variantIndex === "number" ? exercise.variantIndex : 0) %
        variantTotal) +
      1
    : 0;
  const referenceDateLabel = getReferenceDateLabel(exercise);
  const storedHistoryDateLabel = formatShortDate(
    exercise.storedHistoryLastDate,
  );
  const historyDateLabel = referenceDateLabel || storedHistoryDateLabel;
  const hasStoredHistory = Boolean(
    referenceDateLabel || exercise.hasStoredHistory,
  );
  const showHistory = Boolean(
    open && hasStoredHistory && (onViewTracking || historyDateLabel),
  );
  const setupNote = String(exercise.setupNote || "").trim();
  const weightUnitLabel = getWeightUnitLabel(exercise);
  const weightField = getTrainingWeightField(exercise);
  const weightHintId = useId();
  const isComplete =
    Array.isArray(exercise.sets) &&
    exercise.sets.length > 0 &&
    exercise.sets.every((set) =>
      Array.isArray(set.entries) && set.entries.length
        ? set.entries.every((entry) => entry.done)
        : Boolean(set.done),
    );
  const handleDragEnd = (_, info) => {
    if (!onSwapVariant || !hasVariants) return;
    const offsetX = info.offset?.x ?? 0;
    const velocityX = info.velocity?.x ?? 0;
    if (offsetX > 70 || velocityX > 700) onSwapVariant(1);
    if (offsetX < -70 || velocityX < -700) onSwapVariant(-1);
  };

  const handleToggleOpen = () => {
    setRemoveSeriesHere(false);
    setShowOptions(false);
    if (!open && !readOnly && !isComplete) onActivate?.();
    onToggleOpen?.();
  };

  const handleOptions = () => {
    setShowOptions((current) => !current);
  };

  const requestSetRemoval = (set, index, trigger) => {
    if (!setHasData(set)) {
      optionsButtonRef.current?.focus({ preventScroll: true });
      onRemoveSet(set.id);
      return;
    }
    removalTriggerRef.current = trigger;
    setRemoval({
      setId: set.id,
      title: `¿Eliminar serie ${index}?`,
      description: describeSet(
        set,
        REMOVAL_WEIGHT_UNITS[exercise.weightBasis] || weightUnitLabel,
      ),
      confirmLabel: "Eliminar",
    });
  };

  const requestExerciseRemoval = () => {
    setShowOptions(false);
    const recordedCount = exercise.sets.filter(setHasData).length;
    const hasSetupNote = exercise.setupNoteEdited && setupNote;
    if (!recordedCount && !hasSetupNote) {
      onRemoveExercise();
      return;
    }
    const description = [
      recordedCount === 1 && "Se eliminará 1 serie con datos.",
      recordedCount > 1 && `Se eliminarán ${recordedCount} series con datos.`,
      hasSetupNote && "Se perderá el ajuste del equipo.",
    ]
      .filter(Boolean)
      .join(" ");
    removalTriggerRef.current = optionsButtonRef.current;
    setRemoval({
      title: `¿Quitar ${exercise.name} de esta sesión?`,
      description,
      confirmLabel: "Quitar ejercicio",
    });
  };

  const confirmRemoval = () => {
    const { setId } = removal;
    removalTriggerRef.current = null;
    setRemoval(null);
    if (setId != null) {
      onRemoveSet(setId);
    } else {
      onRemoveExercise();
    }
  };

  const handleOpenDetails = async () => {
    setDetailExercise(exercise);
    try {
      const fullExercise = await api.getExercise(exercise.id);
      setDetailExercise({
        ...fullExercise,
        ...exercise,
        weightConfig: {
          basis: exercise.weightBasis,
          barWeightKg: exercise.barWeightKg,
          implementCount: exercise.implementCount,
        },
        id: fullExercise._id || fullExercise.id || exercise.id,
      });
    } catch {
      // The session snapshot remains useful if the catalog request fails.
    }
  };

  useEffect(() => {
    if (currentImageSrc) return;
    let cancelled = false;
    (async () => {
      try {
        const full = await api.getExercise(exercise.id);
        const nextImg = getExerciseImageUrl(full, { preset: "thumbnail" });
        if (nextImg && !cancelled) {
          setFetchedImage({ exerciseId: exercise.id, src: nextImg });
        }
      } catch (_e) {
        // ignore image errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentImageSrc, exercise.id]);

  const optionsButton =
    open && !readOnly ? (
      <button
        ref={optionsButtonRef}
        data-exercise-options
        type="button"
        onClick={handleOptions}
        className="training-exercise-card__options"
        aria-label={`Opciones de ${exercise.name}`}
        aria-expanded={showOptions}
        aria-controls={optionsPanelId}
        title="Opciones"
      >
        Opciones
        <ChevronDown
          size={12}
          className={showOptions ? "rotate-180" : ""}
          aria-hidden="true"
        />
      </button>
    ) : null;

  return (
    <motion.div
      data-exercise-id={exercise.id}
      aria-current={exercise.isActive && !isComplete ? "step" : undefined}
      className="training-exercise-card relative w-full max-w-full overflow-hidden"
      layout="position"
      initial={false}
      whileHover={reduceMotion ? undefined : { y: -2 }}
      drag={!readOnly && onSwapVariant && hasVariants ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      dragMomentum={false}
      dragDirectionLock
      onDragEnd={handleDragEnd}
      style={
        !readOnly && onSwapVariant && hasVariants
          ? { touchAction: "pan-y" }
          : undefined
      }
    >
      <AnimatePresence initial={false}>
        {isComplete && !reduceMotion ? (
          <motion.span
            className="pointer-events-none absolute inset-0 z-20 border-2 border-[#181918] dark:border-[#e2ff00]"
            initial={{ opacity: 0.65 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
          />
        ) : null}
      </AnimatePresence>
      <Card
        className={`training-exercise-card__surface ${open ? "is-open" : ""} ${exercise.isActive && !isComplete ? "is-active" : ""} ${isComplete ? "is-complete" : ""} overflow-hidden rounded-lg border bg-[color:var(--card)]/90 backdrop-blur transition-[border-color,box-shadow] dark:rounded-[4px] ${
          exercise.isActive && !isComplete
            ? "border-[#181918]/65 shadow-[0_8px_24px_rgba(24,25,24,0.12)] dark:border-[#e2ff00]/55 dark:shadow-[0_8px_26px_rgba(226,255,0,0.08)]"
            : "border-[color:var(--border)] shadow-lg"
        }`}
      >
        <div className="training-exercise-card__summary relative z-30 gap-2 p-3 transition-colors hover:bg-[color:var(--bg)]/40 sm:p-4">
          <button
            type="button"
            onClick={handleOpenDetails}
            onPointerDown={(event) => event.stopPropagation()}
            className="training-exercise-card__thumbnail group relative h-20 w-[76px] shrink-0 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] focus:outline-none focus:ring-2 focus:ring-[#181918] sm:h-24 sm:w-[92px] dark:rounded-[3px] dark:focus:ring-[#e2ff00]"
            aria-label={`Ver técnica de ${exercise.name}`}
            title="Ver técnica"
          >
            <ExerciseThumbnail
              src={imageSrc}
              alt=""
              fallback={(exercise.name || "?").charAt(0).toUpperCase()}
              className="absolute inset-0 h-full w-full text-base font-black transition-transform group-hover:scale-105"
            />
            {executionPosition != null && (
              <span
                className="absolute left-1 top-1 grid min-h-5 min-w-5 place-items-center rounded-md bg-black/85 px-1 text-xs font-semibold tabular-nums text-white"
                title={`Posición ${executionPosition}`}
              >
                <span className="sr-only">Posición </span>{executionPosition}
              </span>
            )}
            {exercise.isExtra && (
              <span className="training-exercise-card__extra-label">Extra</span>
            )}
          </button>
          <div className="training-exercise-card__body">
            <button
              type="button"
              onClick={handleToggleOpen}
              className="training-exercise-card__heading min-w-0 w-full text-left"
              aria-label={`${open ? "Contraer" : "Expandir"} ${exercise.name}`}
              aria-expanded={open}
            >
              <p
                className={`training-exercise-card__title ${open ? "" : "line-clamp-2"} min-w-0 text-lg font-bold leading-tight text-[color:var(--text)]`}
              >
                {exercise.name}
              </p>
            </button>
            {((open && !readOnly) || hasVariants ||
              (open && hasStoredHistory) ||
              setupNote ||
              isComplete ||
              exercise.isActive) && (
              <div className="training-exercise-card__info min-w-0">
                <div className="training-exercise-card__metadata-row">
                  {showHistory &&
                    (onViewTracking ? (
                      <button
                        type="button"
                        onClick={onViewTracking}
                        className="training-exercise-card__meta group flex min-w-0 items-start gap-1.5 text-left text-xs font-medium text-[color:var(--text-muted)] transition-colors hover:text-[color:var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)]"
                        aria-label={`Ver historial de ${exercise.name}`}
                      >
                        <span>{`Última vez${historyDateLabel ? `: ${historyDateLabel}` : ""}${referenceDateLabel && exercise.referenceSourceText ? ` · ${exercise.referenceSourceText}` : !referenceDateLabel ? " · Otra rutina" : ""}`}</span>
                      </button>
                    ) : historyDateLabel ? (
                      <p className="training-exercise-card__meta text-xs font-medium text-[color:var(--text-muted)]">
                        Última vez: {historyDateLabel}
                      </p>
                    ) : null)}
                  {(hasVariants ||
                    isComplete ||
                    (exercise.isActive && !isComplete)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {exercise.isActive && !isComplete && (
                        <span className="training-exercise-card__status">
                          <span aria-hidden="true" />
                          En curso
                        </span>
                      )}
                      {isComplete && (
                        <span
                          className="training-exercise-card__status training-exercise-card__status--completed"
                          aria-label="Completado"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Completado
                        </span>
                      )}
                      {hasVariants && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[color:var(--text-muted)]"
                          title="Variante actual"
                        >
                          <Repeat2 className="h-3 w-3" aria-hidden="true" />
                          {variantPosition}/{variantTotal}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {optionsButton && (
                  <div className="flex items-center gap-1">
                    {optionsButton}
                    <button
                      type="button"
                      className="grid size-11 shrink-0 place-items-center rounded-control text-[color:var(--text-muted)] transition-colors hover:bg-[color:var(--danger-soft)] hover:text-[color:var(--danger)] focus-visible:outline-2 focus-visible:outline-[color:var(--focus-ring)]"
                      aria-label="Quitar de la sesión"
                      title="Quitar ejercicio"
                      onClick={requestExerciseRemoval}
                    >
                      <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                )}
                {setupNote && (
                  <div
                    className="training-exercise-card__setup flex min-w-0 items-start gap-1.5 text-xs text-[color:var(--text-muted)]"
                    title={`Ajuste: ${setupNote}`}
                  >
                    <Settings2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className={`min-w-0 ${open ? "" : "truncate"}`}>
                      <strong>Ajuste:</strong> {setupNote}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
          <div
            className="training-exercise-card__actions"
            role="group"
            aria-label={`Controles de ${exercise.name}`}
          >
            <button
              type="button"
              onClick={handleToggleOpen}
              className="training-exercise-card__disclosure grid h-11 w-11 shrink-0 place-items-center text-[color:var(--text-muted)]"
              aria-label={`${open ? "Contraer" : "Expandir"} ${exercise.name}`}
              aria-expanded={open}
            >
              <ChevronDown
                className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              className="training-exercise-card__expanded relative flex flex-col border-t border-[color:var(--border)] bg-[color:var(--bg)]/70"
            >
              <div
                className="training-exercise-card__sets order-1 space-y-2 px-2 py-3 sm:px-3"
                data-removing-series={canRemoveSeries}
              >
                <AnimatePresence initial={false}>
                  {showOptions && !readOnly && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                      id={optionsPanelId}
                    >
                      <div className="training-exercise-card__settings">
                        <div className="training-exercise-card__switches">
                          <ExerciseOptionSwitch
                            label="Formato"
                            value={selectedFormat}
                            options={[
                              ["serie", "Normal"],
                              ["biserie", "Bi", "Biserie"],
                              ["triserie", "Tri", "Triserie"],
                            ]}
                            onChange={onSeriesTypeChange}
                          />
                          {supportsUnilateral && (
                            <ExerciseOptionSwitch
                              label="Ejecución"
                              value={movementMode}
                              options={[
                                ["bilateral", "Bilateral"],
                                ["unilateral", "Unilateral"],
                              ]}
                              onChange={onMovementModeChange}
                            />
                          )}
                        </div>
                        <label
                          className="training-exercise-card__setting"
                          title="Ajuste del equipo"
                        >
                          <span>Ajuste</span>
                          <input
                            type="text"
                            value={exercise.setupNote || ""}
                            onChange={(event) =>
                              onSetupNoteChange(event.target.value)
                            }
                            maxLength={240}
                            enterKeyHint="done"
                            autoComplete="off"
                            placeholder="Asiento…"
                            aria-label={`Ajuste de ${exercise.name}`}
                          />
                        </label>
                        <button
                          type="button"
                          aria-label="Quitar series"
                          aria-pressed={canRemoveSeries}
                          className="exercise-inline-remove"
                          onClick={() => setRemoveSeriesHere((current) => !current)}
                        >
                          Quitar
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {weightField.hint && (
                  <p className="sr-only" id={weightHintId}>
                    {weightField.hint}
                  </p>
                )}
                {exercise.sets.length > 0 && (
                  <div
                    className="training-exercise-card__set-table-header"
                    style={{
                      "--training-set-actions-width":
                        canRemoveSeries ? "4.75rem" : "2.75rem",
                    }}
                    aria-hidden="true"
                  >
                    <span>Serie</span>
                    <span>Anterior</span>
                    <span>Kg</span>
                    <span>Reps</span>
                    <span
                      className={canRemoveSeries
                        ? "training-exercise-card__done-label"
                        : undefined}
                    >
                      Listo
                    </span>
                  </div>
                )}

                <div className="training-exercise-card__set-list space-y-2">
                  <AnimatePresence initial={false}>
                    {exercise.sets.map((set, idx) => (
                      <SetRow
                        key={set.id}
                        setId={set.id}
                        readOnly={readOnly}
                        index={idx + 1}
                        exerciseName={exercise.name}
                        seriesType={set.seriesType || seriesValue}
                        entries={set.entries}
                        prSummary={set.prSummary}
                        prBranchLabel={set.prBranchLabel}
                        assisted={exercise.weightBasis === "assistance" || exercise.loadType === "assisted"}
                        weightUnitLabel={weightUnitLabel}
                        weightLabel={weightField.label}
                        weightHintId={weightField.hint ? weightHintId : undefined}
                        onChangeEntry={(entryId, field, value) =>
                          onUpdateEntry(set.id, entryId, field, value)
                        }
                        onToggleEntry={(entryId) =>
                          onToggleEntry(set.id, entryId)
                        }
                        onRemove={
                          canRemoveSeries
                            ? (trigger) => requestSetRemoval(set, idx + 1, trigger)
                            : undefined
                        }
                      />
                    ))}
                  </AnimatePresence>
                </div>
                {!readOnly ? (
                  <motion.div whileTap={{ scale: 0.97 }}>
                    <Button
                      variant="outline"
                      className="training-exercise-card__add-set w-full rounded-xl border-dashed border-[color:var(--border)] text-[color:var(--text)]"
                      onClick={onAddSet}
                    >
                      + Agregar serie
                    </Button>
                  </motion.div>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      {removal && !readOnly && (
        <TrainingRemovalConfirmation
          title={removal.title}
          description={removal.description}
          confirmLabel={removal.confirmLabel}
          onCancel={() => setRemoval(null)}
          onConfirm={confirmRemoval}
          returnFocus={() =>
            removalTriggerRef.current || optionsButtonRef.current
          }
        />
      )}
      {detailExercise && typeof document !== "undefined"
        ? createPortal(
            <DetailModal
              exercise={detailExercise}
              canManage={false}
              onClose={() => setDetailExercise(null)}
            />,
            document.body,
          )
        : null}
    </motion.div>
  );
}

ExerciseCard.propTypes = {
  readOnly: PropTypes.bool,
  showSeriesRemoval: PropTypes.bool,
  executionPosition: PropTypes.number,
  exercise: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    prText: PropTypes.string,
    prSummary: PropTypes.string,
    prWeight: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    image: PropTypes.string,
    imagePublicId: PropTypes.string,
    supportsUnilateral: PropTypes.bool,
    movementMode: PropTypes.oneOf(["bilateral", "unilateral"]),
    setupNote: PropTypes.string,
    setupNoteEdited: PropTypes.bool,
    weightBasis: PropTypes.oneOf([
      "legacy",
      "total",
      "per_side",
      "per_implement",
      "machine",
      "additional",
      "assistance",
    ]),
    barWeightKg: PropTypes.number,
    implementCount: PropTypes.number,
    seriesType: PropTypes.oneOf(["serie", "biserie", "triserie"]),
    plannedOrder: PropTypes.number,
    actualOrder: PropTypes.number,
    order: PropTypes.number,
    orderContext: PropTypes.string,
    orderContextLabel: PropTypes.string,
    globalPrText: PropTypes.string,
    referenceSourceText: PropTypes.string,
    hasStoredHistory: PropTypes.bool,
    storedHistoryLastDate: PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.instanceOf(Date),
    ]),
    durationSeconds: PropTypes.number,
    isActive: PropTypes.bool,
    variantIndex: PropTypes.number,
    variants: PropTypes.arrayOf(
      PropTypes.shape({
        exerciseId: PropTypes.string.isRequired,
        name: PropTypes.string.isRequired,
        muscle: PropTypes.string,
        image: PropTypes.string,
        imagePublicId: PropTypes.string,
      }),
    ),
    isExtra: PropTypes.bool,
    sets: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.string.isRequired,
        seriesType: PropTypes.oneOf(["serie", "biserie", "triserie"]),
        prSummary: PropTypes.string,
        prBranchLabel: PropTypes.string,
        entries: PropTypes.arrayOf(
          PropTypes.shape({
            id: PropTypes.string.isRequired,
            previousText: PropTypes.string.isRequired,
            kg: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
            reps: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
            done: PropTypes.bool.isRequired,
          }),
        ),
      }),
    ).isRequired,
  }).isRequired,
  open: PropTypes.bool,
  onToggleOpen: PropTypes.func,
  onAddSet: PropTypes.func.isRequired,
  onUpdateEntry: PropTypes.func.isRequired,
  onToggleEntry: PropTypes.func.isRequired,
  onRemoveSet: PropTypes.func.isRequired,
  onRemoveExercise: PropTypes.func.isRequired,
  onSeriesTypeChange: PropTypes.func,
  onMovementModeChange: PropTypes.func,
  onSetupNoteChange: PropTypes.func,
  onViewTracking: PropTypes.func,
  onSwapVariant: PropTypes.func,
  onActivate: PropTypes.func,
};
