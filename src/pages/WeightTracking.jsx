import { useMemo, useState } from "react";
import { ResponsiveLine } from "@nivo/line";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Loader2,
  Minus,
  Pencil,
  Weight,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "../utils/toast";
import ConfirmModal from "../components/library/ConfirmModal";
import Button from "../components/ui/button";
import MobilePageHeader from "../components/layout/MobilePageHeader";
import QuickWeightModal from "../components/dashboard/QuickWeightModal";
import { useThemeMode } from "../hooks/useThemeMode";
import { api } from "../services/api";
import { nivoTheme } from "../utils/nivoTheme";

const RANGE_OPTIONS = [30, 90, 365];

function getLocalDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function shiftLocalDate(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return getLocalDateKey(new Date(year, month - 1, day + days));
}

function formatDate(dateKey, options = {}) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  if (!year || !month || !day) return "--";
  return new Date(year, month - 1, day).toLocaleDateString("es-BO", {
    day: "2-digit",
    month: "short",
    ...options,
  });
}

function WeightTracking({ coachAthlete = null, onBack, onNavigate }) {
  const queryClient = useQueryClient();
  const { theme } = useThemeMode();
  const athleteId = coachAthlete?.id || coachAthlete?._id || "";
  const todayKey = useMemo(() => getLocalDateKey(), []);
  const [rangeDays, setRangeDays] = useState(90);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [weightEditorOpen, setWeightEditorOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fromDate = useMemo(
    () => shiftLocalDate(todayKey, -(rangeDays - 1)),
    [rangeDays, todayKey],
  );
  const queryKey = ["weigh-ins", athleteId || "self", rangeDays, todayKey];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      api.getWeighIns({
        athleteId,
        from: fromDate,
        to: todayKey,
        today: todayKey,
      }),
    staleTime: 30 * 1000,
  });

  const entries = useMemo(
    () => (Array.isArray(data?.entries) ? data.entries : []),
    [data],
  );
  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.dateKey === selectedDate) || null,
    [entries, selectedDate],
  );
  const summary = data?.summary || {};

  const chartData = useMemo(
    () => [
      {
        id: "Peso",
        data: entries.map((entry) => ({
          x: new Date(`${entry.dateKey}T00:00:00Z`),
          y: entry.weightKg,
        })),
      },
    ],
    [entries],
  );
  const tickValues = useMemo(() => {
    const points = chartData[0].data;
    if (points.length < 2) return [];
    const first = points[0].x.getTime();
    const last = points[points.length - 1].x.getTime();
    const dayMs = 86_400_000;
    const days = (last - first) / dayMs;
    const intervals = Math.min(3, days);
    return Array.from({ length: intervals + 1 }, (_, index) =>
      new Date(first + Math.round((index * days) / intervals) * dayMs),
    );
  }, [chartData]);

  const handleSave = async (weightKg, note) => {
    await api.saveWeighIn({
      ownerId: athleteId || undefined,
      dateKey: selectedDate,
      weightKg,
      note,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["weigh-ins"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-bootstrap"] }),
    ]);
    toast.success(selectedEntry ? "Pesaje actualizado" : "Pesaje registrado");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await api.deleteWeighIn(target._id || target.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["weigh-ins"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-bootstrap"] }),
      ]);
      toast.success("Pesaje eliminado");
    } catch (requestError) {
      toast.error(requestError.message || "No se pudo eliminar el pesaje");
    }
  };

  const change = Number(summary.changeKg);
  const ChangeIcon =
    change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus;

  return (
    <div className="dashboard-shell mx-auto w-full max-w-md space-y-5 pb-12 text-[color:var(--text)] md:max-w-5xl xl:max-w-6xl">
      <MobilePageHeader
        title="Pesajes"
        variant="detail"
        mobileOnly={false}
        onBack={() => (onBack ? onBack() : onNavigate?.("dashboard"))}
      />

      {coachAthlete && (
        <p className="text-sm text-[color:var(--text-muted)]">
          {coachAthlete.name}
        </p>
      )}

      <section className="flex items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-3 sm:p-4">
        <div className="min-w-0">
          <h2 className="font-semibold">Pesaje de hoy</h2>
          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
            {summary.completedToday
              ? "Registro guardado"
              : formatDate(todayKey, { year: "numeric" })}
          </p>
        </div>
        <Button
          type="button"
          className="min-h-11 shrink-0 gap-2 rounded-xl"
          disabled={isLoading}
          onClick={() => {
            setSelectedDate(todayKey);
            setWeightEditorOpen(true);
          }}
        >
          <Weight className="h-4 w-4" aria-hidden="true" />
          {summary.completedToday ? "Editar peso" : "Registrar peso"}
        </Button>
      </section>

      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <article className="min-w-0 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-2 sm:p-4">
          <p className="text-[9px] font-semibold text-[color:var(--text-muted)]">
            Actual
          </p>
          <p className="mt-2 break-words text-lg font-semibold tabular-nums leading-none min-[360px]:text-xl min-[400px]:text-2xl sm:text-3xl">
            {summary.latest ? summary.latest.weightKg : "--"}
            <span className="mt-1 block text-xs text-[color:var(--text-muted)] sm:ml-1 sm:inline-block">
              kg
            </span>
          </p>
        </article>
        <article className="min-w-0 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-2 sm:p-4">
          <p className="flex items-center gap-1 text-[9px] font-semibold text-[color:var(--text-muted)]">
            Cambio
            {summary.changeKg != null ? (
              <ChangeIcon aria-hidden="true" className="h-3 w-3 shrink-0" />
            ) : null}
          </p>
          <p className="mt-2 break-words text-lg font-semibold tabular-nums leading-none min-[360px]:text-xl min-[400px]:text-2xl sm:text-3xl">
            {summary.changeKg == null
              ? "--"
              : `${change > 0 ? "+" : ""}${change}`}
            <span className="mt-1 block text-xs text-[color:var(--text-muted)] sm:ml-1 sm:inline-block">
              kg
            </span>
          </p>
        </article>
        <article className="min-w-0 rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-2 sm:p-4">
          <p className="text-[9px] font-semibold text-[color:var(--text-muted)]">
            Racha
          </p>
          <p className="mt-2 break-words text-lg font-semibold tabular-nums leading-none min-[360px]:text-xl min-[400px]:text-2xl sm:text-3xl">
            {summary.streak || 0}
            <span className="mt-1 block text-xs text-[color:var(--text-muted)] sm:ml-1 sm:inline-block">
              {summary.streak === 1 ? "día" : "días"}
            </span>
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--card)] p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold text-[color:var(--text-muted)]">
              Evolucion
            </p>
            <h2 className="mt-1 text-xl font-semibold">Tendencia de peso</h2>
          </div>
          <div className="grid grid-cols-3 border border-[color:var(--border)] p-0.5">
            {RANGE_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`h-8 min-w-12 px-2 text-[10px] font-semibold ${
                  rangeDays === days
                    ? "bg-[#181918] text-white dark:bg-[#e2ff00] dark:text-black"
                    : "text-[color:var(--text-muted)]"
                }`}
              >
                {days === 365 ? "1 año" : `${days} d`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 h-72 sm:h-80">
          {isLoading ? (
            <div className="grid h-full place-items-center" role="status">
              <Loader2 className="h-7 w-7 animate-spin text-[color:var(--text-muted)]" />
            </div>
          ) : error ? (
            <div className="grid h-full place-items-center text-center">
              <div>
                <p className="text-sm font-semibold">
                  No se pudo cargar la tendencia
                </p>
                <Button
                  variant="outline"
                  className="mt-3"
                  onClick={() => refetch()}
                >
                  Reintentar
                </Button>
              </div>
            </div>
          ) : entries.length >= 2 ? (
            <ResponsiveLine
              data={chartData}
              theme={nivoTheme(theme)}
              margin={{ top: 18, right: 28, bottom: 44, left: 55 }}
              xScale={{ type: "time", format: "native", precision: "day", useUTC: true }}
              yScale={{ type: "linear", min: "auto", max: "auto" }}
              axisBottom={{
                tickValues,
                tickPadding: 10,
                format: (value) => formatDate(value.toISOString().slice(0, 10)),
              }}
              axisLeft={{
                tickValues: 5,
                tickPadding: 7,
                legend: "kg",
                legendOffset: -44,
                legendPosition: "middle",
              }}
              colors={[theme === "dark" ? "#e6ddcf" : "#5b5143"]}
              curve="monotoneX"
              lineWidth={3}
              pointSize={7}
              pointBorderWidth={2}
              pointColor={{ from: "color" }}
              pointBorderColor={{ from: "serieColor" }}
              enableGridX={false}
              useMesh
              tooltip={({ point }) => (
                <div className="border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-2 text-xs shadow-lg">
                  <p className="font-semibold">{point.data.yFormatted} kg</p>
                  <p className="text-[color:var(--text-muted)]">
                    {formatDate(point.data.x.toISOString().slice(0, 10), { year: "numeric" })}
                  </p>
                </div>
              )}
            />
          ) : (
            <div className="grid h-full place-items-center border border-dashed border-[color:var(--border)] text-center">
              <div className="max-w-xs px-4">
                <Weight className="mx-auto h-7 w-7 text-[color:var(--text-muted)]" />
                <p className="mt-3 text-sm font-semibold">
                  {entries.length
                    ? `${entries[0].weightKg} kg registrados`
                    : "Aun no hay pesajes"}
                </p>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  La tendencia aparecera al registrar al menos dos dias.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between border-b border-[color:var(--border)] pb-3">
          <div>
            <p className="text-[10px] font-semibold text-[color:var(--text-muted)]">
              Registro
            </p>
            <h2 className="mt-1 text-xl font-semibold">Historial reciente</h2>
          </div>
          <span className="text-xs font-semibold text-[color:var(--text-muted)]">
            {summary.total || 0} total
          </span>
        </div>
        <div className="divide-y divide-[color:var(--border)]">
          {[...entries]
            .reverse()
            .slice(0, 14)
            .map((entry) => (
              <article
                key={entry._id || entry.id}
                className="flex min-h-16 items-center gap-3 py-3"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center border border-[color:var(--border)] bg-[color:var(--card)]">
                  <CalendarDays className="h-4 w-4 text-[color:var(--text-muted)]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold">{entry.weightKg} kg</p>
                  <p className="truncate text-xs font-semibold text-[color:var(--text-muted)]">
                    {formatDate(entry.dateKey, { year: "numeric" })}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(entry.dateKey);
                    setWeightEditorOpen(true);
                  }}
                  className="grid h-10 w-10 place-items-center text-[color:var(--text-muted)] hover:text-[#181918] dark:hover:text-[#e2ff00]"
                  aria-label={`Editar pesaje del ${formatDate(entry.dateKey)}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(entry)}
                  className="grid h-10 w-10 place-items-center text-[color:var(--text-muted)] hover:text-red-600"
                  aria-label={`Eliminar pesaje del ${formatDate(entry.dateKey)}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </article>
            ))}
          {!isLoading && !entries.length ? (
            <p className="py-8 text-center text-sm font-semibold text-[color:var(--text-muted)]">
              Tus pesajes apareceran aqui.
            </p>
          ) : null}
        </div>
      </section>

      <QuickWeightModal
        open={weightEditorOpen}
        currentWeight={selectedEntry?.weightKg ?? summary.latest?.weightKg}
        initialNote={selectedEntry?.note}
        editing={Boolean(selectedEntry)}
        dateKey={selectedDate}
        minDate={fromDate}
        maxDate={todayKey}
        onDateChange={(date) => {
          if (date >= fromDate && date <= todayKey) setSelectedDate(date);
        }}
        onClose={() => setWeightEditorOpen(false)}
        onSave={handleSave}
      />

      {deleteTarget ? (
        <ConfirmModal
          name={`${formatDate(deleteTarget.dateKey)} · ${deleteTarget.weightKg} kg`}
          entityLabel="pesaje"
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
        />
      ) : null}
    </div>
  );
}

export default WeightTracking;
