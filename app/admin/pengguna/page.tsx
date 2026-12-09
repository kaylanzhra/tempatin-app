import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { UserRoleManagement } from "@/components/admin/user-role-management";
import { requireRole } from "@/lib/auth/guards";
import { getAdminUserAccounts } from "@/lib/admin/user-accounts-data";
import styles from "@/components/admin/user-role-management.module.css";

export const metadata: Metadata = {
  title: "User & Role | Tempat.In",
  description: "Kelola akun pengguna, mitra, dan admin Tempat.In.",
};

export default function AdminUserRolesPage() {
  return (
    <Suspense fallback={<AdminUserRolesLoading />}>
      <AdminUserRolesContent />
    </Suspense>
  );
}

async function AdminUserRolesContent() {
  const profile = await requireRole("admin", "/admin/pengguna");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";
  const data = await getAdminUserAccounts();

  return (
    <AdminShell adminName={adminName} currentPage="User & Role" currentPath="/admin/pengguna" compact tabletDrawer showSimulationBadge={false}>
      <main className={styles.main} id="konten-utama">
        <UserRoleManagement initialAccounts={data.accounts} cafeOptions={data.cafes} loadError={data.error} />
      </main>
    </AdminShell>
  );
}

function AdminUserRolesLoading() {
  return (
    <AdminShell adminName="Administrator" currentPage="User & Role" currentPath="/admin/pengguna" compact tabletDrawer showSimulationBadge={false}>
      <main className={styles.main} aria-busy="true">
        <p role="status">Memuat data akun...</p>
      </main>
    </AdminShell>
  );
}
