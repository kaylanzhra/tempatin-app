import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminPartnerForm } from "@/components/admin/admin-partner-form";
import { requireRole } from "@/lib/auth/guards";
import styles from "@/components/admin/admin-partner-form.module.css";

export const metadata: Metadata = {
  title: "Tambah Mitra | Tempat.In",
  description: "Tambahkan data kafe dan siapkan akses akun mitra.",
};

export default async function AddAdminPartnerPage() {
  const profile = await requireRole("admin", "/admin/mitra/tambah");
  const adminName = profile.fullName?.trim() || "Admin Tempat.In";

  return (
    <AdminShell adminName={adminName} currentPage="Database Mitra" currentPath="/admin/mitra" compact>
      <main className={styles.page} id="konten-utama">
        <AdminPartnerForm mode="create" />
      </main>
    </AdminShell>
  );
}
