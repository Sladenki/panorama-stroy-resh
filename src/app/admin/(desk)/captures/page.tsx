"use client";

import Link from "next/link";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { formatRuDate } from "@/lib/project";
import { useDeskSearch } from "@/components/layout/AdminShell";
import styles from "@/components/layout/AdminShell.module.scss";

export default function CapturesPage() {
  const { projects } = useCatalog();
  const { query } = useDeskSearch();
  const rows = projects.flatMap((project) => project.rooms.flatMap((room) => room.points.flatMap((point) => point.captures.map((capture) => ({ project, room, point, capture })))));
  rows.sort((a, b) => b.capture.date.localeCompare(a.capture.date));
  const needle = query.trim().toLowerCase();
  const visible = rows.filter((row) => `${row.project.title} ${row.room.title} ${row.capture.label}`.toLowerCase().includes(needle));
  return (
    <>
      <h2>Съёмки</h2>
      <table className={styles.table}>
        <thead><tr><th>Дата</th><th>Объект</th><th>Помещение</th><th>Точка</th></tr></thead>
        <tbody>
          {visible.map((row) => (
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
