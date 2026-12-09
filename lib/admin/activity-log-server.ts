import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminActivityInput = {
  actorId: string;
  targetUserId?: string | null;
  action: string;
  objectLabel: string;
  result: string;
};

export async function insertAdminActivityLog(supabase: SupabaseClient, input: AdminActivityInput) {
  return supabase.from("admin_activity_logs").insert({
    actor_id: input.actorId,
    target_user_id: input.targetUserId ?? null,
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

export async function getPersistentAdminActivityLogs(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("admin_activity_logs")
    .select("id,created_at,action,object_label,result,actor:profiles!admin_activity_logs_actor_id_fkey(full_name,email)")
    .order("created_at", { ascending: false });
  if (error) return { logs: [] as PersistentAdminActivityLog[], error: error.message };

  return {
    logs: (data ?? []).map((entry) => {
      const actor = Array.isArray(entry.actor) ? entry.actor[0] : entry.actor;
      return {
        id: entry.id,
        createdAt: entry.created_at,
        actor: actor?.full_name || actor?.email || "Administrator",
        action: entry.action,
        object: entry.object_label,
        result: entry.result,
      };
    }),
    error: null,
  };
}

