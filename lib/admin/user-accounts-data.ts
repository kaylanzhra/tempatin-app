import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isAccountRole, type AccountRole } from "@/lib/auth/roles";

export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: AccountRole | null;
  isActive: boolean | null;
  linkedCafeId: string | null;
  createdAt: string;
};

export type AdminCafeOption = { id: string; name: string; partnerId: string | null };

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
  is_active: boolean | null;
  created_at: string | null;
};

type CafeRow = { id: string; name: string; partner_id: string | null };

const serviceRoleKeyName = "SUPABASE_SERVICE_ROLE_KEY";

export function createAdminServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env[serviceRoleKeyName];
  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

export function missingAdminConfigMessage() {
  return `Konfigurasi admin belum lengkap. Tambahkan ${serviceRoleKeyName} hanya di environment server.`;
}

async function listAuthUsers(supabase: SupabaseClient) {
  const users = [] as Array<Awaited<ReturnType<typeof supabase.auth.admin.listUsers>>["data"]["users"][number]>;
  const perPage = 1000;
  for (let page = 1; page <= 20; page += 1) {
    const result = await supabase.auth.admin.listUsers({ page, perPage });
    if (result.error) return { users: [], error: result.error.message };
    users.push(...result.data.users);
    if (result.data.users.length < perPage) break;
  }
  return { users, error: null };
}

export async function getAdminUserAccounts(): Promise<{
  accounts: AdminAccount[];
  cafes: AdminCafeOption[];
  error: string | null;
}> {
  const supabase = createAdminServiceClient();
  if (!supabase) return { accounts: [], cafes: [], error: missingAdminConfigMessage() };

  const [{ users, error: usersError }, profilesResult, cafesResult] = await Promise.all([
    listAuthUsers(supabase),
    supabase.from("profiles").select("id,full_name,email,role,is_active,created_at"),
    supabase.from("cafes").select("id,name,partner_id").order("name"),
  ]);
  if (usersError || profilesResult.error || cafesResult.error) {
    return {
      accounts: [],
      cafes: [],
      error: usersError ?? profilesResult.error?.message ?? cafesResult.error?.message ?? "Data akun belum dapat dimuat.",
    };
  }

  const profiles = new Map((profilesResult.data as ProfileRow[]).map((profile) => [profile.id, profile]));
  const cafes = (cafesResult.data as CafeRow[]).map((cafe) => ({ id: cafe.id, name: cafe.name, partnerId: cafe.partner_id }));
  const accounts = users.map((user): AdminAccount => {
    const profile = profiles.get(user.id);
    const email = user.email ?? profile?.email ?? "";
    return {
      id: user.id,
      name: profile?.full_name?.trim() || (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "") || email.split("@")[0] || "Tanpa nama",
      email,
      role: isAccountRole(profile?.role) ? profile.role : null,
      isActive: typeof profile?.is_active === "boolean" ? profile.is_active : null,
      linkedCafeId: cafes.find((cafe) => cafe.partnerId === user.id)?.id ?? null,
      createdAt: user.created_at ?? profile?.created_at ?? new Date(0).toISOString(),
    };
  }).sort((first, second) => second.createdAt.localeCompare(first.createdAt));

  return { accounts, cafes, error: null };
}

