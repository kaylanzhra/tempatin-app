"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";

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

export async function saveAdminPartner(payload: AdminPartnerPayload) {
  await requireRole("admin", "/admin/mitra/edit");
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, message: "Koneksi Supabase belum dikonfigurasi." };
  if (!payload.partnerId || !payload.accountId || !payload.name || !payload.address || !Number.isInteger(payload.capacity) || payload.capacity <= 0) {
    return { ok: false, message: "Data mitra belum lengkap atau tidak valid." };
  }
  const { data: cafe, error: cafeError } = await supabase.from("cafes").select("id").eq("id", payload.partnerId).maybeSingle();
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
  revalidatePath("/admin");
  revalidatePath("/admin/mitra");
  revalidatePath(`/admin/mitra/edit?id=${encodeURIComponent(payload.partnerId)}`);
  revalidatePath("/jelajah-tempat");
  return { ok: true, message: "Perubahan mitra berhasil disimpan ke Supabase." };
}
