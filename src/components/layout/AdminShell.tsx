"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { SaveBar, useCatalog } from "@/features/catalog";
import styles from "./AdminShell.module.scss";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const current = path.endsWith("/") ? path : `${path}/`;
  const { index } = useCatalog();
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    if (next === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("panorama-theme", next);
    setTheme(next);
  }

  const items: { href: string; label: string; icon: string }[] = [
    { href: "/admin/", label: "Объекты", icon: "/icons/nav-overview.svg" },
    { href: "/admin/qr/", label: "QR-коды", icon: "/icons/nav-qr.svg" },
  ];

  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <div className={styles.brand}>
          <span className={styles.logo}>360</span>
          <span>
            <strong>{index?.product || "Панорама"}</strong>
            <small>{index?.company || "ООО «Строительные Решения»"}</small>
          </span>
        </div>
        <nav className={styles.nav}>
          {items.map((item) => (
            <Link key={item.href} href={item.href} className={current === item.href ? styles.active : ""}>
              <span className={styles.navIcon} style={{ "--icon": `url(${item.icon})` } as CSSProperties} />
              {item.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className={styles.themeBar}
          role="switch"
          aria-checked={theme === "dark"}
          aria-label="Тёмная тема"
          onClick={toggleTheme}
        >
          <span>Тёмная тема</span>
          <span className={theme === "dark" ? styles.themeSwitchOn : styles.themeSwitch} aria-hidden />
        </button>
      </aside>
      <section className={styles.main}>
        <div className={styles.content}><SaveBar />{children}</div>
      </section>
    </div>
  );
}
