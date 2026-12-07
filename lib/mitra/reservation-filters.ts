export const reservationStatuses = {
  pending_payment: "Menunggu bayar", confirmed: "Dikonfirmasi", checked_in: "Sedang di kafe",
  completed: "Selesai", cancelled: "Dibatalkan", expired: "Kedaluwarsa", no_show: "Tidak hadir",
} as const;
export type ReservationStatus = keyof typeof reservationStatuses;
export type ReservationFilters = { q: string; date: string; status: ReservationStatus | ""; page: number };
export type ReservationQuery = Record<string, string | string[] | undefined>;
export type PartnerReservation = {
  id: string; cafeId: string; code: string; customerName: string; startAt: string;
  endAt: string; partySize: number; status: string; isDemo: boolean;
};
export const reservationsPath = "/mitra/reservasi";
export const reservationsPageSize = 4;

export function wibDate(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" }).format(date);
}

export function wibDayBounds(date: string) {
  const start = new Date(`${date}T00:00:00+07:00`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86_400_000).toISOString() };
}

export function parseReservationFilters(query: ReservationQuery, now = new Date()): ReservationFilters {
  const scalar = (key: string) => typeof query[key] === "string" ? query[key] as string : "";
  const date = scalar("date");
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  const validDate = parsedDate && Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
  const status = scalar("status");
  const page = /^[1-9]\d*$/.test(scalar("page")) ? Number(scalar("page")) : 1;
  return { q: scalar("q").trim().slice(0, 100), date: validDate ? date : wibDate(now),
    status: Object.hasOwn(reservationStatuses, status) ? status as ReservationStatus : "", page: Number.isSafeInteger(page) ? page : 1 };
}

export function reservationListHref(filters: ReservationFilters, page = filters.page) {
  const query = new URLSearchParams({ date: filters.date });
  if (filters.q) query.set("q", filters.q);
  if (filters.status) query.set("status", filters.status);
  query.set("page", String(page));
  return `${reservationsPath}?${query}`;
}

export function reservationDetailHref(id: string, filters: ReservationFilters) {
  return `${reservationsPath}/${encodeURIComponent(id)}?${reservationListHref(filters).split("?")[1]}`;
}

export function summarizeReservations(rows: PartnerReservation[]) {
  return { total: rows.length, confirmed: rows.filter((row) => row.status === "confirmed").length,
    checkedIn: rows.filter((row) => row.status === "checked_in").length,
    occupiedSeats: rows.reduce((sum, row) => sum + (row.status === "checked_in" ? row.partySize : 0), 0) };
}

export function selectReservations(rows: PartnerReservation[], filters: ReservationFilters) {
  const { start, end } = wibDayBounds(filters.date);
  const dated = rows.filter((row) => Date.parse(row.startAt) >= Date.parse(start) && Date.parse(row.startAt) < Date.parse(end));
  const q = filters.q.toLocaleLowerCase("id-ID");
  const matching = dated.filter((row) => (!filters.status || row.status === filters.status) &&
    (!q || row.customerName.toLocaleLowerCase("id-ID").includes(q) || row.code.toLocaleLowerCase("id-ID").includes(q)))
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.id.localeCompare(b.id));
  const pageCount = Math.max(1, Math.ceil(matching.length / reservationsPageSize));
  const page = Math.min(filters.page, pageCount);
  const offset = (page - 1) * reservationsPageSize;
  return { summary: summarizeReservations(dated), rows: matching.slice(offset, offset + reservationsPageSize),
    total: matching.length, page, pageCount, first: matching.length ? offset + 1 : 0, last: Math.min(offset + reservationsPageSize, matching.length) };
}

export function formatReservationDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(value));
}
export function formatReservationTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(new Date(value));
}
