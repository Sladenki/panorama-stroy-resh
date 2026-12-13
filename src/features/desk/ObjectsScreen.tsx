"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useDeskSearch } from "@/components/layout/AdminShell";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { annotationCount, latestProjectDate, formatRuDate } from "@/lib/project";
import { STATUS_LABEL, type ProjectStatus } from "@/lib/types";

const FILTERS: { id: "all" | ProjectStatus; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "active", label: "В работе" },
  { id: "review", label: "На согласовании" },
  { id: "done", label: "Завершены" },
  { id: "demo", label: "Демо" },
];

export function ObjectsScreen() {
  const { projects, updateProject, dirty, issues } = useCatalog();
  const { query } = useDeskSearch();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((item) => item.status === "active").length,
    review: projects.filter((item) => item.status === "review").length,
    done: projects.filter((item) => item.status === "done").length,
    demo: projects.filter((item) => item.status === "demo").length,
  }), [projects]);
  const visible = projects.filter((project) => {
    if (filter !== "all" && project.status !== filter) return false;
    const haystack = `${project.title} ${project.subtitle} ${project.rooms.map((room) => room.title).join(" ")}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <>
      {dirty && <div className={styles.banner}>Есть несохранённый черновик в этом браузере. На сайт он попадёт только после скачивания JSON и загрузки файла на хостинг.</div>}
      {issues.filter((item) => item.level === "error").map((item) => <p key={item.message} className={styles.warn}>{item.message}</p>)}
      <div className={styles.pageTitle}>
        <h2>Объекты</h2>
        <button type="button" className={styles.quiet} onClick={() => updateProject({
          id: `object-${Date.now().toString(36)}`,
          title: "Новый объект",
          subtitle: "Черновик",
          meta: "",
          status: "active",
          progress: { eom: 0, vk: 0, ov: 0 },
          floors: [{ id: "floor-1", title: "План 1 этажа", plan: null }],
          rooms: [],
          remarks: [],
          documents: [],
        })}>+ Новый объект</button>
      </div>
      <div className={styles.filters}>
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className={filter === item.id ? styles.on : ""} onClick={() => setFilter(item.id)}>
            {item.label} {counts[item.id]}
          </button>
        ))}
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Объект</th>
            <th>Готовность по разделам</th>
            <th>Помещений</th>
            <th>Последняя съёмка</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((project) => (
            <tr key={project.id}>
              <td>
                <Link className={styles.rowLink} href={`/admin/object/?id=${project.id}`}>{project.title}</Link>
                <span className={styles.sub}>{project.subtitle}</span>
              </td>
              <td>
                <div className={styles.bars}>
                  {(["eom", "vk", "ov"] as const).map((key) => (
                    <div key={key} className={styles.barMeter}>
                      <span>{key.toUpperCase()} {project.progress[key]}</span>
                      <div className={styles.track}><i style={{ width: `${project.progress[key]}%`, background: key === "eom" ? "var(--eom)" : key === "vk" ? "var(--vk)" : "var(--ov)" }} /></div>
                    </div>
                  ))}
                </div>
              </td>
              <td>{project.rooms.length}</td>
              <td>{formatRuDate(latestProjectDate(project))}</td>
              <td><span className={`${styles.status} ${styles[project.status]}`}>{STATUS_LABEL[project.status]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>Показано {visible.length} из {projects.length}. Разметка помещений: {projects.reduce((sum, project) => sum + project.rooms.reduce((inner, room) => inner + annotationCount(room), 0), 0)} элементов.</p>
    </>
  );
}
