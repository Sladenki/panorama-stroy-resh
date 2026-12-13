"use client";

import { useState } from "react";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import styles from "@/components/layout/AdminShell.module.scss";

export default function RemarksPage() {
  const { projects, updateProject } = useCatalog();
  const [text, setText] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id || "zaostrovye");
  const project = projects.find((item) => item.id === projectId) || projects[0];

  return (
    <>
      <h2>Замечания</h2>
      <p className={styles.note}>Замечания записываются в JSON объекта. Пока файл не загружен на хостинг, их видит только этот браузер.</p>
      {project && (
        <form className={styles.card} onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const next = structuredClone(project);
          next.remarks.push({ id: crypto.randomUUID(), text: text.trim(), date: new Date().toISOString().slice(0, 10) });
          updateProject(next);
          setText("");
        }}>
          <label className={styles.field}>Объект
            <select value={project.id} onChange={(event) => setProjectId(event.target.value)}>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <label className={styles.field}>Текст<input value={text} onChange={(event) => setText(event.target.value)} /></label>
          <button className={styles.primary} type="submit">Добавить</button>
        </form>
      )}
      <div style={{ marginTop: 12 }}>
        {project?.remarks.map((remark) => (
          <article key={remark.id} className={styles.card} style={{ marginTop: 8 }}>
            <strong>{remark.date}</strong>
            <p>{remark.text}</p>
            <button type="button" onClick={() => {
              const next = structuredClone(project);
              next.remarks = next.remarks.filter((item) => item.id !== remark.id);
              updateProject(next);
            }}>Удалить</button>
          </article>
        ))}
        {project && project.remarks.length === 0 && <p className={styles.note}>Замечаний нет.</p>}
      </div>
    </>
  );
}
