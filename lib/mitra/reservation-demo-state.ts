import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { makeDemoReservationDetail } from "@/lib/mitra/reservations-demo";
import type { PartnerReservation } from "@/lib/mitra/reservation-filters";
import { reservationFinance, validateDeposit, type DepositUsage, type PartnerReservationDetail, type ReservationMutationInput } from "@/lib/mitra/reservation-detail";

type Delta = { usages: DepositUsage[]; completedAt: string | null; version: number };
const runtime = globalThis as typeof globalThis & { partnerDemoSecret?: string; partnerDemoDeltas?: Map<string, Delta> };
runtime.partnerDemoDeltas ??= new Map();

function secret() {
  const configured = process.env.PARTNER_RESERVATIONS_DEMO_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.VERCEL_ENV === "preview") throw new Error("Atur PARTNER_RESERVATIONS_DEMO_SECRET minimal 32 karakter untuk mutasi demo Preview.");
  return runtime.partnerDemoSecret ??= randomBytes(32).toString("hex");
}
function cookieName(ownerId: string, row: PartnerReservation) {
  return `partner-demo-${createHash("sha256").update(`${ownerId}:${row.cafeId}:${row.id}`).digest("hex").slice(0, 24)}`;
}
function sign(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }

async function load(ownerId: string, row: PartnerReservation) {
  const store = await cookies(), name = cookieName(ownerId, row);
  let delta: Delta = { usages: [], completedAt: null, version: 0 };
  const value = store.get(name)?.value;
  if (value) {
    const [payload, signature] = value.split(".");
    const expected = Buffer.from(sign(payload ?? "")), actual = Buffer.from(signature ?? "");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new Error("Sesi simulasi tidak valid.");
    delta = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Delta;
  }
  const cached = runtime.partnerDemoDeltas!.get(name);
  if (cached && cached.version > delta.version) delta = cached;
  return { store, name, delta };
}
function apply(row: PartnerReservation, delta: Delta): PartnerReservationDetail {
  const detail = makeDemoReservationDetail(row);
  return { ...detail, usages: [...detail.usages, ...delta.usages],
    status: delta.completedAt ? "completed" : detail.status, completedAt: delta.completedAt ?? detail.completedAt };
}

export async function readDemoDetail(ownerId: string, row: PartnerReservation) {
  return apply(row, (await load(ownerId, row)).delta);
}

export async function mutateDemoDetail(ownerId: string, row: PartnerReservation, input: ReservationMutationInput) {
  const { store, name, delta: incoming } = await load(ownerId, row);
  // No await between selecting the latest delta and publishing the next version.
  const cached = runtime.partnerDemoDeltas!.get(name);
  const selected = cached && cached.version > incoming.version ? cached : incoming;
  const delta = { ...selected, usages: [...selected.usages] };
  const detail = apply(row, delta);
  if (input.operation === "deposit") {
    const previous = delta.usages.find((usage) => usage.idempotencyKey === input.idempotencyKey);
    const validation = validateDeposit(detail, input.amount ?? "", input.description ?? "");
    if (previous) {
      if (previous.amount !== validation.amount || previous.description !== input.description?.trim()) throw new Error("Kunci request sudah digunakan untuk catatan berbeda.");
      return;
    }
    if (!validation.allowed || validation.amount === null) throw new Error("Penggunaan deposit ditolak. Periksa status, pembayaran, nominal, dan saldo terbaru.");
    delta.usages = [...delta.usages, { id: `demo-${input.idempotencyKey}`, idempotencyKey: input.idempotencyKey!, amount: validation.amount,
      description: input.description!.trim(), recordedBy: ownerId, createdAt: new Date().toISOString() }];
  } else {
    if (detail.status === "completed") return;
    if (!reservationFinance(detail).canComplete) throw new Error("Kunjungan tidak dapat diselesaikan pada status saat ini.");
    delta.completedAt = new Date().toISOString();
  }
  const next = { ...delta, version: delta.version + 1 };
  const payload = Buffer.from(JSON.stringify(next)).toString("base64url");
  if (payload.length > 3400) throw new Error("Batas catatan sesi simulasi tercapai.");
  const value = `${payload}.${sign(payload)}`;
  store.set(name, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/mitra", maxAge: 86_400 });
  runtime.partnerDemoDeltas!.set(name, next);
  if (runtime.partnerDemoDeltas!.size > 500) runtime.partnerDemoDeltas!.delete(runtime.partnerDemoDeltas!.keys().next().value!);
}
