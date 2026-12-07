import DashboardPage from "@/pages/DashboardPage";
import { RequireDashboardAuth } from "@/components/auth/RequireDashboardAuth";

// /dashboard behind the auth guard, as one lazily loaded chunk.
export default function DashboardRoute() {
  return (
    <RequireDashboardAuth>
      <DashboardPage />
    </RequireDashboardAuth>
  );
}
