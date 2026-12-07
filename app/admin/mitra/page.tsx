import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { PartnerDatabase } from "@/components/admin/partner-database";
import { requireRole } from "@/lib/auth/guards";
import styles from "@/components/admin/partner-database.module.css";

export const metadata: Metadata = {
  title: "Database Mitra | Tempat.In",
  description: "Kelola data simulasi mitra dan status listing Tempat.In.",
};

export default async function PartnerDatabasePage() {
  const profile = await requireRole("admin", "/admin/mitra");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";

  return (
    <AdminShell adminName={adminName} currentPage="Database Mitra" currentPath="/admin/mitra" compact>
      <main className={styles.main} id="konten-utama">
        <PartnerDatabase />
      </main>
    </AdminShell>
  );
}
