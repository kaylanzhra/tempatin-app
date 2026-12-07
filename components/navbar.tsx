"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "./icon";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser";
import { LogoutButton } from "@/components/auth/logout-button";

export function Navbar({ activeHref }: { activeHref?: string } = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [account, setAccount] = useState<{ name: string } | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return;
    let mounted = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted || !data.session) { if (mounted) setAccount(null); return; }
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", data.session.user.id).maybeSingle();
      if (mounted) setAccount({ name: profile?.full_name || data.session.user.email?.split("@")[0] || "Pengguna" });
    };
    void load();
    const { data: subscription } = supabase.auth.onAuthStateChange(() => { void load(); });
    return () => { mounted = false; subscription.subscription.unsubscribe(); };
  }, []);
  return (
    <header className="site-header" onKeyDown={(event) => { if (event.key === "Escape" && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); } }}>
      <div className="shell flex min-h-[68px] items-center justify-between gap-4">
        <Link href="/" className="header-brand" aria-label="Tempat.In, beranda">
          <Image src="/images/tempatin-logo.png" alt="Logo Tempat.In" width={282} height={295} className="header-logo" preload />
          <span className="wordmark" aria-hidden="true">Tempat<span>.In</span></span>
        </Link>
        <nav aria-label="Navigasi utama" className="hidden items-center gap-8 md:flex"><Link href="/jelajah-tempat">Jelajah Tempat</Link>{account && <Link href="/pengguna" aria-current={activeHref === "/pengguna" ? "page" : undefined}>Pemesanan Saya</Link>}</nav>
        <div className="hidden items-center gap-3 md:flex">{account ? <><span className="navbar-greeting">Hai, {account.name}</span><LogoutButton className="button button-quiet">Keluar</LogoutButton></> : <><Link className="button button-quiet" href="/login">Masuk</Link><Link href="/daftar" className="button button-primary">Daftar</Link></>}</div>
        <button ref={menuButton} className="icon-button md:hidden" aria-label={menuOpen ? "Tutup menu" : "Buka menu"} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? "close" : "menu"} /></button>
      </div>
      <nav id="mobile-menu" aria-label="Navigasi seluler" className={`${menuOpen ? "flex" : "hidden"} shell flex-col gap-2 pb-5 md:hidden`}>
        <Link className="py-3" href="/jelajah-tempat" onClick={() => setMenuOpen(false)}>Jelajah Tempat</Link>
        {account ? <><Link className="py-3" href="/pengguna" onClick={() => setMenuOpen(false)}>Pemesanan Saya</Link><LogoutButton className="button button-quiet">Keluar</LogoutButton></> : <><Link className="button button-outline" href="/login" onClick={() => setMenuOpen(false)}>Masuk</Link><Link href="/daftar" className="button button-primary" onClick={() => setMenuOpen(false)}>Daftar</Link></>}
      </nav>
    </header>
  );
}
