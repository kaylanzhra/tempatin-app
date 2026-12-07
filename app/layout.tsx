import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { SessionManager } from "@/components/auth/session-manager";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Tempat.In — Cari Tempat Nugas di Jatinangor",
  description: "Temukan kafe untuk belajar di Jatinangor. Jelajahi fasilitas dan informasi kursi melalui demo Tempat.In. Find. Book. Chill.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<SessionLoadingFallback />}>
          <SessionManager>{children}</SessionManager>
        </Suspense>
      </body>
    </html>
  );
}

function SessionLoadingFallback() {
  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-5">
      <p className="text-sm text-muted" role="status">Memeriksa sesi...</p>
    </main>
  );
}
