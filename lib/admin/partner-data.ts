export type PartnerListingStatus = "Aktif" | "Nonaktif";

export type AdminPartner = {
  id: string;
  name: string;
  location: string;
  email: string;
  capacity: number;
  status: PartnerListingStatus;
};

export const demoAdminPartners: AdminPartner[] = [
  { id: "mitra-01", name: "Kafe Nusa", location: "Jatinangor", email: "nusa@example.com", capacity: 30, status: "Aktif" },
  { id: "mitra-02", name: "Ruang Teduh", location: "Cisekek, Jatinangor", email: "teduh@example.com", capacity: 24, status: "Aktif" },
  { id: "mitra-03", name: "Sudut Sore", location: "Cangar, Jatinangor", email: "sore@example.com", capacity: 20, status: "Aktif" },
  { id: "mitra-04", name: "Kopi Halaman", location: "Cikeruh, Jatinangor", email: "halaman@example.com", capacity: 28, status: "Nonaktif" },
  { id: "mitra-05", name: "Titik Temu", location: "Sayang, Jatinangor", email: "titik@example.com", capacity: 16, status: "Aktif" },
  { id: "mitra-06", name: "Ruang Rindu", location: "Cibeusi, Jatinangor", email: "rindu@example.com", capacity: 22, status: "Aktif" },
  { id: "mitra-07", name: "Kopi Pojok", location: "Hegarmanah, Jatinangor", email: "pojok@example.com", capacity: 18, status: "Nonaktif" },
  { id: "mitra-08", name: "Temu Pagi", location: "Cibeusi, Jatinangor", email: "pagi@example.com", capacity: 26, status: "Aktif" },
];
