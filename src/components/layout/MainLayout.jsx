import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import { ShieldCheck } from "lucide-react";
import Sidebar from "./Sidebar";
import MobileNav from "./MobileNav";
import MobileMenuButton from "./MobileMenuButton";
import ActiveTrainingTopbar from "./ActiveTrainingTopbar";
import ThemeToggle from "../ThemeToggle";
import ModalSurface from "../shared/ModalSurface";
import { useAuth } from "../../context/AuthContext";
import { useMessageNotifications } from "../../hooks/useMessageNotifications";
import {
  canAccessActiveTraining,
  readActiveTrainingSnapshot,
} from "../../utils/activeTraining";

function MainLayout({
  children,
  activePage,
  onNavigate,
  coachAthlete = null,
  onCoachContextExit,
  hideMobileNavigation = false,
  hasNutritionPlan = false,
}) {
  const [activeTraining, setActiveTraining] = useState(null);
  const pollRef = useRef(null);
  const shellRef = useRef(null);
  const drawerTrigger = useRef(null);
  const pageStage = useRef(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const { user } = useAuth();
  const messageUnread = useMessageNotifications(activePage, onNavigate);
  const useDashboardChrome = activePage === "dashboard";
  const useDailyCheckInChrome = activePage === "check_in";
  const useHydrationChrome = activePage === "hidratacion";
  const useBodyTrackingChrome = ["medidas", "pesajes"].includes(activePage);
  const useNutritionChrome = activePage === "nutricion";
  const useCoachChrome =
    activePage === "trainer" ||
    activePage === "coach_athletes" ||
    activePage === "coach_messages";
  const useDashboardBackground =
    useDashboardChrome ||
    useDailyCheckInChrome ||
    useHydrationChrome ||
    useNutritionChrome ||
    activePage === "registrar" ||
    activePage === "rutinas" ||
    activePage === "library" ||
    activePage === "trainer" ||
    activePage === "coach_athletes" ||
    activePage === "coach_messages" ||
    activePage === "perfil" ||
    activePage === "fotos" ||
    activePage === "admin_sesiones" ||
    activePage === "ejercicio_analitica" ||
    activePage === "progreso" ||
    activePage === "plan_progreso" ||
    activePage === "resumen_sesion" ||
    activePage === "data_intelligence" ||
    activePage === "pesajes" ||
    activePage === "imagenes_ejercicios";
  const useImageStudioChrome = activePage === "imagenes_ejercicios";
  const useTrainingChrome = activePage === "registrar";
  const useOnboardingChrome = activePage === "onboarding";
  const useProfileChrome =
    activePage === "perfil" || activePage === "coach_workflow";
  const useSessionSummaryChrome = activePage === "resumen_sesion";
  const useLibraryChrome = activePage === "library";
  const useRoutinesChrome = activePage === "rutinas";
  const usePhotosChrome = activePage === "fotos";
  const useAnalyticsChrome =
    activePage === "progreso" ||
    activePage === "plan_progreso" ||
    activePage === "ejercicio_analitica" ||
    activePage === "data_intelligence";

  useLayoutEffect(() => {
    const syncPageSystemChrome = () => {
      const shell = shellRef.current;
      if (!shell) return;

      const shellStyles = window.getComputedStyle(shell);
      const pageBackground =
        shellStyles.getPropertyValue("--bg").trim() ||
        shellStyles.backgroundColor;
      if (!pageBackground) return;

      shell.style.setProperty("--system-chrome-bg", pageBackground);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", pageBackground);
      document.documentElement.style.backgroundColor = pageBackground;
      document.body.style.backgroundColor = pageBackground;
    };

    syncPageSystemChrome();
    window.addEventListener("gym-theme-change", syncPageSystemChrome);
    return () => {
      window.removeEventListener("gym-theme-change", syncPageSystemChrome);
    };
  }, [activePage]);

  useLayoutEffect(() => {
    let secondFrame = 0;
    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    resetScroll();
    const firstFrame = window.requestAnimationFrame(() => {
      resetScroll();
      secondFrame = window.requestAnimationFrame(resetScroll);
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [activePage]);

  const readSnapshot = useCallback(() => {
    const snap = readActiveTrainingSnapshot();
    if (!canAccessActiveTraining(snap, user, coachAthlete)) return null;
    try {
      let elapsed = Number(snap?.elapsed ?? snap?.durationSeconds ?? 0);
      if (snap?.isRunning && snap?.lastUpdate) {
        elapsed += Math.max(0, (Date.now() - snap.lastUpdate) / 1000);
      }
      const total = Math.max(0, Math.floor(elapsed));
      return { ...snap, elapsed: total };
    } catch {
      return null;
    }
  }, [coachAthlete, user]);

  useEffect(() => {
    const loadSnapshot = () => setActiveTraining(readSnapshot());
    loadSnapshot();
    window.addEventListener("storage", loadSnapshot);
    window.addEventListener("active-training-updated", loadSnapshot);
    pollRef.current = setInterval(loadSnapshot, 1500);
    return () => {
      window.removeEventListener("storage", loadSnapshot);
      window.removeEventListener("active-training-updated", loadSnapshot);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [readSnapshot]);

  const openDrawer = useCallback((trigger) => {
    drawerTrigger.current = trigger;
    setShowDrawer(true);
  }, []);

  useEffect(() => {
    const openMainMenu = (event) => openDrawer(event.detail);
    window.addEventListener("open-main-menu", openMainMenu);
    return () => window.removeEventListener("open-main-menu", openMainMenu);
  }, [openDrawer]);

  useEffect(() => {
    if (!showDrawer) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setShowDrawer(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [showDrawer]);

  const handleReturnTraining = () => {
    if (typeof onNavigate === "function") onNavigate("registrar");
  };

  const handleNavigate = (page) => {
    if (activePage === "registrar" && page !== "registrar") {
      window.dispatchEvent(new Event("persist-active-training"));
    }
    onNavigate?.(page, { source: "navigation" });
  };

  const showReturnTraining = activePage !== "registrar" && activeTraining;
  const hideMobileNavDuringTraining = Boolean(
    useTrainingChrome && activeTraining,
  );
  const hideMobileNav =
    hideMobileNavigation ||
    hideMobileNavDuringTraining ||
    useHydrationChrome ||
    useProfileChrome ||
    useBodyTrackingChrome ||
    useSessionSummaryChrome;
  const mobileContentSpacing = hideMobileNav
    ? "max-lg:pb-4 max-lg:pt-0"
    : useDashboardChrome ||
        useDailyCheckInChrome ||
        activePage === "plan_progreso" ||
        useLibraryChrome ||
        useRoutinesChrome ||
        usePhotosChrome ||
        useNutritionChrome ||
        useCoachChrome
      ? "max-lg:pb-28 max-lg:pt-0"
      : useProfileChrome || useSessionSummaryChrome
        ? "max-lg:pb-4 max-lg:pt-0"
        : useTrainingChrome
          ? hideMobileNavDuringTraining
            ? "max-lg:pb-4 max-lg:pt-0"
            : "max-lg:pb-28 max-lg:pt-0"
          : "max-lg:pb-28";

  return (
    <div
      ref={shellRef}
      data-active-page={activePage}
      className={`app-shell flex min-h-dvh flex-col bg-[color:var(--bg)] text-[color:var(--text)] transition-colors ${
        useDashboardBackground ? "dashboard-app-shell" : ""
      }`}
    >
      {user?.isDemo ? (
        <div
          data-demo-banner
          className="flex min-h-9 w-full items-center justify-center gap-2 border-b border-[color:var(--accent)] bg-[color:var(--accent)] px-3 py-2 text-center font-sans text-[11px] font-bold uppercase text-[color:var(--accent-contrast)]"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>
            Demo{" "}
            {user.role === "Entrenador"
              ? "coach"
              : user.role === "Cliente"
                ? "atleta"
                : "admin"}
            <span className="mx-2 text-current/40">|</span>
            Datos temporales, cuentas e imagenes protegidas
          </span>
        </div>
      ) : null}
      {showReturnTraining ? (
        <ActiveTrainingTopbar
          training={activeTraining}
          onReturn={handleReturnTraining}
        />
      ) : null}
      <div
        className={
          useOnboardingChrome || useBodyTrackingChrome
            ? "flex flex-1"
            : "desktop-app-grid grid flex-1 grid-cols-[272px_minmax(0,1fr)] max-lg:grid-cols-1"
        }
      >
        {!useOnboardingChrome && !useBodyTrackingChrome ? (
          <div className="desktop-sidebar-slot hidden min-w-0 lg:block">
            <Sidebar
              hasNutritionPlan={hasNutritionPlan}
              activePage={activePage}
              onNavigate={handleNavigate}
              messageUnread={messageUnread}
            />
          </div>
        ) : null}
        <div
          className={`mobile-app-content desktop-page-content min-w-0 w-full px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-4 lg:px-8 lg:py-8 ${mobileContentSpacing}`}
        >
          <div
            className={`items-center justify-between mb-4 gap-3 ${
              useDashboardChrome ||
              useDailyCheckInChrome ||
              useHydrationChrome ||
              useBodyTrackingChrome ||
              useNutritionChrome ||
              useOnboardingChrome ||
              useProfileChrome ||
              useSessionSummaryChrome ||
              useLibraryChrome ||
              useRoutinesChrome ||
              usePhotosChrome ||
              useImageStudioChrome ||
              useAnalyticsChrome ||
              useCoachChrome
                ? "hidden"
                : useTrainingChrome
                  ? "hidden"
                  : "flex lg:hidden"
            }`}
          >
            <MobileMenuButton onClick={openDrawer} />

            <div className="flex-1" />
            <ThemeToggle />
          </div>
          {coachAthlete ? (
            <div
              className={`mb-5 flex min-h-14 items-center justify-between gap-3 rounded-card border border-[color:var(--accent)] bg-[color:var(--accent)] px-3 py-2 text-[color:var(--accent-contrast)] ${
                useTrainingChrome ? "max-lg:mt-12" : ""
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-current">
                  Sesión supervisada
                </p>
                <p className="truncate text-sm font-black text-current">
                  Entrenando a {coachAthlete.name}
                </p>
              </div>
              <button
                type="button"
                onClick={onCoachContextExit}
                aria-label={
                  activeTraining
                    ? "Volver a Mis atletas sin cerrar la sesión"
                    : "Salir de la sesión supervisada"
                }
                className="h-10 shrink-0 rounded-control border border-current px-3 font-sans text-xs font-bold text-current transition-colors hover:bg-black/10 dark:hover:bg-white/10"
              >
                {activeTraining ? "Mis atletas" : "Salir"}
              </button>
            </div>
          ) : null}
          <main
            ref={pageStage}
            tabIndex={-1}
            className="desktop-page-stage mx-auto flex w-full max-w-[1440px] flex-col gap-6"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Mobile navigation sheet */}
      {showDrawer && (
        <ModalSurface
          title="Menu principal"
          onClose={() => setShowDrawer(false)}
          returnFocus={() =>
            drawerTrigger.current?.getClientRects().length
              ? drawerTrigger.current
              : pageStage.current
          }
          dismissOnOutside
          overlayClassName="mobile-drawer-overlay fixed inset-0 z-50 bg-[color:var(--overlay)] backdrop-blur-[3px] lg:hidden"
        >
          <div className="premium-drawer mobile-drawer-panel absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(88dvh,46rem)] w-full max-w-xl overflow-hidden rounded-t-[1.75rem] border border-b-0 border-[color:var(--drawer-border)] shadow-drawer">
            <Sidebar
              forceVisible
              hasNutritionPlan={hasNutritionPlan}
              messageUnread={messageUnread}
              onClose={() => setShowDrawer(false)}
              activePage={activePage}
              onNavigate={(id) => {
                drawerTrigger.current = pageStage.current;
                setShowDrawer(false);
                handleNavigate(id);
              }}
            />
          </div>
        </ModalSurface>
      )}

      {!useOnboardingChrome && !hideMobileNav ? (
        <div className="mobile-nav-slot fixed inset-x-0 bottom-0 z-40 lg:hidden">
          <MobileNav
            activePage={activePage}
            messageUnread={messageUnread}
            onNavigate={handleNavigate}
            onOpenMenu={openDrawer}
            menuOpen={showDrawer}
          />
        </div>
      ) : null}
    </div>
  );
}

export default MainLayout;
