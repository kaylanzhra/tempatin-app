import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { UserRoleManagement } from "@/components/admin/user-role-management";
import { requireRole } from "@/lib/auth/guards";
import styles from "@/components/admin/user-role-management.module.css";

export const metadata: Metadata = {
  title: "User & Role | Tempat.In",
  description: "Kelola akun pengguna, mitra, dan admin Tempat.In.",
};

export default async function AdminUserRolesPage() {
  const profile = await requireRole("admin", "/admin/pengguna");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";

  return (
    <AdminShell adminName={adminName} currentPage="User & Role" currentPath="/admin/pengguna" compact tabletDrawer>
      <main className={styles.main} id="konten-utama">
        <UserRoleManagement />
      </main>
    </AdminShell>
  );
}
