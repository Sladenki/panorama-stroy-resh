"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchPublishedCatalog, isDeskSession, roomPublicPath } from "@/lib/data";
import { formatRuDate, isDeskProject, latestCapture, latestProjectDate } from "@/lib/project";
import type { Project, SiteIndex } from "@/lib/types";
import styles from "./PublicHome.module.scss";

export function PublicHome() {
  const [desk, setDesk] = useState(false);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const admin = isDeskSession();
    setDesk(admin);
    if (!admin) return;
    fetchPublishedCatalog()
      .then(({ index: site, projects: files }) => {
        setIndex(site);
        setProjects(files.filter(isDeskProject));
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Не удалось открыть каталог"));
  }, []);

  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <div>
          <p className={styles.kicker}>{index?.product || "Панорама"}</p>
          <h1 className={styles.title}>{index?.company || "ООО «Строительные Решения»"}</h1>
          <p className={styles.lead}>
            {desk
              ? "Выберите помещение, чтобы открыть панораму, или вернитесь в админку."
              : "Откройте панораму по QR-коду помещения."}
          </p>
        </div>
        {desk ? <Link href="/admin/" className={styles.adminBtn}>В админку</Link> : null}
      </div>
      {desk && error ? <p>{error}</p> : null}
      {desk ? projects.map((project) => (
        <section key={project.id} className={styles.project}>
          <h2>{project.title}</h2>
          <p className={styles.meta}>{project.subtitle} · съёмка {formatRuDate(latestProjectDate(project))}</p>
          {project.floors.map((floor) => (
            <div key={floor.id} className={styles.floor}>
              <h3>{floor.title}</h3>
              <div className={styles.rooms}>
                {project.rooms.filter((room) => room.floorId === floor.id).map((room) => {
                  const capture = latestCapture(room);
                  return (
                    <Link key={room.id} href={roomPublicPath(room.id)} className={styles.room}>
                      <span><strong>{room.num}. {room.title}</strong></span>
                      <span>{capture ? capture.label : "нет фото"}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )) : null}
    </main>
  );
}
