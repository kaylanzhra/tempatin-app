import { demoAdminAccounts, readDemoAdminAccounts, readDemoAdminActivity, type AdminAccount, type AdminAccountAuditEntry, type AdminAccountRole } from "@/lib/admin/user-role-data";

export type AdminActivityLog = {
  id: string;
  createdAt: string;
  actor: string;
  action: string;
  object: string;
  result: string;
};

export const ADMIN_ACTIVITY_PAGE_SIZE = 6;

export const demoAdminActivityLogs: AdminActivityLog[] = [
  { id: "LOG-0008", createdAt: "2026-11-24T14:32:00+07:00", actor: "Admin Kayla", action: "Perbarui status laporan", object: "LP-024 · Kafe Nusa", result: "Ditindaklanjuti" },
  { id: "LOG-0007", createdAt: "2026-11-24T14:20:00+07:00", actor: "Admin Kayla", action: "Buat akun pengguna", object: "demo02.user@example.com", result: "Aktif" },
  { id: "LOG-0006", createdAt: "2026-11-24T13:55:00+07:00", actor: "Admin Kayla", action: "Ubah role akun", object: "Demo Mitra 02", result: "Pengguna → Mitra" },
  { id: "LOG-0005", createdAt: "2026-11-24T13:10:00+07:00", actor: "Admin Kayla", action: "Nonaktifkan listing", object: "Kopi Halaman", result: "Nonaktif" },
  { id: "LOG-0004", createdAt: "2026-11-24T12:45:00+07:00", actor: "Admin Kayla", action: "Perbarui profil mitra", object: "Kafe Nusa", result: "Tersimpan" },
  { id: "LOG-0003", createdAt: "2026-11-24T11:20:00+07:00", actor: "Admin Kayla", action: "Tambahkan mitra", object: "Titik Temu", result: "Aktif" },
  { id: "LOG-0002", createdAt: "2026-11-24T10:35:00+07:00", actor: "Admin Kayla", action: "Perbarui status laporan", object: "LP-019 · Ruang Teduh", result: "Selesai" },
  { id: "LOG-0001", createdAt: "2026-11-24T09:40:00+07:00", actor: "Admin Kayla", action: "Perbarui status akun", object: "demo01@example.com", result: "Aktif" },
];

const roleLabels: Record<AdminAccountRole, string> = { pengguna: "Pengguna", mitra: "Mitra", admin: "Admin" };

function resultFromAccountAudit(entry: AdminAccountAuditEntry, account?: AdminAccount) {
  const roleChange = entry.summary.match(/role diubah dari (.+?) menjadi (.+?)(?:;|$)/i);
  if (roleChange) return `${roleChange[1]} → ${roleChange[2]}`;
  const statusChange = entry.summary.match(/status menjadi (Aktif|Nonaktif)/i);
  if (statusChange) return statusChange[1];
  if (entry.action === "create") return account?.isActive ? "Aktif" : "Nonaktif";
  return "Tersimpan";
}

export function readAdminActivityLogs(): AdminActivityLog[] {
  const accounts = readDemoAdminAccounts() ?? demoAdminAccounts;
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const accountLogs = readDemoAdminActivity().map((entry): AdminActivityLog => {
    const account = accountById.get(entry.accountId);
    const action = entry.action === "create"
      ? `Buat akun ${account ? roleLabels[account.role].toLowerCase() : "pengguna"}`
      : entry.summary.toLocaleLowerCase("id-ID").includes("role diubah")
        ? "Ubah role akun"
        : entry.summary.toLocaleLowerCase("id-ID").includes("status menjadi")
          ? "Perbarui status akun"
          : "Perbarui profil akun";

    return {
      id: `LOG-${entry.id.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase()}`,
      createdAt: entry.createdAt,
      actor: entry.actor,
      action,
      object: account ? `${account.name} · ${account.email}` : entry.accountId,
      result: resultFromAccountAudit(entry, account),
    };
  });

  return [...demoAdminActivityLogs, ...accountLogs].sort((first, second) =>
    new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
  );
}
