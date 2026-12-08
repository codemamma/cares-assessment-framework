import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchDashboardData, DashboardApiError } from "@/lib/dashboard";
import { supabase } from "@/lib/supabase";
import { NotAuthorized } from "@/components/auth/NotAuthorized";
import { PreviewBadge } from "@/components/auth/PreviewBadge";
import { DashboardData } from "@/types/dashboard";
import { KpiCards } from "@/components/dashboard/KpiCards";
import { ConversionFunnel } from "@/components/dashboard/ConversionFunnel";
import { DimensionInsights } from "@/components/dashboard/DimensionInsights";
import { ActionInsights } from "@/components/dashboard/ActionInsights";
import { LeadsTable } from "@/components/dashboard/LeadsTable";
import { SummaryStrip } from "@/components/dashboard/SummaryStrip";
import { HighIntentLeads } from "@/components/dashboard/HighIntentLeads";
import { FollowUpReminders } from "@/components/dashboard/FollowUpReminders";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const signOut = useCallback(async () => {
    setData(null);
    await supabase.auth.signOut({ scope: "local" });
    navigate("/login", { replace: true });
  }, [navigate]);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchDashboardData()
      .then(setData)
      .catch((err) => {
        if (err instanceof DashboardApiError && err.status === 401) {
          signOut();
          return;
        }
        if (err instanceof DashboardApiError && err.status === 403) {
          setData(null);
          setForbidden(true);
          return;
        }
        setError("Failed to load dashboard data.");
      })
      .finally(() => setLoading(false));
  }, [signOut]);

  useEffect(() => {
    load();
  }, [load]);

  if (forbidden) {
    return <NotAuthorized onSignOut={signOut} />;
  }

  return (
    <div className="min-h-screen bg-[#07111f] text-white">
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="flex items-start justify-between mb-10">
          <div>
            <div className="mb-3 empty:hidden">
              <PreviewBadge />
            </div>
            <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-1">
              CARES Assessment
            </p>
            <h1 className="text-3xl font-black text-white">Author Dashboard</h1>
            <p className="text-slate-400 mt-1 text-sm">
              Analytics and lead intelligence
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={load}
              disabled={loading}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white text-sm font-medium px-4 py-2 rounded-xl transition-all disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button
              onClick={signOut}
              className="bg-transparent hover:bg-slate-800/50 border border-slate-700 text-slate-400 hover:text-white text-sm font-medium px-4 py-2 rounded-xl transition-all"
            >
              Log out
            </button>
          </div>
        </div>

        {loading && !data && (
          <div className="flex items-center justify-center py-32">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-slate-400 text-sm">Loading dashboard…</span>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-950/40 border border-red-800/40 rounded-2xl px-6 py-5 text-red-300 text-sm">
            {error}
          </div>
        )}

        {data && (
          <div className="flex flex-col gap-6">
            <KpiCards kpis={data.kpis} />

            <SummaryStrip summary={data.summary} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ConversionFunnel kpis={data.kpis} funnel={data.funnel} />
              <DimensionInsights dimensions={data.dimensions} />
            </div>

            <ActionInsights actions={data.actions} />

            {data.followUpReminders && (
              <FollowUpReminders reminders={data.followUpReminders} contact={data.contact} />
            )}

            <HighIntentLeads leads={data.leads} />

            <LeadsTable leads={data.leads} />
          </div>
        )}
      </div>
    </div>
  );
}
