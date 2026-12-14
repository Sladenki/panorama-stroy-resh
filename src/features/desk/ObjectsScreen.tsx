"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useCatalog } from "@/features/catalog";
import { latestProjectDate, formatRuDate } from "@/lib/project";
import type { Project, ProjectStatus } from "@/lib/types";
import { StatusMenu } from "./StatusMenu";

const FILTERS: { id: "all" | ProjectStatus; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "active", label: "В работе" },
  { id: "review", label: "На согласовании" },
  { id: "done", label: "Завершены" },
  { id: "demo", label: "Демо" },
];

export function ObjectsScreen() {
  const { projects, updateProject, removeProject, issues, ready } = useCatalog();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((item) => item.status === "active").length,
    review: projects.filter((item) => item.status === "review").length,
    done: projects.filter((item) => item.status === "done").length,
    demo: projects.filter((item) => item.status === "demo").length,
  }), [projects]);
  const visible = projects.filter((project) => filter === "all" || project.status === filter);

  function createObject() {
    const name = title.trim();
    if (!name) return;
    updateProject({
      id: `object-${Date.now().toString(36)}`,
      title: name,
      subtitle: subtitle.trim(),
      meta: "",
      status: "active",
      progress: { eom: 0, vk: 0, ov: 0 },
      floors: [{ id: "floor-1", title: "План 1 этажа", plan: null }],
      rooms: [],
      remarks: [],
      documents: [],
    });
    setTitle("");
    setSubtitle("");
    setCreating(false);
  }

  function setStatus(project: Project, status: ProjectStatus) {
    updateProject({ ...project, status });
  }

  return (
    <>
      {issues.filter((item) => item.level === "error").map((item) => <p key={item.message} className={styles.warn}>{item.message}</p>)}
      <div className={styles.pageTitle}>
        <h2>Объекты</h2>
        <button type="button" className={styles.addBtn} onClick={() => setCreating(true)}>+ Новый объект</button>
      </div>
      <div className={styles.filters}>
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className={filter === item.id ? styles.on : ""} onClick={() => setFilter(item.id)}>
            {item.label} {counts[item.id]}
          </button>
        ))}
      </div>
      {!ready ? <p className={styles.note}>Загрузка…</p> : visible.length === 0 ? <p className={styles.empty}>Показать нечего</p> : (
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Объект</th>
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
              <td>{project.rooms.length}</td>
              <td>{formatRuDate(latestProjectDate(project))}</td>
              <td>
                <div className={styles.rowActions}>
                  <StatusMenu value={project.status} onChange={(status) => setStatus(project, status)} />
                  <button type="button" className={styles.iconBtn} aria-label={`Удалить «${project.title}»`} onClick={() => setPendingDelete(project)}>
                    <span className={styles.trashIcon} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
      {creating && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setCreating(false); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); createObject(); }}>
            <h3>Новый объект</h3>
            <label className={styles.field}>Название
              <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} required />
            </label>
            <label className={styles.field}>Подпись
              <input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} placeholder="Необязательно" />
            </label>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.quiet} onClick={() => setCreating(false)}>Отмена</button>
              <button type="submit" className={styles.primary} disabled={!title.trim()}>Создать</button>
            </div>
          </form>
        </div>
      )}
      {pendingDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); removeProject(pendingDelete.id); setPendingDelete(null); }}>
            <h3>Удалить объект?</h3>
            <p>«{pendingDelete.title}» и его помещения пропадут из каталога.</p>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.quiet} onClick={() => setPendingDelete(null)}>Отмена</button>
              <button type="submit" className={styles.danger}>Удалить</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
