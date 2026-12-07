import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, next) {
  if (specifier === "next/headers") return next("data:text/javascript,export async function cookies(){return {get:()=>undefined,set:()=>{}}}", context);
  if (specifier === "server-only") return next("data:text/javascript,export%20%7B%7D", context);
  if (specifier === "@/lib/supabase/server") return next("data:text/javascript,export async function createServerSupabaseClient(){return globalThis.__partnerClient ?? null}", context);
  if (specifier === "next/navigation") return next("data:text/javascript,export function redirect(url){throw new Error('REDIRECT:'+url)}", context);
  if (specifier.startsWith("@/")) return next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if (specifier === "./roles" && context.parentURL?.endsWith("/guards.ts")) return next(new URL("./roles.ts", context.parentURL).href, context);
  return next(specifier, context);
} });

const { parseReservationFilters, wibDate, wibDayBounds, selectReservations, reservationListHref, reservationDetailHref, reservationStatuses } = await import("../lib/mitra/reservation-filters.ts");
const { makePartnerReservationsDemo, partnerReservationsDemoEnabled } = await import("../lib/mitra/reservations-demo.ts");
const { getPartnerReservationsContext, getPartnerReservations, getPartnerReservationDetail } = await import("../lib/mitra/reservations-data.ts");
const { requireRole } = await import("../lib/auth/guards.ts");
const now = new Date("2026-12-03T18:00:00Z"); // Already 4 December in WIB.
const base = parseReservationFilters({}, now);
const demo = makePartnerReservationsDemo("cafe-a", now);
const uuid = "11111111-1111-4111-8111-111111111111";

function dbRow(overrides = {}) {
  return { id: uuid, cafe_id: "cafe-a", booking_code: "TI-TEST-001", customer_name_snapshot: "Nama Snapshot",
    start_at: "2026-12-04T07:00:00Z", end_at: "2026-12-04T09:00:00Z", party_size: 2, status: "confirmed", ...overrides };
}

function mockClient(t, { user = { id: "partner-a" }, role = "mitra", active = true, cafe = { id: "cafe-a", name: "Kafe Akun", address: "Jatinangor" }, rows = [], errorTable = "", forceWrongCafe = false } = {}) {
  const previous = globalThis.__partnerClient;
  const previousFlag = process.env.PARTNER_RESERVATIONS_DEMO;
  delete process.env.PARTNER_RESERVATIONS_DEMO;
  const calls = [];
  const client = { auth: { getUser: async () => ({ data: { user }, error: null }) }, from(table) {
    const call = { table, eq: [], order: [], range: null };
    calls.push(call);
    const chain = {
      select(columns) { call.columns = columns; return this; },
      eq(key, value) { call.eq.push([key, value]); return this; },
      gte(key, value) { call.gte = [key, value]; return this; },
      lt(key, value) { call.lt = [key, value]; return this; },
      order(key) { call.order.push(key); return this; },
      range(first, last) { call.range = [first, last]; return this; },
      async returns() {
        if (errorTable === table) return { data: null, error: { message: "Query failed" } };
        let data = rows.filter((row) => call.eq.every(([key, value]) => row[key] === value));
        if (call.gte) data = data.filter((row) => Date.parse(row[call.gte[0]]) >= Date.parse(call.gte[1]));
        if (call.lt) data = data.filter((row) => Date.parse(row[call.lt[0]]) < Date.parse(call.lt[1]));
        data.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at) || a.id.localeCompare(b.id));
        if (call.range) data = data.slice(call.range[0], call.range[1] + 1);
        return { data, error: null };
      },
      async maybeSingle() {
        if (errorTable === table) return { data: null, error: { message: "Query failed" } };
        if (table === "profiles") return { data: { full_name: "Pemilik Akun", role, is_active: active }, error: null };
        if (table === "cafes") return { data: cafe, error: null };
        const data = forceWrongCafe ? rows[0] : rows.find((row) => call.eq.every(([key, value]) => row[key] === value));
        return { data: data ?? null, error: null };
      },
    };
    return chain;
  } };
  globalThis.__partnerClient = client;
  t.after(() => {
    globalThis.__partnerClient = previous;
    if (previousFlag === undefined) delete process.env.PARTNER_RESERVATIONS_DEMO;
    else process.env.PARTNER_RESERVATIONS_DEMO = previousFlag;
  });
  return { client, calls };
}

test("tanggal default WIB dan batas hari eksklusif", () => {
  assert.equal(base.date, "2026-12-04");
  assert.equal(wibDate(now), base.date);
  assert.deepEqual(wibDayBounds(base.date), { start: "2026-12-03T17:00:00.000Z", end: "2026-12-04T17:00:00.000Z" });
});

test("validasi tanggal, status, halaman, dan parameter berulang", () => {
  for (const page of ["-1", "0", "NaN", "1.2", "999999999999999999999"]) assert.equal(parseReservationFilters({ page }, now).page, 1);
  assert.deepEqual(parseReservationFilters({ date: "2026-02-30", status: "__proto__", q: ["a", "b"] }, now), base);
  assert.equal(parseReservationFilters({ date: "2024-02-29", page: "2", status: "expired" }, now).date, "2024-02-29");
});

test("fixture deterministik: 12 hari ini, 5 confirmed, 3 checked_in, 8 kursi", () => {
  assert.deepEqual(makePartnerReservationsDemo("cafe-a", now), demo);
  assert.ok(demo.every((row) => row.isDemo && row.cafeId === "cafe-a"));
  assert.deepEqual(selectReservations(demo, base).summary, { total: 12, confirmed: 5, checkedIn: 3, occupiedSeats: 8 });
  assert.equal(demo.length, 16);
});

test("pencarian nama/kode case insensitive dan kombinasi status/tanggal", () => {
  assert.equal(selectReservations(demo, { ...base, q: "kAyLa" }).total, 1);
  assert.equal(selectReservations(demo, { ...base, q: demo[0].code.toLowerCase() }).total, 1);
  assert.equal(selectReservations(demo, { ...base, q: "dimas", status: "confirmed" }).total, 1);
  assert.equal(selectReservations(demo, { ...base, q: "dimas", status: "checked_in" }).total, 0);
  assert.equal(selectReservations(demo, { ...base, date: "2026-12-03" }).total, 2);
  assert.equal(selectReservations(demo, { ...base, date: "2026-12-05" }).total, 2);
});

test("ringkasan tidak berubah karena pencarian/status/page dan completed tidak dihitung kursinya", () => {
  const selected = selectReservations(demo, { ...base, q: "tidak ada", status: "cancelled", page: 3 });
  assert.equal(selected.total, 0);
  assert.deepEqual(selected.summary, selectReservations(demo, base).summary);
  assert.equal(selected.summary.occupiedSeats, 8);
});

test("pagination empat baris, rentang akurat, batas page dan empty state", () => {
  const first = selectReservations(demo, base), second = selectReservations(demo, { ...base, page: 2 });
  assert.equal(first.rows.length, 4);
  assert.deepEqual([first.first, first.last, first.pageCount], [1, 4, 3]);
  assert.deepEqual([second.first, second.last], [5, 8]);
  assert.equal(new Set([...first.rows, ...second.rows].map((row) => row.id)).size, 8);
  assert.equal(selectReservations(demo, { ...base, page: 999 }).page, 3);
  assert.deepEqual([selectReservations([], base).first, selectReservations([], base).last], [0, 0]);
});

test("tie-breaker ID dan timestamp timezone berbeda tetap diurutkan benar", () => {
  const rows = [{ ...demo[0], id: "b", startAt: "2026-12-03T17:00:00+00:00" }, { ...demo[0], id: "a", startAt: "2026-12-04T00:00:00+07:00" }, { ...demo[0], id: "outside", startAt: "2026-12-04T17:00:00Z" }];
  assert.deepEqual(selectReservations(rows, base).rows.map((row) => row.id), ["a", "b"]);
});

test("detail dan tautan kembali mempertahankan semua filter serta page", () => {
  const filters = { ...base, q: "Dimas & teman", status: "confirmed", page: 2 };
  const detail = reservationDetailHref(uuid, filters);
  const query = Object.fromEntries(new URL(detail, "https://local.invalid").searchParams);
  assert.deepEqual(parseReservationFilters(query, now), filters);
  assert.equal(reservationListHref(filters), `/mitra/reservasi?${detail.split("?")[1]}`);
});

test("demo default mati dan tidak dapat aktif di production", () => {
  assert.equal(partnerReservationsDemoEnabled({ NODE_ENV: "development" }), false);
  assert.equal(partnerReservationsDemoEnabled({ PARTNER_RESERVATIONS_DEMO: "false", NODE_ENV: "development" }), false);
  assert.equal(partnerReservationsDemoEnabled({ PARTNER_RESERVATIONS_DEMO: "true", NODE_ENV: "production" }), false);
  assert.equal(partnerReservationsDemoEnabled({ PARTNER_RESERVATIONS_DEMO: "true", NODE_ENV: "development", VERCEL_ENV: "production" }), false);
  assert.equal(partnerReservationsDemoEnabled({ PARTNER_RESERVATIONS_DEMO: "true", NODE_ENV: "production", VERCEL_ENV: "preview" }), true);
  assert.equal(partnerReservationsDemoEnabled({ PARTNER_RESERVATIONS_DEMO: "true", NODE_ENV: "development" }), true);
});

test("semua label status mempertahankan nilai database", () => {
  assert.equal(Object.keys(reservationStatuses).length, 7);
  assert.equal(reservationStatuses.checked_in, "Sedang di kafe");
  assert.equal(reservationStatuses.pending_payment, "Menunggu bayar");
});

test("auth guard menolak tamu sebelum membaca reservasi", async (t) => {
  const { calls } = mockClient(t, { user: null });
  await assert.rejects(requireRole("mitra", "/mitra/reservasi"), /REDIRECT:\/login/);
  assert.equal(calls.length, 0);
  assert.equal((await getPartnerReservationsContext()).status, "error");
});

test("auth guard menolak role lain dan akun nonaktif", async (t) => {
  mockClient(t, { role: "pengguna" });
  await assert.rejects(requireRole("mitra", "/mitra/reservasi"), /REDIRECT:\/$/);
});

test("auth guard menolak akun nonaktif", async (t) => {
  mockClient(t, { active: false });
  await assert.rejects(requireRole("mitra", "/mitra/reservasi"), /akun-tidak-aktif/);
});

test("kafe dicari berdasarkan ID pemilik sesi dan snapshot jadi nama pemesan", async (t) => {
  const { calls } = mockClient(t, { rows: [dbRow(), dbRow({ id: "other", cafe_id: "cafe-b" })] });
  const profile = await requireRole("mitra", "/mitra/reservasi");
  assert.equal(profile.fullName, "Pemilik Akun");
  const context = await getPartnerReservationsContext();
  assert.equal(context.status, "ready");
  assert.deepEqual(calls.find((call) => call.table === "cafes").eq, [["partner_id", "partner-a"]]);
  const result = await getPartnerReservations(context, base);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].customerName, "Nama Snapshot");
  assert.equal(result.rows[0].isDemo, false);
  const query = calls.find((call) => call.table === "reservations");
  assert.deepEqual(query.eq, [["cafe_id", "cafe-a"]]);
  assert.deepEqual(query.order, ["start_at", "id"]);
  assert.deepEqual(query.gte, ["start_at", wibDayBounds(base.date).start]);
  assert.deepEqual(query.lt, ["start_at", wibDayBounds(base.date).end]);
  assert.ok(query.columns.includes("customer_name_snapshot"));
  assert.ok(!query.columns.includes("profiles"));
});

test("snapshot kosong memakai Pemesan", async (t) => {
  mockClient(t, { rows: [dbRow({ customer_name_snapshot: "   " })] });
  const context = await getPartnerReservationsContext();
  assert.equal((await getPartnerReservations(context, base)).rows[0].customerName, "Pemesan");
});

test("data aktual kosong tidak berubah menjadi simulasi", async (t) => {
  mockClient(t);
  const context = await getPartnerReservationsContext();
  assert.equal(context.isDemo, false);
  assert.deepEqual(await getPartnerReservations(context, base), { status: "ok", rows: [] });
});

test("error query tetap error, bukan data kosong atau fixture", async (t) => {
  mockClient(t, { errorTable: "reservations" });
  const context = await getPartnerReservationsContext();
  assert.deepEqual(await getPartnerReservations(context, base), { status: "error" });
  assert.deepEqual(await getPartnerReservationDetail(context, uuid), { status: "error" });
});

test("kafe belum terhubung dan error kafe berbeda", async (t) => {
  mockClient(t, { cafe: null });
  assert.equal((await getPartnerReservationsContext()).status, "no-cafe");
});

test("error lookup kafe tidak dianggap kafe belum terhubung", async (t) => {
  mockClient(t, { errorTable: "cafes" });
  assert.equal((await getPartnerReservationsContext()).status, "error");
});

test("detail memeriksa ID dan cafe_id; ID asing/tidak valid tidak bocor", async (t) => {
  const { calls } = mockClient(t, { rows: [dbRow({ cafe_id: "cafe-b" })] });
  const context = await getPartnerReservationsContext();
  assert.deepEqual(await getPartnerReservationDetail(context, uuid), { status: "ok", reservation: null });
  const query = calls.find((call) => call.table === "reservations");
  assert.deepEqual(query.eq, [["id", uuid], ["cafe_id", "cafe-a"]]);
  assert.deepEqual(await getPartnerReservationDetail(context, "invalid"), { status: "ok", reservation: null });
});

test("detail milik kafe sendiri terbaca dari sumber aktual", async (t) => {
  mockClient(t, { rows: [dbRow()] });
  const context = await getPartnerReservationsContext();
  const result = await getPartnerReservationDetail(context, uuid);
  assert.equal(result.reservation.customerName, "Nama Snapshot");
  assert.equal(result.reservation.isDemo, false);
});

test("pertahanan tambahan menolak baris asing sekalipun client mengembalikannya", async (t) => {
  mockClient(t, { rows: [dbRow({ cafe_id: "cafe-b" })], forceWrongCafe: true });
  const context = await getPartnerReservationsContext();
  assert.equal((await getPartnerReservationDetail(context, uuid)).reservation, null);
});

test("ringkasan membaca seluruh batch di atas batas 500 baris", async (t) => {
  mockClient(t, { rows: Array.from({ length: 501 }, (_, i) => dbRow({ id: String(i).padStart(8, "0") })) });
  const context = await getPartnerReservationsContext();
  const result = await getPartnerReservations(context, base);
  assert.equal(result.rows.length, 501);
  assert.equal(selectReservations(result.rows, base).summary.confirmed, 501);
});

test("mode demo tetap membutuhkan sesi dan kafe serta detail konsisten", async (t) => {
  const oldEnvironment = process.env.VERCEL_ENV;
  t.after(() => { if (oldEnvironment === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = oldEnvironment; });
  const { calls } = mockClient(t, { errorTable: "reservations" });
  process.env.VERCEL_ENV = "preview";
  process.env.PARTNER_RESERVATIONS_DEMO = "true";
  const context = await getPartnerReservationsContext();
  assert.equal(context.isDemo, true);
  const result = await getPartnerReservations(context, parseReservationFilters({}));
  const row = result.rows[0];
  assert.equal((await getPartnerReservationDetail(context, row.id)).reservation.id, row.id);
  assert.equal((await getPartnerReservationDetail(context, row.id)).reservation.status, row.status);
  assert.equal(calls.filter((call) => call.table === "reservations").length, 0);
  assert.equal((await getPartnerReservationDetail({ ...context, cafe: { ...context.cafe, id: "cafe-b" } }, row.id)).reservation, null);
});
