import { useState, useEffect } from "react";
import { LinearCalendar } from "./components/LinearCalendar";
import { LoginView, AuthUser } from "./components/LoginView";
import { ManagerPanel } from "./components/ManagerPanel";
import { ShiftAcceptModal } from "./components/ShiftAcceptModal";
import { ShiftRecord } from "./components/calendarTypes";
import { apiLoadShifts, apiSaveShifts } from "./api";
import { logAction } from "./logger";
import { localDateStr } from "./dateUtils";
import { STORAGE_KEYS } from "./storageKeys";

function getIsManagerRoute(): boolean {
  return window.location.hash === "#/manager" ||
         window.location.pathname.includes("/manager-panel");
}

export default function App() {
  const [user, setUser]             = useState<AuthUser | null>(null);
  const [shiftPending, setShiftPending] = useState(false);
  const [shifts, setShifts]         = useState<ShiftRecord[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [isManagerRoute, setIsManagerRoute] = useState(getIsManagerRoute);

  // React to hash changes
  useEffect(() => {
    const onHashChange = () => setIsManagerRoute(getIsManagerRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Restore session on mount
  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEYS.session);
    if (raw) {
      try {
        const saved = JSON.parse(raw) as AuthUser;
        setUser(saved);
        if (!getIsManagerRoute()) checkShiftPending(saved);
      } catch (err) {
        console.warn("[App] Failed to restore session:", err);
      }
    }
    setInitialized(true);
  }, []);

  const checkShiftPending = async (u: AuthUser) => {
    if (u.role === "manager") return;
    try {
      const allShifts = await apiLoadShifts();
      setShifts(allShifts);
      const today = localDateStr();
      const alreadyAccepted = allShifts.some(s => s.employeeId === u.id && s.date === today);
      if (!alreadyAccepted) setShiftPending(true);
    } catch (err) {
      console.warn("[App] checkShiftPending failed:", err);
    }
  };

  const handleLogin = async (u: AuthUser) => {
    try { localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(u)); } catch {}
    setUser(u);
    logAction(u.name, u.id, "Вход в систему", "Вход");
    await checkShiftPending(u);
  };

  const handleLogout = () => {
    if (user) logAction(user.name, user.id, "Выход из системы", "Система");
    try { localStorage.removeItem(STORAGE_KEYS.session); } catch {}
    setUser(null);
    setShiftPending(false);
  };

  const handleShiftAccept = async (record: ShiftRecord) => {
    const updated = [...shifts, record];
    setShifts(updated);
    await apiSaveShifts(updated);
    setShiftPending(false);
    if (user) logAction(user.name, user.id, `Принята смена, касса: ${record.openCash} ₽`, "Смена");
  };

  if (!initialized) return null;

  // Manager route — only for manager role
  if (isManagerRoute) {
    if (!user || user.role !== "manager") {
      return (
        <LoginView
          onLogin={(u) => {
            handleLogin(u);
            if (u.role !== "manager") window.location.hash = "";
          }}
          hint="Эта страница доступна только управляющему"
        />
      );
    }
    return <ManagerPanel currentUser={user} onLogout={handleLogout} />;
  }

  if (!user) return <LoginView onLogin={handleLogin} />;

  return (
    <>
      <LinearCalendar
        currentUser={user}
        onLogout={handleLogout}
        shifts={shifts}
        onShiftsChange={setShifts}
      />
      {shiftPending && (
        <ShiftAcceptModal
          employeeId={user.id}
          employeeName={user.name}
          onAccept={handleShiftAccept}
        />
      )}
    </>
  );
}
