import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Search,
  Camera,
  Check,
  Mic,
  Plus,
  Square,
  X,
  ArrowLeft,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import useMessageViewport from "../../hooks/useMessageViewport";
import "./mealText.css";

function TextIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M3 19 8 5h1l5 14M5 14h7M16 3h6m-3 0v18m-3 0h6" />
    </svg>
  );
}
const methods = [
  ["recipes", "Recetas", BookOpen],
  ["list", "Texto", TextIcon],
  ["search", "Buscar", Search],
  ["photo", "Escáner", Camera],
  ["voice", "Voz", Mic],
];
export function MealMethodBar({
  active,
  planning = false,
  allowPhoto,
  onMethod,
  iconsOnly = false,
}) {
  return (
    <div className="catalog-methods">
      {methods
        .filter(([key]) => !planning || key !== "recipes")
        .filter(([key]) => key !== "photo" || allowPhoto)
        .map(([key, label, Icon]) => (
          <button
            type="button"
            key={key}
            aria-label={label}
            title={label}
            aria-pressed={active === key}
            onClick={() => onMethod(key)}
          >
            <Icon size={21} />
            {!iconsOnly && label}
          </button>
        ))}
    </div>
  );
}

export function FoodListEntry({
  planning = false,
  records,
  activeId,
  onActive,
  drafts,
  voice,
  lines,
  setLines,
  allowPhoto,
  onMethod,
  onBack,
  onContinue,
}) {
  const page = useRef(null);
  const [container, setContainer] = useState(null);
  const attachPage = useCallback((node) => {
    page.current = node;
    setContainer(node);
  }, []);
  useMessageViewport(page, !!container);
  useEffect(() => {
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const active = document.activeElement;
      if (container.contains(active) && active.matches("input"))
        active.scrollIntoView({ block: "nearest" });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  const inputs = useRef({});
  const getLines = (id) => lines[id] ?? [""];
  const update = (id, values) =>
    setLines((previous) => ({ ...previous, [id]: values }));
  const remaining = (record) =>
    30 -
    (drafts[record.meal.mealId] ?? record.checkedFoods).length -
    record.pendingFoods.length;
  const pending = records
    .map((record) => ({
      id: record.meal.mealId,
      name: record.meal.name,
      limit: remaining(record),
      entries: getLines(record.meal.mealId)
        .flatMap((line) =>
          planning
            ? line.split(/;|,\s+|(?<!\d),(?=\d)|\s+y\s+(?=\d)/i)
            : [line],
        )
        .map((line) => line.trim())
        .filter(Boolean),
    }))
    .filter((item) => item.entries.length);
  const invalid = pending.find(
    (item) =>
      item.entries.length > item.limit ||
      item.entries.some((line) => line.length > 180),
  );
  const next = pending.find((item) => item.id === activeId) ?? pending[0];
  const reviewId = records.find(({ meal }) => drafts[meal.mealId]?.length)?.meal
    .mealId;
  const recognition = useRef(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  function focusLine(id, index) {
    const field = inputs.current[id + ":" + index];
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "nearest" });
  }
  function addLine(id, i) {
    const values = getLines(id).slice();
    values.splice(i + 1, 0, "");
    update(id, values);
    requestAnimationFrame(() => focusLine(id, i + 1));
  }
  useEffect(
    () => () => {
      const current = recognition.current;
      if (current) {
        current.onresult = current.onend = current.onerror = null;
        current.abort();
      }
    },
    [],
  );
  function dictate() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    setError("");
    const current = new Speech();
    current.lang = "es-BO";
    recognition.current = current;
    current.onresult = (event) => {
      const speech = event.results[0][0].transcript
        .trim()
        .replace(/[.?!]$/, "");
      const additions = speech
        .split(/\s+y\s+|[,;]\s+(?!\d*\s*g\b)/i)
        .filter(Boolean);
      if (additions.length)
        setLines((previous) => ({
          ...previous,
          [activeId]: [
            ...(previous[activeId] || []).filter((s) => s.trim()),
            ...additions,
          ],
        }));
    };
    current.onerror = () =>
      setError(
        "No se pudo transcribir. Revisa el permiso del micrófono o escribe tu lista.",
      );
    current.onend = () => {
      setListening(false);
      recognition.current = null;
    };
    try {
      current.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setError("No se pudo iniciar el dictado. Escribe la lista.");
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onBack();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="nutrition-dialog-overlay" />
        <Dialog.Content
          className="meal-journal-dialog meal-text"
          ref={attachPage}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (voice) page.current.focus();
            else focusLine(activeId, 0);
          }}
        >
          <header>
            <Dialog.Close aria-label="Volver">
              <ArrowLeft size={20} />
            </Dialog.Close>
            <Dialog.Title>{voice ? "Voz" : "Texto"}</Dialog.Title>
          </header>
          <div className="meal-text-scroll">
            {voice && (
              <div className="meal-dictation">
                {Speech && (
                  <button
                    type="button"
                    aria-label={
                      listening ? "Detener dictado" : "Iniciar dictado"
                    }
                    aria-pressed={listening}
                    onClick={dictate}
                  >
                    {listening ? (
                      <Square fill="currentColor" />
                    ) : (
                      <Mic size={34} />
                    )}
                  </button>
                )}
                <strong role="status">
                  {!Speech
                    ? "Usa el micrófono de tu teclado"
                    : listening
                      ? "Escuchando…"
                      : "Toca para dictar"}
                </strong>
                <p>
                  {error ||
                    (Speech
                      ? "El navegador procesará tu voz. Separa cada alimento con una pausa."
                      : "El dictado del navegador no está disponible. También puedes escribir tu lista.")}
                </p>
              </div>
            )}

            {records.map((record) => {
              const { mealId: id, name } = record.meal;
              const active = id === activeId;
              const values = getLines(id);
              const limit = remaining(record);
              const canAdd = values.length < limit;
              return (
                <section
                  key={id}
                  aria-label={name}
                  className={"meal-text-card" + (active ? " is-active" : "")}
                  onClick={(event) => {
                    if (!event.target.closest("button,input")) focusLine(id, 0);
                  }}
                >
                  <h3>{name}</h3>
                  {limit <= 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        onActive(id);
                        onMethod("review");
                      }}
                    >
                      Revisar 30 alimentos
                    </button>
                  ) : (
                    values.map((value, i) => (
                      <div key={i}>
                        <input
                          ref={(el) => {
                            inputs.current[id + ":" + i] = el;
                          }}
                          aria-label={"Alimento " + (i + 1) + " de " + name}
                          placeholder={
                            active && i === 0
                              ? planning
                                ? "5 huevos y 200 g de pollo"
                                : "Avena - 400 g"
                              : "Escribe un alimento"
                          }
                          value={value}
                          enterKeyHint="next"
                          onFocus={(e) => {
                            onActive(id);
                            e.currentTarget.scrollIntoView({
                              block: "nearest",
                            });
                          }}
                          onChange={(e) =>
                            update(
                              id,
                              values.map((s, n) =>
                                n === i ? e.target.value : s,
                              ),
                            )
                          }
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              !e.nativeEvent.isComposing
                            ) {
                              e.preventDefault();
                              if (value.trim() && canAdd) addLine(id, i);
                            }
                          }}
                          onPaste={(e) => {
                            const pasted = e.clipboardData
                              .getData("text")
                              .split(/\r?\n/)
                              .filter((s) => s.trim());
                            if (pasted.length > 1) {
                              e.preventDefault();
                              update(id, [
                                ...values.slice(0, i),
                                ...pasted,
                                ...values.slice(i + 1),
                              ]);
                            }
                          }}
                        />
                        {(value || values.length > 1) && (
                          <button
                            type="button"
                            aria-label={
                              "Quitar línea " + (i + 1) + " de " + name
                            }
                            onClick={() => {
                              update(
                                id,
                                values.length === 1
                                  ? [""]
                                  : values.filter((_, n) => i !== n),
                              );
                              requestAnimationFrame(() =>
                                focusLine(id, Math.max(0, i - 1)),
                              );
                            }}
                          >
                            <X size={16} />
                          </button>
                        )}
                        {active && canAdd && i === values.length - 1 && (
                          <button
                            type="button"
                            aria-label="Añadir línea"
                            onPointerDown={(e) => e.preventDefault()}
                            onClick={() => addLine(id, i)}
                          >
                            <Plus size={20} />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </section>
              );
            })}
          </div>
          {invalid && (
            <p role="alert">
              {invalid.name} ·{" "}
              {invalid.entries.length > invalid.limit
                ? "Puedes agregar hasta " + invalid.limit + " alimentos."
                : "Usa hasta 180 caracteres por alimento."}
            </p>
          )}
          <button
            type="button"
            className="meal-text-confirm"
            disabled={listening || (!next && !reviewId) || !!invalid}
            aria-label={
              next ? "Revisar alimentos de " + next.name : "Revisar alimentos"
            }
            onClick={() => {
              if (!next) {
                onActive(reviewId);
                onMethod("review");
                return;
              }
              onContinue(
                next.id,
                next.entries.map((line) =>
                  line.replace(
                    /^(.+?)\s+[-–]\s+(\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l)?)$/i,
                    "$2 de $1",
                  ),
                ),
              );
            }}
          >
            <Check size={24} strokeWidth={3.5} />
          </button>
          <MealMethodBar
            planning={planning}
            active={voice ? "voice" : "list"}
            allowPhoto={allowPhoto}
            iconsOnly
            onMethod={(key) => {
              if (key === "list" && !voice) focusLine(activeId, 0);
              else {
                if (recognition.current) recognition.current.abort();
                onMethod(key);
              }
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
