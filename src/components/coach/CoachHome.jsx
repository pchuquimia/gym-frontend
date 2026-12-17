import { useMemo, useState } from "react";
import { ChevronRight, RefreshCw, Search, UserPlus } from "lucide-react";
import ProfileAvatar from "../profile/ProfileAvatar";
import PendingReminder from "../dashboard/PendingReminder";
import { CoachAthleteRow, CoachPagination } from "./CoachRoster";
import CoachNotifications from "./CoachNotifications";
import "./coachDashboard.css";

const PAGE_SIZE = 5;
const needsAttention = (athlete) =>
  ["high", "medium"].includes(athlete.priority);

export default function CoachHome({
  athletes,
  portfolio,
  loading,
  user,
  profile,
  onReload,
  errorContent,
  onInvite,
  invitationPanel,
  onOpenAthlete,
  onNavigate,
  describeAthlete,
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const priorityByAthlete = useMemo(() => {
    const byId = new Map();
    for (const alert of portfolio?.alerts || []) {
      const id = String(alert.athleteId);
      if (!byId.has(id)) byId.set(id, alert);
    }
    return byId;
  }, [portfolio]);
  const recent = useMemo(
    () =>
      [...athletes]
        .filter((athlete) => athlete.lastTraining?.date)
        .sort((a, b) =>
          String(b.lastTraining.date).localeCompare(
            String(a.lastTraining.date),
          ),
        )
        .slice(0, 3),
    [athletes],
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const priority = { high: 0, medium: 1, normal: 2 };
    return athletes
      .filter(
        (athlete) =>
          (filter !== "attention" || needsAttention(athlete)) &&
          (filter !== "unplanned" || !["active", "scheduled"].includes(athlete.planning?.status)) &&
          (filter !== "without_routine" || !Number(athlete.routineCount || 0)) &&
          (!query ||
            `${athlete.name} ${athlete.email || ""}`
              .toLocaleLowerCase()
              .includes(query)),
      )
      .sort(
        (a, b) =>
          (priority[a.priority] ?? 2) - (priority[b.priority] ?? 2) ||
          String(a.name).localeCompare(String(b.name)),
      );
  }, [athletes, search, filter]);
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
  );
  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const pending = athletes.filter(needsAttention).sort(
    (a, b) => Number(b.priority === "high") - Number(a.priority === "high"),
  );
  const attentionCount = pending.length;
  const showReminder = attentionCount > 0 && !invitationPanel;
  const unplanned = athletes.filter((athlete) =>
    !["active", "scheduled"].includes(athlete.planning?.status),
  ).length;
  const summary = portfolio?.summary;
  const filters = [
    ["all", "Todos", athletes.length],
    ["attention", "Atención", attentionCount],
    ["unplanned", "Sin plan", unplanned],
    ["without_routine", "Sin rutina", athletes.filter((a) => !Number(a.routineCount)).length],
  ];
  const changeFilter = (next) => {
    setFilter(next);
    setPage(1);
  };
  return (
    <main className={showReminder ? "coach-home has-pending-records" : "coach-home"}>
      {showReminder && (
        <PendingReminder
          label={attentionCount === 1 ? "1 alumno por revisar" : `${attentionCount} alumnos por revisar`}
          title="Alumnos por revisar"
          detail={pending.slice(0, 3).map(a => a.name).join(" · ")}
          images={pending.slice(0, 3).map(a => (
            <ProfileAvatar
              key={a.id || a._id}
              name={a.name}
              photoId={a.profile?.avatarPhotoId}
              avatarId={a.profile?.avatarId}
              gender={a.profile?.gender}
            />
          ))}
        >
          {(close) => (
            <div className="coach-home__rows">
              {pending.map(athlete => {
                const id = String(athlete.id || athlete._id);
                const alert = priorityByAthlete.get(id) || athlete.alerts?.[0];
                return (
                  <CoachAthleteRow
                    key={id}
                    athlete={athlete}
                    detail={alert?.title || describeAthlete(athlete)}
                    onClick={() => {
                      close();
                      onOpenAthlete(id, alert);
                    }}
                  />
                );
              })}
            </div>
          )}
        </PendingReminder>
      )}
      <header className="coach-home__header app-page-header">
        <div>
          <h1 className="app-page-title">Mi equipo</h1>
        </div>
        <div className="coach-home__header-actions">
          <button
            type="button"
            onClick={onReload}
            disabled={loading}
            aria-label="Actualizar panel"
            title="Actualizar panel"
            className="coach-home__icon-button"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
          <CoachNotifications
            athletes={athletes}
            onOpenAthlete={onOpenAthlete}
          />
          <button
            type="button"
            onClick={() => onNavigate("perfil")}
            aria-label="Abrir perfil"
          >
            <ProfileAvatar
              photoId={profile?.avatarPhotoId || user?.profile?.avatarPhotoId}
              avatarId={profile?.avatarId || user?.profile?.avatarId}
              gender={profile?.gender || user?.profile?.gender}
              name={user?.name}
              className="coach-home__profile"
            />
          </button>
        </div>
      </header>
      {errorContent}
      <section className="coach-home__hero" aria-label="Tu equipo">
        <img
          src="/images/coach-dashboard.webp"
          alt=""
          width={1200}
          height={800}
          fetchPriority="high"
        />
        <div className="coach-home__hero-content">
          <h2>{summary && athletes.length ? "Esta semana" : "Invita a tu equipo"}</h2>
          {summary && athletes.length > 0 && (
            <p>
              {summary.sessionsThisWeek ?? "—"} {summary.sessionsThisWeek === 1 ? "sesión" : "sesiones"}
              {summary.adherence != null && ` · ${summary.adherence}% de adherencia`}
            </p>
          )}
          <div>
            <button type="button" onClick={onInvite}>
              <UserPlus size={16} /> Invitar alumno
            </button>
          </div>
        </div>
      </section>
      {invitationPanel}
      <div className="coach-home__workspace">
        <section
          className="coach-home__panel coach-home__roster"
          aria-label="Alumnos del coach"
        >
          <header>
            <h2>Alumnos</h2>
            <button type="button" onClick={() => onNavigate("coach_athletes")}>
              Ver todos <ChevronRight size={15} />
            </button>
          </header>
          <label className="coach-home__search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Buscar alumno"
              placeholder="Buscar alumno"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <div
            className="coach-home__filters"
            role="group"
            aria-label="Filtrar equipo"
          >
            {filters.map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                aria-pressed={filter === value}
                onClick={() => changeFilter(value)}
              >
                <strong>{loading ? "—" : count}</strong>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="coach-home__rows">
            {loading ? (
              <p role="status">Cargando alumnos...</p>
            ) : visible.length ? (
              visible.map((athlete) => (
                <CoachAthleteRow
                  key={athlete.id || athlete._id}
                  athlete={athlete}
                  detail={priorityByAthlete.get(String(athlete.id || athlete._id))?.title || describeAthlete(athlete)}
                  onClick={() =>
                    onOpenAthlete(String(athlete.id || athlete._id), filter === "attention" ? priorityByAthlete.get(String(athlete.id || athlete._id)) : undefined)
                  }
                />
              ))
            ) : (
              <p>
                {athletes.length
                  ? "Sin coincidencias. Prueba otro nombre o filtro."
                  : "Invita a tu primer alumno para comenzar."}
              </p>
            )}
          </div>
          <CoachPagination
            count={filtered.length}
            page={currentPage}
            pageSize={PAGE_SIZE}
            onChange={setPage}
          />
        </section>
        <div className="coach-home__side">
          <section
            className="coach-home__shortcuts"
            aria-label="Herramientas del coach"
          >
            {[
              {
                name: "Planificaciones",
                page: "coach_plans",
                image: "/images/daily-planning-card.webp",
                detail: "Organiza sus sesiones",
              },
              {
                name: "Alimentación",
                page: "nutricion",
                image: "/images/nutrition/lunch.webp",
                detail: "Acompaña sus comidas",
              },
            ].map((item) => (
              <button
                className="coach-home__shortcut"
                type="button"
                key={item.page}
                onClick={() => onNavigate(item.page)}
              >
                <img
                  src={item.image}
                  alt=""
                  width={512}
                  height={512}
                  loading="lazy"
                />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.detail}</small>
                </span>
                <ChevronRight size={18} />
              </button>
            ))}
          </section>
          {recent.length > 0 && <details className="coach-home__panel coach-home__activity">
            <summary>
              <h2>Últimos entrenamientos</h2>
              <ChevronRight size={17} />
            </summary>
            <div className="coach-home__rows">
              {recent.map((athlete) => (
                  <CoachAthleteRow
                    key={athlete.id || athlete._id}
                    athlete={athlete}
                    detail={`Completó ${athlete.lastTraining.routineName || "su entrenamiento"}`}
                    onClick={() =>
                      onOpenAthlete(String(athlete.id || athlete._id))
                    }
                  />
                ))}
            </div>
            <button
              className="coach-home__all-activity"
              type="button"
              onClick={() => onNavigate("admin_sesiones")}
            >
              Ver todas las sesiones <ChevronRight size={15} />
            </button>
          </details>}
        </div>
      </div>
    </main>
  );
}
