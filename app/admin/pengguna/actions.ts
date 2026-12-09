"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { insertAdminActivityLog } from "@/lib/admin/activity-log-server";
import { createAdminServiceClient, missingAdminConfigMessage } from "@/lib/admin/user-accounts-data";
import { isAccountRole, type AccountRole } from "@/lib/auth/roles";

type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordMinimum = 8;

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function role(value: string): AccountRole | null {
  return isAccountRole(value) ? value : null;
}

async function getAdminContext() {
  const admin = await requireRole("admin", "/admin/pengguna");
  const service = createAdminServiceClient();
  return { admin, service };
}

async function unlinkCafe(supabase: ReturnType<typeof createAdminServiceClient>, cafeId: string | null, partnerId: string) {
  if (!supabase || !cafeId) return null;
  return supabase.from("cafes").update({ partner_id: null }).eq("id", cafeId).eq("partner_id", partnerId);
}

async function linkCafe(supabase: ReturnType<typeof createAdminServiceClient>, cafeId: string, partnerId: string) {
  if (!supabase) return { error: { message: missingAdminConfigMessage() } };
  return supabase.from("cafes").update({ partner_id: partnerId }).eq("id", cafeId).is("partner_id", null).select("id");
}

export async function createAdminAccount(formData: FormData): Promise<ActionResult> {
  const { admin, service } = await getAdminContext();
  if (!service) return { ok: false, error: missingAdminConfigMessage() };

  const fullName = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const selectedRole = role(text(formData, "role"));
  const cafeId = text(formData, "linkedCafeId") || null;
  const isActive = formData.get("isActive") === "true";
  if (!fullName || fullName.length > 120) return { ok: false, error: "Nama akun wajib diisi dan maksimal 120 karakter." };
  if (!emailPattern.test(email)) return { ok: false, error: "Masukkan alamat email yang valid." };
  if (password.length < passwordMinimum) return { ok: false, error: `Kata sandi harus berisi minimal ${passwordMinimum} karakter.` };
  if (!selectedRole) return { ok: false, error: "Role akun tidak valid." };
  if (selectedRole === "mitra" && !cafeId) return { ok: false, error: "Akun Mitra harus terhubung ke satu kafe." };

  const { data: authData, error: authError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authError || !authData.user) return { ok: false, error: authError?.message ?? "Identitas Auth belum dapat dibuat." };

  const userId = authData.user.id;
  const profileResult = await service.from("profiles").upsert({ id: userId, full_name: fullName, email, role: selectedRole, is_active: isActive }, { onConflict: "id" });
  if (profileResult.error) {
    await service.from("profiles").delete().eq("id", userId);
    await service.auth.admin.deleteUser(userId);
    return { ok: false, error: `Profil akun gagal dibuat. Identitas Auth dibatalkan: ${profileResult.error.message}` };
  }

  if (selectedRole === "mitra" && cafeId) {
    const cafeResult = await linkCafe(service, cafeId, userId);
    if (cafeResult.error || cafeResult.count === 0) {
      await service.from("profiles").delete().eq("id", userId);
      await service.auth.admin.deleteUser(userId);
      return { ok: false, error: "Kafe tidak tersedia atau sudah terhubung ke akun mitra lain. Akun baru dibatalkan." };
    }
  }

  const logResult = await insertAdminActivityLog(service, { actorId: admin.userId, targetUserId: userId, objectType: "profile", objectId: userId, action: "Buat akun", objectLabel: `${fullName} · ${email}`, result: `${selectedRole} · ${isActive ? "Aktif" : "Nonaktif"}` });
  if (logResult.error) {
    if (selectedRole === "mitra" && cafeId) await service.from("cafes").update({ partner_id: null }).eq("id", cafeId).eq("partner_id", userId);
    await service.from("profiles").delete().eq("id", userId);
    await service.auth.admin.deleteUser(userId);
    return { ok: false, error: `Akun dibatalkan karena log aktivitas gagal disimpan: ${logResult.error.message}` };
  }

  revalidatePath("/admin/pengguna");
  revalidatePath("/admin/log-aktivitas");
  return { ok: true, message: "Akun berhasil dibuat dan dicatat di Log Aktivitas." };
}

export async function updateAdminAccount(formData: FormData): Promise<ActionResult> {
  const { admin, service } = await getAdminContext();
  if (!service) return { ok: false, error: missingAdminConfigMessage() };

  const userId = text(formData, "userId");
  const fullName = text(formData, "name");
  const selectedRole = role(text(formData, "role"));
  const cafeId = text(formData, "linkedCafeId") || null;
  const isActive = formData.get("isActive") === "true";
  if (!userId || !fullName || fullName.length > 120 || !selectedRole) return { ok: false, error: "Data akun tidak valid." };
  if (selectedRole === "mitra" && !cafeId) return { ok: false, error: "Akun Mitra harus terhubung ke satu kafe." };

  const [{ data: authData, error: authError }, { data: oldProfile, error: oldProfileError }, { data: oldCafe, error: oldCafeError }] = await Promise.all([
    service.auth.admin.getUserById(userId),
    service.from("profiles").select("full_name,email,role,is_active").eq("id", userId).maybeSingle(),
    service.from("cafes").select("id").eq("partner_id", userId).maybeSingle(),
  ]);
  if (authError || !authData.user) return { ok: false, error: "Akun Auth tidak ditemukan." };
  if (oldProfileError || oldCafeError) return { ok: false, error: "Data akun lama belum dapat dibaca." };
  const serviceClient = service;
  const authUser = authData.user;
  if (oldProfile?.role === "admin" && oldProfile.is_active === true && (selectedRole !== "admin" || !isActive)) {
    const { count, error } = await service.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true);
    if (error || count === null || count <= 1) return { ok: false, error: "Admin aktif terakhir tidak dapat dinonaktifkan atau diturunkan rolenya." };
  }

  const oldCafeId = oldCafe?.id ?? null;
  async function restoreProfile() {
    if (!oldProfile) {
      await serviceClient.from("profiles").delete().eq("id", userId);
      return;
    }
    await serviceClient.from("profiles").upsert({ id: userId, full_name: oldProfile.full_name, email: oldProfile.email ?? authUser.email ?? null, role: oldProfile.role, is_active: oldProfile.is_active }, { onConflict: "id" });
  }
  const profileResult = await service.from("profiles").upsert({ id: userId, full_name: fullName, email: authData.user.email ?? oldProfile?.email ?? null, role: selectedRole, is_active: isActive }, { onConflict: "id" });
  if (profileResult.error) return { ok: false, error: `Profil akun belum dapat diperbarui: ${profileResult.error.message}` };

  let cafeChanged = false;
  if (selectedRole === "mitra" && cafeId && cafeId !== oldCafeId) {
    const cafeResult = await linkCafe(service, cafeId, userId);
    if (cafeResult.error || cafeResult.count === 0) {
      await restoreProfile();
      return { ok: false, error: "Kafe tidak tersedia atau sudah terhubung ke akun mitra lain. Perubahan dibatalkan." };
    }
    cafeChanged = true;
    if (oldCafeId) await unlinkCafe(service, oldCafeId, userId);
  } else if (selectedRole !== "mitra" && oldCafeId) {
    const unlinkResult = await unlinkCafe(service, oldCafeId, userId);
    if (unlinkResult?.error) {
      await restoreProfile();
      return { ok: false, error: "Relasi kafe belum dapat dilepas. Perubahan dibatalkan." };
    }
    cafeChanged = true;
  }

  const changes = [oldProfile?.full_name !== fullName ? "nama diperbarui" : "", oldProfile?.role !== selectedRole ? `role diubah menjadi ${selectedRole}` : "", oldProfile?.is_active !== isActive ? `status menjadi ${isActive ? "Aktif" : "Nonaktif"}` : "", cafeChanged ? "relasi kafe diperbarui" : ""].filter(Boolean).join("; ") || "Data akun diperiksa tanpa perubahan.";
  const logResult = await insertAdminActivityLog(service, { actorId: admin.userId, targetUserId: userId, objectType: "profile", objectId: userId, action: "Perbarui akun", objectLabel: `${fullName} · ${authData.user.email ?? ""}`, result: changes });
  if (logResult.error) {
    if (cafeId && selectedRole === "mitra" && cafeId !== oldCafeId) await service.from("cafes").update({ partner_id: null }).eq("id", cafeId).eq("partner_id", userId);
    if (oldCafeId) await service.from("cafes").update({ partner_id: userId }).eq("id", oldCafeId).is("partner_id", null);
    await restoreProfile();
    return { ok: false, error: `Perubahan dibatalkan karena log aktivitas gagal disimpan: ${logResult.error.message}` };
  }

  revalidatePath("/admin/pengguna");
  revalidatePath("/admin/log-aktivitas");
  return { ok: true, message: "Perubahan akun berhasil disimpan." };
}

