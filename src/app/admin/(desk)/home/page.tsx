"use client";

import Link from "next/link";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { formatRuDate, latestProjectDate } from "@/lib/project";
import styles from "@/components/layout/AdminShell.module.scss";

export default function HomeDeskPage() {
  const { projects, ready, error } = useCatalog();
  if (!ready) return <p>Загрузка…</p>;
  if (error) return <p>{error}</p>;
  const rooms = projects.reduce((sum, project) => sum + project.rooms.length, 0);
  const photos = projects.reduce((sum, project) => sum + project.rooms.reduce((inner, room) => inner + room.points.reduce((points, point) => points + point.captures.length, 0), 0), 0);
  return (
    <>
      <h2>Главная</h2>
      <div className={styles.cards}>
        <article className={styles.card}><strong>{projects.length}</strong><span className={styles.sub}>объектов в каталоге</span></article>
        <article className={styles.card}><strong>{rooms}</strong><span className={styles.sub}>помещений</span></article>
        <article className={styles.card}><strong>{photos}</strong><span className={styles.sub}>панорам</span></article>
      </div>
      <div className={styles.card} style={{ marginTop: 16 }}>
        {projects.map((project) => (
          <p key={project.id}><Link href={`/admin/object/?id=${project.id}`}>{project.title}</Link> <span className={styles.note}>{formatRuDate(latestProjectDate(project))}</span></p>
        ))}
      </div>
    </>
  );
}
