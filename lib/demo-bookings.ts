export type DemoBooking = {
  reservationId: string;
  cafeId: string;
  cafeName: string;
  location: string;
  reservationStatus: "Menunggu Pembayaran" | "Dikonfirmasi" | "Kedaluwarsa";
  paymentStatus: "pending" | "paid" | "failed" | "expired";
  reservationDate: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  guestCount: number;
  seatingArea: string;
  customerNote: string;
  depositPerGuest: number;
  initialDeposit: number;
  platformFee: number;
  totalPayment: number;
  depositUsed: number;
  remainingDeposit: number;
  paymentTimestamp: string | null;
  expiresAt: string;
  /** Backward compatibility for demo records created before expiresAt was introduced. */
  paymentDeadline?: string;
  paymentMethod: string;
};

const storageKey = (userId: string) => `tempatin.demoBookings.v1:${userId}`;
const draftKey = (userId: string) => `tempatin.demoBookingDraft.v1:${userId}`;

export function readDemoBookings(userId: string): DemoBooking[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? "[]");
    return Array.isArray(value) ? value.filter(isDemoBooking) : [];
  } catch {
    return [];
  }
}

export function readDemoBooking(userId: string, code: string): DemoBooking | null {
  return readDemoBookings(userId).find((booking) => booking.reservationId === code) ?? null;
}

export function readDemoDraft(userId: string, code: string): DemoBooking | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(draftKey(userId)) ?? "null");
    return isDemoBooking(value) && value.reservationId === code ? value : null;
  } catch { return null; }
}

export function writeDemoDraft(userId: string, booking: DemoBooking) {
  window.localStorage.setItem(draftKey(userId), JSON.stringify(booking));
}

export function clearDemoDraft(userId: string) {
  window.localStorage.removeItem(draftKey(userId));
}

export function writeDemoBooking(userId: string, booking: DemoBooking) {
  const bookings = readDemoBookings(userId).filter((item) => item.reservationId !== booking.reservationId);
  bookings.unshift(booking);
  window.localStorage.setItem(storageKey(userId), JSON.stringify(bookings));
  window.dispatchEvent(new CustomEvent("tempatin:bookings-updated"));
}

export function getOrCreatePaymentExpiry(userId: string, booking: DemoBooking, now = Date.now()): DemoBooking {
  const key = `tempatin.paymentExpiresAt.v1:${userId}:${booking.reservationId}`;
  const saved = window.localStorage.getItem(key);
  const bookingExpiry = booking.expiresAt || booking.paymentDeadline || "";
  const validSaved = saved && Number.isFinite(Date.parse(saved)) ? saved : null;
  const existing = Number.isFinite(Date.parse(bookingExpiry)) && Date.parse(bookingExpiry) > 0 ? bookingExpiry : validSaved;
  const expiresAt = existing ?? new Date(now + 15 * 60_000).toISOString();
  window.localStorage.setItem(key, expiresAt);
  return { ...booking, expiresAt, paymentDeadline: undefined };
}

export function secondsUntilExpiry(expiresAt: string, now = Date.now()) {
  const expiry = Date.parse(expiresAt);
  return Number.isFinite(expiry) ? Math.max(0, Math.ceil((expiry - now) / 1000)) : 0;
}

function isDemoBooking(value: unknown): value is DemoBooking {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<DemoBooking>;
  return typeof item.reservationId === "string"
    && typeof item.cafeName === "string"
    && typeof item.totalPayment === "number"
    && (item.reservationStatus === "Menunggu Pembayaran" || item.reservationStatus === "Dikonfirmasi" || item.reservationStatus === "Kedaluwarsa")
    && (item.paymentStatus === "pending" || item.paymentStatus === "paid" || item.paymentStatus === "failed" || item.paymentStatus === "expired");
}
