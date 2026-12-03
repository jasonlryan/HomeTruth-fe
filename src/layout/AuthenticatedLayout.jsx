import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import { recordPilotDailyActivity } from "../api/api";

const comingSoon = process.env.REACT_APP_COMING_SOON === "true";

const pilotActivityStorageKey = (userId) =>
  `hometruth:pilot-activity:${userId}:${new Date().toISOString().slice(0, 10)}`;

export default function AuthenticatedLayout() {
  const location = useLocation();
  const { user } = useAuth();
  const showProductNavigation = !comingSoon || !/^\/admin(?:\/|$)/.test(location.pathname);
  useEffect(() => {
    if (!user?.id) return undefined;

    const storageKey = pilotActivityStorageKey(user.id);
    if (sessionStorage.getItem(storageKey)) return undefined;

    let cancelled = false;
    recordPilotDailyActivity()
      .then(() => {
        if (!cancelled) sessionStorage.setItem(storageKey, "recorded");
      })
      .catch(() => {
        // Analytics must not block the signed-in product experience.
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Normal chrome layout
  return (
    <div className="ht-ui ht-app-shell flex flex-col min-h-screen bg-gray-50">
      <div className="flex flex-1 min-w-0">
        {showProductNavigation && <Sidebar />}
        <div className="flex-1 min-w-0 flex flex-col">
          {showProductNavigation && <Topbar />}
          <main className="flex-1 min-w-0 relative">
            <Outlet />
          </main>
        </div>
      </div>
      {showProductNavigation && (
        <div className="flex-shrink-0">
          <Footer />
        </div>
      )}
    </div>
  );
}
