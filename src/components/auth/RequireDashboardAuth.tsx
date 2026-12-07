import { ReactNode, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase, getAuthLevel, AuthLevel } from "@/lib/supabase";

// Client-side routing only. The real protection is the server check in the
// get-dashboard-data edge function (token + aal2 + dashboard_users).
export function RequireDashboardAuth({ children }: { children: ReactNode }) {
  const [level, setLevel] = useState<AuthLevel | "checking">("checking");

  useEffect(() => {
    let active = true;
    const check = () =>
      getAuthLevel().then((l) => {
        if (active) setLevel(l);
      });

    check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setLevel("none");
      else if (event === "SIGNED_IN" || event === "MFA_CHALLENGE_VERIFIED" || event === "TOKEN_REFRESHED") {
        // Defer: calling auth methods inside the callback can deadlock.
        setTimeout(check, 0);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (level === "checking") {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (level === "none") return <Navigate to="/login" replace />;
  if (level === "aal1") return <Navigate to="/login/mfa" replace />;
  return <>{children}</>;
}
