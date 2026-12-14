"use client";

import Link from "next/link";
import { useCatalog } from "@/features/catalog";
import { formatRuDate, listCaptures } from "@/lib/project";
import styles from "@/components/layout/AdminShell.module.scss";

export function CapturesScreen() {
  const { projects } = useCatalog();
  const rows = projects
    .flatMap((project) => listCaptures(project).map((row) => ({ project, ...row })))
    .sort((a, b) => b.capture.date.localeCompare(a.capture.date));
  return (
    <>
      <h2>Съёмки</h2>
      <table className={styles.table}>
        <thead><tr><th>Дата</th><th>Объект</th><th>Помещение</th><th>Точка</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.point.id}-${row.capture.id}`}>
              <td>{formatRuDate(row.capture.date)}</td>
              <td>{row.project.title}</td>
              <td><Link href={`/admin/editor/?project=${row.project.id}&room=${row.room.id}`}>{row.room.title}</Link></td>
              <td>{row.point.title}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
