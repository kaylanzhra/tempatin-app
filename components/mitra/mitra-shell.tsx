"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { LogoutButton } from "@/components/auth/logout-button";
import styles from "./mitra-dashboard.module.css";

const links: Array<{ label: string; href: string; icon: IconName }> = [
  { label: "Dashboard", href: "/mitra", icon: "dashboard" },
  { label: "Profil Kafe", href: "/mitra/profil", icon: "user" },
  { label: "Kapasitas Kafe", href: "/mitra/kapasitas", icon: "chair" },
  { label: "Reservasi", href: "/mitra/reservasi", icon: "mail" },
];

type MitraPage = "Dashboard" | "Profil Kafe" | "Kapasitas Kafe" | "Reservasi";

function Navigation({ close, currentPage, cafeName }: { close?: () => void; currentPage: MitraPage; cafeName: string }) {
  return <>
    <div className={styles.sidebarTop}>
      <Link href="/mitra" className={styles.brand}><Image src="/images/tempatin-logo.png" alt="" width={42} height={44} /><span>Tempat.In</span></Link>
      <p className={styles.sidebarEyebrow}>Ruang Mitra</p>
      <div className={styles.contextPanel}><strong>{cafeName}</strong><span>Ruang operasional mitra</span></div>
      <nav className={styles.navigation} aria-label="Navigasi mitra">
        {links.map((link) => {
          const active = link.label === currentPage;
          return <Link key={link.href} href={link.href} onClick={close} className={active ? styles.navItemActive : styles.navItem} aria-current={active ? "page" : undefined}><Icon name={link.icon} /><span>{link.label}</span></Link>;
        })}
      </nav>
    </div>
    <div className={styles.sidebarBottom}>
      <Link href="/pengaturan-akun" className={styles.navItem} onClick={close}><Icon name="settings" /><span>Pengaturan Akun</span></Link>
      <LogoutButton className={styles.logoutButton}><Icon name="logout" /><span>Keluar</span></LogoutButton>
    </div>
  </>;
}

export function MitraShell({ cafeName, fullName, isDemo, currentPage = "Dashboard", children }: { cafeName: string; fullName: string; isDemo: boolean; currentPage?: MitraPage; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className={styles.shell}>
    <a href="#konten-utama" className="skip-link">Lewati ke konten utama</a>
    <aside className={styles.sidebar} aria-label="Menu mitra"><Navigation currentPage={currentPage} cafeName={cafeName} /></aside>
    {menuOpen && <div className={styles.drawerLayer}><button className={styles.backdrop} onClick={() => setMenuOpen(false)} aria-label="Tutup menu" /><aside className={styles.drawer} role="dialog" aria-modal="true" aria-label="Menu mitra"><button className={styles.close} onClick={() => setMenuOpen(false)} aria-label="Tutup menu"><Icon name="close" /></button><Navigation close={() => setMenuOpen(false)} currentPage={currentPage} cafeName={cafeName} /></aside></div>}
    <div className={styles.pageColumn}>
      <header className={styles.header}>
        <div className={styles.headerLeft}><button className={styles.menuButton} onClick={() => setMenuOpen(true)} aria-expanded={menuOpen} aria-label="Buka menu mitra"><Icon name="menu" /></button><p className={styles.breadcrumb}><span>Tempat.In</span><span>/</span><span>Mitra</span><span>/</span><strong>{currentPage}</strong></p></div>
        <div className={styles.identity}>{isDemo && <span className={styles.simulationBadge}>Data simulasi</span>}<span className={styles.avatar} aria-hidden="true">{(fullName || cafeName).slice(0, 2).toLocaleUpperCase("id-ID")}</span><span className={styles.identityCopy}><strong>{cafeName}</strong><small>{fullName || "Akun mitra"}</small></span></div>
      </header>
      {children}
    </div>
  </div>;
}
