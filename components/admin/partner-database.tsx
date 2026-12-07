"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { demoAdminPartners, type AdminPartner, type PartnerListingStatus } from "@/lib/admin/partner-data";
import styles from "./partner-database.module.css";

const PAGE_SIZE = 5;
const locations = [...new Set(["Jatinangor", ...demoAdminPartners.map((partner) => partner.location.split(",")[0])])];

export function PartnerDatabase() {
  const [partners, setPartners] = useState(demoAdminPartners);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua status");
  const [locationFilter, setLocationFilter] = useState("Jatinangor");
  const [page, setPage] = useState(1);
  const [dialogPartner, setDialogPartner] = useState<AdminPartner | null>(null);
  const [dialogMode, setDialogMode] = useState<"add" | "edit">("add");

  const filteredPartners = useMemo(() => partners.filter((partner) => {
    const searchValue = `${partner.name} ${partner.location} ${partner.email}`.toLocaleLowerCase("id-ID");
    const matchesQuery = searchValue.includes(query.trim().toLocaleLowerCase("id-ID"));
    const matchesStatus = statusFilter === "Semua status" || partner.status === statusFilter;
    const matchesLocation = locationFilter === "Jatinangor" || partner.location.startsWith(locationFilter);
    return matchesQuery && matchesStatus && matchesLocation;
  }), [partners, query, statusFilter, locationFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredPartners.length / PAGE_SIZE));
  const visiblePartners = filteredPartners.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeCount = partners.filter((partner) => partner.status === "Aktif").length;
  const inactiveCount = partners.length - activeCount;

  function updateFilter(update: () => void) {
    update();
    setPage(1);
  }

  function openAddDialog() {
    setDialogMode("add");
    setDialogPartner({ id: `mitra-${Date.now()}`, name: "", location: "", email: "", capacity: 0, status: "Aktif" });
  }

  function openEditDialog(partner: AdminPartner) {
    setDialogMode("edit");
    setDialogPartner(partner);
  }

  function savePartner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialogPartner) return;
    const formData = new FormData(event.currentTarget);
    const nextPartner: AdminPartner = {
      ...dialogPartner,
      name: String(formData.get("name") ?? "").trim(),
      location: String(formData.get("location") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      capacity: Number(formData.get("capacity")),
      status: String(formData.get("status")) as PartnerListingStatus,
    };
    setPartners((current) => dialogMode === "add"
      ? [...current, nextPartner]
      : current.map((partner) => partner.id === nextPartner.id ? nextPartner : partner));
    setDialogPartner(null);
    setPage(1);
  }

  return (
    <div className={styles.content}>
      <section className={styles.intro} aria-labelledby="partner-title">
        <div>
          <h1 id="partner-title">Database Mitra</h1>
          <p>Semua mitra kafe, akun terhubung, dan status listing dalam satu tempat.</p>
        </div>
        <button className={styles.primaryAction} type="button" onClick={openAddDialog}>
          <Icon name="plus" /> Tambah Mitra
        </button>
      </section>

      <section className={styles.filters} aria-label="Cari dan filter mitra">
        <label className={styles.searchField}>
          <span className={styles.visuallyHidden}>Cari mitra</span>
          <input value={query} onChange={(event) => updateFilter(() => setQuery(event.target.value))} placeholder="Cari nama kafe, lokasi, atau email mitra" />
        </label>
        <label>
          <span className={styles.visuallyHidden}>Filter status listing</span>
          <select value={statusFilter} onChange={(event) => updateFilter(() => setStatusFilter(event.target.value))}>
            <option>Semua status</option><option>Aktif</option><option>Nonaktif</option>
          </select>
        </label>
        <label>
          <span className={styles.visuallyHidden}>Filter lokasi</span>
          <select value={locationFilter} onChange={(event) => updateFilter(() => setLocationFilter(event.target.value))}>
            {locations.map((location) => <option key={location}>{location}</option>)}
          </select>
        </label>
      </section>

      <section className={styles.metrics} aria-label="Ringkasan mitra simulasi">
        <SummaryCard label="Total mitra" value={partners.length} description="Dibuat manual oleh admin" />
        <SummaryCard label="Listing aktif" value={activeCount} description="Tampil di Jelajah Tempat" />
        <SummaryCard label="Listing nonaktif" value={inactiveCount} description="Tidak menerima reservasi baru" />
      </section>

      <section className={styles.tableCard} aria-labelledby="partner-list-title">
        <div className={styles.tableHeading}>
          <h2 id="partner-list-title">Daftar mitra</h2>
          <span>Menampilkan {filteredPartners.length ? visiblePartners.length : 0} dari {filteredPartners.length} mitra</span>
        </div>
        <div className={styles.tableScroller}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Kafe / lokasi</th><th scope="col">Akun mitra</th><th scope="col">Kapasitas</th><th scope="col">Listing</th><th scope="col">Tindakan</th></tr></thead>
            <tbody>
              {visiblePartners.map((partner) => (
                <tr key={partner.id}>
                  <td><strong>{partner.name}</strong><small>{partner.location}</small></td>
                  <td>{partner.email}</td>
                  <td>{partner.capacity} kursi</td>
                  <td><span className={partner.status === "Aktif" ? styles.statusActive : styles.statusInactive}>{partner.status}</span></td>
                  <td><button className={styles.editAction} type="button" onClick={() => openEditDialog(partner)}>Edit <span aria-hidden="true">→</span></button></td>
                </tr>
              ))}
              {visiblePartners.length === 0 && <tr><td className={styles.emptyState} colSpan={5}>Mitra tidak ditemukan. Coba ubah kata pencarian atau filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className={styles.pagination}>
          <span>Halaman {page} dari {pageCount}</span>
          <div>
            <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Sebelumnya</button>
            <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>Berikutnya</button>
          </div>
        </div>
      </section>

      <footer className={styles.footer}><span>© 2026 Tempat.In · Ruang Admin</span><span>Find. Book. Chill.</span></footer>

      {dialogPartner && (
        <div className={styles.dialogBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialogPartner(null); }}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="partner-dialog-title">
            <div className={styles.dialogHeading}><div><h2 id="partner-dialog-title">{dialogMode === "add" ? "Tambah mitra" : "Edit mitra"}</h2><p>Data ini hanya tersimpan selama sesi demo.</p></div><button type="button" onClick={() => setDialogPartner(null)} aria-label="Tutup">×</button></div>
            <form className={styles.partnerForm} onSubmit={savePartner}>
              <label>Nama kafe<input name="name" required defaultValue={dialogPartner.name} /></label>
              <label>Lokasi<input name="location" required defaultValue={dialogPartner.location} /></label>
              <label>Email akun mitra<input name="email" type="email" required defaultValue={dialogPartner.email} /></label>
              <label>Kapasitas kursi<input name="capacity" type="number" min="1" required defaultValue={dialogPartner.capacity || ""} /></label>
              <label>Status listing<select name="status" defaultValue={dialogPartner.status}><option>Aktif</option><option>Nonaktif</option></select></label>
              <div className={styles.dialogActions}><button type="button" onClick={() => setDialogPartner(null)}>Batal</button><button type="submit">Simpan simulasi</button></div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, description }: { label: string; value: number; description: string }) {
  return <article className={styles.metricCard}><p>{label}</p><strong>{value}</strong><span>{description}</span></article>;
}
