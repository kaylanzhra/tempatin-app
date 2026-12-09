"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import type { PersistentAdminActivityLog } from "@/lib/admin/activity-log-server";
import { queryAdminActivityLogs } from "@/app/admin/log-aktivitas/actions";
import styles from "./activity-log.module.css";

const ADMIN_ACTIVITY_PAGE_SIZE = 6;

function longDateLabel(value: string) {
  if (!value) return "Semua tanggal · WIB";
  const date = new Date(`${value}T12:00:00+07:00`);
  return `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(date)} · WIB`;
}

function timeLabel(value: string) {
  return `${new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(new Date(value)).replace(":", ".")} WIB`;
}

function ActivityRow({ entry }: { entry: PersistentAdminActivityLog }) {
  const isRoleChange = entry.action === "Ubah role akun" || entry.result.includes("→");
  return (
    <tr>
      <td className={styles.timeCell}><strong>{timeLabel(entry.createdAt)}</strong><small>{entry.id}</small></td>
      <td>{entry.actor}</td>
      <td>{entry.action}</td>
      <td>{entry.object}</td>
      <td><span className={isRoleChange ? styles.roleChange : undefined}>{entry.result}</span></td>
    </tr>
  );
}

export function ActivityLog({
  initialLogs,
  initialTotal,
  initialActions,
  loadError,
}: {
  initialLogs: PersistentAdminActivityLog[];
  initialTotal: number;
  initialActions: string[];
  loadError: string | null;
}) {
  const [logs, setLogs] = useState(initialLogs);
  const [total, setTotal] = useState(initialTotal);
  const [actions, setActions] = useState(initialActions);
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("Semua tindakan");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState(loadError ?? "");
  const [isPending, startTransition] = useTransition();

  const pageCount = Math.max(1, Math.ceil(total / ADMIN_ACTIVITY_PAGE_SIZE));
  const activeDateLabel = useMemo(() => longDateLabel(dateFilter), [dateFilter]);

  const load = useCallback((next: { query?: string; action?: string; date?: string; page?: number }) => {
    const nextPage = next.page ?? 1;
    startTransition(async () => {
      const result = await queryAdminActivityLogs({
        query: next.query ?? query,
        action: next.action ?? actionFilter,
        date: next.date ?? dateFilter,
        page: nextPage,
        pageSize: ADMIN_ACTIVITY_PAGE_SIZE,
      });
      setLogs(result.logs);
      setTotal(result.total);
      setActions(result.actions);
      setError(result.error ?? "");
      setPage(nextPage);
    });
  }, [actionFilter, dateFilter, query]);

  useEffect(() => {
    const timeout = window.setTimeout(() => load({ query, action: actionFilter, date: dateFilter, page: 1 }), 250);
    return () => window.clearTimeout(timeout);
  }, [actionFilter, dateFilter, load, query]);

  function changePage(nextPage: number) {
    load({ page: nextPage });
  }

  return (
    <main className={styles.main} id="konten-utama">
      <div className={styles.content}>
        <header className={styles.heading}>
          <h1>Log Aktivitas</h1>
          <p>Telusuri siapa yang mengubah akun, data mitra, dan status listing.</p>
        </header>
        {error && <p role="alert">Log aktivitas belum dapat dimuat: {error}</p>}

        <section className={styles.filterCard} aria-label="Filter aktivitas">
          <label className={styles.visuallyHidden} htmlFor="activity-search">Cari pelaku, objek, atau kode aktivitas</label>
          <input id="activity-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari pelaku, objek, atau kode aktivitas" />
          <label className={styles.visuallyHidden} htmlFor="activity-action">Filter tindakan</label>
          <select id="activity-action" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)}>
            <option>Semua tindakan</option>
            {actions.map((action) => <option key={action}>{action}</option>)}
          </select>
          <label className={styles.visuallyHidden} htmlFor="activity-date">Filter tanggal</label>
          <input id="activity-date" className={styles.dateInput} type="date" lang="id-ID" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} />
        </section>

        <section className={styles.logCard} aria-labelledby="activity-card-title" aria-busy={isPending}>
          <div className={styles.cardHeading}>
            <h2 id="activity-card-title">Riwayat perubahan</h2>
            <span>{activeDateLabel}</span>
          </div>
          <div className={styles.tableScroller} role="region" aria-label="Tabel riwayat perubahan" tabIndex={0}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Waktu / ID</th><th scope="col">Pelaku</th><th scope="col">Tindakan</th><th scope="col">Objek</th><th scope="col">Hasil</th></tr></thead>
              <tbody>
                {isPending && logs.length === 0 && <tr><td className={styles.emptyState} colSpan={5}>Memuat aktivitas...</td></tr>}
                {logs.map((entry) => <ActivityRow key={`${entry.id}-${entry.createdAt}`} entry={entry} />)}
                {!isPending && logs.length === 0 && <tr><td className={styles.emptyState} colSpan={5}>{error ? "Data belum dapat ditampilkan." : "Tidak ada aktivitas yang cocok. Coba ubah kata kunci atau filter."}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className={styles.cardFooter}>
            <div className={styles.summary}><span>Menampilkan {logs.length} dari {total} aktivitas</span><small>Catatan aktivitas berasal dari perubahan tersimpan di Supabase.</small></div>
            <nav className={styles.pagination} aria-label="Paginasi aktivitas">
              <button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={isPending || page <= 1}>Sebelumnya</button>
              <span>Halaman {page} dari {pageCount}</span>
              <button type="button" onClick={() => changePage(Math.min(pageCount, page + 1))} disabled={isPending || page >= pageCount}>Berikutnya</button>
            </nav>
          </div>
        </section>
        <footer className={styles.footer}><span>© 2026 Tempat.In · Ruang Admin</span><span>Find. Book. Chill.</span></footer>
      </div>
    </main>
  );
}
