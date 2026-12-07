import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { ActivityLog } from "@/components/admin/activity-log";
import { requireRole } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Log Aktivitas | Tempat.In",
  description: "Tinjau riwayat perubahan akun, mitra, dan listing Tempat.In.",
};

export default async function AdminActivityLogPage() {
  const profile = await requireRole("admin", "/admin/log-aktivitas");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";

  return (
    <AdminShell adminName={adminName} currentPage="Log Aktivitas" currentPath="/admin/log-aktivitas" compact tabletDrawer>
      <ActivityLog />
    </AdminShell>
  );
}
