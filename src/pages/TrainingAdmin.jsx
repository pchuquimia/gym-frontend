import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronDown,
  Clock3,
  ListFilter,
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "../utils/toast";
import Button from "../components/ui/button";
import Modal from "../components/shared/Modal";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import {
  getSessionSetCount,
  SESSION_HISTORY_FIELDS,
} from "../utils/trainingListFields";

const EMPTY_TRAININGS = [];
const HISTORY_FILTERS_KEY = "session_history_filters";

const readHistoryFilters = (scope) => {
  if (typeof sessionStorage === "undefined") return {};
  try {
    return JSON.parse(
      sessionStorage.getItem(`${HISTORY_FILTERS_KEY}:${scope}`) || "{}",
    );
  } catch {
    return {};
  }
};

const formatDate = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("es-BO", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "--";

const formatDuration = (sec = 0) => {
  const total = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(
    s,
  ).padStart(2, "0")}`;
};

const formatVolume = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toLocaleString("es-BO", {
      maximumFractionDigits: 1,
    })}M`;
  }
  if (num >= 10_000) {
    return `${(num / 1_000).toLocaleString("es-BO", {
      maximumFractionDigits: 1,
    })}k`;
  }
  return num.toLocaleString("es-BO", { maximumFractionDigits: 1 });
};

const sessionLoadDisplay = (training = {}) => {
  const load = training.volumeBreakdown || {};
  const externalKg = Number(load.externalKg) || 0;
  const machineKg = Number(load.machineKg) || 0;
  const unknownKg = Number(load.unknownKg) || 0;
  const completedSets = Number(
    load.completedSets ?? load.recordedSets ?? 0,
  );
  const bodyweightSets = Number(load.bodyweightSets) || 0;
  const assistedSets = Number(load.assistedSets) || 0;
  const cardioSets = Number(load.cardioSets) || 0;
  const unknownSets = Number(load.unknownSets) || 0;
  const totalKg = externalKg + machineKg + unknownKg;
  const categories = [
    externalKg > 0 && `Externa ${formatVolume(externalKg)} kg`,
    machineKg > 0 && `Máquina ${formatVolume(machineKg)} kg`,
    bodyweightSets > 0 && `Corporal ${bodyweightSets} series`,
    assistedSets > 0 && `Asistidas ${assistedSets} series`,
    cardioSets > 0 && `Cardio ${cardioSets} series`,
    (unknownKg > 0 || unknownSets > 0) &&
      `Sin clasificar ${unknownSets || formatVolume(unknownKg)}`,
  ].filter(Boolean);

  if (categories.length === 1 && externalKg > 0) {
    return {
      label: "Carga externa",
      value: formatVolume(externalKg),
      suffix: "kg",
      detail: "",
    };
  }
  if (categories.length === 1 && machineKg > 0) {
    return {
      label: "Carga máquina",
      value: formatVolume(machineKg),
      suffix: "kg",
      detail: "",
    };
  }
  if (!totalKg && categories.length) {
    return {
      label: "Trabajo",
      value: completedSets,
      suffix: completedSets === 1 ? "serie" : "series",
      detail: categories.join(" · "),
    };
  }
  if (categories.length) {
    return {
      label: "Carga registrada",
      value: formatVolume(totalKg),
      suffix: "kg",
      detail: categories.join(" · "),
    };
  }
  return {
    label: "Carga registrada",
    value: formatVolume(training.totalVolume || 0),
    suffix: "kg",
    detail: "Histórico sin desglose por tipo de carga",
  };
};

const getDurationParts = (seconds = 0) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  return {
    hours: String(Math.floor(total / 3600)),
    minutes: String(Math.floor((total % 3600) / 60)),
    seconds: String(total % 60),
  };
};

const branchLabel = (value) => {
  const branch = (value || "general").toString().toLowerCase();
  if (branch === "general") return "GENERAL";
  return branch.toUpperCase();
};

const branchPillClass = (value) => {
  const branch = (value || "general").toString().toLowerCase();
  if (branch === "sopocachi") {
    return "border-[#181918] bg-[#181918] text-white dark:border-[#181918] dark:bg-[#181918] dark:text-white";
  }
  if (branch === "miraflores") {
    return "border-[#1a1a1a] bg-[#1a1a1a] text-white dark:border-[#f8f8f4] dark:bg-[#f8f8f4] dark:text-black";
  }
  return "border-[#9a9a9f] bg-[#eeeeef] text-[#55555a] dark:border-[#66665f] dark:bg-[#252525] dark:text-[#d0d0c5]";
};

const monthKeyFromDate = (date) => {
  const value = String(date || "");
  return /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : "sin-fecha";
};

const monthLabelFromKey = (key) => {
  if (key === "sin-fecha") return "Sin fecha";
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("es-BO", {
    month: "long",
    year: "numeric",
  });
};

function MetricBox({ label, value, suffix = "", accent = false }) {
  return (
    <div className="min-w-0 text-left">
      <p className="truncate text-[10px] font-black uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
        {label}
      </p>
      <p
        className={`mt-0.5 truncate text-base font-black tabular-nums leading-none ${
          accent
            ? "text-[color:var(--accent-strong)] dark:text-[color:var(--accent)]"
            : "text-[color:var(--text)]"
        }`}
      >
        {value}
        {suffix ? (
          <span className="ml-1 text-[11px] font-bold text-[color:var(--text-muted)]">
            {suffix}
          </span>
        ) : null}
      </p>
    </div>
  );
}

export function SessionHistory({
  onNavigate = () => {},
  ownerId = "",
  ownerName = "",
  embedded = false,
  prepareTrainingContext = () => true,
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isCoach = ["Admin", "Entrenador"].includes(user?.role);
  const viewingAthlete = Boolean(ownerId);
  const historyScope = String(ownerId || user?.id || user?._id || "self");
  const [initialFilters] = useState(() => readHistoryFilters(historyScope));
  const [from, setFrom] = useState(initialFilters.from || "");
  const [to, setTo] = useState(initialFilters.to || "");
  const [search, setSearch] = useState(initialFilters.search || "");
  const [routineFilter, setRoutineFilter] = useState(
    initialFilters.routineFilter || "",
  );
  const [actionMenuId, setActionMenuId] = useState("");
  const [monthVisibility, setMonthVisibility] = useState({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [durationEditor, setDurationEditor] = useState(null);
  const [savingDuration, setSavingDuration] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const limit = 5000;
  useEffect(() => {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(
      `${HISTORY_FILTERS_KEY}:${historyScope}`,
      JSON.stringify({ from, to, search, routineFilter }),
    );
  }, [from, historyScope, routineFilter, search, to]);

  const historyQueryKey = useMemo(
    () => ["session-history", historyScope, from || "all", to || "all"],
    [from, historyScope, to],
  );
  const historyQuery = useQuery({
    queryKey: historyQueryKey,
    queryFn: async () => {
      const response = await api.getTrainings({
        page: 1,
        limit,
        from: from || undefined,
        to: to || undefined,
        fields: SESSION_HISTORY_FIELDS,
        athleteId: ownerId || undefined,
      });
      return Array.isArray(response) ? response : response?.items || [];
    },
    staleTime: 30 * 1000,
    retry: (failureCount, requestError) =>
      requestError?.status !== 401 && failureCount < 2,
  });
  const trainings = historyQuery.data ?? EMPTY_TRAININGS;
  const loading = historyQuery.isPending;
  const refreshing = historyQuery.isFetching;
  const error = historyQuery.error?.message || "";

  const routinesInData = useMemo(() => {
    const set = new Set();
    trainings.forEach((training) =>
      set.add(training.routineName || "Sin rutina"),
    );
    return Array.from(set);
  }, [trainings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trainings.filter((training) => {
      const matchesSearch =
        !q ||
        (training.routineName || "").toLowerCase().includes(q) ||
        (training.date || "").includes(q);
      const matchesRoutine = routineFilter
        ? (training.routineName || "").toLowerCase() ===
          routineFilter.toLowerCase()
        : true;
      return matchesSearch && matchesRoutine;
    });
  }, [routineFilter, search, trainings]);
  const trainingGroups = useMemo(() => {
    const groups = new Map();
    [...filtered]
      .sort((left, right) =>
        String(right.date || "").localeCompare(String(left.date || "")),
      )
      .forEach((training) => {
        const key = monthKeyFromDate(training.date);
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            label: monthLabelFromKey(key),
            trainings: [],
          });
        }
        groups.get(key).trainings.push(training);
      });
    return Array.from(groups.values());
  }, [filtered]);

  useEffect(() => {
    if (!actionMenuId) return undefined;
    const closeMenu = (event) => {
      if (!event.target.closest("[data-session-actions]")) {
        setActionMenuId("");
      }
    };
    const closeMenuWithKeyboard = (event) => {
      if (event.key === "Escape") setActionMenuId("");
    };
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeMenuWithKeyboard);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeMenuWithKeyboard);
    };
  }, [actionMenuId]);

  const clearFilters = () => {
    setFrom("");
    setTo("");
    setSearch("");
    setRoutineFilter("");
  };

  const activeFiltersCount = [from, to, routineFilter].filter(Boolean).length;

  const handleDelete = async () => {
    const id = deleteTarget?._id || deleteTarget?.id;
    if (!id) return;
    try {
      setDeleting(true);
      await api.deleteTraining(id);
      toast.success("Entrenamiento eliminado");
      queryClient.setQueriesData(
        { queryKey: ["session-history", historyScope] },
        (current = []) =>
          Array.isArray(current)
            ? current.filter((item) => (item._id || item.id) !== id)
            : current,
      );
      queryClient.setQueriesData({ queryKey: ["trainings"] }, (current = []) =>
        Array.isArray(current)
          ? current.filter((item) => (item._id || item.id) !== id)
          : current,
      );
      queryClient.invalidateQueries({ queryKey: ["routine-training-counts"] });
      setDeleteTarget(null);
    } catch (_err) {
      toast.error("No se pudo eliminar el entrenamiento");
    } finally {
      setDeleting(false);
    }
  };

  const handleViewTraining = (training) => {
    if (prepareTrainingContext(training) === false) {
      toast.info("Hay una sesiÃ³n activa en otro contexto");
      return;
    }
    const id = training._id || training.id;
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
      localStorage.setItem("view_training_id", id);
      if (training.date)
        localStorage.setItem("view_training_date", training.date);
    }
    onNavigate("registrar", { trainingView: true });
  };

  const openDurationEditor = (training) => {
    if (!isAdmin) return;
    setDurationEditor({
      id: training._id || training.id,
      routineName: training.routineName || "Sin nombre",
      ...getDurationParts(training.durationSeconds),
    });
  };

  const updateDurationPart = (field, value) => {
    const digits = String(value || "").replace(/\D/g, "");
    const max = field === "hours" ? 24 : 59;
    const normalized =
      digits === "" ? "" : String(Math.min(max, Number(digits)));
    setDurationEditor((current) =>
      current ? { ...current, [field]: normalized } : current,
    );
  };

  const handleSaveDuration = async () => {
    if (!isAdmin || !durationEditor?.id) return;
    const durationSeconds =
      (Number(durationEditor.hours) || 0) * 3600 +
      (Number(durationEditor.minutes) || 0) * 60 +
      (Number(durationEditor.seconds) || 0);
    if (durationSeconds > 86400) {
      toast.error("La duración máxima es de 24 horas.");
      return;
    }
    try {
      setSavingDuration(true);
      const updated = await api.updateTrainingDuration(
        durationEditor.id,
        durationSeconds,
      );
      const applyUpdatedDuration = (current = []) =>
        Array.isArray(current)
          ? current.map((training) =>
              (training._id || training.id) === durationEditor.id
                ? { ...training, durationSeconds: updated.durationSeconds }
                : training,
            )
          : current;
      queryClient.setQueriesData(
        { queryKey: ["session-history", historyScope] },
        applyUpdatedDuration,
      );
      queryClient.setQueriesData(
        { queryKey: ["trainings"] },
        applyUpdatedDuration,
      );
      setDurationEditor(null);
      toast.success("Duración actualizada.");
    } catch (err) {
      toast.error(err.message || "No se pudo actualizar la duración.");
    } finally {
      setSavingDuration(false);
    }
  };

  return (
    <section
      className={
        embedded
          ? "text-[color:var(--text)]"
          : "management-shell min-h-screen text-[color:var(--text)]"
      }
    >
      <div
        className={
          embedded
            ? "w-full space-y-4"
            : "mx-auto w-full max-w-md space-y-4 pb-24 md:max-w-5xl xl:max-w-6xl 2xl:max-w-[1280px]"
        }
      >
        <header className="space-y-3">
          <div className="flex items-end justify-between gap-3 px-1">
            <div className="min-w-0">
              <p className="theme-accent-text text-[10px] font-black uppercase tracking-[0.18em]">
                Historial
              </p>
              <h1
                className={`mt-1 truncate font-black uppercase text-[color:var(--text)] ${
                  embedded ? "text-xl" : "text-2xl sm:text-3xl"
                }`}
              >
                {viewingAthlete && ownerName
                  ? `Historial de ${ownerName}`
                  : "Historial de sesiones"}
              </h1>
            </div>
            {!embedded ? (
              <Button
                type="button"
                onClick={() => {
                  if (prepareTrainingContext() !== false) {
                    onNavigate("registrar");
                  }
                }}
                className="theme-accent-solid h-10 shrink-0 rounded-lg px-3 dark:rounded-[3px]"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nueva sesión</span>
              </Button>
            ) : null}
          </div>
        </header>

        <section className="rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] p-3 shadow-sm dark:rounded-[4px] md:p-4">
          <div className="flex items-center gap-2">
            <label className="relative block flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[color:var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar rutina o fecha..."
                className="theme-accent-focus h-12 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] pl-12 pr-4 text-sm font-semibold outline-none transition placeholder:text-[color:var(--text-muted)] dark:rounded-[3px]"
              />
            </label>
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              className={`relative grid h-12 w-12 place-items-center rounded-lg border transition dark:rounded-[3px] ${
                filtersOpen || activeFiltersCount
                  ? "theme-accent-soft"
                  : "border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text-muted)]"
              }`}
              aria-label="Opciones de filtro"
            >
              <ListFilter className="h-5 w-5" />
              {activeFiltersCount ? (
                <span className="theme-accent-solid absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-black">
                  {activeFiltersCount}
                </span>
              ) : null}
            </button>
          </div>

          {activeFiltersCount || search ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-xs font-bold text-[color:var(--text-muted)]"
                >
                  Busqueda
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
              {from || to ? (
                <button
                  type="button"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-xs font-bold text-[color:var(--text-muted)]"
                >
                  Fechas
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
              {routineFilter ? (
                <button
                  type="button"
                  onClick={() => setRoutineFilter("")}
                  className="inline-flex h-8 max-w-full items-center gap-1 rounded-full border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-xs font-bold text-[color:var(--text-muted)]"
                >
                  <span className="max-w-[180px] truncate">
                    {routineFilter}
                  </span>
                  <X className="h-3.5 w-3.5 shrink-0" />
                </button>
              ) : null}
            </div>
          ) : null}

          {filtersOpen ? (
            <div className="mt-4 space-y-4 border-t border-[color:var(--border)] pt-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
                    Desde
                  </span>
                  <input
                    type="date"
                    value={from}
                    onChange={(event) => setFrom(event.target.value)}
                    className="theme-accent-focus h-11 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-sm outline-none dark:rounded-[3px]"
                  />
                </label>

                <label className="min-w-0 space-y-1.5">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
                    Hasta
                  </span>
                  <input
                    type="date"
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                    className="theme-accent-focus h-11 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-3 text-sm outline-none dark:rounded-[3px]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-black uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
                  Rutina
                </span>
                <select
                  value={routineFilter}
                  onChange={(event) => setRoutineFilter(event.target.value)}
                  className="theme-accent-focus h-12 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-4 text-sm font-semibold outline-none dark:rounded-[3px]"
                >
                  <option value="">Todas</option>
                  {routinesInData.map((routine) => (
                    <option key={routine} value={routine}>
                      {routine}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <Button
                  onClick={() => historyQuery.refetch()}
                  disabled={refreshing}
                  className="h-11 rounded-lg dark:rounded-[3px]"
                >
                  {refreshing ? "Cargando..." : "Actualizar"}
                </Button>
                <Button
                  variant="outline"
                  className="h-11 rounded-lg dark:rounded-[3px]"
                  onClick={clearFilters}
                >
                  Limpiar
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:rounded-[3px] dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        ) : null}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[color:var(--text-muted)]">
              Sesiones registradas
            </p>
            <span className="text-xs font-bold text-[color:var(--text-muted)]">
              {filtered.length} sesiones
            </span>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div
                role="status"
                className="flex items-center justify-center gap-2 border border-dashed border-[color:var(--border)] bg-[color:var(--card)] px-5 py-10 text-sm font-bold text-[color:var(--text-muted)]"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
                Cargando historial...
              </div>
            ) : null}
            {!loading && !filtered.length ? (
              <div className="col-span-full border border-dashed border-[color:var(--border)] bg-[color:var(--card)] px-5 py-10 text-center">
                <CalendarDays className="mx-auto h-7 w-7 text-[color:var(--text-muted)]" />
                <p className="mt-3 text-base font-bold">
                  Sin sesiones para mostrar
                </p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  Ajusta los filtros o registra un nuevo entrenamiento.
                </p>
              </div>
            ) : null}
            {trainingGroups.map((group, groupIndex) => {
              const isMonthOpen =
                monthVisibility[group.key] ?? groupIndex === 0;

              return (
                <section key={group.key} className="space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      setMonthVisibility((current) => ({
                        ...current,
                        [group.key]: !isMonthOpen,
                      }))
                    }
                    className={`flex h-11 w-full items-center gap-3 rounded-lg border px-3 text-left transition dark:rounded-[3px] ${
                      isMonthOpen
                        ? "border-[color:var(--accent)] bg-[color:var(--card)]"
                        : "border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--accent)]"
                    }`}
                    aria-expanded={isMonthOpen}
                  >
                    <CalendarDays className="h-4 w-4 shrink-0 text-[color:var(--accent-strong)] dark:text-[color:var(--accent)]" />
                    <span className="min-w-0 flex-1 truncate text-sm font-black uppercase text-[color:var(--text)]">
                      {group.label}
                    </span>
                    <span className="text-xs font-bold text-[color:var(--text-muted)]">
                      {group.trainings.length}{" "}
                      {group.trainings.length === 1 ? "sesión" : "sesiones"}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[color:var(--text-muted)] transition-transform ${
                        isMonthOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isMonthOpen ? (
                    <div className="grid gap-2">
                      {group.trainings.map((training) => {
                        const id = training._id || training.id;
                        const canManage =
                          !viewingAthlete ||
                          (isCoach &&
                            training.sessionType === "supervised" &&
                            String(training.supervisedBy || "") ===
                              String(user?.id || user?._id || ""));
                        const totalSets = getSessionSetCount(training);
                        const completedSets = training.volumeBreakdown?.completedSets;
                        const branch =
                          training.branch ||
                          training.routineBranch ||
                          "general";
                        const loadDisplay = sessionLoadDisplay(training);

                        return (
                          <article
                            key={id}
                            tabIndex={0}
                            aria-label={`Abrir rutina de ${training.routineName || "la sesión"}`}
                            onClick={(event) => {
                              if (event.target.closest("button")) return;
                              setActionMenuId("");
                              handleViewTraining(training);
                            }}
                            onKeyDown={(event) => {
                              if (
                                event.target !== event.currentTarget ||
                                !["Enter", " "].includes(event.key)
                              ) {
                                return;
                              }
                              event.preventDefault();
                              handleViewTraining(training);
                            }}
                            className="grid min-w-0 cursor-pointer grid-cols-1 gap-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] p-3 shadow-sm outline-none transition hover:border-[color:var(--accent)] focus-visible:ring-2 focus-visible:ring-[color:var(--accent)] dark:rounded-[4px] md:grid-cols-[minmax(240px,1.7fr)_72px_120px_120px] md:items-center md:gap-4 md:px-4"
                          >
                            <div className="flex min-w-0 items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h2 className="truncate text-lg font-black uppercase text-[color:var(--text)]">
                                  {training.routineName || "Sin nombre"}
                                </h2>
                                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold capitalize text-[color:var(--text-muted)]">
                                  <CalendarDays className="h-3.5 w-3.5" />
                                  {formatDate(training.date)}
                                </p>
                              </div>
                              <div className="relative flex shrink-0 items-center gap-1">
                                <span
                                  className={`rounded-[3px] border px-2 py-1 text-[10px] font-black tracking-[0.1em] ${branchPillClass(
                                    branch,
                                  )}`}
                                >
                                  {branchLabel(branch)}
                                </span>
                                {canManage ? (
                                  <div data-session-actions>
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setActionMenuId((current) =>
                                          current === id ? "" : id,
                                        );
                                      }}
                                      className="overflow-menu-trigger !h-9 !w-9"
                                      aria-label="Opciones de la sesión"
                                      aria-expanded={actionMenuId === id}
                                      aria-haspopup="menu"
                                    >
                                      <MoreVertical className="h-4 w-4" />
                                    </button>
                                    {actionMenuId === id ? (
                                      <div
                                        role="menu"
                                        className="overflow-menu-panel absolute right-0 top-11 z-30 w-48"
                                      >
                                        {isAdmin ? (
                                          <button
                                            type="button"
                                            role="menuitem"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              setActionMenuId("");
                                              openDurationEditor(training);
                                            }}
                                            className="flex h-10 w-full items-center gap-2 rounded-[3px] px-3 text-left text-sm font-bold hover:bg-[color:var(--bg)]"
                                          >
                                            <Clock3 className="h-4 w-4" />
                                            Editar duración
                                          </button>
                                        ) : null}
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            setActionMenuId("");
                                            setDeleteTarget(training);
                                          }}
                                          className="flex h-10 w-full items-center gap-2 rounded-[3px] px-3 text-left text-sm font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                          Eliminar sesión
                                        </button>
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3 border-y border-[color:var(--border)] py-2.5 md:contents">
                              <MetricBox
                                label={completedSets == null ? "Series registradas" : "Series completas"}
                                value={completedSets == null ? totalSets : `${completedSets}/${totalSets}`}
                              />
                              <MetricBox
                                label="Duración"
                                value={formatDuration(
                                  training.durationSeconds || 0,
                                )}
                              />
                              <MetricBox
                                label={loadDisplay.label}
                                value={loadDisplay.value}
                                suffix={loadDisplay.suffix}
                                accent
                              />
                            </div>
                            {loadDisplay.detail ? (
                              <p className="text-[10px] font-semibold text-[color:var(--text-muted)] md:col-span-full">
                                {loadDisplay.detail}
                              </p>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </section>
      </div>

      {isAdmin && durationEditor ? (
        <Modal
          title="Editar duración"
          subtitle={durationEditor.routineName}
          onClose={() => {
            if (!savingDuration) setDurationEditor(null);
          }}
          footer={
            <Button
              type="button"
              className="h-11 min-w-32 rounded-lg dark:rounded-[3px]"
              disabled={savingDuration}
              onClick={handleSaveDuration}
            >
              {savingDuration ? "Guardando..." : "Guardar duración"}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="theme-accent-soft flex items-center gap-3 rounded-lg border p-3 dark:rounded-[3px]">
              <Clock3 className="h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold text-[color:var(--text-muted)]">
                Este ajuste reemplaza la duración calculada por el cronómetro.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                ["hours", "Horas"],
                ["minutes", "Minutos"],
                ["seconds", "Segundos"],
              ].map(([field, label]) => (
                <label key={field} className="min-w-0 space-y-1.5">
                  <span className="block truncate text-[11px] font-black uppercase text-[color:var(--text-muted)]">
                    {label}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={durationEditor[field]}
                    onChange={(event) =>
                      updateDurationPart(field, event.target.value)
                    }
                    onFocus={(event) => event.currentTarget.select()}
                    className="theme-accent-focus h-12 w-full rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] px-2 text-center text-lg font-black tabular-nums outline-none dark:rounded-[3px]"
                    aria-label={label}
                  />
                </label>
              ))}
            </div>
          </div>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal
          title="Eliminar entrenamiento"
          subtitle={deleteTarget.routineName || "Sin nombre"}
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
          footer={
            <div className="grid w-full grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancelar
              </Button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="h-11 rounded-lg bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-60 dark:rounded-[3px]"
              >
                {deleting ? "Eliminando..." : "Eliminar"}
              </button>
            </div>
          }
        >
          <p className="text-sm font-semibold text-[color:var(--text-muted)]">
            Se eliminaran las series, pesos y volumen registrados en esta
            sesion. Esta accion no se puede deshacer.
          </p>
        </Modal>
      ) : null}
    </section>
  );
}

export default function TrainingAdmin({
  onNavigate = () => {},
  onSelectCoachAthlete = () => true,
}) {
  return (
    <SessionHistory
      onNavigate={onNavigate}
      prepareTrainingContext={() => onSelectCoachAthlete(null)}
    />
  );
}
