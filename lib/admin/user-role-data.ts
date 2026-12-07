import { demoAdminPartners } from "@/lib/admin/partner-data";

export type AdminAccountRole = "pengguna" | "mitra" | "admin";
export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: AdminAccountRole;
  isActive: boolean;
  linkedCafeId?: string;
  createdAt: string;
};

export type DemoCafeOption = { id: string; name: string };
export type AdminAccountAuditEntry = {
  id: string;
  accountId: string;
  actor: string;
  action: "create" | "update";
  summary: string;
  createdAt: string;
};

export const ADMIN_USER_ROLE_STORAGE_KEY = "tempatin.admin-user-roles.v1";

export type DemoAdminAccountState = {
  accounts: AdminAccount[];
  activity: AdminAccountAuditEntry[];
};

const createdAt = "2026-12-01T09:00:00+07:00";
const partnerCafeAccounts: AdminAccount[] = demoAdminPartners
  .filter((partner) => !["mitra-01", "mitra-04"].includes(partner.id))
  .map((partner) => ({
    id: `akun-${partner.id}`,
    name: partner.name,
    email: partner.email,
    role: "mitra",
    isActive: true,
    linkedCafeId: partner.id,
    createdAt,
  }));

const sampleAccounts: AdminAccount[] = [
  { id: "akun-kayla", name: "Kayla Nazhirah", email: "kayla@example.com", role: "pengguna", isActive: true, createdAt },
  { id: "akun-nusa", name: "Kafe Nusa", email: "nusa@example.com", role: "mitra", isActive: true, linkedCafeId: "mitra-01", createdAt },
  { id: "akun-admin-kayla", name: "Admin Kayla", email: "admin@example.com", role: "admin", isActive: true, createdAt },
  { id: "akun-demo-user-01", name: "Demo Pengguna 01", email: "demo01@example.com", role: "pengguna", isActive: true, createdAt },
  { id: "akun-demo-partner-02", name: "Demo Mitra 02", email: "demo02@example.com", role: "mitra", isActive: false, linkedCafeId: "mitra-04", createdAt },
  ...partnerCafeAccounts,
  ...Array.from({ length: 45 }, (_, index): AdminAccount => {
    const number = String(index + 3).padStart(2, "0");
    return {
      id: `akun-demo-user-${number}`,
      name: `Demo Pengguna ${number}`,
      email: `demo${number}@example.com`,
      role: "pengguna",
      isActive: index % 9 !== 0,
      createdAt,
    };
  }),
];

export const demoAdminAccounts = sampleAccounts.slice(0, 56);

export const demoUnassignedCafes: DemoCafeOption[] = [
  { id: "demo-cafe-unassigned-01", name: "Kafe Demo Baru" },
  { id: "demo-cafe-unassigned-02", name: "Ruang Belajar Demo" },
  { id: "demo-cafe-unassigned-03", name: "Temu Sore Demo" },
];

export const demoCafeOptions: DemoCafeOption[] = [
  ...demoAdminPartners.map((partner) => ({ id: partner.id, name: partner.name })),
  ...demoUnassignedCafes,
];

export function readDemoAdminAccounts(): AdminAccount[] | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(ADMIN_USER_ROLE_STORAGE_KEY);
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || !("accounts" in parsed)) return null;
    const accounts = parsed.accounts;
    return Array.isArray(accounts) ? accounts as AdminAccount[] : null;
  } catch {
    return null;
  }
}

export function readDemoAdminActivity(): AdminAccountAuditEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const value = window.localStorage.getItem(ADMIN_USER_ROLE_STORAGE_KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || !("activity" in parsed)) return [];
    return Array.isArray(parsed.activity) ? parsed.activity as AdminAccountAuditEntry[] : [];
  } catch {
    return [];
  }
}

export function saveDemoAdminAccountState(state: DemoAdminAccountState) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(ADMIN_USER_ROLE_STORAGE_KEY, JSON.stringify({
      accounts: state.accounts,
      activity: state.activity.slice(0, 100),
    }));
    return true;
  } catch {
    return false;
  }
}
