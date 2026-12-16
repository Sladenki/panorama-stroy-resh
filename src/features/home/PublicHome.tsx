"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchPublishedCatalog } from "@/lib/data";
import { formatRuDate, isPublicProject, latestCapture, latestProjectDate } from "@/lib/project";
import type { Project, SiteIndex } from "@/lib/types";

export function PublicHome() {
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPublishedCatalog()
      .then(({ index: site, projects: files }) => {
        setIndex(site);
        setProjects(files.filter(isPublicProject));
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Не удалось открыть каталог"));
  }, []);

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "28px 16px 48px" }}>
      <p style={{ color: "var(--brand)", fontWeight: 700, marginBottom: 4 }}>{index?.product || "Панорама"}</p>
      <h1 style={{ marginTop: 0 }}>{index?.company || "ООО «Строительные Решения»"}</h1>
      <p style={{ color: "var(--muted)" }}>Выберите помещение, чтобы открыть панораму. Эта страница только для просмотра.</p>
      {error && <p>{error}</p>}
      {projects.map((project) => (
        <section key={project.id} style={{ marginTop: 24 }}>
          <h2 style={{ marginBottom: 4 }}>{project.title}</h2>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>{project.subtitle} · съёмка {formatRuDate(latestProjectDate(project))}</p>
          {project.floors.map((floor) => (
            <div key={floor.id} style={{ marginTop: 16 }}>
              <h3>{floor.title}</h3>
              <div style={{ display: "grid", gap: 8 }}>
                {project.rooms.filter((room) => room.floorId === floor.id).map((room) => {
                  const capture = latestCapture(room);
                  return (
                    <Link key={room.id} href={`/space/?room=${encodeURIComponent(room.id)}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, background: "white", border: "1px solid var(--line)", borderRadius: 6, padding: "10px 12px" }}>
                      <span><strong>{room.num}. {room.title}</strong></span>
                      <span style={{ color: "var(--muted)" }}>{capture ? capture.label : "нет фото"}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}
      <p style={{ marginTop: 28 }}><Link href="/admin/">Рабочее место сотрудника</Link></p>
    </main>
  );
}
