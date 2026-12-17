import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { nutritionDayQuery } from "./components/nutrition/nutritionDayQuery";
import {
  nutritionDate,
  nutritionTimezone,
} from "./components/nutrition/nutritionUtils";
import "./App.css";
import MainLayout from "./components/layout/MainLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import LegalPage from "./pages/LegalPage";
import RoleBasedRoute from "./components/auth/RoleBasedRoute";
import PageErrorBoundary from "./components/system/PageErrorBoundary";
import OperationLoader from "./components/system/OperationLoader";
import { toast } from "./utils/toast";
import { useAuth } from "./context/AuthContext";
import { api } from "./services/api";
import { TrainingProvider } from "./context/TrainingContext";
import { RoutineProvider } from "./context/RoutineContext";
import { UserProvider } from "./context/UserContext";
import { DashboardBootstrapProvider } from "./context/DashboardBootstrapContext";
import {
  canAccessActiveTraining,
  clearActiveTrainingSnapshot,
  clearCompletedLocalDraft,
  isActiveTrainingSnapshot,
  readActiveTrainingSnapshot,
} from "./utils/activeTraining";
import {
  canUseCoachMessages,
  getUserHome,
  isCoachManagedClient,
  needsCoachIntake,
  needsOnboarding,
} from "./utils/userFlow";
import {
  clearCoachInvitation,
  invitationTokenFromPath,
  readCoachInvitation,
  storeCoachInvitation,
} from "./utils/coachInvitation";
import {
  canReturnWithinApp,
  createAppHistoryState,
  getAppHistoryIndex,
  getAppHistoryPage,
  getAppHistoryScroll,
  isAppHistoryState,
} from "./utils/appNavigation";

const ExerciseLibrary = lazy(() => import("./pages/ExerciseLibrary"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const ProgressDashboard = lazy(() => import("./pages/ProgressDashboard"));
const PlanProgressPage = lazy(() => import("./pages/PlanProgressPage"));
const ProfileSettings = lazy(() => import("./pages/ProfileSettings"));
const RegisterTraining = lazy(() => import("./pages/RegisterTraining"));
const ExerciseAnalyticsPage = lazy(
  () => import("./pages/ExerciseAnalyticsPage"),
);
const ExerciseHistoryEditor = lazy(
  () => import("./pages/ExerciseHistoryEditor"),
);
const ExerciseImageStudio = lazy(() => import("./pages/ExerciseImageStudio"));
const SessionSummaryPage = lazy(() => import("./pages/SessionSummaryPage"));
const DataIntelligencePage = lazy(() => import("./pages/DataIntelligencePage"));
const CoachWorkflowSettings = lazy(
  () => import("./pages/CoachWorkflowSettings"),
);
const AthleteMeasurements = lazy(() => import("./pages/AthleteMeasurements"));
const FinalAssessment = lazy(() => import("./pages/FinalAssessment"));
const Routines = lazy(() => import("./pages/Routines"));
const PhotosLibrary = lazy(() => import("./pages/PhotosLibrary"));
const TrainingAdmin = lazy(() => import("./pages/TrainingAdmin"));
const CoachDashboard = lazy(() => import("./pages/CoachDashboard"));
const Nutrition = lazy(() => import("./pages/Nutrition"));
const CoachMessages = lazy(() => import("./pages/CoachMessages"));
const CoachManagement = lazy(() => import("./pages/CoachManagement"));
const WeightTracking = lazy(() => import("./pages/WeightTracking"));
const DailyCheckIn = lazy(() => import("./pages/DailyCheckIn"));
const HydrationTracker = lazy(() => import("./pages/HydrationTracker"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const CoachInvitation = lazy(() => import("./pages/CoachInvitation"));

const PAGES = {
  dashboard: { label: "Dashboard", component: Dashboard },
  progreso: { label: "Progreso", component: ProgressDashboard },
  plan_progreso: { label: "Progreso del plan", component: PlanProgressPage },
  library: { label: "Biblioteca de Ejercicios", component: ExerciseLibrary },
  registrar: { label: "Registrar Entrenamiento", component: RegisterTraining },
  ejercicio_analitica: {
    label: "Analitica por ejercicio",
    component: ExerciseAnalyticsPage,
  },
  editor_historial: {
    label: "Editor de ejercicios",
    component: ExerciseHistoryEditor,
  },
  imagenes_ejercicios: {
    label: "Imágenes de ejercicios",
    component: ExerciseImageStudio,
  },
  resumen_sesion: { label: "Resumen diario", component: SessionSummaryPage },
  data_intelligence: {
    label: "Inteligencia de datos",
    component: DataIntelligencePage,
  },
  rutinas: { label: "Rutinas y Planificacion", component: Routines },
  trainer: { label: "Inicio coach", component: CoachDashboard },
  coach_plans: { label: "Planes del equipo", component: Routines },
  coach_athletes: { label: "Alumnos", component: CoachDashboard },
  nutricion: { label: "Alimentación", component: Nutrition },
  coach_messages: { label: "Mensajes", component: CoachMessages },
  coach_workflow: {
    label: "Evaluaciones y seguimiento",
    component: CoachWorkflowSettings,
  },
  medidas: { label: "Medidas corporales", component: AthleteMeasurements },
  evaluacion_final: { label: "Evaluación final", component: FinalAssessment },
  coach_admin: { label: "Coaches y atletas", component: CoachManagement },
  admin_sesiones: { label: "Historial de sesiones", component: TrainingAdmin },
  perfil: { label: "Perfil y Ajustes", component: ProfileSettings },
  fotos: { label: "Biblioteca de Fotos", component: PhotosLibrary },
  pesajes: { label: "Seguimiento de peso", component: WeightTracking },
  check_in: { label: "Estado diario", component: DailyCheckIn },
  hidratacion: { label: "Reto de hidratación", component: HydrationTracker },
  onboarding: { label: "Configuracion inicial", component: Onboarding },
};

const PAGE_ROLES = {
  editor_historial: ["Admin"],
  imagenes_ejercicios: ["Admin"],
  admin_sesiones: ["Admin", "Entrenador", "Cliente"],
  trainer: ["Admin", "Entrenador"],
  coach_plans: ["Admin", "Entrenador"],
  coach_athletes: ["Admin", "Entrenador"],
  coach_messages: ["Admin", "Entrenador", "Cliente"],
  coach_workflow: ["Admin", "Entrenador"],
  coach_admin: ["Admin"],
  onboarding: ["Cliente", "Entrenador"],
};

const SNAPSHOT_KEY = "active_training_snapshot";
const LEGACY_TRAINING_KEY = "active_training";
const COACH_ATHLETE_KEY = "coach_athlete_context";
const COACH_ROUTINE_OWNER_KEY = "rirfit_coach_routine_owner";
const COACH_ROUTINE_OWNER_NAME_KEY = "rirfit_coach_routine_owner_name";
const COACH_ALLOWED_PAGES = new Set([
  "coach_plans",
  "progreso",
  "plan_progreso",
  "trainer",
  "coach_athletes",
  "coach_messages",
  "nutricion",
  "coach_workflow",
  "rutinas",
  "library",
  "ejercicio_analitica",
  "editor_historial",
  "resumen_sesion",
  "data_intelligence",
  "admin_sesiones",
  "pesajes",
  "check_in",
  "hidratacion",
  "medidas",
  "evaluacion_final",
  "perfil",
  "onboarding",
]);
const COACH_ATHLETE_CONTEXT_PAGES = new Set([
  "progreso",
  "plan_progreso",
  "ejercicio_analitica",
  "editor_historial",
  "resumen_sesion",
  "data_intelligence",
]);
const MANAGED_CLIENT_ALLOWED_PAGES = new Set([
  "progreso",
  "data_intelligence",
  "plan_progreso",
  "dashboard",
  "coach_messages",
  "nutricion",
  "onboarding",
  "registrar",
  "ejercicio_analitica",
  "resumen_sesion",
  "rutinas",
  "pesajes",
  "check_in",
  "hidratacion",
  "medidas",
  "evaluacion_final",
  "admin_sesiones",
  "fotos",
  "perfil",
]);
const EXERCISE_CONTEXT_PAGES = new Set([
  "coach_plans",
  "registrar",
  "ejercicio_analitica",
  "editor_historial",
  "resumen_sesion",
  "data_intelligence",
  "rutinas",
  "admin_sesiones",
]);
const SESSION_CONTEXT_PAGES = new Set(["ejercicio_analitica"]);
const PHOTO_CONTEXT_PAGES = new Set(["perfil"]);
const AUTH_ONLY_PAGES = new Set([
  "login",
  "register",
  "recover",
  "reset",
  "verify",
]);

const readCoachAthlete = () => {
  if (typeof localStorage === "undefined") return null;
  try {
    const value = JSON.parse(localStorage.getItem(COACH_ATHLETE_KEY));
    return value?.id && value?.name ? value : null;
  } catch {
    return null;
  }
};

const AUTH_PATHS = {
  login: "/",
  register: "/registro",
  recover: "/recuperar-contrasena",
  reset: "/restablecer-contrasena",
  verify: "/verificar-correo",
};

const PUBLIC_PATHS = {
  privacidad: "/privacidad",
  terminos: "/terminos",
  eliminar_cuenta: "/eliminar-cuenta",
};
const PUBLIC_PAGES = new Set(Object.keys(PUBLIC_PATHS));
const ROUTE_PATHS = { ...AUTH_PATHS, ...PUBLIC_PATHS, pesajes: "/pesajes" };
const ROUTED_PAGES = new Set([...Object.keys(ROUTE_PATHS), "invitation"]);

const pageFromPath = () => {
  if (typeof window === "undefined") return null;
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  if (invitationTokenFromPath(path)) return "invitation";
  return (
    Object.entries(ROUTE_PATHS).find(([, value]) => value === path)?.[0] || null
  );
};

const hasActiveTrainingSnapshot = () => {
  return isActiveTrainingSnapshot(readActiveTrainingSnapshot());
};

const hasAccessibleTrainingSnapshot = (user, coachAthlete) =>
  canAccessActiveTraining(readActiveTrainingSnapshot(), user, coachAthlete);

const getActiveTrainingOwnerId = () => {
  if (!hasActiveTrainingSnapshot() || typeof localStorage === "undefined") {
    return "";
  }
  try {
    const snapshot = JSON.parse(
      localStorage.getItem(SNAPSHOT_KEY) ||
        localStorage.getItem(LEGACY_TRAINING_KEY) ||
        "null",
    );
    return String(snapshot?.ownerId || "");
  } catch {
    return "";
  }
};

function App() {
  const { user, isAuthenticated, loading, refreshUser } = useAuth();
  const athleteNutritionEnabled =
    isAuthenticated && user?.role === "Cliente" && Boolean(user.assignedTrainerId);
  const athleteNutrition = useQuery({
    ...nutritionDayQuery(user, nutritionDate(), nutritionTimezone()),
    enabled: athleteNutritionEnabled,
    refetchOnWindowFocus: true,
  });
  const hasNutritionPlan =
    athleteNutritionEnabled &&
    Boolean(athleteNutrition.data?.plan || athleteNutrition.data?.nextPlanStartsOn);
  const [activePage, setActivePage] = useState(() => {
    if (typeof localStorage === "undefined") return "login";
    const routePage = pageFromPath();
    if (routePage && routePage !== "login") return routePage;
    if (hasActiveTrainingSnapshot()) return "registrar";
    const stored = localStorage.getItem("active_page");
    return (stored === "planes" ? "dashboard" : stored) || routePage || "login";
  });
  const [coachAthlete, setCoachAthlete] = useState(readCoachAthlete);
  const navigationIndexRef = useRef(
    typeof window !== "undefined"
      ? getAppHistoryIndex(window.history.state)
      : 0,
  );
  const [restoreScrollY, setRestoreScrollY] = useState(null);
  const [pageHidesMobileNavigation, setPageHidesMobileNavigation] =
    useState(false);
  const acceptingInvitationRef = useRef(false);
  const pendingAthleteInvitation =
    isAuthenticated && user?.role === "Cliente" && readCoachInvitation();
  const handleMobileNavVisibilityChange = useCallback((hidden) => {
    setPageHidesMobileNavigation(Boolean(hidden));
  }, []);

  useEffect(() => {
    setPageHidesMobileNavigation(false);
  }, [activePage]);

  useEffect(() => {
    if (activePage !== "rutinas" && typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(COACH_ROUTINE_OWNER_KEY);
      sessionStorage.removeItem(COACH_ROUTINE_OWNER_NAME_KEY);
    }
  }, [activePage]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const inviteToken = new URLSearchParams(window.location.search).get(
      "invite",
    );
    if (inviteToken) storeCoachInvitation(inviteToken);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentState = window.history.state;
    const navigationIndex = isAppHistoryState(currentState)
      ? getAppHistoryIndex(currentState)
      : 0;
    navigationIndexRef.current = navigationIndex;
    window.history.replaceState(
      createAppHistoryState({
        currentState,
        page: activePage,
        index: navigationIndex,
        scrollY: window.scrollY,
      }),
      "",
      `${window.location.pathname}${window.location.search}`,
    );
    // La entrada inicial se normaliza una sola vez; las siguientes pasan por
    // handleNavigate o popstate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (restoreScrollY === null || typeof window === "undefined") return;
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: restoreScrollY, left: 0, behavior: "auto" });
        setRestoreScrollY(null);
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [activePage, restoreScrollY]);

  const selectCoachAthlete = (athlete) => {
    const next = athlete?.id ? athlete : null;
    if (hasAccessibleTrainingSnapshot(user, coachAthlete)) {
      const activeOwnerId = getActiveTrainingOwnerId() || coachAthlete?.id;
      if (!next || String(next.id) !== String(activeOwnerId || "")) {
        return false;
      }
    }
    setCoachAthlete(next);
    if (typeof localStorage !== "undefined") {
      if (next) localStorage.setItem(COACH_ATHLETE_KEY, JSON.stringify(next));
      else localStorage.removeItem(COACH_ATHLETE_KEY);
    }
    return true;
  };

  const handleNavigate = (page, options = {}) => {
    if (page === "coach_messages" && !canUseCoachMessages(user)) {
      sessionStorage.removeItem("rirfit_message_peer");
      return;
    }
    const snapshot = page === "registrar" ? readActiveTrainingSnapshot() : null;
    const hasInaccessibleTraining = Boolean(
      isActiveTrainingSnapshot(snapshot) &&
      !canAccessActiveTraining(snapshot, user, coachAthlete),
    );
    if (hasInaccessibleTraining) {
      clearActiveTrainingSnapshot();
      window.dispatchEvent(new Event("active-training-updated"));
    }
    if (
      page === "registrar" &&
      !options.trainingView &&
      (!isActiveTrainingSnapshot(snapshot) || hasInaccessibleTraining)
    ) {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem("view_training_id");
        localStorage.removeItem("view_training_date");
        localStorage.removeItem("edit_training_id");
        localStorage.removeItem("edit_training_date");
      }
      window.dispatchEvent(new Event("open-default-training-page"));
    }
    if (
      page === "trainer" &&
      coachAthlete &&
      !hasAccessibleTrainingSnapshot(user, coachAthlete)
    ) {
      selectCoachAthlete(null);
    }

    if (typeof window !== "undefined") {
      const currentState = createAppHistoryState({
        currentState: window.history.state,
        page: activePage,
        index: navigationIndexRef.current,
        scrollY: window.scrollY,
      });
      window.history.replaceState(
        currentState,
        "",
        `${window.location.pathname}${window.location.search}`,
      );

      const samePage = page === activePage;
      const replace = options.replace === true || samePage;
      const nextIndex = replace
        ? navigationIndexRef.current
        : navigationIndexRef.current + 1;
      const target =
        page === "invitation"
          ? `/invitacion/${readCoachInvitation()}`
          : ROUTE_PATHS[page]
            ? `${ROUTE_PATHS[page]}${page === "reset" ? window.location.search : ""}`
            : "/";
      const nextState = createAppHistoryState({
        currentState: replace ? currentState : null,
        page,
        index: nextIndex,
        scrollY: 0,
      });
      if (page === "nutricion") {
        nextState.personalNutrition = activePage === "dashboard" && user?.role === "Admin";
      }
      if (page === "ejercicio_analitica") {
        nextState.analyticsExercise = options.analyticsExercise || null;
      }
      if (page === "onboarding" && options.resumeIntake) {
        nextState.resumeIntake = true;
      }
      if (page === "plan_progreso") {
        nextState.progressPlanId = String(options.progressPlanId || "");
      }
      window.history[replace ? "replaceState" : "pushState"](
        nextState,
        "",
        target,
      );
      navigationIndexRef.current = nextIndex;
    }

    setRestoreScrollY(null);
    setActivePage(page);
    if (typeof localStorage !== "undefined") {
      if (ROUTED_PAGES.has(page)) {
        localStorage.removeItem("active_page");
      } else {
        localStorage.setItem("active_page", page);
      }
    }
  };

  const handleBack = (fallbackPage = getUserHome(user)) => {
    if (
      typeof window !== "undefined" &&
      canReturnWithinApp(window.history.state)
    ) {
      window.history.back();
      return;
    }
    handleNavigate(fallbackPage, {
      replace: true,
      source: "fallback-return",
    });
  };

  useEffect(() => {
    if (!isAuthenticated || user?.isDemo || activePage === "registrar") return;
    let active = true;
    const verify = async () => {
      const local = readActiveTrainingSnapshot();
      if (!local?.trainingRequestId || !canAccessActiveTraining(local, user, coachAthlete)) return;
      const actor = String(user.id || user._id);
      try {
        const result = await api.getActiveTrainingDraft(local.ownerId || actor, local);
        if (active) clearCompletedLocalDraft(local, result, actor);
      } catch {
        // Offline sessions remain available until the server confirms completion.
      }
    };
    verify();
    window.addEventListener("focus", verify);
    window.addEventListener("online", verify);
    return () => {
      active = false;
      window.removeEventListener("focus", verify);
      window.removeEventListener("online", verify);
    };
  }, [activePage, isAuthenticated, user, coachAthlete]);

  useEffect(() => {
    if (!isAuthenticated || activePage !== "registrar") return;
    const snapshot = readActiveTrainingSnapshot();
    if (!isActiveTrainingSnapshot(snapshot)) return;
    if (canAccessActiveTraining(snapshot, user, coachAthlete)) return;
    clearActiveTrainingSnapshot();
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("view_training_id");
      localStorage.removeItem("view_training_date");
      localStorage.removeItem("edit_training_id");
      localStorage.removeItem("edit_training_date");
    }
    window.dispatchEvent(new Event("active-training-updated"));
    window.dispatchEvent(new Event("open-default-training-page"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage,
    coachAthlete?.id,
    isAuthenticated,
    user?.id,
    user?._id,
    user?.role,
  ]);

  useEffect(() => {
    const handlePopState = (event) => {
      const routePage = pageFromPath();
      const storedPage = localStorage.getItem("active_page");
      const historyPage = getAppHistoryPage(event.state);
      const requestedPage =
        isAuthenticated && routePage === "login"
          ? historyPage || storedPage || getUserHome(user)
          : historyPage || routePage || storedPage || "login";
      const nextPage = requestedPage === "planes" ? getUserHome(user) : requestedPage;
      const nextIndex = getAppHistoryIndex(event.state);
      navigationIndexRef.current = nextIndex;
      setRestoreScrollY(getAppHistoryScroll(event.state));
      setActivePage(nextPage);
      if (ROUTED_PAGES.has(nextPage)) localStorage.removeItem("active_page");
      else localStorage.setItem("active_page", nextPage);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isAuthenticated, user]);

  useEffect(() => {
    if (PUBLIC_PAGES.has(activePage) || activePage === "invitation") return;
    if (!isAuthenticated || user?.role !== "Entrenador") return;
    if (COACH_ATHLETE_CONTEXT_PAGES.has(activePage) && !coachAthlete?.id) {
      handleNavigate("trainer", { replace: true });
      return;
    }
    const isSupervisedTraining = activePage === "registrar" && coachAthlete;
    if (!COACH_ALLOWED_PAGES.has(activePage) && !isSupervisedTraining) {
      handleNavigate("trainer", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage, coachAthlete, isAuthenticated, user?.role]);

  const unavailableMessages =
    isAuthenticated &&
    activePage === "coach_messages" &&
    !canUseCoachMessages(user);
  const viewingAthleteNutrition =
    isAuthenticated && user?.role === "Cliente" && activePage === "nutricion";
  const checkingNutrition =
    viewingAthleteNutrition && athleteNutritionEnabled && athleteNutrition.isPending;
  const unavailableNutrition =
    viewingAthleteNutrition &&
    (!athleteNutritionEnabled || (athleteNutrition.isSuccess && !hasNutritionPlan));

  useEffect(() => {
    if (unavailableNutrition) handleNavigate(getUserHome(user), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailableNutrition]);

  useEffect(() => {
    if (unavailableMessages) {
      sessionStorage.removeItem("rirfit_message_peer");
      handleNavigate(getUserHome(user), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailableMessages]);

  useEffect(() => {
    if (PUBLIC_PAGES.has(activePage) || activePage === "invitation") return;
    const isManagedClient = isCoachManagedClient(user);
    const isManagedEvaluationPending =
      isManagedClient && needsCoachIntake(user);
    const pendingAllowedPages = new Set([
      "dashboard",
      "onboarding",
      "coach_messages",
      "nutricion",
    ]);
    if (
      isAuthenticated &&
      isManagedClient &&
      !(isManagedEvaluationPending
        ? pendingAllowedPages.has(activePage)
        : MANAGED_CLIENT_ALLOWED_PAGES.has(activePage))
    ) {
      handleNavigate("dashboard", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage,
    isAuthenticated,
    user?.assignedTrainerId,
    user?.coachIntake?.coachId,
    user?.coachIntake?.status,
    user?.role,
    user?.trainingMode,
  ]);

  useEffect(() => {
    if (PUBLIC_PAGES.has(activePage) || activePage === "invitation") return;
    if (!isAuthenticated) return;
    const managedEvaluationPending =
      isCoachManagedClient(user) && needsCoachIntake(user);
    if (
      needsOnboarding(user) &&
      !managedEvaluationPending &&
      !pendingAthleteInvitation &&
      activePage !== "onboarding"
    ) {
      handleNavigate("onboarding", { replace: true });
      return;
    }
    if (
      !needsOnboarding(user) &&
      !managedEvaluationPending &&
      activePage === "onboarding"
    ) {
      handleNavigate(getUserHome(user), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activePage,
    isAuthenticated,
    pendingAthleteInvitation,
    user?.assignedTrainerId,
    user?.coachIntake?.coachId,
    user?.coachIntake?.status,
    user?.onboarding?.status,
    user?.role,
    user?.trainingMode,
  ]);

  useEffect(() => {
    if (
      isAuthenticated &&
      ["login", "register", "recover", "reset", "verify"].includes(activePage)
    ) {
      if (!pendingAthleteInvitation) {
        handleNavigate(getUserHome(user), { replace: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isAuthenticated,
    pendingAthleteInvitation,
    user?.assignedTrainerId,
    user?.coachIntake?.coachId,
    user?.coachIntake?.status,
    user?.onboarding?.status,
    user?.role,
    user?.trainingMode,
  ]);

  useEffect(() => {
    if (
      !isAuthenticated ||
      loading ||
      user?.role !== "Cliente" ||
      activePage === "invitation" ||
      acceptingInvitationRef.current
    ) {
      return;
    }
    const invitationToken = readCoachInvitation();
    if (!invitationToken) return;
    acceptingInvitationRef.current = true;
    api
      .acceptCoachInvitation(invitationToken)
      .then(async (result) => {
        clearCoachInvitation();
        const connectedUser = await refreshUser({ force: true });
        toast.success("Ya estás conectado con tu coach", {
          description: `${result.coach?.name || "Tu coach"} ya puede preparar tu seguimiento.`,
        });
        handleNavigate(needsOnboarding(connectedUser) ? "onboarding" : "dashboard", { replace: true });
      })
      .catch((error) => {
        if (error.code === "COACH_TRANSFER_CONFIRMATION_REQUIRED") {
          handleNavigate("invitation", { replace: true });
          return;
        }
        if ([404, 410].includes(error.status)) {
          clearCoachInvitation();
          toast.error("El enlace ya no está disponible", {
            description: "Pídele a tu coach que te envíe una nueva invitación.",
          });
          handleNavigate(getUserHome(user), { replace: true });
          return;
        }
        handleNavigate("invitation", { replace: true });
      })
      .finally(() => {
        acceptingInvitationRef.current = false;
      });
    // La aceptación debe ejecutarse una sola vez al completar el acceso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage, isAuthenticated, loading, user?.id, user?.role]);

  const pageEntry = useMemo(
    () => PAGES[activePage] || PAGES.dashboard,
    [activePage],
  );
  const PageComponent = pageEntry.component;
  // Keep the supervised session available in the top bar, independently of personal pages.
  const personalPage = activePage === "dashboard" ||
    (activePage === "nutricion" && window.history.state?.personalNutrition);
  const allowedRoles = PAGE_ROLES[activePage] || [];
  const routineEditorOwnerId =
    activePage === "rutinas" && typeof sessionStorage !== "undefined"
      ? String(sessionStorage.getItem(COACH_ROUTINE_OWNER_KEY) || "")
      : "";
  const supervisedOwnerId =
    ["Admin", "Entrenador"].includes(user?.role) &&
    (routineEditorOwnerId ||
      [
        "registrar",
        "progreso",
        "ejercicio_analitica",
        "editor_historial",
        "resumen_sesion",
        "data_intelligence",
        "pesajes",
        "hidratacion",
        "medidas",
      ].includes(activePage))
      ? routineEditorOwnerId || coachAthlete?.id || ""
      : "";
  const authenticatedUserId = String(user?.id || user?._id || "anonymous");
  const providerScopeKey = `${authenticatedUserId}:${supervisedOwnerId || "self"}`;

  if (PUBLIC_PAGES.has(activePage)) {
    return <LegalPage kind={activePage} />;
  }

  if (activePage === "invitation") {
    const token =
      invitationTokenFromPath(window.location.pathname) ||
      readCoachInvitation();
    return <CoachInvitation token={token} onNavigate={handleNavigate} />;
  }

  if (loading) {
    return (
      <OperationLoader
        active
        delayMs={0}
        title="Conectando con el servidor"
        description="Estamos verificando tu sesion y preparando la aplicacion."
      />
    );
  }

  if (pendingAthleteInvitation) {
    return <OperationLoader active delayMs={0} mode="screen" title="Vinculando tu invitación" />;
  }

  if (!isAuthenticated) {
    if (activePage === "register") {
      return <Register onNavigate={handleNavigate} />;
    }
    return (
      <Login
        initialMode={
          activePage === "reset"
            ? "reset"
            : activePage === "verify"
              ? "verify"
              : activePage === "recover"
                ? "recover"
                : "login"
        }
        onNavigate={handleNavigate}
      />
    );
  }

  if (
    AUTH_ONLY_PAGES.has(activePage) ||
    unavailableMessages ||
    checkingNutrition ||
    unavailableNutrition
  ) {
    return (
      <OperationLoader active mode="screen" title="Preparando tu espacio" />
    );
  }

  return (
    <DashboardBootstrapProvider
      enabled={activePage === "dashboard"}
      ownerId={supervisedOwnerId}
    >
      <TrainingProvider
        key={providerScopeKey}
        ownerId={supervisedOwnerId}
        enabled={activePage !== "onboarding"}
        loadExercises={EXERCISE_CONTEXT_PAGES.has(activePage)}
        loadPhotos={PHOTO_CONTEXT_PAGES.has(activePage)}
        loadSessions={SESSION_CONTEXT_PAGES.has(activePage)}
      >
        <RoutineProvider
          key={providerScopeKey}
          ownerId={supervisedOwnerId}
          enabled={activePage !== "onboarding"}
        >
          <UserProvider enabled={activePage !== "onboarding"}>
            <MainLayout
              activePage={activePage}
              hasNutritionPlan={hasNutritionPlan}
              onNavigate={handleNavigate}
              coachAthlete={supervisedOwnerId ? coachAthlete : null}
              sessionAthlete={coachAthlete}
              hideMobileNavigation={pageHidesMobileNavigation}
              onCoachContextExit={() => {
                if (activePage === "registrar") {
                  window.dispatchEvent(new Event("persist-active-training"));
                }
                if (hasAccessibleTrainingSnapshot(user, coachAthlete)) {
                  handleNavigate("coach_athletes", { replace: true });
                  return;
                }
                selectCoachAthlete(null);
                handleNavigate("trainer");
              }}
            >
              <div
                key={activePage}
                data-page-view={activePage}
                className="h-full"
              >
                <PageErrorBoundary
                  resetKey={activePage}
                  onGoHome={() =>
                    handleNavigate(
                      user?.role === "Entrenador" ? "trainer" : "dashboard",
                    )
                  }
                >
                  <Suspense
                    fallback={
                      <OperationLoader
                        active
                        delayMs={0}
                        mode="inline"
                        title={`Abriendo ${pageEntry.label}`}
                      />
                    }
                  >
                    <RoleBasedRoute roles={allowedRoles}>
                      <PageComponent
                        pageKey={pageEntry.label}
                        pageId={activePage}
                        nutritionToday={athleteNutritionEnabled ? athleteNutrition.data?.plan : null}
                        nutritionStartsOn={athleteNutritionEnabled ? athleteNutrition.data?.nextPlanStartsOn : null}
                        onNavigate={handleNavigate}
                        onBack={handleBack}
                        coachAthlete={personalPage ? null : coachAthlete}
                        dataOwnerId={supervisedOwnerId}
                        onSelectCoachAthlete={selectCoachAthlete}
                        onMobileNavVisibilityChange={
                          handleMobileNavVisibilityChange
                        }
                      />
                    </RoleBasedRoute>
                  </Suspense>
                </PageErrorBoundary>
              </div>
            </MainLayout>
          </UserProvider>
        </RoutineProvider>
      </TrainingProvider>
    </DashboardBootstrapProvider>
  );
}

export default App;
