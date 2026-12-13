"use client";

import { useState } from "react";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { formatRuDate } from "@/lib/project";
import styles from "@/components/layout/AdminShell.module.scss";

export default function DocumentsPage() {
  const { projects, updateProject } = useCatalog();
  const [projectId, setProjectId] = useState("zaostrovye");
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("/documents/");
  const project = projects.find((item) => item.id === projectId) || projects[0];

  return (
    <>
      <h2>Акты и документы</h2>
      <p className={styles.note}>Документ — это ссылка на файл. Сам PDF или скан загружается на хостинг отдельно, в JSON хранится только путь.</p>
      {project && (
        <>
          <ul>
            {project.documents.map((doc) => (
              <li key={doc.id}><a href={doc.href}>{doc.title}</a> <span className={styles.note}>{formatRuDate(doc.date)} · {doc.href}</span></li>
            ))}
          </ul>
          <form className={styles.card} onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim() || !href.trim()) return;
            const next = structuredClone(project);
            next.documents.push({ id: crypto.randomUUID(), title: title.trim(), href: href.trim(), date: new Date().toISOString().slice(0, 10) });
            updateProject(next);
            setTitle("");
          }}>
            <label className={styles.field}>Объект
              <select value={project.id} onChange={(event) => setProjectId(event.target.value)}>
                {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </label>
            <label className={styles.field}>Название<input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label className={styles.field}>Путь на хостинге<input value={href} onChange={(event) => setHref(event.target.value)} /></label>
            <button className={styles.primary} type="submit">Добавить ссылку</button>
          </form>
        </>
      )}
    </>
  );
}
