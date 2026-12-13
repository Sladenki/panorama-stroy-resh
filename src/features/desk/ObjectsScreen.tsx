"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useDeskSearch } from "@/components/layout/AdminShell";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { latestProjectDate, formatRuDate } from "@/lib/project";
import { STATUS_LABEL, type Project, type ProjectStatus } from "@/lib/types";

const FILTERS: { id: "all" | ProjectStatus; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "active", label: "В работе" },
  { id: "review", label: "На согласовании" },
  { id: "done", label: "Завершены" },
  { id: "demo", label: "Демо" },
];

export function ObjectsScreen() {
  const { projects, updateProject, removeProject, issues, ready } = useCatalog();
  const { query } = useDeskSearch();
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
  const visible = projects.filter((project) => {
    if (filter !== "all" && project.status !== filter) return false;
    const haystack = `${project.title} ${project.subtitle} ${project.rooms.map((room) => room.title).join(" ")}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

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

const STATUSES = Object.keys(STATUS_LABEL) as ProjectStatus[];

export function StatusMenu({ value, onChange }: { value: ProjectStatus; onChange: (status: ProjectStatus) => void }) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0, width: 196 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const height = STATUSES.length * 34 + 8;
    const width = Math.max(rect.width, 196);
    const top = window.innerHeight - rect.bottom < height && rect.top > height ? rect.top - height - 4 : rect.bottom + 4;
    const left = Math.min(rect.left, window.innerWidth - width - 8);
    setBox({ top, left, width });
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    place();
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  return (
    <div className={styles.statusMenu} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={`${styles.status} ${styles[value]} ${styles.statusTrigger}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Статус объекта"
        onClick={() => { place(); setOpen((current) => !current); }}
      >
        {STATUS_LABEL[value]}
        <span className={styles.chevron} />
      </button>
      {open && (
        <div className={styles.statusList} role="listbox" aria-label="Статус объекта" style={{ top: box.top, left: box.left, width: box.width }}>
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              role="option"
              aria-selected={status === value}
              className={styles.statusOption}
              onClick={() => { onChange(status); setOpen(false); }}
            >
              <span className={`${styles.swatch} ${styles[status]}`} />
              {STATUS_LABEL[status]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
