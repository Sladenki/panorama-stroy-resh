"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { SaveBar, useCatalog } from "@/features/catalog";
import styles from "./AdminShell.module.scss";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const current = path.endsWith("/") ? path : `${path}/`;
  const { index, projects } = useCatalog();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const remarks = projects.reduce((sum, project) => sum + project.remarks.length, 0);
  const staff = index?.staff;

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

  const items: { href: string; label: string; icon: string; count?: number }[] = [
    { href: "/admin/", label: "Объекты", icon: "/icons/nav-overview.svg" },
    { href: "/admin/remarks/", label: "Замечания", icon: "/icons/nav-callout.svg", count: remarks },
    { href: "/admin/documents/", label: "Акты и документы", icon: "/icons/nav-document.svg" },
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
              {item.count ? <span className={styles.badge}>{item.count}</span> : null}
            </Link>
          ))}
        </nav>
        <div className={styles.user}>
          <span className={styles.avatar}>{staff?.initials || "ПТО"}</span>
          <button type="button" className={styles.theme} onClick={toggleTheme} aria-label="Тема">{theme === "dark" ? "☀" : "☾"}</button>
        </div>
      </aside>
      <section className={styles.main}>
        <div className={styles.content}><SaveBar />{children}</div>
      </section>
    </div>
  );
}
