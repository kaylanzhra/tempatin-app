import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { PartnerDatabase } from "@/components/admin/partner-database";
import { requireRole } from "@/lib/auth/guards";
import styles from "@/components/admin/partner-database.module.css";
import { getAdminPartners } from "@/lib/admin/supabase-data";

export const metadata: Metadata = {
  title: "Database Mitra | Tempat.In",
  description: "Kelola data simulasi mitra dan status listing Tempat.In.",
};

export default async function PartnerDatabasePage() {
  const profile = await requireRole("admin", "/admin/mitra");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";
  const { partners, error } = await getAdminPartners();

  return (
    <AdminShell adminName={adminName} currentPage="Database Mitra" currentPath="/admin/mitra" compact>
      <main className={styles.main} id="konten-utama">
        <PartnerDatabase initialPartners={partners} error={error} />
      </main>
    </AdminShell>
  );
}
