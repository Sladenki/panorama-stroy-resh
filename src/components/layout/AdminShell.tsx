"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { SaveBar } from "@/features/catalog/SaveBar";
import styles from "./AdminShell.module.scss";

const SearchContext = createContext({ query: "", setQuery: (_value: string) => {} });

export function useDeskSearch() {
  return useContext(SearchContext);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const current = path.endsWith("/") ? path : `${path}/`;
  const { index, projects } = useCatalog();
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const remarks = projects.reduce((sum, project) => sum + project.remarks.length, 0);
  const staff = index?.staff;

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("desk-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    if (next === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("panorama-theme", next);
    setTheme(next);
  }

  const items = [
    { href: "/admin/home/", label: "Главная" },
    { href: "/admin/", label: "Объекты" },
    { href: "/admin/captures/", label: "Съёмки" },
    { href: "/admin/remarks/", label: "Замечания", count: remarks },
    { href: "/admin/documents/", label: "Акты и документы" },
    { href: "/admin/qr/", label: "QR-коды" },
  ];

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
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
                {item.label}
                {item.count ? <span className={styles.badge}>{item.count}</span> : null}
              </Link>
            ))}
          </nav>
          <div className={styles.user}>
            <span className={styles.avatar}>{staff?.initials || "ПТО"}</span>
            <span>
              <strong>{staff?.name || "Инженер ПТО"}</strong>
              <small>{staff?.role || "Инженер ПТО"}</small>
            </span>
            <button type="button" className={styles.theme} onClick={toggleTheme} aria-label="Тема">{theme === "dark" ? "☀" : "☾"}</button>
          </div>
        </aside>
        <section className={styles.main}>
          <header className={styles.bar}>
            <h1>{items.find((item) => item.href === current)?.label || "Панорама"}</h1>
            <input id="desk-search" className={styles.search} placeholder="Поиск по объектам и помещениям" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Link className={styles.primary} href="/admin/editor/">Загрузить панораму</Link>
          </header>
          <div className={styles.content}><SaveBar />{children}</div>
        </section>
      </div>
    </SearchContext.Provider>
  );
}
