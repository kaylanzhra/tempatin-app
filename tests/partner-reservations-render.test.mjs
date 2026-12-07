import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = new URL("../", import.meta.url);
const dataModule = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/navigation") return next(dataModule("export function useRouter(){return {refresh(){}}}"), context);
    if (specifier === "@/app/mitra/reservasi/[id]/actions") return next(dataModule("export async function mutatePartnerReservation(){return {ok:false,message:'Pratinjau visual'}}"), context);
    if (specifier === "server-only") return next(dataModule("export {}"), context);
    if (specifier.endsWith(".module.css")) return next(dataModule("export default new Proxy({}, {get: (_, key) => String(key)})"), context);
    if (specifier === "next/link") return next(dataModule(`import React from ${JSON.stringify(import.meta.resolve("react"))}; export default function Link({href,children,...props}){return React.createElement('a',{href,...props},children)}`), context);
    if (specifier === "next/image") {
      const logo = `data:image/png;base64,${fs.readFileSync(new URL("public/images/tempatin-logo.png", root)).toString("base64")}`;
      return next(dataModule(`import React from ${JSON.stringify(import.meta.resolve("react"))}; export default function Image({alt,width,height}){return React.createElement('img',{src:${JSON.stringify(logo)},alt,width,height})}`), context);
    }
    if (specifier === "@/components/auth/logout-button") return next(dataModule(`import React from ${JSON.stringify(import.meta.resolve("react"))}; export function LogoutButton({children,className}){return React.createElement('button',{className,type:'button'},children)}`), context);
    if (specifier.startsWith("@/")) {
      const path = specifier.slice(2);
      const extension = fs.existsSync(new URL(`${path}.tsx`, root)) ? ".tsx" : ".ts";
      return next(new URL(path + extension, root).href, context);
    }
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const path = new URL(`${specifier}.tsx`, context.parentURL);
      if (fs.existsSync(path)) return next(path.href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:") && url.endsWith(".tsx")) {
      const source = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
      return { format: "module", source, shortCircuit: true };
    }
    return next(url, context);
  },
});

const { ReservationWorkspace, ReservationListView, ReservationDetailView, ReservationState } = await import("../components/mitra/reservation-views.tsx");
const { makePartnerReservationsDemo, makeDemoReservationDetail } = await import("../lib/mitra/reservations-demo.ts");
const { parseReservationFilters, selectReservations, reservationListHref } = await import("../lib/mitra/reservation-filters.ts");
const now = new Date("2026-12-04T00:00:00+07:00");
const rows = makePartnerReservationsDemo("cafe-preview", now);

export function renderReservationPreview(query = {}, id = null, state = null) {
  const filters = parseReservationFilters(query, now);
  const reservation = id ? rows.find((row) => row.id === id) : null;
  const view = state ? React.createElement(ReservationState, { kind: state }) : reservation
    ? React.createElement(ReservationDetailView, { reservation: makeDemoReservationDetail(reservation), cafeName: "Kafe Nusa", backHref: reservationListHref(filters) })
    : React.createElement(ReservationListView, { filters, data: selectReservations(rows, filters) });
  const html = renderToStaticMarkup(React.createElement(ReservationWorkspace, { cafeName: "Kafe Nusa", fullName: "Pemilik Kafe", isDemo: true }, view));
  return html;
}

test("render daftar menampilkan ringkasan, empat detail, filter GET, dan satu sidebar aktif", () => {
  const html = renderReservationPreview();
  assert.match(html, /<strong>12<\/strong>/);
  assert.match(html, /Total 8 kursi terpakai/);
  assert.match(html, /Menampilkan 1–4 dari 12 reservasi/);
  assert.equal((html.match(/aria-label="Lihat detail /g) ?? []).length, 4);
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(html, /href="\/mitra\/reservasi"[^>]*aria-current="page"/);
  assert.match(html, /<form[^>]*action="\/mitra\/reservasi"[^>]*method="get"/);
  assert.ok(!html.includes('name="page"')); // New filter submission starts from page one.
  assert.match(html, /Data simulasi/);
  assert.match(html, /Kafe Nusa/);
});

test("render pagination dan detail mempertahankan parameter daftar", () => {
  const query = { date: "2026-12-04", status: "confirmed", page: "2" };
  assert.match(renderReservationPreview(query), /Menampilkan 5–5 dari 5 reservasi/);
  const html = renderReservationPreview(query, rows[1].id);
  assert.match(html, /Dimas Pratama/);
  assert.match(html, /status=confirmed&amp;page=2/);
  assert.match(html, /Kembali ke daftar reservasi/);
  assert.ok(!html.includes("Batalkan reservasi"));
});

test("render empty dan error dipisahkan secara jelas", () => {
  assert.match(renderReservationPreview({ date: "2026-12-10" }), /Belum ada reservasi\./);
  assert.match(renderReservationPreview({ q: "tidak ada" }), /Tidak ada reservasi yang cocok/);
  assert.match(renderReservationPreview({}, null, "error"), /role="alert"/);
  assert.match(renderReservationPreview({}, null, "no-cafe"), /Belum ada kafe yang terhubung/);
});

test("detail menampilkan snapshot, saldo, riwayat, dan dialog tindakan sesuai status", () => {
  const html = renderReservationPreview({}, rows[0].id);
  assert.match(html, /Detail Reservasi/);
  assert.match(html, /Periksa kunjungan dan catat penggunaan deposit di kafe/);
  assert.match(html, /Biaya platform tidak masuk deposit menu/);
  assert.match(html, /Total dibayar/);
  assert.match(html, /Rp\s*(?:&#xA0;)?10\.000/);
  assert.match(html, /Pembelian menu pertama/);
  assert.match(html, /Catat Penggunaan Deposit/);
  assert.match(html, /<dialog/);
  assert.match(html, /Selesaikan Kunjungan/);
  const unpaid = renderReservationPreview({}, rows[3].id);
  assert.match(unpaid, /Total tagihan/);
  assert.ok(!unpaid.includes('>Catat Penggunaan Deposit</button>'));
});

// Optional local visual fixture, without adding a route or bypass to the application.
if (process.env.PARTNER_RESERVATIONS_RENDER_PREVIEW === "true") {
  const http = await import("node:http");
  const css = ["components/mitra/mitra-dashboard.module.css", "components/mitra/reservations.module.css", "components/mitra/reservation-detail.module.css"].map((path) => fs.readFileSync(new URL(path, root), "utf8")).join("\n");
  http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost:3002");
    const id = url.pathname.startsWith("/mitra/reservasi/") ? decodeURIComponent(url.pathname.split("/").at(-1)) : null;
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fixture visuel reservasi mitra</title><style>*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}h1,h2,p,dl,dd{margin:0}a{color:inherit;text-decoration:none}button,input,select{font:inherit}button{cursor:pointer}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.skip-link{position:absolute;left:-9999px}${css}</style>${renderReservationPreview(Object.fromEntries(url.searchParams), id)}</html>`);
  }).listen(3002, "127.0.0.1", () => process.stdout.write("Visual fixture at http://localhost:3002/mitra/reservasi\n"));
}
