import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

// Match the app's TypeScript path alias when running directly with Node's test runner.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return nextResolve("data:text/javascript,export%20%7B%7D", context);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { filterCafeListings: applyFilters } = await import("../lib/cafe-search-filter.ts");
const { sortCafeListings } = await import("../lib/cafe-search-sort.ts");
const { demoPlaceFilterOptions, getDemoPlaceListings } = await import("../lib/demo-place-search.ts");
const { makeFilterOptions, displayFacilityName, uniqueDisplayFacilities } = await import("../lib/cafe-facilities.ts");
const { getActiveCafeListings } = await import("../lib/cafe-search-data.ts");

function filterCafeListings(cafes, query, selected, options = makeFilterOptions(cafes.flatMap((cafe) => cafe.facilities))) {
  return applyFilters(cafes, query, selected, options);
}

const cafes = [
  { name: "Kafe Nusa", address: "Jl. Raya Jatinangor", facilities: [{ id: "wifi-master-1", name: "Wi-Fi" }, { id: "plug-master", name: "Stop Kontak" }] },
  { name: "Ruang Teduh", address: "Ciseke, Jatinangor", facilities: [{ id: "wifi-master-2", name: "WiFi" }] },
  { name: "Sudut Sore", address: "Caringin", facilities: [{ id: "plug-master", name: "Colokan" }] },
];

// Shape of the supplied active master: 17 rows, 13 distinct facility types.
const masterNames = [
  "Wi-Fi", "Colokan", "Stop Kontak", "Musala", "Musholla", "Indoor",
  "Tempat Duduk Indoor", "Outdoor", "Tempat Duduk Outdoor", "Smoking area",
  "AC", "Area Parkir", "Ruang Meeting", "Toilet", "Live Music", "Board Game", "Televisi",
];
const master = masterNames.map((name, index) => ({ id: `master-${index}`, name, iconKey: "shared-icon" }));
const masterOptions = makeFilterOptions(master);
const option = (label) => masterOptions.find((entry) => entry.label === label);
const facility = (name) => master.find((entry) => entry.name === name);
const cafe = (name, names) => ({ name, address: "Jatinangor", facilities: names.map(facility) });
const matches = (cafes, labels) => applyFilters(cafes, "", labels.map((label) => option(label).key), masterOptions);

test("17 master aktif membentuk 13 opsi dengan semua ID anggota dan tanpa penggabungan icon_key", () => {
  assert.equal(masterOptions.length, 13);
  for (const [label, aliases] of [
    ["Colokan", ["Colokan", "Stop Kontak"]],
    ["Musala", ["Musala", "Musholla"]],
    ["Indoor", ["Indoor", "Tempat Duduk Indoor"]],
    ["Outdoor", ["Outdoor", "Tempat Duduk Outdoor"]],
  ]) {
    assert.deepEqual(option(label).facilityIds, aliases.map((name) => facility(name).id));
  }
  assert.deepEqual(new Set(masterOptions.map(({ label }) => label)), new Set([
    "Wi-Fi", "Colokan", "Musala", "Indoor", "Outdoor", "Smoking area", "AC",
    "Area Parkir", "Ruang Meeting", "Toilet", "Live Music", "Board Game", "Televisi",
  ]));
  assert.equal(masterOptions.flatMap(({ facilityIds }) => facilityIds).length, 17);
});

test("Stop Kontak cocok saat Colokan dipilih", () => {
  const data = [cafe("Alias", ["Stop Kontak"]), cafe("Tanpa", [])];
  assert.deepEqual(matches(data, ["Colokan"]).map(({ name }) => name), ["Alias"]);
});

test("Musholla cocok saat Musala dipilih", () => {
  assert.equal(matches([cafe("Alias", ["Musholla"])], ["Musala"]).length, 1);
});

test("alias Tempat Duduk Indoor dan Outdoor cocok dengan kelompoknya", () => {
  const data = [cafe("Dalam", ["Tempat Duduk Indoor"]), cafe("Luar", ["Tempat Duduk Outdoor"])];
  assert.deepEqual(matches(data, ["Indoor"]).map(({ name }) => name), ["Dalam"]);
  assert.deepEqual(matches(data, ["Outdoor"]).map(({ name }) => name), ["Luar"]);
});

test("dua ID alias tidak menduplikasi opsi, badge, atau hasil kafe", () => {
  const data = [cafe("Dua alias", ["Colokan", "Stop Kontak", "Musala", "Musholla"])];
  assert.equal(makeFilterOptions(data[0].facilities).length, 2);
  assert.equal(matches(data, ["Colokan", "Musala"]).length, 1);
  assert.deepEqual(uniqueDisplayFacilities(data[0].facilities).map(({ name }) => displayFacilityName(name)), ["Colokan", "Musala"]);
  assert.equal(data[0].facilities.length, 4);
  const duplicateRowOptions = makeFilterOptions([...master, master[1]]);
  assert.deepEqual(duplicateRowOptions, masterOptions);
});

test("OR dalam kelompok dan AND antar kelompok: Colokan + AC", () => {
  const data = [cafe("Cocok", ["Stop Kontak", "AC"]), cafe("Colokan saja", ["Colokan"]), cafe("AC saja", ["AC"])];
  assert.deepEqual(matches(data, ["Colokan", "AC"]).map(({ name }) => name), ["Cocok"]);
});

test("pencocokan memakai ID, bukan kesamaan nama atau icon", () => {
  const data = [{ name: "ID berbeda", address: "", facilities: [{ id: "bukan-id-master", name: "Stop Kontak", iconKey: "shared-icon" }] }];
  assert.deepEqual(matches(data, ["Colokan"]), []);
});

test("fasilitas di luar tiga badge pertama tetap bisa difilter", () => {
  const data = [cafe("Lengkap", ["Wi-Fi", "Colokan", "Indoor", "Musala", "Outdoor", "AC"])];
  assert.equal(matches(data, ["AC", "Musala"]).length, 1);
});

test("fasilitas baru di luar daftar lama mendapat opsi dan dapat difilter", () => {
  const newFacility = { id: "id-baru-dari-query", name: "Akses Kursi Roda", iconKey: "shared-icon" };
  const options = makeFilterOptions([...master, newFacility]);
  const newOption = options.find(({ label }) => label === newFacility.name);
  assert.equal(options.length, 14);
  assert.deepEqual(newOption.facilityIds, [newFacility.id]);
  const data = [{ name: "Aksesibel", address: "", facilities: [newFacility] }, cafe("Lain", ["AC"])];
  assert.deepEqual(applyFilters(data, "", [newOption.key], options).map(({ name }) => name), ["Aksesibel"]);
});

test("tanpa pilihan fasilitas tidak membatasi hasil termasuk kafe tanpa fasilitas", () => {
  const data = [cafe("Kosong", []), cafe("Lengkap", ["AC", "Stop Kontak"])];
  assert.deepEqual(applyFilters(data, "", [], masterOptions), data);
  assert.deepEqual(applyFilters(data, "", [], []), data);
});

test("normalisasi label bersama konsisten termasuk spasi dan Musala", () => {
  for (const name of ["Musala", "Musholla", "Mushola", "  MUSHOLLA  "]) assert.equal(displayFacilityName(name), "Musala");
  assert.equal(displayFacilityName(" Stop   Kontak "), "Colokan");
  assert.equal(displayFacilityName("Tempat Duduk Indoor"), "Indoor");
  assert.equal(displayFacilityName("Tempat Duduk Outdoor"), "Outdoor");
  assert.equal(displayFacilityName("Televisi"), "Televisi");
});

test("pencarian dan AND fasilitas tetap dapat dipakai bersamaan", () => {
  const data = [cafe("Nusa", ["Stop Kontak", "AC"]), cafe("Teduh", ["Colokan", "AC"])];
  assert.deepEqual(applyFilters(data, " nUsA ", [option("Colokan").key, option("AC").key], masterOptions).map(({ name }) => name), ["Nusa"]);
  assert.deepEqual(applyFilters(data, "", ["kelompok-tidak-dikenal"], masterOptions), []);
});

function mockDatabase(t, tables) {
  const originalFetch = globalThis.fetch;
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://facilities-test.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-public-key";
  const calls = [];
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    assert.equal(url.hostname, "facilities-test.invalid");
    calls.push(url);
    const table = url.pathname.split("/").at(-1);
    return Response.json(tables[table] ?? []);
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = oldKey;
  });
  return calls;
}

const masterRows = master.map(({ id, name, iconKey }) => ({ id, name, icon_key: iconKey }));

test("query mengambil semua master aktif walau belum ada kafe aktif", async (t) => {
  const calls = mockDatabase(t, { cafes: [], facilities: masterRows });
  const result = await getActiveCafeListings();
  assert.equal(result.status, "ok");
  assert.equal(result.data.filterOptions.length, 13);
  assert.deepEqual(result.data.cafes, []);
  const facilityQuery = calls.find((url) => url.pathname.endsWith("/facilities"));
  assert.equal(facilityQuery.searchParams.get("is_active"), "eq.true");
  assert.equal(facilityQuery.searchParams.get("limit"), null);
});

test("query mempertahankan seluruh relasi fasilitas untuk filter berbasis ID", async (t) => {
  const relations = ["Wi-Fi", "Stop Kontak", "Musholla", "Tempat Duduk Indoor", "Tempat Duduk Outdoor", "AC"];
  const calls = mockDatabase(t, {
    cafes: [{ id: "cafe-query", name: "Kafe Database", description: "", address: "Jatinangor", maps_url: null, photo_url: null, updated_at: "2026-12-03T00:00:00Z" }],
    facilities: masterRows,
    cafe_facilities: relations.map((name) => ({ cafe_id: "cafe-query", facility_id: facility(name).id })),
  });
  const result = await getActiveCafeListings();
  assert.equal(result.status, "ok");
  assert.equal(result.data.cafes[0].facilities.length, relations.length);
  const selected = result.data.filterOptions.filter(({ label }) => ["Colokan", "Musala", "Indoor", "Outdoor", "AC"].includes(label));
  assert.equal(applyFilters(result.data.cafes, "", selected.map(({ key }) => key), result.data.filterOptions).length, 1);
  const linkQuery = calls.find((url) => url.pathname.endsWith("/cafe_facilities"));
  assert.equal(linkQuery.searchParams.get("select"), "cafe_id,facility_id");
  assert.equal(linkQuery.searchParams.get("limit"), null);
});

test("mencari nama kafe tanpa membedakan huruf besar kecil", () => {
  assert.deepEqual(filterCafeListings(cafes, "kAfE nUsA", []).map((cafe) => cafe.name), ["Kafe Nusa"]);
});

test("mencari lokasi", () => {
  assert.deepEqual(filterCafeListings(cafes, "Jatinangor", []).map((cafe) => cafe.name), ["Kafe Nusa", "Ruang Teduh"]);
});

test("menggabungkan beberapa fasilitas dengan aturan semua harus tersedia", () => {
  assert.deepEqual(filterCafeListings(cafes, "", ["wifi", "colokan"]).map((cafe) => cafe.name), ["Kafe Nusa"]);
});

test("mencocokkan alias fasilitas walau ID master fasilitas berbeda", () => {
  const cafeWithDifferentIds = [{
    name: "Kopi Setia",
    address: "Sayang, Jatinangor",
    facilities: [
      { id: "wifi-alias", name: "WiFi" },
      { id: "musala-alias", name: "Musala" },
      { id: "outdoor-alias", name: "Tempat Duduk Outdoor" },
    ],
  }];
  assert.deepEqual(
    filterCafeListings(cafeWithDifferentIds, "", ["wifi", "musala", "outdoor"]).map((cafe) => cafe.name),
    ["Kopi Setia"],
  );
});

test("mengembalikan hasil kosong saat tidak ada kecocokan", () => {
  assert.deepEqual(filterCafeListings(cafes, "tidak ada", []), []);
});

test("mengurutkan nama dan kursi tersedia", () => {
  assert.deepEqual(sortCafeListings(cafes, "name").map((cafe) => cafe.name), ["Kafe Nusa", "Ruang Teduh", "Sudut Sore"]);
  const withCapacity = [
    { name: "Sedikit", address: "A", updatedAt: "2026-11-25T00:00:00Z", facilities: [], capacity: { walkInQuota: 5, walkInOccupied: 4 } },
    { name: "Banyak", address: "B", updatedAt: "2026-11-25T00:00:00Z", facilities: [], capacity: { walkInQuota: 8, walkInOccupied: 1 } },
  ];
  assert.deepEqual(sortCafeListings(withCapacity, "seats").map((cafe) => cafe.name), ["Banyak", "Sedikit"]);
});

test("data simulasi menyediakan seluruh filter dengan status, foto, kursi, dan waktu pembaruan", () => {
  const { cafes: demoCafes, filterOptions } = getDemoPlaceListings();
  assert.equal(demoPlaceFilterOptions.length, 6);
  assert.equal(filterOptions.length, 6);
  assert.equal(demoCafes.length, 6);
  assert.ok(demoCafes.every((cafe) => cafe.photoUrl && cafe.capacity && cafe.updatedAt && typeof cafe.isOpen === "boolean"));
});

test("data kafe tetap muncul untuk dua atau lebih fasilitas yang cocok", () => {
  const { cafes: demoCafes } = getDemoPlaceListings();
  assert.deepEqual(
    filterCafeListings(demoCafes, "", ["wifi", "musala"]).map((cafe) => cafe.name),
    ["Kopi Halaman", "Titik Temu"],
  );
  assert.deepEqual(
    filterCafeListings(demoCafes, "", ["wifi", "colokan", "indoor"]).map((cafe) => cafe.name),
    ["Kafe Nusa", "Ruang Teduh", "Kopi Halaman", "Titik Temu", "Sela Kopi"],
  );
});
