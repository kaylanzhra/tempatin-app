import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { listAuthUsers } from "@/lib/admin/user-accounts-data";

export type AdminActivityInput = {
  actorId: string;
  targetUserId?: string | null;
  objectType?: string;
  objectId?: string | null;
  action: string;
  objectLabel: string;
  result: string;
};

export async function insertAdminActivityLog(supabase: SupabaseClient, input: AdminActivityInput) {
  return supabase.from("admin_activity_logs").insert({
    actor_id: input.actorId,
    target_user_id: input.targetUserId ?? null,
    object_type: input.objectType ?? null,
    object_id: input.objectId ?? null,
    action: input.action,
    object_label: input.objectLabel,
    result: input.result,
  });
}

export type PersistentAdminActivityLog = {
  id: string;
  createdAt: string;
  actor: string;
  action: string;
  object: string;
  result: string;
};

export type AdminActivityQuery = {
  query?: string;
  action?: string;
  date?: string;
  page?: number;
  pageSize?: number;
};

function dateRangeForJakarta(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = new Date(`${date}T00:00:00+07:00`);
  if (Number.isNaN(start.getTime())) return null;
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
}

export async function getPersistentAdminActivityLogs(
  supabase: SupabaseClient,
  query: AdminActivityQuery = {},
) {
  const pageSize = Math.min(Math.max(query.pageSize ?? 6, 1), 100);
  const page = Math.max(query.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  let builder = supabase
    .from("admin_activity_logs")
    .select("id,actor_id,created_at,action,object_label,result,actor:profiles!admin_activity_logs_actor_id_fkey(full_name)", { count: "exact" });

  const authUsersResult = await listAuthUsers(supabase);
  if (authUsersResult.error) return { logs: [] as PersistentAdminActivityLog[], total: 0, actions: [] as string[], error: authUsersResult.error };
  const authUsers = new Map(authUsersResult.users.map((user) => [user.id, user]));

  if (query.action && query.action !== "Semua tindakan") builder = builder.eq("action", query.action);
  const range = query.date ? dateRangeForJakarta(query.date) : null;
  if (range) builder = builder.gte("created_at", range.start).lt("created_at", range.end);

  const term = query.query?.trim();
  if (term) {
    const escaped = term.replace(/[%(),]/g, " ").trim();
    if (escaped) {
      const { data: actors, error: actorSearchError } = await supabase
        .from("profiles")
        .select("id")
        .ilike("full_name", `%${escaped}%`)
        .limit(100);
      if (actorSearchError) return { logs: [] as PersistentAdminActivityLog[], total: 0, actions: [] as string[], error: actorSearchError.message };
      const profileActorIds = (actors ?? []).map((actor) => actor.id);
      const authActorIds = authUsersResult.users
        .filter((user) => user.email?.toLocaleLowerCase("id-ID").includes(escaped.toLocaleLowerCase("id-ID")))
        .map((user) => user.id);
      const actorIds = [...new Set([...profileActorIds, ...authActorIds])];
      const clauses = [`action.ilike.%${escaped}%`, `object_label.ilike.%${escaped}%`, `result.ilike.%${escaped}%`];
      if (actorIds.length) clauses.push(`actor_id.in.(${actorIds.join(",")})`);
      builder = builder.or(clauses.join(","));
    }
  }

  const [{ data, error, count }, { data: actionRows, error: actionError }] = await Promise.all([
    builder.order("created_at", { ascending: false }).range(from, to),
    supabase.from("admin_activity_logs").select("action").order("action").limit(1000),
  ]);
  if (error || actionError) return { logs: [] as PersistentAdminActivityLog[], total: 0, actions: [] as string[], error: (error ?? actionError)?.message ?? "Log aktivitas belum dapat dimuat." };

  return {
    logs: (data ?? []).map((entry) => {
      const actor = Array.isArray(entry.actor) ? entry.actor[0] : entry.actor;
      return {
        id: entry.id,
        createdAt: entry.created_at,
        actor: actor?.full_name || authUsers.get(entry.actor_id)?.email || "Administrator",
        action: entry.action,
        object: entry.object_label,
        result: entry.result,
      };
    }),
    total: count ?? 0,
    actions: [...new Set((actionRows ?? []).map((entry) => entry.action))],
    error: null,
  };
}
