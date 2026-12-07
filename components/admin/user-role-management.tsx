"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { demoAdminAccounts, demoCafeOptions, readDemoAdminAccounts, readDemoAdminActivity, saveDemoAdminAccountState, type AdminAccount, type AdminAccountAuditEntry, type AdminAccountRole, type DemoCafeOption } from "@/lib/admin/user-role-data";
import { registrationPasswordMinimum } from "@/lib/auth/registration";
import styles from "./user-role-management.module.css";

const PAGE_SIZE = 5;
const roleLabels: Record<AdminAccountRole, string> = { pengguna: "Pengguna", mitra: "Mitra", admin: "Admin" };
const roles: AdminAccountRole[] = ["pengguna", "mitra", "admin"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type CreateValues = { name: string; email: string; password: string; role: AdminAccountRole; isActive: boolean; linkedCafeId: string };
type AccountErrors = Partial<Record<"name" | "email" | "password" | "role" | "linkedCafeId", string>>;
type EditValues = Pick<AdminAccount, "name" | "email" | "role" | "isActive" | "linkedCafeId">;

const initialCreateValues: CreateValues = { name: "", email: "", password: "", role: "pengguna", isActive: true, linkedCafeId: "" };

function accountTimestamp() {
  return new Date().toISOString();
}

function makeAudit(account: AdminAccount, action: AdminAccountAuditEntry["action"], summary: string): AdminAccountAuditEntry {
  return {
    id: `audit-${crypto.randomUUID()}`,
    accountId: account.id,
    actor: "Administrator",
    action,
    summary,
    createdAt: accountTimestamp(),
  };
}

function CafeSelect({
  accounts,
  accountId,
  value,
  onChange,
  invalid,
}: {
  accounts: AdminAccount[];
  accountId?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const availableCafes: DemoCafeOption[] = demoCafeOptions.filter((cafe) =>
    cafe.id === value || !accounts.some((account) => account.id !== accountId && account.role === "mitra" && account.linkedCafeId === cafe.id),
  );
  return <select value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid}>
    <option value="">Pilih kafe untuk akun mitra</option>
    {availableCafes.map((cafe) => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}
  </select>;
}

export function UserRoleManagement() {
  const [accounts, setAccounts] = useState(demoAdminAccounts);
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

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const storedAccounts = readDemoAdminAccounts();
      if (storedAccounts) setAccounts(storedAccounts);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const filteredAccounts = useMemo(() => accounts.filter((account) => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    const matchesQuery = `${account.name} ${account.email}`.toLocaleLowerCase("id-ID").includes(term);
    const matchesRole = roleFilter === "Semua role" || roleLabels[account.role] === roleFilter;
    return matchesQuery && matchesRole;
  }), [accounts, query, roleFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredAccounts.length / PAGE_SIZE));
  const visibleAccounts = filteredAccounts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function updateCreate<K extends keyof CreateValues>(key: K, value: CreateValues[K]) {
    setCreateValues((current) => ({ ...current, [key]: value, ...(key === "role" && value !== "mitra" ? { linkedCafeId: "" } : {}) }));
    setCreateErrors((current) => ({ ...current, [key]: undefined, ...(key === "role" ? { linkedCafeId: undefined } : {}) }));
    setCreateFeedback("");
  }

  function openEdit(account: AdminAccount) {
    setEditAccount(account);
    setEditValues({ name: account.name, email: account.email, role: account.role, isActive: account.isActive, linkedCafeId: account.linkedCafeId ?? "" });
    setEditErrors({});
    setEditFeedback("");
  }

  function validateCreate() {
    const next: AccountErrors = {};
    if (!createValues.name.trim()) next.name = "Nama akun wajib diisi.";
    else if (Array.from(createValues.name.trim()).length > 120) next.name = "Nama akun maksimal 120 karakter.";
    if (!createValues.email.trim()) next.email = "Email wajib diisi.";
    else if (!emailPattern.test(createValues.email.trim())) next.email = "Masukkan alamat email yang valid.";
    else if (accounts.some((account) => account.email.toLowerCase() === createValues.email.trim().toLowerCase())) next.email = "Email ini sudah digunakan akun lain.";
    if (Array.from(createValues.password).length < registrationPasswordMinimum) next.password = `Kata sandi harus berisi minimal ${registrationPasswordMinimum} karakter.`;
    if (createValues.role === "mitra" && !createValues.linkedCafeId) next.linkedCafeId = "Akun Mitra harus terhubung ke satu kafe.";
    setCreateErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateFeedback("");
    if (!validateCreate()) return;

    const account: AdminAccount = {
      id: `akun-demo-${crypto.randomUUID()}`,
      name: createValues.name.trim(),
      email: createValues.email.trim(),
      role: createValues.role,
      isActive: createValues.isActive,
      ...(createValues.role === "mitra" ? { linkedCafeId: createValues.linkedCafeId } : {}),
      createdAt: accountTimestamp(),
    };
    const nextAccounts = [...accounts, account];
    const audit = makeAudit(account, "create", `Akun ${roleLabels[account.role]} dibuat${account.isActive ? " dan diaktifkan" : " dalam status nonaktif"}.`);
    const previousActivity = readDemoAdminActivity();
    if (!saveDemoAdminAccountState({ accounts: nextAccounts, activity: [audit, ...previousActivity] })) {
      setCreateFeedback("Akun simulasi belum tersimpan. Penyimpanan browser tidak tersedia atau kapasitasnya penuh.");
      return;
    }
    setAccounts(nextAccounts);
    setCreateValues(initialCreateValues);
    setShowPassword(false);
    setCreateErrors({});
    setQuery("");
    setRoleFilter("Semua role");
    setPage(Math.ceil(nextAccounts.length / PAGE_SIZE));
    setCreateFeedback("Akun simulasi dibuat dan dicatat di riwayat demo. Kata sandi tidak disimpan.");
  }

  function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editAccount || !editValues) return;
    setEditFeedback("");
    const nextErrors: AccountErrors = {};
    if (!editValues.name.trim()) nextErrors.name = "Nama akun wajib diisi.";
    else if (Array.from(editValues.name.trim()).length > 120) nextErrors.name = "Nama akun maksimal 120 karakter.";
    if (editValues.role === "mitra" && !editValues.linkedCafeId) nextErrors.linkedCafeId = "Akun Mitra harus terhubung ke satu kafe.";

    const isRemovingLastActiveAdmin = editAccount.role === "admin" && editAccount.isActive
      && (editValues.role !== "admin" || !editValues.isActive)
      && !accounts.some((account) => account.id !== editAccount.id && account.role === "admin" && account.isActive);
    if (isRemovingLastActiveAdmin) nextErrors.role = "Admin aktif terakhir tidak dapat dinonaktifkan atau diturunkan rolenya.";

    setEditErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const updatedAccount: AdminAccount = {
      ...editAccount,
      name: editValues.name.trim(),
      role: editValues.role,
      isActive: editValues.isActive,
      ...(editValues.role === "mitra" ? { linkedCafeId: editValues.linkedCafeId } : { linkedCafeId: undefined }),
    };
    const nextAccounts = accounts.map((account) => account.id === updatedAccount.id ? updatedAccount : account);
    const changedRole = editAccount.role !== updatedAccount.role;
    const changedStatus = editAccount.isActive !== updatedAccount.isActive;
    const summary = [
      editAccount.name !== updatedAccount.name ? "Nama akun diperbarui" : "",
      changedRole ? `role diubah dari ${roleLabels[editAccount.role]} menjadi ${roleLabels[updatedAccount.role]}` : "",
      changedStatus ? `status menjadi ${updatedAccount.isActive ? "Aktif" : "Nonaktif"}` : "",
      editAccount.linkedCafeId !== updatedAccount.linkedCafeId ? "relasi kafe diperbarui" : "",
    ].filter(Boolean).join("; ") || "Data akun diperiksa tanpa perubahan.";
    const audit = makeAudit(updatedAccount, "update", summary);
    const previousActivity = readDemoAdminActivity();
    if (!saveDemoAdminAccountState({ accounts: nextAccounts, activity: [audit, ...previousActivity] })) {
      setEditFeedback("Perubahan simulasi belum tersimpan. Penyimpanan browser tidak tersedia atau kapasitasnya penuh.");
      return;
    }
    setAccounts(nextAccounts);
    setEditAccount(null);
    setEditValues(null);
    setPage(Math.min(page, Math.max(1, Math.ceil(nextAccounts.length / PAGE_SIZE))));
  }

  function setEditValue<K extends keyof EditValues>(key: K, value: EditValues[K]) {
    if (!editValues) return;
    setEditValues((current) => current ? ({ ...current, [key]: value, ...(key === "role" && value !== "mitra" ? { linkedCafeId: "" } : {}) }) : current);
    setEditErrors((current) => ({ ...current, [key]: undefined, ...(key === "role" ? { linkedCafeId: undefined } : {}) }));
    setEditFeedback("");
  }

  const createCafeOptions = demoCafeOptions.filter((cafe) =>
    !accounts.some((account) => account.role === "mitra" && account.linkedCafeId === cafe.id),
  );

  return (
    <div className={styles.content}>
      <section className={styles.heading} aria-labelledby="user-roles-title">
        <h1 id="user-roles-title">User &amp; Role</h1>
        <p>Kelola akun pengguna, mitra, dan admin—termasuk akun dummy untuk demo.</p>
      </section>

      <div className={styles.columns}>
        <section className={styles.directoryCard} aria-labelledby="account-directory-title">
          <div className={styles.cardHeading}><h2 id="account-directory-title">Database akun</h2></div>
          <div className={styles.filters}>
            <label className={styles.searchField}>
              <span className={styles.visuallyHidden}>Cari nama atau email</span>
              <input type="search" placeholder="Cari nama atau email" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
            </label>
            <label>
              <span className={styles.visuallyHidden}>Filter berdasarkan role</span>
              <select value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1); }}>
                <option>Semua role</option><option>Pengguna</option><option>Mitra</option><option>Admin</option>
              </select>
            </label>
          </div>
          <div className={styles.tableScroller}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Nama / email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
              <tbody>
                {visibleAccounts.map((account) => <tr key={account.id}>
                  <td><strong>{account.name}</strong><small>{account.email}</small></td>
                  <td>{roleLabels[account.role]}</td>
                  <td><span className={account.isActive ? styles.statusActive : styles.statusInactive}>{account.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td><button className={styles.editAction} type="button" onClick={() => openEdit(account)}>Edit</button></td>
                </tr>)}
                {!visibleAccounts.length && <tr><td className={styles.emptyState} colSpan={4}>Akun tidak ditemukan. Coba ubah pencarian atau filter.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className={styles.directoryFooter}>
            <div className={styles.directorySummary}>
              <span>{visibleAccounts.length} dari {filteredAccounts.length} akun · Halaman {page}</span>
              <small>Perubahan akun dan role tercatat di Log Aktivitas (simulasi lokal).</small>
            </div>
            <div className={styles.pagination} aria-label="Paginasi akun">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Halaman sebelumnya">‹</button>
              <span>{page} / {pageCount}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Halaman berikutnya">›</button>
            </div>
          </div>
        </section>

        <section className={styles.createCard} aria-labelledby="create-account-title">
          <div className={styles.createHeading}><h2 id="create-account-title">Tambah akun</h2><p>Siapkan akun baru untuk tim atau demo.</p></div>
          <form className={styles.createForm} onSubmit={handleCreate} noValidate>
            <div className={styles.field}>
              <label htmlFor="new-account-name">Nama akun</label>
              <input id="new-account-name" autoComplete="name" placeholder="Demo Pengguna 02" value={createValues.name} onChange={(event) => updateCreate("name", event.target.value)} aria-invalid={Boolean(createErrors.name)} />
              {createErrors.name && <small className={styles.fieldError} role="alert">{createErrors.name}</small>}
            </div>
            <div className={styles.field}>
              <label htmlFor="new-account-email">Email</label>
              <input id="new-account-email" type="email" autoComplete="email" placeholder="demo02.user@example.com" value={createValues.email} onChange={(event) => updateCreate("email", event.target.value)} aria-invalid={Boolean(createErrors.email)} />
              {createErrors.email && <small className={styles.fieldError} role="alert">{createErrors.email}</small>}
            </div>
            <div className={styles.field}>
              <label htmlFor="new-account-password">Kata sandi awal</label>
              <div className={styles.passwordInput}>
                <Icon name="lock" />
                <input id="new-account-password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Buat kata sandi" value={createValues.password} onChange={(event) => updateCreate("password", event.target.value)} aria-invalid={Boolean(createErrors.password)} />
                <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}><Icon name={showPassword ? "eyeOff" : "eye"} /></button>
              </div>
              {createErrors.password && <small className={styles.fieldError} role="alert">{createErrors.password}</small>}
            </div>
            <div className={styles.field}>
              <label htmlFor="new-account-role">Role</label>
              <select id="new-account-role" value={createValues.role} onChange={(event) => updateCreate("role", event.target.value as AdminAccountRole)}>
                {roles.map((role) => <option value={role} key={role}>{roleLabels[role]}</option>)}
              </select>
            </div>
            {createValues.role === "mitra" && <div className={styles.field}>
              <label htmlFor="new-account-cafe">Kafe terhubung</label>
              <CafeSelect accounts={accounts} value={createValues.linkedCafeId} onChange={(value) => updateCreate("linkedCafeId", value)} invalid={Boolean(createErrors.linkedCafeId)} />
              {createErrors.linkedCafeId && <small className={styles.fieldError} role="alert">{createErrors.linkedCafeId}</small>}
              {!createCafeOptions.length && <small className={styles.muted}>Belum ada kafe simulasi yang tersedia untuk dihubungkan.</small>}
            </div>}
            <label className={styles.activeToggle}>
              <span>Akun aktif</span>
              <input type="checkbox" role="switch" checked={createValues.isActive} onChange={(event) => updateCreate("isActive", event.target.checked)} />
              <i aria-hidden="true" />
            </label>
            {createFeedback && <p className={styles.feedback} role="status">{createFeedback}</p>}
            <button className={styles.submitButton} type="submit">Buat Akun</button>
            <p className={styles.demoNote}>Data simulasi tersimpan di browser ini. Kata sandi tidak disimpan dan akun nyata belum dibuat di Supabase.</p>
          </form>
        </section>
      </div>

      <footer className={styles.footer}><span>© 2026 Tempat.In · Ruang Admin</span><span>Find. Book. Chill.</span></footer>

      {editAccount && editValues && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditAccount(null); setEditValues(null); } }}>
        <section className={styles.editDialog} role="dialog" aria-modal="true" aria-labelledby="edit-account-title" onKeyDown={(event) => { if (event.key === "Escape") { setEditAccount(null); setEditValues(null); } }}>
          <div className={styles.dialogHeading}>
            <div><h2 id="edit-account-title">Edit akun</h2><p>Perubahan role dan status masuk ke catatan demo.</p></div>
            <button type="button" aria-label="Tutup" onClick={() => { setEditAccount(null); setEditValues(null); }}>×</button>
          </div>
          <form className={styles.editForm} onSubmit={handleEdit} noValidate>
            <div className={styles.field}>
              <label htmlFor="edit-account-name">Nama akun</label>
              <input id="edit-account-name" value={editValues.name} onChange={(event) => setEditValue("name", event.target.value)} maxLength={120} aria-invalid={Boolean(editErrors.name)} />
              {editErrors.name && <small className={styles.fieldError} role="alert">{editErrors.name}</small>}
            </div>
            <div className={styles.field}>
              <label htmlFor="edit-account-email">Email</label>
              <input id="edit-account-email" type="email" value={editValues.email} readOnly aria-describedby="edit-email-help" />
              <small className={styles.muted} id="edit-email-help">Perubahan email memerlukan verifikasi sesuai aturan akun.</small>
            </div>
            <div className={styles.field}>
              <label htmlFor="edit-account-role">Role</label>
              <select id="edit-account-role" value={editValues.role} onChange={(event) => setEditValue("role", event.target.value as AdminAccountRole)} aria-invalid={Boolean(editErrors.role)}>
                {roles.map((role) => <option value={role} key={role}>{roleLabels[role]}</option>)}
              </select>
              {editErrors.role && <small className={styles.fieldError} role="alert">{editErrors.role}</small>}
            </div>
            {editValues.role === "mitra" && <div className={styles.field}>
              <label htmlFor="edit-account-cafe">Kafe terhubung</label>
              <CafeSelect accounts={accounts} accountId={editAccount.id} value={editValues.linkedCafeId ?? ""} onChange={(value) => setEditValue("linkedCafeId", value)} invalid={Boolean(editErrors.linkedCafeId)} />
              {editErrors.linkedCafeId && <small className={styles.fieldError} role="alert">{editErrors.linkedCafeId}</small>}
            </div>}
            <label className={styles.activeToggle}>
              <span>Akun aktif</span>
              <input type="checkbox" role="switch" checked={editValues.isActive} onChange={(event) => setEditValue("isActive", event.target.checked)} />
              <i aria-hidden="true" />
            </label>
            {editFeedback && <p className={styles.feedback} role="alert">{editFeedback}</p>}
            <div className={styles.dialogActions}><button type="button" onClick={() => { setEditAccount(null); setEditValues(null); }}>Batal</button><button type="submit">Simpan Perubahan</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
}
