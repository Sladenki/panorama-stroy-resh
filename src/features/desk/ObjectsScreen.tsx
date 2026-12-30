"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useCatalog } from "@/features/catalog";
import { latestProjectDate, formatRuDate } from "@/lib/project";
import { emptyProgress } from "@/lib/layers";
import { allocateProjectId } from "@/lib/slug";
import { DEFAULT_LAYERS, type Project, type ProjectStatus } from "@/lib/types";
import { StatusMenu } from "./StatusMenu";

const FILTERS: { id: "all" | Exclude<ProjectStatus, "demo">; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "active", label: "В работе" },
  { id: "review", label: "На согласовании" },
  { id: "done", label: "Завершены" },
];

export function ObjectsScreen() {
  const { projects, updateProject, removeProject, issues, ready } = useCatalog();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [draft, setDraft] = useState<{ id?: string; title: string; subtitle: string; meta: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((item) => item.status === "active").length,
    review: projects.filter((item) => item.status === "review").length,
    done: projects.filter((item) => item.status === "done").length,
  }), [projects]);
  const visible = projects.filter((project) => filter === "all" || project.status === filter);

  function saveDraft() {
    if (!draft) return;
    const name = draft.title.trim();
    if (!name) return;
    if (draft.id) {
      const current = projects.find((item) => item.id === draft.id);
      if (!current) return;
      updateProject({ ...current, title: name, subtitle: draft.subtitle.trim(), meta: draft.meta.trim() });
    } else {
      updateProject({
        id: allocateProjectId(name, projects.map((item) => item.id)),
        title: name,
        subtitle: draft.subtitle.trim(),
        meta: draft.meta.trim(),
        status: "active",
        layers: DEFAULT_LAYERS.map((layer) => ({ ...layer })),
        progress: emptyProgress(DEFAULT_LAYERS),
        floors: [{ id: "floor-1", title: "План 1 этажа", plan: null }],
        rooms: [],
        remarks: [],
        documents: [],
      });
    }
    setDraft(null);
  }

  function setStatus(project: Project, status: ProjectStatus) {
    updateProject({ ...project, status });
  }

  return (
    <>
      {issues.filter((item) => item.level === "error").map((item) => <p key={item.message} className={styles.warn}>{item.message}</p>)}
      <div className={styles.pageTitle}>
        <h2>Объекты</h2>
        <button type="button" className={styles.addBtn} onClick={() => setDraft({ title: "", subtitle: "", meta: "" })}>
          <span className={styles.addMark} aria-hidden>+</span>
          Новый объект
        </button>
      </div>
      <div className={styles.filters}>
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className={filter === item.id ? styles.on : ""} onClick={() => setFilter(item.id)}>
            {item.label} {counts[item.id]}
          </button>
        ))}
      </div>
      {!ready ? <p className={styles.note}>Загрузка…</p> : visible.length === 0 ? <p className={styles.empty}>Показать нечего</p> : (
      <table className={`${styles.table} ${styles.objectsTable}`}>
        <thead>
          <tr>
            <th>Объект</th>
            <th>Помещений</th>
            <th>Последняя съёмка</th>
            <th>Статус</th>
            <th className={styles.rowActionsHead}><span className={styles.srOnly}>Действия</span></th>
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
                <StatusMenu value={project.status} onChange={(status) => setStatus(project, status)} />
              </td>
              <td>
                <div className={styles.rowActions}>
                  <button
                    type="button"
                    className={styles.textBtn}
                    onClick={() => setDraft({ id: project.id, title: project.title, subtitle: project.subtitle, meta: project.meta || "" })}
                  >
                    Изменить
                  </button>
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
      {draft && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); saveDraft(); }}>
            <header>
              <h3>{draft.id ? "Изменить объект" : "Новый объект"}</h3>
              <button type="button" className={styles.dialogClose} aria-label="Закрыть" onClick={() => setDraft(null)}>×</button>
            </header>
            <label className={styles.field}>Название
              <input autoFocus value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required />
            </label>
            <label className={styles.field}>Адрес
              <input value={draft.subtitle} onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })} />
            </label>
            <label className={styles.field}>Кадастровый номер
              <input value={draft.meta} onChange={(event) => setDraft({ ...draft, meta: event.target.value })} />
            </label>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.quiet} onClick={() => setDraft(null)}>Отмена</button>
              <button type="submit" className={styles.primary} disabled={!draft.title.trim()}>{draft.id ? "Сохранить" : "Создать"}</button>
            </div>
          </form>
        </div>
      )}
      {pendingDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); removeProject(pendingDelete.id); setPendingDelete(null); }}>
            <header>
              <div>
                <h3>Удалить объект?</h3>
                <p>{pendingDelete.title}</p>
              </div>
              <button type="button" className={styles.dialogClose} aria-label="Закрыть" onClick={() => setPendingDelete(null)}>×</button>
            </header>
            <p>Планы, точки и заметки объекта будут удалены без возможности восстановления.</p>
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
