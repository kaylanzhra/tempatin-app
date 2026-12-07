import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";

const cookieJar = new Map();
globalThis.__detailCookies = { get: (name) => cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined,
  set: (name, value) => cookieJar.set(name, value) };
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "server-only") return next("data:text/javascript,export {}", context);
  if (specifier === "next/headers") return next("data:text/javascript,export async function cookies(){return globalThis.__detailCookies}", context);
  if (specifier === "next/cache") return next("data:text/javascript,export function revalidatePath(){}", context);
  if (specifier === "@/lib/auth/guards") return next("data:text/javascript,export async function requireRole(){if(globalThis.__detailDenied)throw new Error('DENIED');return {fullName:'Mitra'}}", context);
  if (specifier === "@/lib/supabase/server") return next("data:text/javascript,export async function createServerSupabaseClient(){return globalThis.__detailClient}", context);
  if (specifier.startsWith("@/")) return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
  return next(specifier, context);
} });

const { reservationFinance, validateDeposit, parseDepositAmount } = await import("../lib/mitra/reservation-detail.ts");
const { makePartnerReservationsDemo, makeDemoReservationDetail } = await import("../lib/mitra/reservations-demo.ts");
const { readDemoDetail, mutateDemoDetail } = await import("../lib/mitra/reservation-demo-state.ts");
const { getPartnerReservations, getPartnerReservationsContext } = await import("../lib/mitra/reservations-data.ts");
const { mutatePartnerReservation } = await import("../app/mitra/reservasi/[id]/actions.ts");
const { parseReservationFilters } = await import("../lib/mitra/reservation-filters.ts");
const base = makePartnerReservationsDemo("cafe-detail", new Date("2026-12-04T00:00:00+07:00"))[0];
const detail = makeDemoReservationDetail(base);
const key = "11111111-1111-4111-8111-111111111111";

test("saldo screenshot berasal dari snapshot dan riwayat, tanpa biaya platform", () => {
  const finance = reservationFinance(detail);
  assert.equal(detail.depositTotal, 40_000);
  assert.equal(detail.totalAmount, 41_000);
  assert.equal(finance.used, 30_000);
  assert.equal(finance.remaining, 10_000);
  assert.equal(finance.canUseDeposit, true);
});

test("pembayaran efektif mengambil succeeded, tidak menjumlahkan percobaan", () => {
  const result = reservationFinance({ ...detail, payments: [...detail.payments, { ...detail.payments[0], id: "later-failed", status: "failed", createdAt: "2026-12-05T00:00:00Z" }] });
  assert.equal(result.effectivePayment.status, "succeeded");
  assert.equal(result.effectivePayment.amount, 41_000);
  assert.equal(result.remaining, 10_000);
});

test("dua pembayaran sukses dan nominal salah menjadi anomali", () => {
  assert.ok(reservationFinance({ ...detail, payments: [detail.payments[0], { ...detail.payments[0], id: "duplicate" }] }).errors.length);
  assert.equal(reservationFinance({ ...detail, payments: [{ ...detail.payments[0], amount: 100 }] }).canUseDeposit, false);
});

test("saldo negatif tidak diubah menjadi nol dan menonaktifkan mutasi", () => {
  const state = reservationFinance({ ...detail, depositTotal: 20_000, totalAmount: 21_000, payments: [{ ...detail.payments[0], amount: 21_000 }] });
  assert.equal(state.remaining, -10_000);
  assert.equal(state.canUseDeposit, false);
  assert.ok(state.errors.some((error) => error.includes("negatif")));
});

test("snapshot kosong, pecahan, dan total tidak cocok ditolak", () => {
  for (const changes of [{ depositTotal: null }, { platformFee: null }, { totalAmount: 0 }, { depositTotal: 40_000.5 }]) {
    assert.equal(reservationFinance({ ...detail, ...changes }).canUseDeposit, false);
  }
  assert.equal(reservationFinance({ ...detail, usages: [{ ...detail.usages[0], amount: -1 }] }).remaining, null);
});

test("nominal kosong/nol/negatif/pecahan/overflow dan melebihi saldo ditolak", () => {
  for (const text of ["", "0", "-1", "1.2", "1,5", "Rp 10.000", "9007199254740992"]) assert.equal(parseDepositAmount(text), null);
  assert.equal(parseDepositAmount("10.000"), 10_000);
  assert.equal(validateDeposit(detail, "10.001", "Menu").allowed, false);
  assert.equal(validateDeposit(detail, "10.000", "Menu").allowed, true);
  assert.equal(validateDeposit(detail, "1000", "   ").allowed, false);
});

test("hanya checked_in dengan pembayaran succeeded dapat menggunakan deposit", () => {
  for (const status of ["confirmed", "pending_payment", "completed", "cancelled", "expired", "no_show"]) assert.equal(validateDeposit({ ...detail, status }, "1000", "Menu").allowed, false);
  assert.equal(validateDeposit({ ...detail, payments: [] }, "1000", "Menu").allowed, false);
  assert.equal(validateDeposit({ ...detail, payments: [{ ...detail.payments[0], status: "pending" }] }, "1000", "Menu").allowed, false);
});

function isolatedDemo(t, name) {
  cookieJar.clear();
  const row = { ...base, id: `${base.id}-${name}`, cafeId: `demo-${name}` };
  // Keep the screenshot baseline two usages for each isolated record.
  row.id = `${row.id}-1`;
  const prior = process.env.PARTNER_RESERVATIONS_DEMO_SECRET;
  process.env.PARTNER_RESERVATIONS_DEMO_SECRET = "test-secret-for-demo-cookie-signing-only";
  t.after(() => { if (prior === undefined) delete process.env.PARTNER_RESERVATIONS_DEMO_SECRET; else process.env.PARTNER_RESERVATIONS_DEMO_SECRET = prior; });
  return row;
}

test("demo retry dengan key sama tidak menggandakan penggunaan", async (t) => {
  const row = isolatedDemo(t, "retry");
  const input = { reservationId: row.id, operation: "deposit", amount: "5000", description: "Menu", idempotencyKey: key };
  await mutateDemoDetail("owner", row, input);
  await mutateDemoDetail("owner", row, input);
  assert.equal((await readDemoDetail("owner", row)).usages.length, 3);
  assert.equal(reservationFinance(await readDemoDetail("owner", row)).remaining, 5_000);
  await assert.rejects(mutateDemoDetail("owner", row, { ...input, amount: "4000" }), /berbeda/);
});

test("dua request demo bersamaan tidak memakai saldo yang sama pada proses lokal", async (t) => {
  const row = isolatedDemo(t, "concurrent");
  const input = { reservationId: row.id, operation: "deposit", amount: "7000", description: "Menu", idempotencyKey: key };
  const results = await Promise.allSettled([mutateDemoDetail("owner", row, input), mutateDemoDetail("owner", row, { ...input, idempotencyKey: "22222222-2222-4222-8222-222222222222" })]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(reservationFinance(await readDemoDetail("owner", row)).remaining, 3_000);
});

test("penyelesaian demo idempoten, mempertahankan saldo, dan mengunci deposit", async (t) => {
  const row = isolatedDemo(t, "complete");
  const input = { reservationId: row.id, operation: "complete" };
  await mutateDemoDetail("owner", row, input);
  const completed = await readDemoDetail("owner", row);
  await mutateDemoDetail("owner", row, input);
  assert.equal(completed.status, "completed");
  assert.equal((await readDemoDetail("owner", row)).completedAt, completed.completedAt);
  assert.equal(reservationFinance(completed).remaining, 10_000);
  await assert.rejects(mutateDemoDetail("owner", row, { operation: "deposit", amount: "1000", description: "Menu", idempotencyKey: key }), /ditolak/);
});

test("cookie demo diubah browser tidak dipercaya dan konteks owner terpisah", async (t) => {
  const row = isolatedDemo(t, "cookie");
  await mutateDemoDetail("owner", row, { operation: "deposit", amount: "1000", description: "Menu", idempotencyKey: key });
  assert.equal(reservationFinance(await readDemoDetail("other-owner", row)).remaining, 10_000);
  const [name, value] = [...cookieJar][0];
  cookieJar.set(name, `fake.${value.split(".")[1]}`);
  await assert.rejects(readDemoDetail("owner", row), /tidak valid/);
});

test("complete yang mendahului request deposit paralel menolak pemakaian baru di demo lokal", async (t) => {
  const row = isolatedDemo(t, "complete-race");
  const results = await Promise.allSettled([
    mutateDemoDetail("owner", row, { operation: "complete" }),
    mutateDemoDetail("owner", row, { operation: "deposit", amount: "1000", description: "Menu", idempotencyKey: key }),
  ]);
  assert.equal(results[0].status, "fulfilled");
  assert.equal(results[1].status, "rejected");
  const latest = await readDemoDetail("owner", row);
  assert.equal(latest.status, "completed");
  assert.equal(reservationFinance(latest).remaining, 10_000);
});

function database(t, { status = "checked_in", foreign = false, deny = false, failAfterInsert = false } = {}) {
  const row = { id: key, cafe_id: foreign ? "cafe-b" : "cafe-a", booking_code: "TI-TEST", customer_name_snapshot: "Pemesan Snapshot", start_at: base.startAt,
    end_at: base.endAt, party_size: 2, status, deposit_total: 40_000, platform_fee: 1000, total_amount: 41_000 };
  const payment = { id: "payment", reservation_id: key, status: "succeeded", amount: 41_000, is_simulation: true, created_at: base.startAt };
  const usages = detail.usages.map((usage) => ({ id: usage.id, reservation_id: key, amount: usage.amount, description: usage.description, recorded_by: "owner", idempotency_key: usage.idempotencyKey, created_at: usage.createdAt }));
  const calls = [];
  let fail = failAfterInsert;
  globalThis.__detailDenied = deny;
  const oldFlag = process.env.PARTNER_RESERVATIONS_DEMO;
  delete process.env.PARTNER_RESERVATIONS_DEMO;
  globalThis.__detailClient = {
    auth: { getUser: async () => ({ data: { user: { id: "owner" } }, error: null }) },
    from(table) {
      const eq = [], range = [0, 499];
      const data = () => (table === "reservations" ? [row] : table === "payments" ? [payment] : table === "deposit_usages" ? usages : []).filter((item) => eq.every(([field, value]) => item[field] === value));
      const chain = { select() { return this; }, eq(field, value) { eq.push([field, value]); return this; }, order() { return this; }, gte() { return this; }, lt() { return this; }, range(first, last) { range[0] = first; range[1] = last; return this; },
        async maybeSingle() { return { data: table === "cafes" ? { id: "cafe-a", name: "Kafe", address: "" } : data()[0] ?? null, error: null }; },
        async returns() { return { data: data().slice(range[0], range[1] + 1), error: null }; } };
      return chain;
    },
    async rpc(name, args) {
      calls.push({ name, args });
      if (args.p_operation === "complete") { row.status = "completed"; row.completed_at ??= new Date().toISOString(); return { data: { ok: true }, error: null }; }
      const previous = usages.find((usage) => usage.idempotency_key === args.p_idempotency_key);
      if (previous) return { data: { ok: true, replayed: true }, error: null };
      usages.push({ id: "inserted", reservation_id: key, amount: args.p_amount, description: args.p_description, recorded_by: "owner", idempotency_key: args.p_idempotency_key, created_at: new Date().toISOString() });
      if (fail) { fail = false; return { data: null, error: { code: "connection_lost" } }; }
      return { data: { ok: true }, error: null };
    },
  };
  t.after(() => { globalThis.__detailClient = null; globalThis.__detailDenied = false; if (oldFlag === undefined) delete process.env.PARTNER_RESERVATIONS_DEMO; else process.env.PARTNER_RESERVATIONS_DEMO = oldFlag; });
  return { calls, usages };
}

test("Server Action mengambil ulang data dan hanya memanggil RPC tanpa mempercayai saldo/actor/cafe browser", async (t) => {
  const { calls } = database(t);
  const result = await mutatePartnerReservation({ reservationId: key, operation: "deposit", amount: "5000", description: " Menu ", idempotencyKey: key, remaining: 999999, recorded_by: "attacker", cafe_id: "cafe-b" });
  assert.equal(result.ok, true);
  assert.equal(calls[0].name, "partner_reservation_mutate");
  assert.deepEqual(calls[0].args, { p_reservation_id: key, p_operation: "deposit", p_amount: 5000, p_description: "Menu", p_idempotency_key: key });
});

test("retry setelah respons hilang memakai key yang sama dan tidak menambah row kedua pada RPC mock", async (t) => {
  const { calls, usages } = database(t, { failAfterInsert: true });
  const input = { reservationId: key, operation: "deposit", amount: "5000", description: "Menu", idempotencyKey: key };
  assert.equal((await mutatePartnerReservation(input)).ok, false);
  assert.equal((await mutatePartnerReservation(input)).ok, true);
  assert.equal(usages.length, 3);
  assert.equal(calls[0].args.p_idempotency_key, calls[1].args.p_idempotency_key);
});

test("Server Action menolak akses asing dan status lain sebelum RPC", async (t) => {
  const { calls } = database(t, { foreign: true });
  assert.equal((await mutatePartnerReservation({ reservationId: key, operation: "complete" })).ok, false);
  assert.equal(calls.length, 0);
});

test("Server Action menolak confirmed untuk deposit", async (t) => {
  const { calls } = database(t, { status: "confirmed" });
  assert.equal((await mutatePartnerReservation({ reservationId: key, operation: "deposit", amount: "1000", description: "Menu", idempotencyKey: key })).ok, false);
  assert.equal(calls.length, 0);
});

test("Server Action tetap memakai auth guard", async (t) => {
  const { calls } = database(t, { deny: true });
  await assert.rejects(mutatePartnerReservation({ reservationId: key, operation: "complete" }), /DENIED/);
  assert.equal(calls.length, 0);
});

test("selesai di server menutup penggunaan berikutnya dan aman untuk repeat", async (t) => {
  database(t);
  assert.equal((await mutatePartnerReservation({ reservationId: key, operation: "complete" })).ok, true);
  assert.equal((await mutatePartnerReservation({ reservationId: key, operation: "complete" })).ok, true);
  assert.equal((await mutatePartnerReservation({ reservationId: key, operation: "deposit", amount: "1000", description: "Menu", idempotencyKey: key })).ok, false);
});

test("status selesai demo juga terlihat saat kembali ke sumber daftar", async (t) => {
  database(t);
  const env = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  process.env.PARTNER_RESERVATIONS_DEMO = "true";
  t.after(() => { if (env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = env; });
  const context = await getPartnerReservationsContext();
  const row = makePartnerReservationsDemo(context.cafe.id)[0];
  const oldSecret = process.env.PARTNER_RESERVATIONS_DEMO_SECRET;
  process.env.PARTNER_RESERVATIONS_DEMO_SECRET = "test-secret-for-demo-cookie-signing-only";
  t.after(() => { if (oldSecret === undefined) delete process.env.PARTNER_RESERVATIONS_DEMO_SECRET; else process.env.PARTNER_RESERVATIONS_DEMO_SECRET = oldSecret; });
  await mutateDemoDetail(context.userId, row, { operation: "complete" });
  const result = await getPartnerReservations(context, parseReservationFilters({}));
  assert.equal(result.rows.find((entry) => entry.id === row.id).status, "completed");
});

test("kontrak SQL: satu kunci baris sebelum saldo/insert, idempotensi, dan otorisasi di database", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/202612030001_partner_reservation_mutations.sql", import.meta.url), "utf8");
  assert.ok(sql.indexOf("for update of r") < sql.indexOf("sum(d.amount)"));
  assert.ok(sql.indexOf("for update of r") < sql.indexOf("insert into public.deposit_usages"));
  assert.match(sql, /unique index[\s\S]*reservation_id, idempotency_key/);
  assert.match(sql, /c\.partner_id = v_actor/);
  assert.match(sql, /pr\.is_active is true/);
  assert.match(sql, /revoke insert, update, delete/);
  assert.match(sql, /status = 'completed', completed_at = v_completed/);
});
