import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import FoodRow from "./FoodRow";
import useMealLibrary from "./useMealLibrary";
import { api } from "../../services/api";
import Modal from "../shared/Modal";
import { FoodListEntry } from "./MealMethods";
import MealScanner from "./MealScanner";
import PhotoResult from "./PhotoResult";
import FoodEditorDialog from "./FoodEditorDialog";
import { NUTRIENTS, nutrientTotal } from "./nutritionUtils";
import { displayNutrient } from "./foodPresentation";
import { prepareMealPhoto } from "./mealPhoto";
import "./nutritionEditor.css";
import "./mealPhoto.css";
import "./mealFlows.css";

function MealEditor({
  meal: initialMeal,
  context,
  records,
  recentFoods,
  onClose,
  onSave,
  saving,
  allowPhoto,
}) {
  const [mealId, setMealId] = useState(initialMeal.mealId);
  const { meal, saved, checkedFoods, pendingFoods } = records.find(
    (record) => record.meal.mealId === mealId,
  );
  const [drafts, setDrafts] = useState({});
  const foods = drafts[mealId] ?? checkedFoods;
  const setFoods = (items) =>
    setDrafts((prev) => ({ ...prev, [mealId]: items }));
  const library = useMealLibrary();
  const [screen, setScreen] = useState(foods.length >= 30 ? "review" : "list");
  const [editing, setEditing] = useState(-1);
  const [lines, setLines] = useState({});
  const [batch, setBatch] = useState(null);
  const [barcode, setBarcode] = useState("");
  const [scanMode, setScanMode] = useState("photo");
  const photo = screen === "photo";
  const edit = (index) => {
    setEditing(index);
    setScreen("search");
  };
  function choose(method) {
    setError("");
    setEditing(-1);
    setBarcode("");
    setScanMode("photo");
    setScreen(method);
  }
  const [photoDrafts, setPhotoDrafts] = useState({});
  const preview = photoDrafts[mealId] || "";
  const setPreview = (value) =>
    setPhotoDrafts((prev) => ({ ...prev, [mealId]: value }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const estimated = foods.some((f) => f.nutritionSource?.provider === "photo");
  async function scan(file) {
    if (!file || busy || controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setPreview("");
    setError("");
    try {
      const image = await prepareMealPhoto(file);
      if (request.signal.aborted) return;
      setPreview(image);
      const data = await api.analyzeMeal(
        { ...context, mealId, image },
        request.signal,
      );
      if (request.signal.aborted) return;
      if (!data?.foods?.length)
        throw new Error("No se reconocieron alimentos.");
      if (foods.length + pendingFoods.length + data.foods.length > 30)
        throw new Error("Máximo 30 alimentos por comida.");
      setFoods([
        ...foods.map(
          ({ position: _position, inPhoto: _inPhoto, ...food }) => food,
        ),
        ...data.foods.map((food) => ({ ...food, inPhoto: true })),
      ]);
      setScreen("review");
    } catch (err) {
      if (!request.signal.aborted)
        setError(err.message || "Prueba con otra foto.");
    } finally {
      if (!request.signal.aborted) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  async function submit() {
    setError("");
    try {
      await onSave(
        mealId,
        [...foods, ...pendingFoods].map(
          ({ position: _position, inPhoto: _inPhoto, ...food }) => ({
            ...food,
            ...Object.fromEntries(
              NUTRIENTS.map(({ key }) => [
                key,
                food[key] === "" || food[key] == null
                  ? null
                  : Number(food[key]),
              ]),
            ),
          }),
        ),
        pendingFoods.length ? foods.map((_, i) => i) : undefined,
      );
      const next = records.find(
        ({ meal: item }) =>
          item.mealId !== mealId &&
          (drafts[item.mealId]?.length ||
            lines[item.mealId]?.some((line) => line.trim())),
      );
      if (!next) return onClose();
      setDrafts((prev) => ({ ...prev, [mealId]: undefined }));
      setPreview("");
      setMealId(next.meal.mealId);
      choose("list");
    } catch (err) {
      setError(err.message || "No se pudo guardar la comida.");
    }
  }
  if (screen === "voice" || screen === "list")
    return (
      <FoodListEntry
        voice={screen === "voice"}
        records={records}
        activeId={mealId}
        onActive={setMealId}
        drafts={drafts}
        lines={lines}
        setLines={setLines}
        onMethod={choose}
        allowPhoto={allowPhoto}
        onBack={onClose}
        onContinue={(id, entries) => {
          setMealId(id);
          setBatch({ entries, index: 0, items: [], from: screen });
          setScreen("search");
        }}
      />
    );
  if (screen === "search" || screen === "recipes")
    return (
      <FoodEditorDialog
        journal
        initialTab={screen}
        browser={{
          library,
          allowPhoto,
          foods,
          pendingCount: pendingFoods.length,
          onMethod: choose,
          onReuse: (items) => {
            setFoods([...foods, ...items]);
            setScreen("review");
          },
        }}
        key={batch?.index ?? editing}
        initialQuery={batch?.entries[batch.index] || barcode}
        step={batch ? batch.index + 1 + " de " + batch.entries.length : ""}
        mealName={meal.name}
        initialFood={foods[editing]}
        recentFoods={recentFoods}
        onClose={() => {
          if (batch) {
            if (batch.index > 0)
              setBatch({
                ...batch,
                index: batch.index - 1,
                items: batch.items.slice(0, -1),
              });
            else {
              setScreen(batch.from);
              setBatch(null);
            }
          } else if (barcode) {
            setBarcode("");
            setScreen("photo");
          } else if (editing >= 0) setScreen("review");
          else onClose();
        }}
        onConfirm={(food) => {
          if (batch) {
            const items = [...batch.items, food];
            if (batch.index + 1 < batch.entries.length) {
              setBatch({ ...batch, items, index: batch.index + 1 });
              return;
            }
            setFoods([...foods, ...items]);
            setLines((prev) => ({ ...prev, [mealId]: undefined }));
            setBatch(null);
          } else
            setFoods(
              editing === -1
                ? [...foods, food]
                : foods.map((f, i) => (i === editing ? food : f)),
            );
          setEditing(-1);
          setBarcode("");
          setError("");
          setScreen("review");
        }}
        onDelete={
          editing < 0
            ? undefined
            : () => {
                setFoods(foods.filter((_, i) => i !== editing));
                setEditing(-1);
                setScreen("review");
              }
        }
      />
    );
  return (
    <Modal
      title={meal.name}
      dialogClassName={
        "meal-journal-dialog" + (photo ? " meal-camera-page" : "")
      }
      mobilePage
      portal
      size="small"
      onClose={() => {
        if (saving) return;
        controller.current?.abort();
        controller.current = null;
        setBusy(false);
        setError("");
        if (!photo && foods.length >= 30) onClose();
        else choose("search");
      }}
      footer={
        !photo && (
          <button
            type="button"
            className="meal-entry-save"
            disabled={
              !foods.length || saving || foods.length + pendingFoods.length > 30
            }
            onClick={submit}
          >
            {saving
              ? "Guardando…"
              : saved
                ? "Guardar cambios"
                : "Registrar " + meal.name.toLowerCase()}
          </button>
        )
      }
    >
      <div className="meal-entry">
        {photo ? (
          <MealScanner
            busy={busy}
            preview={preview}
            onScan={scan}
            mode={scanMode}
            onMode={(value) => {
              setScanMode(value);
              setError("");
            }}
            onBarcode={(code) => {
              setBarcode(code);
              setScreen("search");
            }}
            onManual={() => choose("search")}
          />
        ) : (
          <>
            {preview && foods.some((food) => food.inPhoto) ? (
              <PhotoResult
                image={preview}
                foods={foods}
                onEdit={edit}
                disabled={saving}
              />
            ) : (
              <h3>Lo que comí</h3>
            )}
            {foods.length > 0 &&
              (!preview || foods.some((food) => !food.inPhoto)) && (
                <div className="meal-entry-total">
                  {NUTRIENTS.map(({ key, label, unit }) => (
                    <div key={key}>
                      <strong>
                        {displayNutrient(nutrientTotal(foods, key))} {unit}
                      </strong>
                      <small>{label}</small>
                    </div>
                  ))}
                </div>
              )}
            {estimated && <p>Porciones estimadas. Toca para ajustar.</p>}
            <div className="meal-entry-list">
              {foods.map((food, i) => (
                <button
                  key={i}
                  type="button"
                  className="food-row-button"
                  disabled={saving}
                  onClick={() => edit(i)}
                >
                  <FoodRow food={food} />
                </button>
              ))}
            </div>
            {foods.length + pendingFoods.length < 30 && (
              <button
                type="button"
                className="method-more"
                disabled={saving}
                onClick={() => choose("search")}
              >
                <Plus size={18} /> Agregar alimentos
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export default function MealEntry(props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={"Agregar alimentos a " + props.meal.name}
        aria-haspopup="dialog"
        className="diet-meal__add"
        disabled={props.saving}
        onClick={() => setOpen(true)}
      >
        <Plus size={22} strokeWidth={2.2} />
      </button>
      {open && <MealEditor {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
