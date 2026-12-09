"use server";

import { requireRole } from "@/lib/auth/guards";
import { getPersistentAdminActivityLogs, type AdminActivityQuery } from "@/lib/admin/activity-log-server";
import { createAdminServiceClient, missingAdminConfigMessage } from "@/lib/admin/user-accounts-data";

export async function queryAdminActivityLogs(query: AdminActivityQuery) {
  await requireRole("admin", "/admin/log-aktivitas");
  const service = createAdminServiceClient();
  if (!service) return { logs: [], total: 0, actions: [], error: missingAdminConfigMessage() };
  return getPersistentAdminActivityLogs(service, query);
}
