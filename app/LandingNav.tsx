"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./landing.module.css";

const LINKS = [
  { href: "#tugas", label: "Tugas" },
  { href: "#absen", label: "Absen" },
  { href: "#kalender", label: "Kalender" },
  { href: "#tanya", label: "Tanya jawab" },
];

export default function LandingNav() {
  const [open, setOpen] = useState(false);

  return (
    <header className={styles.nav}>
      <div className={styles.navBar}>
        <a href="/" className={styles.brand}>
          <Image src="/images/logos/LOGO-KULIAHIN.png" alt="" width={32} height={36} priority />
          Kuliahin
        </a>
        <nav id="menu-utama" aria-label="Bagian halaman" className={open ? styles.menuOpen : undefined}>
          {LINKS.map(({ href, label }) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
          <a href="/login" className={styles.menuLogin}>Masuk</a>
        </nav>
        <div className={styles.account}>
          <a href="/login">Masuk</a>
          <a href="/register" className={styles.button}>Daftar gratis</a>
          <button
            type="button"
            className={styles.menuButton}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            aria-controls="menu-utama"
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true" className="material-icons">{open ? "close" : "menu"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
