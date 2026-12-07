"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "./icon";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { LogoutButton } from "@/components/auth/logout-button";
import { AuthHeader } from "@/components/auth/auth-header";
import { getAccountProfile, type AccountRole } from "@/lib/auth/roles";

export function Navbar({ activeHref }: { activeHref?: string } = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [account, setAccount] = useState<{ name: string; role?: AccountRole } | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return;
    let mounted = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted || !data.session) { if (mounted) setAccount(null); return; }
      const profile = await getAccountProfile(supabase, data.session.user.id);
      if (mounted) setAccount({ name: profile?.fullName || data.session.user.email?.split("@")[0] || "Pengguna", role: profile?.role });
    };
    void load();
    const { data: subscription } = supabase.auth.onAuthStateChange(() => { void load(); });
    return () => { mounted = false; subscription.subscription.unsubscribe(); };
  }, []);
  const roleLink = account?.role === "mitra"
    ? { href: "/mitra", label: "Dashboard Mitra" }
    : account?.role === "admin"
      ? { href: "/admin", label: "Dashboard Admin" }
      : { href: "/pengguna", label: "Pemesanan Saya" };

  function menuLinks() {
    return <>
      <Link href="/#cari-kafe" onClick={() => setMenuOpen(false)}>Jelajah Tempat</Link>
      {account ? <>
        <Link href={roleLink.href} onClick={() => setMenuOpen(false)}>{roleLink.label}</Link>
        <Link href="/pengaturan-akun" className="public-account-link" onClick={() => setMenuOpen(false)}>Hai, {account.name}</Link>
        <LogoutButton>Keluar</LogoutButton>
      </> : <>
        <Link href="/login" onClick={() => setMenuOpen(false)}>Masuk</Link>
        <Link href="/daftar" onClick={() => setMenuOpen(false)}>Daftar</Link>
      </>}
    </>;
  }

  return <AuthHeader
    className="public-header"
    onKeyDown={(event) => { if (event.key === "Escape" && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); } }}
    mobileNavigation={<nav id="mobile-menu" aria-label="Navigasi seluler" className="public-mobile-nav" hidden={!menuOpen}>{menuLinks()}</nav>}
  >
    <nav aria-label="Navigasi utama" className="login-header-nav public-desktop-nav">{menuLinks()}</nav>
    <button ref={menuButton} className="public-menu-toggle" aria-label={menuOpen ? "Tutup menu" : "Buka menu"} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? "close" : "menu"} /></button>
  </AuthHeader>;
}
