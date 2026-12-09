"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createAdminAccount, updateAdminAccount } from "@/app/admin/pengguna/actions";
import { Icon } from "@/components/icon";
import { registrationPasswordMinimum } from "@/lib/auth/registration";
import type { AccountRole } from "@/lib/auth/roles";
import type { AdminAccount, AdminCafeOption } from "@/lib/admin/user-accounts-data";
import styles from "./user-role-management.module.css";

const PAGE_SIZE = 5;
const roleLabels: Record<AccountRole, string> = { pengguna: "Pengguna", mitra: "Mitra", admin: "Admin" };
const roles: AccountRole[] = ["pengguna", "mitra", "admin"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type CreateValues = { name: string; email: string; password: string; role: AccountRole; isActive: boolean; linkedCafeId: string };
type EditValues = { name: string; role: AccountRole; isActive: boolean; linkedCafeId: string };
type AccountErrors = Partial<Record<"name" | "email" | "password" | "role" | "linkedCafeId", string>>;

const initialCreateValues: CreateValues = { name: "", email: "", password: "", role: "pengguna", isActive: true, linkedCafeId: "" };

function CafeSelect({ cafes, accountId, value, onChange, invalid }: {
  cafes: AdminCafeOption[];
  accountId?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const availableCafes = cafes.filter((cafe) => cafe.id === value || !cafe.partnerId || cafe.partnerId === accountId);
  return <select value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid}>
    <option value="">Pilih kafe untuk akun mitra</option>
    {availableCafes.map((cafe) => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}
  </select>;
}

export function UserRoleManagement({ initialAccounts, cafeOptions, loadError }: {
  initialAccounts: AdminAccount[];
  cafeOptions: AdminCafeOption[];
  loadError: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [accounts] = useState(initialAccounts);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("Semua role");
  const [page, setPage] = useState(1);
  const [createValues, setCreateValues] = useState<CreateValues>(initialCreateValues);
  const [showPassword, setShowPassword] = useState(false);
  const [createErrors, setCreateErrors] = useState<AccountErrors>({});
  const [createFeedback, setCreateFeedback] = useState("");
  const [editAccount, setEditAccount] = useState<AdminAccount | null>(null);
  const [editValues, setEditValues] = useState<EditValues | null>(null);
  const [editErrors, setEditErrors] = useState<AccountErrors>({});
  const [editFeedback, setEditFeedback] = useState("");

  const filteredAccounts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    return accounts.filter((account) => {
      const matchesQuery = `${account.name} ${account.email}`.toLocaleLowerCase("id-ID").includes(term);
      const matchesRole = roleFilter === "Semua role" || (account.role ? roleLabels[account.role] : "Belum diatur") === roleFilter;
      return matchesQuery && matchesRole;
    });
  }, [accounts, query, roleFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredAccounts.length / PAGE_SIZE));
  const visibleAccounts = filteredAccounts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function updateCreate<K extends keyof CreateValues>(key: K, value: CreateValues[K]) {
    setCreateValues((current) => ({ ...current, [key]: value, ...(key === "role" && value !== "mitra" ? { linkedCafeId: "" } : {}) }));
    setCreateErrors((current) => ({ ...current, [key]: undefined, ...(key === "role" ? { linkedCafeId: undefined } : {}) }));
    setCreateFeedback("");
  }

  function openEdit(account: AdminAccount) {
    setEditAccount(account);
    setEditValues({ name: account.name, role: account.role ?? "pengguna", isActive: account.isActive === true, linkedCafeId: account.linkedCafeId ?? "" });
    setEditErrors({});
    setEditFeedback("");
  }

  function validateCreate() {
    const next: AccountErrors = {};
    if (!createValues.name.trim() || createValues.name.trim().length > 120) next.name = "Nama akun wajib diisi dan maksimal 120 karakter.";
    if (!emailPattern.test(createValues.email.trim())) next.email = "Masukkan alamat email yang valid.";
    if (createValues.password.length < registrationPasswordMinimum) next.password = `Kata sandi harus berisi minimal ${registrationPasswordMinimum} karakter.`;
    if (createValues.role === "mitra" && !createValues.linkedCafeId) next.linkedCafeId = "Akun Mitra harus terhubung ke satu kafe.";
    setCreateErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || !validateCreate()) return;
    const formData = new FormData();
    for (const [key, value] of Object.entries({ ...createValues, isActive: String(createValues.isActive) })) formData.set(key, value);
    startTransition(async () => {
      const result = await createAdminAccount(formData);
      if (!result.ok) { setCreateFeedback(result.error); return; }
      setCreateFeedback(result.message);
      setCreateValues(initialCreateValues);
      setShowPassword(false);
      setCreateErrors({});
      router.refresh();
      window.location.reload();
    });
  }

  function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || !editAccount || !editValues) return;
    const nextErrors: AccountErrors = {};
    if (!editValues.name.trim() || editValues.name.trim().length > 120) nextErrors.name = "Nama akun wajib diisi dan maksimal 120 karakter.";
    if (editValues.role === "mitra" && !editValues.linkedCafeId) nextErrors.linkedCafeId = "Akun Mitra harus terhubung ke satu kafe.";
    setEditErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const formData = new FormData();
    for (const [key, value] of Object.entries({ userId: editAccount.id, ...editValues, isActive: String(editValues.isActive) })) formData.set(key, value);
    startTransition(async () => {
      const result = await updateAdminAccount(formData);
      if (!result.ok) { setEditFeedback(result.error); return; }
      setEditFeedback(result.message);
      router.refresh();
      window.location.reload();
    });
  }

  function updateEdit<K extends keyof EditValues>(key: K, value: EditValues[K]) {
    setEditValues((current) => current ? ({ ...current, [key]: value, ...(key === "role" && value !== "mitra" ? { linkedCafeId: "" } : {}) }) : current);
    setEditErrors((current) => ({ ...current, [key]: undefined, ...(key === "role" ? { linkedCafeId: undefined } : {}) }));
    setEditFeedback("");
  }

  return (
    <div className={styles.content}>
      <section className={styles.heading} aria-labelledby="user-roles-title"><h1 id="user-roles-title">User &amp; Role</h1><p>Kelola akun pengguna, mitra, dan admin dari data Auth dan profil Supabase.</p></section>
      <div className={styles.columns}>
        <section className={styles.directoryCard} aria-labelledby="account-directory-title">
          <div className={styles.cardHeading}><h2 id="account-directory-title">Database akun</h2></div>
          {loadError && <p className={styles.feedback} role="alert">Daftar akun belum dapat dimuat: {loadError}</p>}
          <div className={styles.filters}><label className={styles.searchField}><span className={styles.visuallyHidden}>Cari nama atau email</span><input type="search" placeholder="Cari nama atau email" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label><label><span className={styles.visuallyHidden}>Filter berdasarkan role</span><select value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1); }}><option>Semua role</option><option>Pengguna</option><option>Mitra</option><option>Admin</option><option>Belum diatur</option></select></label></div>
          <div className={styles.tableScroller}><table className={styles.table}><thead><tr><th scope="col">Nama / email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead><tbody>
            {visibleAccounts.map((account) => <tr key={account.id}><td><strong>{account.name}</strong><small>{account.email || "Email Auth belum tersedia"}</small></td><td>{account.role ? roleLabels[account.role] : "Belum diatur"}</td><td><span className={account.isActive === true ? styles.statusActive : styles.statusInactive}>{account.isActive === true ? "Aktif" : account.isActive === false ? "Nonaktif" : "Belum diatur"}</span></td><td><button className={styles.editAction} type="button" onClick={() => openEdit(account)}>Edit</button></td></tr>)}
            {!visibleAccounts.length && <tr><td className={styles.emptyState} colSpan={4}>{loadError ? "Data akun belum tersedia." : accounts.length ? "Akun tidak ditemukan. Coba ubah pencarian atau filter." : "Belum ada akun Auth."}</td></tr>}
          </tbody></table></div>
          <div className={styles.directoryFooter}><div className={styles.directorySummary}><span>{visibleAccounts.length} dari {filteredAccounts.length} akun · Halaman {page}</span><small>Perubahan akun dan role tercatat di Log Aktivitas.</small></div><div className={styles.pagination} aria-label="Paginasi akun"><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Halaman sebelumnya">‹</button><span>{page} / {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Halaman berikutnya">›</button></div></div>
        </section>
        <section className={styles.createCard} aria-labelledby="create-account-title">
          <div className={styles.createHeading}><h2 id="create-account-title">Tambah akun</h2><p>Buat identitas Auth dan profil akun baru.</p></div>
          <form className={styles.createForm} onSubmit={handleCreate} noValidate>
            <div className={styles.field}><label htmlFor="new-account-name">Nama akun</label><input id="new-account-name" autoComplete="name" placeholder="Nama lengkap" value={createValues.name} onChange={(event) => updateCreate("name", event.target.value)} aria-invalid={Boolean(createErrors.name)} />{createErrors.name && <small className={styles.fieldError} role="alert">{createErrors.name}</small>}</div>
            <div className={styles.field}><label htmlFor="new-account-email">Email</label><input id="new-account-email" type="email" autoComplete="email" placeholder="nama@email.com" value={createValues.email} onChange={(event) => updateCreate("email", event.target.value)} aria-invalid={Boolean(createErrors.email)} />{createErrors.email && <small className={styles.fieldError} role="alert">{createErrors.email}</small>}</div>
            <div className={styles.field}><label htmlFor="new-account-password">Kata sandi awal</label><div className={styles.passwordInput}><Icon name="lock" /><input id="new-account-password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Buat kata sandi" value={createValues.password} onChange={(event) => updateCreate("password", event.target.value)} aria-invalid={Boolean(createErrors.password)} /><button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}><Icon name={showPassword ? "eyeOff" : "eye"} /></button></div>{createErrors.password && <small className={styles.fieldError} role="alert">{createErrors.password}</small>}</div>
            <div className={styles.field}><label htmlFor="new-account-role">Role</label><select id="new-account-role" value={createValues.role} onChange={(event) => updateCreate("role", event.target.value as AccountRole)}>{roles.map((item) => <option value={item} key={item}>{roleLabels[item]}</option>)}</select></div>
            {createValues.role === "mitra" && <div className={styles.field}><label htmlFor="new-account-cafe">Kafe terhubung</label><CafeSelect cafes={cafeOptions} value={createValues.linkedCafeId} onChange={(value) => updateCreate("linkedCafeId", value)} invalid={Boolean(createErrors.linkedCafeId)} />{createErrors.linkedCafeId && <small className={styles.fieldError} role="alert">{createErrors.linkedCafeId}</small>}{!cafeOptions.some((cafe) => !cafe.partnerId) && <small className={styles.muted}>Belum ada kafe yang tersedia untuk dihubungkan.</small>}</div>}
            <label className={styles.activeToggle}><span>Akun aktif</span><input type="checkbox" role="switch" checked={createValues.isActive} onChange={(event) => updateCreate("isActive", event.target.checked)} /><i aria-hidden="true" /></label>
            {createFeedback && <p className={styles.feedback} role={createFeedback.startsWith("Akun berhasil") ? "status" : "alert"}>{createFeedback}</p>}
            <button className={styles.submitButton} type="submit" disabled={isPending}>{isPending ? "Menyimpan..." : "Buat Akun"}</button><p className={styles.demoNote}>Kata sandi hanya digunakan saat membuat Auth dan tidak disimpan di profil atau log.</p>
          </form>
        </section>
      </div>
      <footer className={styles.footer}><span>© 2026 Tempat.In · Ruang Admin</span><span>Find. Book. Chill.</span></footer>
      {editAccount && editValues && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditAccount(null); setEditValues(null); } }}><section className={styles.editDialog} role="dialog" aria-modal="true" aria-labelledby="edit-account-title" onKeyDown={(event) => { if (event.key === "Escape") { setEditAccount(null); setEditValues(null); } }}>
        <div className={styles.dialogHeading}><div><h2 id="edit-account-title">Edit akun</h2><p>Perubahan disimpan ke profil Supabase dan Log Aktivitas.</p></div><button type="button" aria-label="Tutup" onClick={() => { setEditAccount(null); setEditValues(null); }}>×</button></div>
        <form className={styles.editForm} onSubmit={handleEdit} noValidate>
          <div className={styles.field}><label htmlFor="edit-account-name">Nama akun</label><input id="edit-account-name" value={editValues.name} onChange={(event) => updateEdit("name", event.target.value)} maxLength={120} aria-invalid={Boolean(editErrors.name)} />{editErrors.name && <small className={styles.fieldError} role="alert">{editErrors.name}</small>}</div>
          <div className={styles.field}><label htmlFor="edit-account-email">Email</label><input id="edit-account-email" type="email" value={editAccount.email} readOnly /><small className={styles.muted}>Email dikelola oleh Supabase Auth.</small></div>
          <div className={styles.field}><label htmlFor="edit-account-role">Role</label><select id="edit-account-role" value={editValues.role} onChange={(event) => updateEdit("role", event.target.value as AccountRole)}>{roles.map((item) => <option value={item} key={item}>{roleLabels[item]}</option>)}</select>{editErrors.role && <small className={styles.fieldError} role="alert">{editErrors.role}</small>}</div>
          {editValues.role === "mitra" && <div className={styles.field}><label htmlFor="edit-account-cafe">Kafe terhubung</label><CafeSelect cafes={cafeOptions} accountId={editAccount.id} value={editValues.linkedCafeId} onChange={(value) => updateEdit("linkedCafeId", value)} invalid={Boolean(editErrors.linkedCafeId)} />{editErrors.linkedCafeId && <small className={styles.fieldError} role="alert">{editErrors.linkedCafeId}</small>}</div>}
          <label className={styles.activeToggle}><span>Akun aktif</span><input type="checkbox" role="switch" checked={editValues.isActive} onChange={(event) => updateEdit("isActive", event.target.checked)} /><i aria-hidden="true" /></label>
          {editFeedback && <p className={styles.feedback} role="alert">{editFeedback}</p>}<div className={styles.dialogActions}><button type="button" onClick={() => { setEditAccount(null); setEditValues(null); }}>Batal</button><button type="submit" disabled={isPending}>{isPending ? "Menyimpan..." : "Simpan Perubahan"}</button></div>
        </form>
      </section></div>}
    </div>
  );
}
