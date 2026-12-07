"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import {
  demoAdminPartners,
  demoUnlinkedPartnerAccounts,
  readDemoAdminPartners,
  saveDemoAdminPartners,
  type AdminPartner,
  type DemoPartnerAccount,
} from "@/lib/admin/partner-data";
import { registrationPasswordMinimum } from "@/lib/auth/registration";
import styles from "./admin-partner-form.module.css";

const facilities = [
  { id: "wifi", label: "Wi-Fi" },
  { id: "colokan", label: "Colokan" },
  { id: "musala", label: "Musala" },
  { id: "indoor", label: "Indoor" },
  { id: "outdoor", label: "Outdoor" },
  { id: "smoking-area", label: "Smoking area" },
];

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const maxPhotoBytes = 2 * 1024 * 1024;

type FormValues = {
  name: string;
  address: string;
  description: string;
  openTime: string;
  closeTime: string;
  capacity: string;
  selectedFacilities: string[];
  photoDataUrl: string;
  accountMode: "create" | "link";
  managerName: string;
  email: string;
  linkedAccountId: string;
  isPublished: boolean;
};

type FieldErrors = Partial<Record<keyof FormValues | "photo" | "password", string>>;

const errorIds: Record<keyof FieldErrors, string> = {
  name: "partner-cafe-name-error",
  address: "partner-cafe-address-error",
  description: "partner-cafe-description-error",
  openTime: "partner-open-time-error",
  closeTime: "partner-close-time-error",
  capacity: "partner-capacity-error",
  selectedFacilities: "partner-facilities-error",
  photoDataUrl: "partner-photo-error",
  accountMode: "partner-account-mode-error",
  managerName: "partner-manager-name-error",
  email: "partner-manager-email-error",
  linkedAccountId: "partner-linked-account-error",
  isPublished: "partner-publish-error",
  password: "partner-password-error",
  photo: "partner-photo-error",
};

function createFormValues(partner: AdminPartner | null, mode: "create" | "edit"): FormValues {
  return {
    name: partner?.name ?? "",
    address: partner?.location ?? "",
    description: partner?.description ?? "",
    openTime: partner?.openTime ?? "08:00",
    closeTime: partner?.closeTime ?? "22:00",
    capacity: partner ? String(partner.capacity) : "",
    selectedFacilities: partner?.facilities ?? [],
    photoDataUrl: partner?.photoDataUrl ?? "",
    accountMode: mode === "edit" ? "link" : "create",
    managerName: partner?.managerName ?? "",
    email: partner?.email ?? "",
    linkedAccountId: partner?.email ? `current:${partner.id}` : "",
    isPublished: partner?.status === "Aktif",
  };
}

function fieldError(errors: FieldErrors, name: keyof FieldErrors) {
  return errors[name] ? <span className={styles.fieldError} id={errorIds[name]} role="alert">{errors[name]}</span> : null;
}

export function AdminPartnerForm({
  mode,
  partnerId = null,
  initialPartner = null,
}: {
  mode: "create" | "edit";
  partnerId?: string | null;
  initialPartner?: AdminPartner | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState(() => createFormValues(initialPartner, mode));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState("");
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (mode !== "edit" || !partnerId) return;
    const timeoutId = window.setTimeout(() => {
      const savedPartner = readDemoAdminPartners()?.find((partner) => partner.id === partnerId);
      const partner = savedPartner ?? initialPartner;
      if (!partner) {
        setNotFound(true);
        return;
      }
      setValues(createFormValues(partner, mode));
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [initialPartner, mode, partnerId]);

  const availableAccounts = useMemo(() => {
    const currentAccount: DemoPartnerAccount | null = values.email && values.linkedAccountId.startsWith("current:")
      ? { id: values.linkedAccountId, name: values.managerName || values.email, email: values.email }
      : null;
    return currentAccount
      ? [currentAccount, ...demoUnlinkedPartnerAccounts]
      : demoUnlinkedPartnerAccounts;
  }, [values.email, values.linkedAccountId, values.managerName]);

  const filteredAccounts = availableAccounts.filter((account) =>
    `${account.name} ${account.email}`.toLocaleLowerCase("id-ID").includes(accountSearch.trim().toLocaleLowerCase("id-ID")),
  );

  function updateValue<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFeedback("");
  }

  function changeAccountMode(accountMode: FormValues["accountMode"]) {
    setValues((current) => ({ ...current, accountMode }));
    setErrors((current) => ({ ...current, managerName: undefined, email: undefined, linkedAccountId: undefined }));
    setFeedback("");
  }

  function selectLinkedAccount(id: string) {
    const account = availableAccounts.find((candidate) => candidate.id === id);
    setValues((current) => ({
      ...current,
      linkedAccountId: id,
      managerName: account?.name ?? "",
      email: account?.email ?? "",
    }));
    setErrors((current) => ({ ...current, linkedAccountId: undefined, managerName: undefined, email: undefined }));
  }

  function toggleFacility(id: string) {
    const selectedFacilities = values.selectedFacilities.includes(id)
      ? values.selectedFacilities.filter((facilityId) => facilityId !== id)
      : [...values.selectedFacilities, id];
    updateValue("selectedFacilities", selectedFacilities);
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPhotoError("");
    updateValue("photoDataUrl", "");
    if (!file) return;
    if (!(["image/jpeg", "image/png"].includes(file.type))) {
      setPhotoError("Pilih foto dengan format JPG atau PNG.");
      event.target.value = "";
      return;
    }
    if (file.size > maxPhotoBytes) {
      setPhotoError("Ukuran foto maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") updateValue("photoDataUrl", reader.result);
      else setPhotoError("Foto belum dapat dibaca. Coba pilih file lain.");
    };
    reader.onerror = () => setPhotoError("Foto belum dapat dibaca. Coba pilih file lain.");
    reader.readAsDataURL(file);
  }

  function validate() {
    const nextErrors: FieldErrors = {};
    const name = values.name.trim();
    const address = values.address.trim();
    const managerName = values.managerName.trim();
    const email = values.email.trim();

    if (!name) nextErrors.name = "Nama kafe wajib diisi.";
    else if (Array.from(name).length > 120) nextErrors.name = "Nama kafe maksimal 120 karakter.";
    if (!address) nextErrors.address = "Alamat lengkap wajib diisi.";
    else if (Array.from(address).length > 240) nextErrors.address = "Alamat maksimal 240 karakter.";
    if (Array.from(values.description).length > 2000) nextErrors.description = "Deskripsi maksimal 2.000 karakter.";
    if (!timePattern.test(values.openTime)) nextErrors.openTime = "Masukkan jam buka yang valid.";
    if (!timePattern.test(values.closeTime)) nextErrors.closeTime = "Masukkan jam tutup yang valid.";
    if (timePattern.test(values.openTime) && timePattern.test(values.closeTime) && values.closeTime <= values.openTime) {
      nextErrors.closeTime = "Jam tutup harus setelah jam buka.";
    }
    const capacity = Number(values.capacity);
    if (!values.capacity || !Number.isInteger(capacity) || capacity <= 0) nextErrors.capacity = "Masukkan kapasitas kursi berupa bilangan positif.";

    if (values.accountMode === "create") {
      if (!managerName) nextErrors.managerName = "Nama pengelola wajib diisi.";
      if (!email) nextErrors.email = "Email akun mitra wajib diisi.";
      else if (!emailPattern.test(email)) nextErrors.email = "Masukkan alamat email yang valid.";
      if (Array.from(password).length < registrationPasswordMinimum) {
        nextErrors.password = `Kata sandi harus berisi minimal ${registrationPasswordMinimum} karakter.`;
      }
    } else if (!values.linkedAccountId) {
      nextErrors.linkedAccountId = "Pilih akun mitra yang akan dihubungkan.";
    }

    const storedPartners = readDemoAdminPartners() ?? demoAdminPartners;
    const duplicateEmail = storedPartners.some((partner) =>
      partner.id !== partnerId && partner.email.toLowerCase() === email.toLowerCase(),
    );
    if (email && duplicateEmail && values.accountMode === "create") {
      nextErrors.email = "Email ini sudah terhubung ke mitra lain.";
    } else if (email && duplicateEmail && values.accountMode === "link") {
      nextErrors.linkedAccountId = "Akun ini sudah terhubung ke kafe lain.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    if (!validate()) {
      setFeedback("Periksa kembali isian yang ditandai sebelum menyimpan.");
      return;
    }

    const existingPartners = readDemoAdminPartners() ?? demoAdminPartners;
    const id = partnerId ?? `mitra-demo-${crypto.randomUUID()}`;
    const partner: AdminPartner = {
      id,
      name: values.name.trim(),
      location: values.address.trim(),
      email: values.email.trim(),
      managerName: values.managerName.trim(),
      description: values.description.trim(),
      openTime: values.openTime,
      closeTime: values.closeTime,
      capacity: Number(values.capacity),
      facilities: values.selectedFacilities,
      photoDataUrl: values.photoDataUrl,
      accountMode: values.accountMode,
      status: values.isPublished ? "Aktif" : "Nonaktif",
    };
    const nextPartners = partnerId
      ? existingPartners.map((current) => current.id === partnerId ? partner : current)
      : [...existingPartners, partner];

    if (!saveDemoAdminPartners(nextPartners)) {
      setFeedback("Perubahan belum tersimpan. Penyimpanan simulasi browser tidak tersedia atau kapasitasnya penuh.");
      return;
    }
    setPassword("");
    router.push("/admin/mitra");
    router.refresh();
  }

  if (notFound) {
    return <section className={styles.notFound} role="alert"><h1>Mitra tidak ditemukan</h1><p>Data mitra ini tidak tersedia di daftar simulasi.</p><Link href="/admin/mitra">Kembali ke Mitra</Link></section>;
  }

  return (
    <div className={styles.content}>
      <section className={styles.heading} aria-labelledby="partner-form-title">
        <div>
          <h1 id="partner-form-title">{mode === "create" ? "Tambah Mitra" : "Edit Mitra"}</h1>
          <p>Isi data kafe, siapkan akses mitra, lalu tentukan status listingnya.</p>
        </div>
        <Link className={styles.backButton} href="/admin/mitra">Kembali ke Mitra</Link>
      </section>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.columns}>
          <section className={`${styles.card} ${styles.cafeCard}`} aria-labelledby="cafe-data-title">
            <h2 id="cafe-data-title">Data kafe</h2>
            <div className={styles.field}>
              <label htmlFor="partner-cafe-name">Nama kafe</label>
              <input id="partner-cafe-name" autoComplete="organization" placeholder="Contoh: Kafe Nusa" value={values.name} onChange={(event) => updateValue("name", event.target.value)} maxLength={120} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "partner-cafe-name-error" : undefined} />
              {fieldError(errors, "name")}
            </div>
            <div className={styles.field}>
              <label htmlFor="partner-cafe-address">Alamat lengkap</label>
              <input id="partner-cafe-address" autoComplete="street-address" placeholder="Alamat kafe di Jatinangor" value={values.address} onChange={(event) => updateValue("address", event.target.value)} maxLength={240} aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "partner-cafe-address-error" : undefined} />
              {fieldError(errors, "address")}
            </div>
            <div className={styles.field}>
              <label htmlFor="partner-cafe-description">Deskripsi singkat</label>
              <textarea id="partner-cafe-description" placeholder="Ceritakan suasana dan keunggulan kafe." value={values.description} onChange={(event) => updateValue("description", event.target.value)} maxLength={2000} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "partner-cafe-description-error" : undefined} />
              {fieldError(errors, "description")}
            </div>

            <div className={styles.scheduleGrid}>
              <div className={styles.field}>
                <label htmlFor="partner-open-time">Jam buka</label>
                <input id="partner-open-time" type="time" value={values.openTime} onChange={(event) => updateValue("openTime", event.target.value)} aria-invalid={Boolean(errors.openTime)} aria-describedby={errors.openTime ? "partner-open-time-error" : undefined} />
                {fieldError(errors, "openTime")}
              </div>
              <div className={styles.field}>
                <label htmlFor="partner-close-time">Jam tutup</label>
                <input id="partner-close-time" type="time" value={values.closeTime} onChange={(event) => updateValue("closeTime", event.target.value)} aria-invalid={Boolean(errors.closeTime)} aria-describedby={errors.closeTime ? "partner-close-time-error" : undefined} />
                {fieldError(errors, "closeTime")}
              </div>
              <div className={styles.field}>
                <label htmlFor="partner-capacity">Kapasitas total</label>
                <div className={styles.capacityInput}><input id="partner-capacity" type="number" inputMode="numeric" min="1" step="1" placeholder="30" value={values.capacity} onChange={(event) => updateValue("capacity", event.target.value)} aria-invalid={Boolean(errors.capacity)} aria-describedby={errors.capacity ? "partner-capacity-error" : "partner-capacity-unit"} /><span id="partner-capacity-unit">kursi</span></div>
                {fieldError(errors, "capacity")}
              </div>
            </div>

            <fieldset className={styles.facilityFieldset}>
              <legend>Fasilitas</legend>
              <div className={styles.facilityGrid}>
                {facilities.map((facility) => <label key={facility.id} className={styles.facilityOption}>
                  <input type="checkbox" checked={values.selectedFacilities.includes(facility.id)} onChange={() => toggleFacility(facility.id)} />
                  <span>{facility.label}</span>
                </label>)}
              </div>
            </fieldset>

            <div className={styles.photoSection}>
              <label htmlFor="partner-photo">Foto kafe</label>
              <div className={styles.photoPicker}>
                <input id="partner-photo" type="file" accept="image/png,image/jpeg" onChange={handlePhotoChange} aria-describedby="partner-photo-help partner-photo-error" />
                <span className={styles.photoIcon}><Icon name="cup" /></span>
                <span className={styles.photoText}><strong>{values.photoDataUrl ? "Ganti foto kafe" : "Pilih foto kafe"}</strong><small id="partner-photo-help">JPG / PNG · maks. 2 MB · gunakan foto yang boleh dipublikasikan.</small></span>
                {values.photoDataUrl && <Image className={styles.photoPreview} src={values.photoDataUrl} alt="Pratinjau foto kafe" width={80} height={56} unoptimized />}
              </div>
              {photoError && <span className={styles.fieldError} id="partner-photo-error" role="alert">{photoError}</span>}
            </div>
          </section>

          <div className={styles.decisionColumn}>
            <section className={`${styles.card} ${styles.accountCard}`} aria-labelledby="partner-account-title">
              <h2 id="partner-account-title">Akun mitra</h2>
              <div className={styles.accountModes} role="group" aria-label="Pilih cara menyiapkan akun mitra">
                <button className={values.accountMode === "create" ? styles.accountModeActive : styles.accountMode} type="button" aria-pressed={values.accountMode === "create"} onClick={() => changeAccountMode("create")}>Buat akun baru</button>
                <button className={values.accountMode === "link" ? styles.accountModeActive : styles.accountMode} type="button" aria-pressed={values.accountMode === "link"} onClick={() => changeAccountMode("link")}>Hubungkan akun</button>
              </div>

              {values.accountMode === "create" ? <div className={styles.accountFields}>
                <div className={styles.field}>
                  <label htmlFor="partner-manager-name">Nama pengelola</label>
                  <input id="partner-manager-name" autoComplete="name" placeholder="Nama pengelola kafe" value={values.managerName} onChange={(event) => updateValue("managerName", event.target.value)} aria-invalid={Boolean(errors.managerName)} aria-describedby={errors.managerName ? "partner-manager-name-error" : undefined} />
                  {fieldError(errors, "managerName")}
                </div>
                <div className={styles.field}>
                  <label htmlFor="partner-manager-email">Email akun mitra</label>
                  <input id="partner-manager-email" type="email" autoComplete="email" placeholder="mitra@example.com" value={values.email} onChange={(event) => updateValue("email", event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "partner-manager-email-error" : undefined} />
                  {fieldError(errors, "email")}
                </div>
                <div className={styles.field}>
                  <label htmlFor="partner-initial-password">Kata sandi awal</label>
                  <div className={styles.passwordInput}>
                    <Icon name="lock" />
                    <input id="partner-initial-password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Buat kata sandi" value={password} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined })); }} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "partner-password-error" : undefined} />
                    <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}><Icon name={showPassword ? "eyeOff" : "eye"} /></button>
                  </div>
                  {fieldError(errors, "password")}
                </div>
              </div> : <div className={styles.accountFields}>
                <div className={styles.field}>
                  <label htmlFor="partner-account-search">Cari akun mitra</label>
                  <input id="partner-account-search" type="search" placeholder="Cari nama atau email" value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} />
                </div>
                <div className={styles.field}>
                  <label htmlFor="partner-linked-account">Pilih akun mitra</label>
                  <select id="partner-linked-account" value={values.linkedAccountId} onChange={(event) => selectLinkedAccount(event.target.value)} aria-invalid={Boolean(errors.linkedAccountId)} aria-describedby={errors.linkedAccountId ? "partner-linked-account-error" : undefined}>
                    <option value="">Pilih akun mitra</option>
                    {filteredAccounts.map((account) => <option value={account.id} key={account.id}>{account.name} · {account.email}</option>)}
                  </select>
                  {fieldError(errors, "linkedAccountId")}
                  {filteredAccounts.length === 0 && <small className={styles.muted}>Tidak ada akun mitra yang cocok.</small>}
                </div>
                {values.linkedAccountId && <p className={styles.selectedAccount}>Akun dipilih: <strong>{values.managerName || values.email}</strong><span>{values.email}</span></p>}
              </div>}
              <p className={styles.accountNote}>Role otomatis: Mitra · satu akun terhubung ke satu kafe.</p>
            </section>

            <section className={`${styles.card} ${styles.publishCard}`} aria-labelledby="publish-title">
              <div className={styles.publishHeading}>
                <h2 id="publish-title">Publikasikan listing</h2>
                <label className={styles.switch}>
                  <input type="checkbox" role="switch" checked={values.isPublished} onChange={(event) => updateValue("isPublished", event.target.checked)} aria-label="Publikasikan listing" />
                  <span aria-hidden="true" />
                </label>
              </div>
              <p>Nonaktif sampai informasi kafe siap.</p>
              <p>Akun dapat dibuat sebelum listing terbit.</p>
              {values.isPublished && <p className={styles.publishHint}>Listing hanya aktif setelah data wajib dan akun mitra valid.</p>}
            </section>

            <div className={styles.submitStack}>
              {feedback && <p className={styles.formFeedback} role="alert">{feedback}</p>}
              <button className={styles.submitButton} type="submit">{mode === "create" ? "Simpan Mitra" : "Simpan Perubahan"}</button>
              <p className={styles.submitNote}>Data simulasi tersimpan di browser ini. Akun nyata dan foto belum dikirim ke Supabase.</p>
            </div>
          </div>
        </div>
      </form>

      <footer className={styles.footer}><span>© 2026 Tempat.In · Ruang Admin</span><span>Find. Book. Chill.</span></footer>
    </div>
  );
}
