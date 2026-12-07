import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminPartnerForm } from "@/components/admin/admin-partner-form";
import { requireRole } from "@/lib/auth/guards";
import { getAdminPartners } from "@/lib/admin/supabase-data";
import styles from "@/components/admin/admin-partner-form.module.css";

export const metadata: Metadata = {
  title: "Edit Mitra | Tempat.In",
  description: "Perbarui data kafe dan akses akun mitra.",
};

export default async function EditAdminPartnerPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const profile = await requireRole("admin", "/admin/mitra/edit");
  const { id } = await searchParams;
  const partnerId = typeof id === "string" ? id : null;
  const { partners, accounts, error } = await getAdminPartners();
  const initialPartner = partners.find((partner) => partner.id === partnerId) ?? null;
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";

  return (
    <AdminShell adminName={adminName} currentPage="Database Mitra" currentPath="/admin/mitra" compact>
      <main className={styles.page} id="konten-utama">
        <AdminPartnerForm mode="edit" partnerId={partnerId} initialPartner={initialPartner} accounts={accounts} loadError={error} />
      </main>
    </AdminShell>
  );
}
