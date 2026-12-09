import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { ActivityLog } from "@/components/admin/activity-log";
import { requireRole } from "@/lib/auth/guards";
import { getPersistentAdminActivityLogs } from "@/lib/admin/activity-log-server";
import { createAdminServiceClient, missingAdminConfigMessage } from "@/lib/admin/user-accounts-data";

export const metadata: Metadata = {
  title: "Log Aktivitas | Tempat.In",
  description: "Tinjau riwayat perubahan akun, mitra, dan listing Tempat.In.",
};

export default async function AdminActivityLogPage() {
  const profile = await requireRole("admin", "/admin/log-aktivitas");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";
  const service = createAdminServiceClient();
  const result = service
    ? await getPersistentAdminActivityLogs(service, { page: 1, pageSize: 6 })
    : { logs: [], total: 0, actions: [], error: missingAdminConfigMessage() };

  return (
    <AdminShell adminName={adminName} currentPage="Log Aktivitas" currentPath="/admin/log-aktivitas" compact tabletDrawer showSimulationBadge={false}>
      <ActivityLog initialLogs={result.logs} initialTotal={result.total} initialActions={result.actions} loadError={result.error} />
    </AdminShell>
  );
}
