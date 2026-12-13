"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { annotationCount, formatRuDate, latestCapture, layerState } from "@/lib/project";
import { STATUS_LABEL, type LayerId, type Project } from "@/lib/types";

const TABS = ["Обзор", "Помещения", "Планы", "Съёмки", "Акты"] as const;

export function ObjectScreen() {
  const { projects, updateProject, removeProject, rememberFile, previewFor } = useCatalog();
  const [projectId, setProjectId] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Помещения");
  const [floorId, setFloorId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") || "zaostrovye";
    setProjectId(id);
  }, []);

  const project = projects.find((item) => item.id === projectId);
  useEffect(() => {
    if (project && !floorId) setFloorId(project.floors[0]?.id || "");
  }, [project, floorId]);
  if (!projectId) return <p>Загрузка…</p>;
  if (!project) return <p>Объект не найден в каталоге.</p>;

  const floor = project.floors.find((item) => item.id === floorId) || project.floors[0];
  const rooms = project.rooms.filter((room) => !floor || room.floorId === floor.id);

  function patch(change: (draft: Project) => void) {
    if (!project) return;
    const next = structuredClone(project);
    change(next);
    updateProject(next);
  }

  return (
    <>
      <p className={styles.crumb}>Объекты / {project.title}</p>
      <div className={styles.pageTitle}>
        <h2>{project.title} <span className={`${styles.status} ${styles[project.status]}`}>{STATUS_LABEL[project.status]}</span></h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={styles.textBtn} onClick={() => setConfirmDelete(true)}>Удалить</button>
          <Link className={styles.quiet} href={`/admin/qr/?project=${project.id}`}>QR-коды</Link>
          <Link className={styles.primary} href={`/admin/editor/?project=${project.id}&room=${project.rooms[0]?.id || ""}`}>Редактор</Link>
        </div>
      </div>
      <div className={styles.tabs}>
        {TABS.map((item) => <button key={item} type="button" className={`${styles.tab} ${tab === item ? styles.on : ""}`} onClick={() => setTab(item)}>{item}</button>)}
      </div>
      {tab === "Обзор" && (
        <div className={styles.card}>
          <label className={styles.field}>Название<input value={project.title} onChange={(event) => patch((draft) => { draft.title = event.target.value; })} /></label>
          <label className={styles.field}>Подпись<input value={project.subtitle} onChange={(event) => patch((draft) => { draft.subtitle = event.target.value; })} /></label>
          <label className={styles.field}>Статус
            <select value={project.status} onChange={(event) => patch((draft) => { draft.status = event.target.value as typeof project.status; })}>
              <option value="active">В работе</option>
              <option value="review">На согласовании</option>
              <option value="done">Завершён</option>
              <option value="demo">Демо</option>
            </select>
          </label>
          <p>Готовность разделов хранится в JSON и показывается в списке объектов. Это ручная оценка, не расчёт с сервера.</p>
          {(["eom", "vk", "ov"] as const).map((key) => (
            <label key={key} className={styles.field}>{key.toUpperCase()}, %
              <input type="number" min={0} max={100} value={project.progress[key]} onChange={(event) => patch((draft) => { draft.progress[key] = Number(event.target.value); })} />
            </label>
          ))}
        </div>
      )}
      {tab === "Помещения" && (
        <div className={styles.grid}>
          <div className={styles.card}>
            <table className={styles.table}>
              <thead>
                <tr><th>№</th><th>Помещение</th><th>ЭОМ</th><th>ВК</th><th>ОВ</th><th>Панорама</th><th>Элементов</th></tr>
              </thead>
              <tbody>
                {project.rooms.map((room) => {
                  const capture = latestCapture(room);
                  return (
                    <tr key={room.id}>
                      <td><span className={styles.num}>{room.num}</span></td>
                      <td><Link href={`/admin/editor/?project=${project.id}&room=${room.id}`}>{room.title}</Link><span className={styles.sub}>{room.id}</span></td>
                      {(["eom", "vk", "ov"] as LayerId[]).map((layer) => <td key={layer}><i className={`${styles.dot} ${styles[layerState(room, layer)]}`} /></td>)}
                      <td>{capture ? `${capture.label}${capture.time ? ` · ${capture.time}` : ""}` : <span className={styles.status + " " + styles.review}>нет фото</span>}</td>
                      <td>{annotationCount(room)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className={styles.note}>● готово — есть разметка слоя. ○ в работе — есть панорама. ○ нет данных — пустая точка.</p>
          </div>
          <div>
            <PlanCard projectId={project.id} floorTitle={floor?.title || "План"} plan={floor?.plan || null} preview={floor?.plan ? previewFor(floor.plan) : undefined} rooms={rooms} />
            <div className={styles.card} style={{ marginTop: 12 }}>
              <strong>Последние съёмки</strong>
              {project.rooms.flatMap((room) => room.points.flatMap((point) => point.captures.map((capture) => ({ room, point, capture }))))
                .sort((a, b) => b.capture.date.localeCompare(a.capture.date))
                .slice(0, 5)
                .map((item) => (
                  <p key={`${item.room.id}-${item.point.id}-${item.capture.id}`} className={styles.note}>{formatRuDate(item.capture.date)} — {item.room.title}</p>
                ))}
            </div>
          </div>
        </div>
      )}
      {tab === "Планы" && (
        <div className={styles.card}>
          <div className={styles.filters}>
            {project.floors.map((item) => <button key={item.id} type="button" className={item.id === floor?.id ? styles.on : ""} onClick={() => setFloorId(item.id)}>{item.title}</button>)}
          </div>
          <label className={styles.field}>Файл плана (PNG/JPG). После экспорта его нужно положить по пути из поля.
            <input type="file" accept="image/png,image/jpeg" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file || !floor) return;
              const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] || ".png";
              const src = `/plans/${project.id}/${floor.id}${ext.toLowerCase()}`;
              rememberFile(src, file);
              patch((draft) => {
                const target = draft.floors.find((item) => item.id === floor.id);
                if (target) target.plan = src;
              });
            }} />
          </label>
          <PlanCard projectId={project.id} floorTitle={floor?.title || "План"} plan={floor?.plan || null} preview={floor?.plan ? previewFor(floor.plan) : undefined} rooms={rooms} />
        </div>
      )}
      {tab === "Съёмки" && <CaptureList projectId={project.id} />}
      {tab === "Акты" && (
        <ul>{project.documents.map((doc) => <li key={doc.id}><a href={doc.href}>{doc.title}</a> <span className={styles.note}>{formatRuDate(doc.date)}</span></li>)}</ul>
      )}
      {confirmDelete && (
        <div className={styles.modal}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); removeProject(project.id); window.location.href = "/admin/"; }}>
            <h3>Удалить объект?</h3>
            <p>«{project.title}» и его помещения пропадут из каталога.</p>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.quiet} onClick={() => setConfirmDelete(false)}>Отмена</button>
              <button type="submit" className={styles.danger}>Удалить</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function PlanCard({ projectId, floorTitle, plan, preview, rooms }: { projectId: string; floorTitle: string; plan: string | null; preview?: string; rooms: { id: string; num: number; title: string; planX: number; planY: number }[] }) {
  return (
    <div className={styles.card}>
      <strong>{floorTitle}</strong>
      <div className={styles.planBox}>
        {plan ? <img src={preview || plan} alt={floorTitle} /> : <div className={styles.note}>План не загружен</div>}
        {rooms.map((room) => (
          <Link key={room.id} href={`/admin/editor/?project=${projectId}&room=${room.id}`} className={styles.pin} style={{ left: `${room.planX}%`, top: `${room.planY}%` }}>{room.num}</Link>
        ))}
      </div>
    </div>
  );
}

function CaptureList({ projectId }: { projectId: string }) {
  const { projects } = useCatalog();
  const project = projects.find((item) => item.id === projectId);
  if (!project) return null;
  const rows = project.rooms.flatMap((room) => room.points.flatMap((point) => point.captures.map((capture) => ({ room, point, capture }))));
  rows.sort((a, b) => b.capture.date.localeCompare(a.capture.date));
  return (
    <table className={styles.table}>
      <thead><tr><th>Дата</th><th>Помещение</th><th>Точка</th><th>Файл</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.point.id}-${row.capture.id}`}>
            <td>{formatRuDate(row.capture.date)}</td>
            <td>{row.room.title}</td>
            <td>{row.point.title}</td>
            <td className={styles.note}>{row.capture.src || row.capture.procedural || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
