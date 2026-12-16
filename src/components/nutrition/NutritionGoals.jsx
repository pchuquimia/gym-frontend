import { useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Target } from "lucide-react";
import Modal from "../shared/Modal";
import { api } from "../../services/api";
import { NUTRIENTS } from "./nutritionUtils";
import { useAuth } from "../../context/AuthContext";

export default function NutritionGoals({ goals }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const { user } = useAuth();
  const save = useMutation({
    mutationFn: api.updateNutritionGoals,
    onSuccess: ({ goals: next }) => {
      client.setQueriesData(
        { queryKey: ["nutrition-day", user.id || user._id] },
        (day) => day && { ...day, goals: next },
      );
      setOpen(false);
    },
  });
  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    save.mutate(
      Object.fromEntries(
        NUTRIENTS.filter(({ key }) => values.get(key)).map(({ key }) => [
          key,
          Number(values.get(key)),
        ]),
      ),
    );
  }
  return (
    <>
      <button
        type="button"
        className="nutrition-goal-edit"
        onClick={() => {
          save.reset();
          setOpen(true);
        }}
      >
        <Target size={16} />
        {goals?.calories ? "Editar metas" : "Definir metas"}
      </button>
      {open && (
        <Modal
          title="Mis metas diarias"
          portal
          size="small"
          onClose={() => !save.isPending && setOpen(false)}
        >
          <form className="nutrition-goals" onSubmit={submit}>
            <p>
              Indica las calorías que quieres registrar al día. Los
              macronutrientes son opcionales.
            </p>
            {NUTRIENTS.map(({ key, label, unit }) => (
              <label key={key}>
                {label}
                <input
                  aria-label={label}
                  name={key}
                  type="number"
                  inputMode="numeric"
                  required={key === "calories"}
                  min={1}
                  max={key === "calories" ? 99999 : 9999}
                  defaultValue={goals?.[key] ?? ""}
                  placeholder="—"
                />
                <span>{unit}</span>
              </label>
            ))}
            {save.isError && <p role="alert">{save.error.message}</p>}
            <button
              className="meal-entry-save"
              type="submit"
              disabled={save.isPending}
            >
              Guardar metas
            </button>
            {goals?.calories && (
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(null)}
              >
                Quitar metas
              </button>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
