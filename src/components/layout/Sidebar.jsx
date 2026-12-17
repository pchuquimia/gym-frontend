import { RirfitLogo } from "../brand/BrandIdentity";
import {
  ChartColumn,
  Check,
  ChevronRight,
  History,
  LogOut,
  NotebookText,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useUserProfile } from "../../context/UserContext";
import Button from "../ui/button";
import ThemeToggle from "../ThemeToggle";
import ProfileAvatar from "../profile/ProfileAvatar";
import {
  mobilePrimaryIds,
  canSeeNavItem,
  coachSections,
  managedClientSections,
  sections,
} from "./navConfig";

const mobileLabels = {
  nutricion: "Alimentación",
  progreso: "Progreso",
  trainer: "Inicio coach",
  coach_athletes: "Alumnos",
  coach_messages: "Mensajes",
  coach_admin: "Coaches",
  dashboard: "Inicio",
  registrar: "Entrenar",
  rutinas: "Rutinas",
  library: "Ejercicios",
  ejercicio_analitica: "Analítica",
  resumen_sesion: "Resumen",
  data_intelligence: "Datos",
  pesajes: "Pesajes",
  medidas: "Medidas",
  check_in: "Check-in",
  admin_sesiones: "Historial",
  fotos: "Fotos",
  perfil: "Perfil",
  editor_historial: "Editor",
  imagenes_ejercicios: "Imágenes",
};

const mobileIcons = {
  admin_sesiones: History,
  ejercicio_analitica: ChartColumn,
  resumen_sesion: NotebookText,
};

const mobileGroups = [
  ["Seguimiento", ["pesajes", "medidas", "fotos", "check_in"]],
  [
    "Rendimiento",
    ["progreso", "ejercicio_analitica", "resumen_sesion", "data_intelligence"],
  ],
  ["Entrenamiento", ["dashboard", "registrar", "rutinas", "library"]],
  ["Coach", ["trainer", "coach_athletes", "coach_plans", "coach_messages", "admin_sesiones"]],
  [
    "Administraci\u00f3n",
    ["coach_admin", "editor_historial", "imagenes_ejercicios"],
  ],
];

function Sidebar({
  activePage,
  onNavigate,
  forceVisible = false,
  showShortcuts = true,
  onHandlePress,
  onClose = null,
  messageUnread = 0,
  hasNutritionPlan = false,
}) {
  const { user, logout } = useAuth();
  const { profile } = useUserProfile();
  const avatarPhotoId = profile
    ? profile.avatarPhotoId
    : user?.profile?.avatarPhotoId;
  const isCoach = user?.role === "Entrenador";
  const isManagedClient =
    user?.role === "Cliente" && user?.trainingMode === "coach_managed";
  const mobileRoleLabel = isCoach
    ? "Coach"
    : user?.role === "Admin"
      ? "Admin"
      : isManagedClient
        ? "Alumno"
        : "Atleta";
  const visibleSections = isCoach
    ? coachSections
    : isManagedClient
      ? managedClientSections
      : sections;
  const visibleItems = visibleSections.flatMap((section) => section.items);
  const canSeeItem = (item) =>
    canSeeNavItem(item, user) &&
    (item.id !== "nutricion" || user?.role !== "Cliente" || hasNutritionPlan);
  const handleLogout = async () => {
    const didLogout = await logout();
    if (didLogout) onNavigate?.("login");
  };
  const messageBadge =
    messageUnread > 0 ? (
      <span
        aria-label={`${messageUnread} mensajes sin leer`}
        className="shrink-0 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white"
      >
        {messageUnread > 99 ? "99+" : messageUnread}
      </span>
    ) : null;

  if (forceVisible) {
    const shortcuts = showShortcuts
      ? []
      : mobilePrimaryIds(user, activePage).filter(
          (id) => id !== "coach_messages",
        );
    const available = new Map(
      visibleItems
        .filter((item) => canSeeItem(item) && !shortcuts.includes(item.id))
        .map((item) => [item.id, item]),
    );
    const groups = mobileGroups
      .map(([title, ids]) => ({
        title,
        items: (title === (user?.role === "Admin" ? "Administración" : "Seguimiento")
          ? [...ids, "nutricion"]
          : ids).map((id) => available.get(id)).filter(Boolean),
      }))
      .filter((group) => group.items.length);

    return (
      <aside className="flex min-h-0 w-full flex-col overflow-hidden bg-transparent text-[color:var(--drawer-text)]">
        <header className="more-header">
          <div className="more-handle" onPointerDown={onHandlePress}>
            <RirfitLogo />
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={onClose}
            data-dialog-autofocus
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[color:var(--drawer-surface)] text-[color:var(--drawer-muted)] transition-[transform,border-color,color,background-color] hover:bg-[color:var(--drawer-surface-hover)] hover:text-[color:var(--drawer-text)] active:scale-95"
            aria-label="Cerrar menu principal"
            title="Cerrar menu principal"
          >
            <X className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
        </header>
        <div className="more-profile">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[0.7rem] p-1 text-left transition-colors hover:bg-[color:var(--drawer-surface)]"
            onClick={() => onNavigate?.("perfil")}
            aria-current={activePage === "perfil" ? "page" : undefined}
          >
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[color:var(--drawer-border)] bg-[color:var(--drawer-surface-hover)]">
              <ProfileAvatar
                photoId={avatarPhotoId}
                avatarId={profile?.avatarId || user?.profile?.avatarId}
                gender={profile?.gender || user?.profile?.gender}
                name={user?.name}
                className="h-full w-full"
                fallbackClassName="bg-[color:var(--drawer-surface-hover)] text-xs font-bold text-[color:var(--drawer-text)]"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate font-sans text-base font-semibold leading-tight text-[color:var(--drawer-text)]">
                {user?.name || "Usuario"}
              </p>
              <p className="mt-1 truncate font-sans text-xs font-medium text-[color:var(--drawer-subtle)]">
                Ver perfil · {mobileRoleLabel}
              </p>
            </div>
            <ChevronRight
              size={16}
              className="shrink-0 text-[color:var(--drawer-subtle)]"
            />
          </button>
        </div>
        <nav
          aria-label="Destinos del menú"
          className="premium-drawer-nav more-nav"
        >
          {groups.map(({ title, items }) => (
            <section key={title}>
              <h2>
                {title === "Coach" && isManagedClient ? "Mi coach" : title}
              </h2>
              <div className="more-grid">
                {items.map((item) => {
                  const Icon = mobileIcons[item.id] || item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate?.(item.id)}
                      aria-current={activePage === item.id ? "page" : undefined}
                    >
                      <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
                      <span>{mobileLabels[item.id] || item.label}</span>
                      {item.id === "coach_messages" && messageBadge}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <button type="button" className="more-logout" onClick={handleLogout}>
            <LogOut size={16} />
            Cerrar sesión
          </button>
        </nav>
      </aside>
    );
  }

  const desktopHome = isCoach ? "trainer" : "dashboard";

  return (
    <aside className="desktop-sidebar hidden h-dvh w-[272px] flex-col lg:flex">
      <button
        type="button"
        className="desktop-sidebar__brand"
        onClick={() => onNavigate?.(desktopHome)}
        aria-label="Ir al inicio"
      >
        <span className="desktop-sidebar__mark" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="min-w-0 text-left">
          <strong>RIRFIT</strong>
          <small>Training workspace</small>
        </span>
      </button>

      <nav className="desktop-sidebar__nav premium-drawer-nav">
        {visibleSections.map((section) => {
          const items = section.items.filter(canSeeItem);
          if (!items.length) return null;
          return (
            <section key={section.heading} className="desktop-sidebar__section">
              <p className="desktop-sidebar__section-title">
                {section.heading}
              </p>
              <div className="desktop-sidebar__items">
                {items.map((item) => {
                  const isActive = activePage === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate?.(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      data-active={isActive ? "true" : undefined}
                      className="desktop-sidebar__item"
                    >
                      <span className="desktop-sidebar__item-icon">
                        <Icon
                          className="h-[18px] w-[18px]"
                          strokeWidth={isActive ? 2.1 : 1.8}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      {item.id === "coach_messages" ? messageBadge : null}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>

      <div className="desktop-sidebar__footer">
        <button
          type="button"
          className="desktop-sidebar__profile"
          onClick={() => onNavigate?.("perfil")}
        >
          <ProfileAvatar
            photoId={avatarPhotoId}
            avatarId={profile?.avatarId || user?.profile?.avatarId}
            gender={profile?.gender || user?.profile?.gender}
            name={user?.name}
            className="h-10 w-10 shrink-0 rounded-full"
            fallbackClassName="bg-[color:var(--accent)] font-bold text-[color:var(--accent-contrast)]"
          />
          <span className="min-w-0 flex-1 text-left">
            <strong className="block truncate">
              {user?.name || "Usuario"}
            </strong>
            <small className="block truncate">{mobileRoleLabel}</small>
          </span>
        </button>
        <div className="desktop-sidebar__actions">
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="desktop-sidebar__logout"
            onClick={handleLogout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </Button>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
