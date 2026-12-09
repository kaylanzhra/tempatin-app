"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { insertAdminActivityLog } from "@/lib/admin/activity-log-server";
import { createAdminServiceClient, missingAdminConfigMessage } from "@/lib/admin/user-accounts-data";
import { registrationPasswordMinimum } from "@/lib/auth/registration";

export type AdminPartnerPayload = {
  partnerId: string;
  accountId: string;
  name: string;
  address: string;
  description: string;
  openTime: string;
  closeTime: string;
  capacity: number;
  facilityIds: string[];
  isPublished: boolean;
};

export type NewAdminPartnerPayload = Omit<AdminPartnerPayload, "partnerId" | "accountId"> & {
  managerName: string;
  email: string;
  password: string;
};

function validBasePayload(payload: { name: string; address: string; capacity: number }) {
  return Boolean(payload.name.trim() && payload.address.trim() && Number.isInteger(payload.capacity) && payload.capacity > 0);
}

export async function createAdminPartner(payload: NewAdminPartnerPayload) {
  const admin = await requireRole("admin", "/admin/mitra/tambah");
  const service = createAdminServiceClient();
  if (!service) return { ok: false, message: missingAdminConfigMessage() };
  if (!validBasePayload(payload) || !payload.managerName.trim() || !/^\S+@\S+\.\S+$/.test(payload.email) || payload.password.length < registrationPasswordMinimum) {
    return { ok: false, message: "Data mitra, email, dan kata sandi belum valid." };
  }

  const { data: authData, error: authError } = await service.auth.admin.createUser({
    email: payload.email.trim(),
    password: payload.password,
    email_confirm: true,
    user_metadata: { full_name: payload.managerName.trim() },
  });
  if (authError || !authData.user) return { ok: false, message: authError?.message ?? "Akun mitra belum berhasil dibuat." };
  const userId = authData.user.id;
  const cleanup = async (cafeId?: string) => {
    if (cafeId) {
      await service.from("cafe_facilities").delete().eq("cafe_id", cafeId);
      await service.from("cafe_operating_hours").delete().eq("cafe_id", cafeId);
      await service.from("cafe_capacity").delete().eq("cafe_id", cafeId);
      await service.from("cafes").delete().eq("id", cafeId);
    }
    await service.from("profiles").delete().eq("id", userId);
    await service.auth.admin.deleteUser(userId);
  };

  const { error: profileError } = await service.from("profiles").upsert({ id: userId, full_name: payload.managerName.trim(), email: payload.email.trim(), role: "mitra", is_active: true });
  if (profileError) { await cleanup(); return { ok: false, message: `Akun dibuat tetapi profil gagal disimpan: ${profileError.message}` }; }
  const { data: cafe, error: cafeError } = await service.from("cafes").insert({ partner_id: userId, name: payload.name.trim(), address: payload.address.trim(), description: payload.description.trim(), listing_status: payload.isPublished ? "active" : "inactive" }).select("id").single();
  if (cafeError || !cafe) { await cleanup(); return { ok: false, message: `Profil dibuat tetapi data kafe gagal disimpan: ${cafeError?.message ?? "kafe tidak tersedia"}` }; }
  const { error: capacityError } = await service.from("cafe_capacity").insert({ cafe_id: cafe.id, total_seats: payload.capacity, updated_by: admin.userId });
  if (capacityError) { await cleanup(cafe.id); return { ok: false, message: `Kafe dibuat tetapi kapasitas gagal disimpan: ${capacityError.message}` }; }
  const hours = Array.from({ length: 7 }, (_, dayOfWeek) => ({ cafe_id: cafe.id, day_of_week: dayOfWeek, is_closed: false, open_time: payload.openTime, close_time: payload.closeTime }));
  const { error: hoursError } = await service.from("cafe_operating_hours").insert(hours);
  if (hoursError) { await cleanup(cafe.id); return { ok: false, message: `Kafe dibuat tetapi jam operasional gagal disimpan: ${hoursError.message}` }; }
  const { data: availableFacilities, error: facilityCheckError } = payload.facilityIds.length ? await service.from("facilities").select("id").eq("is_active", true).in("id", payload.facilityIds) : { data: [], error: null };
  if (facilityCheckError || (availableFacilities?.length ?? 0) !== payload.facilityIds.length) { await cleanup(cafe.id); return { ok: false, message: "Fasilitas mitra tidak valid." }; }
  if (payload.facilityIds.length) {
    const { error: facilityError } = await service.from("cafe_facilities").insert(payload.facilityIds.map((facilityId) => ({ cafe_id: cafe.id, facility_id: facilityId })));
    if (facilityError) { await cleanup(cafe.id); return { ok: false, message: `Kafe dibuat tetapi fasilitas gagal disimpan: ${facilityError.message}` }; }
  }
  const logResult = await insertAdminActivityLog(service, { actorId: admin.userId, objectType: "cafe", objectId: cafe.id, action: "Tambah mitra", objectLabel: payload.name.trim(), result: `listing ${payload.isPublished ? "active" : "inactive"}; akun mitra ${payload.email.trim()} dibuat` });
  if (logResult.error) { await cleanup(cafe.id); return { ok: false, message: `Mitra dibatalkan karena log aktivitas gagal dicatat: ${logResult.error.message}` }; }
  revalidatePath("/admin");
  revalidatePath("/admin/mitra");
  revalidatePath("/admin/log-aktivitas");
  revalidatePath("/jelajah-tempat");
  return { ok: true, message: "Mitra dan akun berhasil disimpan ke Supabase." };
}

export async function saveAdminPartner(payload: AdminPartnerPayload) {
  const admin = await requireRole("admin", "/admin/mitra/edit");
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Koneksi Supabase belum dikonfigurasi." };
  if (!payload.partnerId || !payload.accountId || !payload.name || !payload.address || !Number.isInteger(payload.capacity) || payload.capacity <= 0) {
    return { ok: false, message: "Data mitra belum lengkap atau tidak valid." };
  }
  const { data: cafe, error: cafeError } = await supabase.from("cafes").select("id,name,listing_status,partner_id").eq("id", payload.partnerId).maybeSingle();
  if (cafeError || !cafe) return { ok: false, message: "Mitra tidak ditemukan di Supabase." };
  const { data: accountOwner, error: accountError } = await supabase.from("cafes").select("id").eq("partner_id", payload.accountId).neq("id", cafe.id).maybeSingle();
  if (accountError) return { ok: false, message: "Akun mitra belum dapat diverifikasi." };
  if (accountOwner) return { ok: false, message: "Akun mitra tersebut sudah terhubung ke kafe lain." };
  const { error: updateError } = await supabase.from("cafes").update({ name: payload.name.trim(), address: payload.address.trim(), description: payload.description.trim(), partner_id: payload.accountId, listing_status: payload.isPublished ? "active" : "inactive" }).eq("id", cafe.id);
  if (updateError) return { ok: false, message: "Data kafe belum berhasil disimpan." };
  const { error: capacityError } = await supabase.from("cafe_capacity").update({ total_seats: payload.capacity }).eq("cafe_id", cafe.id);
  if (capacityError) return { ok: false, message: "Data kafe tersimpan, tetapi kapasitas belum diperbarui." };
  const { error: hoursError } = await supabase.from("cafe_operating_hours").update({ open_time: payload.openTime, close_time: payload.closeTime, is_closed: false }).eq("cafe_id", cafe.id);
  if (hoursError) return { ok: false, message: "Data kafe tersimpan, tetapi jam operasional belum diperbarui." };
  const { data: availableFacilities, error: facilityCheckError } = payload.facilityIds.length ? await supabase.from("facilities").select("id").eq("is_active", true).in("id", payload.facilityIds) : { data: [], error: null };
  if (facilityCheckError || (availableFacilities?.length ?? 0) !== payload.facilityIds.length) return { ok: false, message: "Fasilitas mitra tidak valid." };
  const { error: deleteFacilitiesError } = await supabase.from("cafe_facilities").delete().eq("cafe_id", cafe.id);
  if (deleteFacilitiesError) return { ok: false, message: "Fasilitas belum berhasil diperbarui." };
  if (payload.facilityIds.length) {
    const { error } = await supabase.from("cafe_facilities").insert(payload.facilityIds.map((facilityId) => ({ cafe_id: cafe.id, facility_id: facilityId })));
    if (error) return { ok: false, message: "Fasilitas belum berhasil diperbarui." };
  }
  const listingChanged = cafe.listing_status !== (payload.isPublished ? "active" : "inactive");
  const logResult = await insertAdminActivityLog(supabase, {
    actorId: admin.userId,
    objectType: "cafe",
    objectId: cafe.id,
    action: listingChanged ? "Perbarui mitra dan status listing" : "Perbarui mitra",
    objectLabel: cafe.name,
    result: `${listingChanged ? `listing ${cafe.listing_status ?? "tidak diatur"} → ${payload.isPublished ? "active" : "inactive"}; ` : ""}data mitra, kapasitas, jam operasional, dan fasilitas diperbarui`,
  });
  if (logResult.error) {
    return { ok: false, message: `Data mitra sudah tersimpan, tetapi log aktivitas gagal dicatat: ${logResult.error.message}` };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/mitra");
  revalidatePath(`/admin/mitra/edit?id=${encodeURIComponent(payload.partnerId)}`);
  revalidatePath("/jelajah-tempat");
  return { ok: true, message: "Perubahan mitra berhasil disimpan ke Supabase." };
}
