import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardCheck } from "lucide-react";
import MobilePageHeader from "../components/layout/MobilePageHeader";
import Button from "../components/ui/button";
import { useAuth } from "../context/AuthContext";
import { toast } from "../utils/toast";
import { api } from "../services/api";

export default function FinalAssessment({ onBack, onNavigate }) {
  const { user } = useAuth();
  const [selectedPlanId, setSelectedPlanId] = useState(() =>
    typeof sessionStorage === "undefined" ? "" : sessionStorage.getItem("rirfit_final_evaluation_plan") || "",
  );
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [
      "dashboard-bootstrap",
      "final-assessment",
      user?.id || user?._id,
    ],
    queryFn: async ({ signal }) => {
      const snapshot = await api.getDashboardBootstrapSection(
        "core",
        {},
        { signal },
      );
      return (snapshot?.followUp?.missions || []).filter(
        (mission) => mission.type === "final_evaluation" && mission.planId,
      );
    },
  });
  const selected = data?.find((mission) => mission.planId === selectedPlanId) || data?.find((mission) => !mission.completed);
  const planId = selected?.planId;
  return (
    <main className="mx-auto w-full max-w-2xl pb-16 text-[color:var(--text)]">
      <MobilePageHeader
        title="Evaluación final"
        variant="detail"
        mobileOnly={false}
        onBack={() => (onBack ? onBack() : onNavigate?.("dashboard"))}
      />
      {!planId || isPending || isError ? (
        <section className="mx-3 mt-5 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 md:mx-0">
          {isPending ? (
            <p role="status">Buscando tu evaluación…</p>
          ) : (
            <>
              <h2 className="text-base font-semibold">
                {isError
                  ? "No se pudo cargar la evaluación"
                  : "No hay una evaluación pendiente"}
              </h2>
              <p className="mt-1.5 text-sm text-[color:var(--text-muted)]">
                {isError
                  ? "Vuelve a intentar para comprobar si tienes una evaluación disponible."
                  : "Si tienes una evaluación pendiente, aparecerá en Bienestar y progreso."}
              </p>
              <Button
                type="button"
                className="mt-4 min-h-11 rounded-xl"
                onClick={() =>
                  isError ? refetch() : onNavigate?.("dashboard")
                }
              >
                {isError ? "Reintentar" : "Volver al inicio"}
              </Button>
            </>
          )}
        </section>
      ) : (
        <>
          {data.length > 1 && (
            <label className="mx-3 mt-4 grid gap-1 text-sm md:mx-0">
              Planificación por evaluar
              <select className="ui-control min-h-11 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] px-3" value={planId} onChange={(event) => setSelectedPlanId(event.target.value)}>
                {data.map((mission) => <option key={mission.planId} value={mission.planId}>{mission.planName || "Planificación anterior"}</option>)}
              </select>
            </label>
          )}
          {selected.completed ? (
            <FinalAssessmentReceipt planId={planId} planName={selected.planName} />
          ) : <FinalAssessmentForm
            key={planId}
            planId={planId}
            planName={selected.planName}
            onSaved={() => {
              sessionStorage.removeItem("rirfit_final_evaluation_plan");
              onNavigate?.("dashboard");
            }}
          />}
        </>
      )}
    </main>
  );
}

function FinalAssessmentReceipt({ planId, planName }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["final-assessment-receipt", planId],
    queryFn: async () => (await api.getAssessments()).assessments.find((item) => item.planId === planId) || null,
  });
  const goals = { yes: "Sí", partly: "En parte", no: "No" };
  return (
    <section className="mx-3 mt-5 space-y-3 rounded-2xl bg-[color:var(--card)] p-5 md:mx-0">
      <h2 className="text-base font-semibold">{planName || "Evaluación final"}</h2>
      <p className="text-sm text-[color:var(--text-muted)]">Enviada a tu coach</p>
      {isPending && <p role="status">Cargando tus respuestas…</p>}
      {isError && <Button variant="outline" onClick={() => refetch()}>Reintentar carga</Button>}
      {data?.answers && (
        <dl className="grid gap-3 text-sm">
          <div><dt className="font-medium">Progreso</dt><dd>{data.answers.progress}/5</dd></div>
          <div><dt className="font-medium">Objetivo alcanzado</dt><dd>{goals[data.answers.goalReached]}</dd></div>
          {data.answers.pain && <div><dt className="font-medium">Molestias</dt><dd>{data.answers.pain}</dd></div>}
          {data.answers.feedback && <div><dt className="font-medium">Comentario</dt><dd>{data.answers.feedback}</dd></div>}
          <div><dt className="font-medium">Cambió tu disponibilidad</dt><dd>{data.answers.availabilityChanged ? "Sí" : "No"}</dd></div>
        </dl>
      )}
    </section>
  );
}

function FinalAssessmentForm({ planId, planName, onSaved }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    progress: 0,
    goalReached: "",
    pain: "",
    feedback: "",
    availabilityChanged: false,
  });
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!planId || saving || !form.progress || !form.goalReached) return;
    try {
      setSaving(true);
      await api.saveFinalAssessment({ planId, answers: form });
      await queryClient.invalidateQueries({
        queryKey: ["dashboard-bootstrap"],
      });
      toast.success("Evaluación enviada a tu coach");
      onSaved();
    } catch (error) {
      toast.error(error.message || "No se pudo enviar la evaluación");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 px-3 pt-5 md:px-0">
      <section className="rounded-[28px] bg-[#181918] p-5 text-white dark:bg-[#e2ff00] dark:text-black">
        <ClipboardCheck className="h-7 w-7" />
        <h2 className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
          {planName || "Cerramos este bloque"}
        </h2>
        <p className="mt-2 text-sm opacity-70">
          Tus respuestas ayudarán a tu coach a preparar la siguiente
          programación.
        </p>
      </section>
      <fieldset className="rounded-[22px] bg-[color:var(--card)] p-4">
        <legend className="text-sm font-semibold">
          ¿Cómo calificas tu progreso?
        </legend>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((score) => (
            <label key={score} className="relative cursor-pointer">
              <input
                type="radio"
                name="progress"
                value={score}
                required
                checked={form.progress === score}
                onChange={() =>
                  setForm((current) => ({ ...current, progress: score }))
                }
                className="peer sr-only"
              />
              <span className="grid min-h-11 place-items-center rounded-full bg-[color:var(--surface-subtle)] text-sm font-semibold peer-checked:bg-[#181918] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 dark:peer-checked:bg-[#e2ff00] dark:peer-checked:text-black">
                {score}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="rounded-[22px] bg-[color:var(--card)] p-4">
        <legend className="text-sm font-semibold">
          ¿Alcanzaste el objetivo de este bloque?
        </legend>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            ["yes", "Sí"],
            ["partly", "En parte"],
            ["no", "No"],
          ].map(([value, label]) => (
            <label key={value} className="relative cursor-pointer">
              <input
                type="radio"
                name="goalReached"
                value={value}
                required
                checked={form.goalReached === value}
                onChange={() =>
                  setForm((current) => ({ ...current, goalReached: value }))
                }
                className="peer sr-only"
              />
              <span className="grid min-h-11 place-items-center rounded-xl bg-[color:var(--surface-subtle)] text-center text-sm font-semibold peer-checked:bg-[#181918] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 dark:peer-checked:bg-[#e2ff00] dark:peer-checked:text-black">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block rounded-[22px] bg-[color:var(--card)] p-4 text-sm font-semibold">
        ¿Apareció alguna molestia o dolor?
        <textarea
          rows={3}
          maxLength={500}
          value={form.pain}
          onChange={(event) =>
            setForm((current) => ({ ...current, pain: event.target.value }))
          }
          className="mt-3 w-full resize-none rounded-xl bg-[color:var(--surface-subtle)] p-3 text-sm font-normal outline-none"
        />
      </label>
      <label className="block rounded-[22px] bg-[color:var(--card)] p-4 text-sm font-semibold">
        ¿Qué funcionó bien y qué cambiarías?
        <textarea
          rows={4}
          maxLength={1000}
          value={form.feedback}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              feedback: event.target.value,
            }))
          }
          className="mt-3 w-full resize-none rounded-xl bg-[color:var(--surface-subtle)] p-3 text-sm font-normal outline-none"
        />
      </label>
      <label className="flex items-start gap-3 rounded-[22px] bg-[color:var(--card)] p-4 text-sm font-medium">
        <input
          type="checkbox"
          checked={form.availabilityChanged}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              availabilityChanged: event.target.checked,
            }))
          }
          className="mt-0.5"
        />
        <span>Mi disponibilidad semanal cambió para el siguiente bloque.</span>
      </label>
      <button
        type="submit"
        disabled={saving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#181918] text-sm font-semibold text-white disabled:opacity-50 dark:bg-[#e2ff00] dark:text-black"
      >
        <Check className="h-4 w-4" />
        {saving ? "Enviando..." : "Enviar evaluación"}
      </button>
    </form>
  );
}
