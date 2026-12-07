"use client";

import { useEffect, useMemo, useState } from "react";
import { ADMIN_ACTIVITY_PAGE_SIZE, demoAdminActivityLogs, readAdminActivityLogs, type AdminActivityLog } from "@/lib/admin/activity-log-data";
import styles from "./activity-log.module.css";

const INITIAL_DATE = "2026-11-24";

function localDateKey(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function longDateLabel(value: string) {
  if (!value) return "Semua tanggal · WIB";
  const date = new Date(`${value}T12:00:00+07:00`);
  return `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(date)} · WIB`;
}

function timeLabel(value: string) {
  return `${new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(new Date(value)).replace(":", ".")} WIB`;
}

function ActivityRow({ entry }: { entry: AdminActivityLog }) {
  const isRoleChange = entry.action === "Ubah role akun" || entry.result.includes("→");

  return (
    <tr>
      <td className={styles.timeCell}>
        <strong>{timeLabel(entry.createdAt)}</strong>
        <small>{entry.id}</small>
      </td>
      <td>{entry.actor}</td>
      <td>{entry.action}</td>
      <td>{entry.object}</td>
      <td><span className={isRoleChange ? styles.roleChange : undefined}>{entry.result}</span></td>
    </tr>
  );
}

export function ActivityLog() {
  const [logs, setLogs] = useState(demoAdminActivityLogs);
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("Semua tindakan");
  const [dateFilter, setDateFilter] = useState(INITIAL_DATE);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setLogs(readAdminActivityLogs()), 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const actions = useMemo(() => [...new Set(logs.map((entry) => entry.action))].sort((first, second) => first.localeCompare(second, "id-ID")), [logs]);
  const filteredLogs = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    return logs.filter((entry) => {
      const matchesQuery = `${entry.id} ${entry.actor} ${entry.action} ${entry.object} ${entry.result}`.toLocaleLowerCase("id-ID").includes(term);
      const matchesAction = actionFilter === "Semua tindakan" || entry.action === actionFilter;
      const matchesDate = !dateFilter || localDateKey(entry.createdAt) === dateFilter;
      return matchesQuery && matchesAction && matchesDate;
    });
  }, [actionFilter, dateFilter, logs, query]);

  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / ADMIN_ACTIVITY_PAGE_SIZE));
  const visibleLogs = filteredLogs.slice((page - 1) * ADMIN_ACTIVITY_PAGE_SIZE, page * ADMIN_ACTIVITY_PAGE_SIZE);

  function updateFilter(update: () => void) {
    update();
    setPage(1);
  }

  return (
    <main className={styles.main} id="konten-utama">
      <div className={styles.content}>
        <header className={styles.heading}>
          <h1>Log Aktivitas</h1>
          <p>Telusuri siapa yang mengubah akun, data mitra, dan status listing.</p>
        </header>

        <section className={styles.filterCard} aria-label="Filter aktivitas">
          <label className={styles.visuallyHidden} htmlFor="activity-search">Cari pelaku, objek, atau kode aktivitas</label>
          <input
            id="activity-search"
            type="search"
            value={query}
            onChange={(event) => updateFilter(() => setQuery(event.target.value))}
            placeholder="Cari pelaku, objek, atau kode aktivitas"
          />
          <label className={styles.visuallyHidden} htmlFor="activity-action">Filter tindakan</label>
          <select id="activity-action" value={actionFilter} onChange={(event) => updateFilter(() => setActionFilter(event.target.value))}>
            <option>Semua tindakan</option>
            {actions.map((action) => <option key={action}>{action}</option>)}
          </select>
          <label className={styles.visuallyHidden} htmlFor="activity-date">Filter tanggal</label>
          <input
            id="activity-date"
            className={styles.dateInput}
            type="date"
            lang="id-ID"
            value={dateFilter}
            onChange={(event) => updateFilter(() => setDateFilter(event.target.value))}
          />
        </section>

        <section className={styles.logCard} aria-labelledby="activity-card-title">
          <div className={styles.cardHeading}>
            <h2 id="activity-card-title">Riwayat perubahan</h2>
            <span>{longDateLabel(dateFilter)}</span>
          </div>

          <div className={styles.tableScroller} role="region" aria-label="Tabel riwayat perubahan" tabIndex={0}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Waktu / ID</th>
                  <th scope="col">Pelaku</th>
                  <th scope="col">Tindakan</th>
                  <th scope="col">Objek</th>
                  <th scope="col">Hasil</th>
                </tr>
              </thead>
              <tbody>
                {visibleLogs.map((entry) => <ActivityRow key={`${entry.id}-${entry.createdAt}`} entry={entry} />)}
                {visibleLogs.length === 0 && <tr><td className={styles.emptyState} colSpan={5}>Tidak ada aktivitas yang cocok. Coba ubah kata kunci atau filter.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className={styles.cardFooter}>
            <div className={styles.summary}>
              <span>Menampilkan {visibleLogs.length} dari {filteredLogs.length} aktivitas</span>
              <small>Catatan aktivitas hanya dapat ditinjau melalui halaman ini.</small>
            </div>
            <nav className={styles.pagination} aria-label="Paginasi aktivitas">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Sebelumnya</button>
              <span>Halaman {page} dari {pageCount}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>Berikutnya</button>
            </nav>
          </div>
        </section>

        <footer className={styles.footer}>
          <span>© 2026 Tempat.In · Ruang Admin</span>
          <span>Find. Book. Chill.</span>
        </footer>
      </div>
    </main>
  );
}
