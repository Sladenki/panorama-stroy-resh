"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useCatalog } from "@/features/catalog";
import { annotationCount, formatRuDate, latestCapture, layerState, listCaptures, patchProject } from "@/lib/project";
import { readQuery } from "@/lib/query";
import { makeRoom } from "@/lib/rooms";
import { objectLayers, roomLayers } from "@/lib/layers";
import { STATUS_LABEL, type Project } from "@/lib/types";
import { StatusMenu } from "./StatusMenu";

const TABS = ["Обзор", "Помещения", "Планы", "Съёмки", "Акты"] as const;

export function ObjectScreen() {
  const { projects, updateProject, removeProject, rememberFile, previewFor } = useCatalog();
  const [projectId, setProjectId] = useState("");
  const [tabChoice, setTabChoice] = useState<(typeof TABS)[number] | null>(null);
  const [floorId, setFloorId] = useState("");
  const [addingPin, setAddingPin] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setProjectId(readQuery().get("id") || "zaostrovye");
  }, []);

  const project = projects.find((item) => item.id === projectId);
  if (!projectId) return <p>Загрузка…</p>;
  if (!project) return <p>Объект не найден в каталоге.</p>;

  const tab = tabChoice ?? (project.rooms.length === 0 ? "Планы" : "Помещения");
  const floor = project.floors.find((item) => item.id === floorId) || project.floors[0];
  const rooms = project.rooms.filter((room) => !floor || room.floorId === floor.id);

  function patch(change: (draft: Project) => void) {
    if (!project) return;
    updateProject(patchProject(project, change));
  }

  function addRoomAt(x: number, y: number) {
    if (!project || !floor) return;
    const room = makeRoom(project, floor.id, x, y);
    if (!room) return;
    patch((draft) => {
      draft.rooms.push(room);
    });
    setAddingPin(false);
  }

  return (
    <>
      <p className={styles.crumb}>Объекты / {project.title}</p>
      <div className={styles.pageTitle}>
        <div className={styles.heading}>
          <h2>{project.title}</h2>
          <span className={`${styles.status} ${styles[project.status]}`}>{STATUS_LABEL[project.status as keyof typeof STATUS_LABEL] ?? project.status}</span>
        </div>
        <div className={styles.pageActions}>
          <Link className={styles.pageBtn} href={`/admin/qr/?project=${project.id}`}>QR-коды</Link>
          <Link className={styles.addBtn} href={`/admin/editor/?project=${project.id}&room=${project.rooms[0]?.id || ""}`}>Редактор</Link>
          <button type="button" className={styles.iconBtn} aria-label="Удалить объект" onClick={() => setConfirmDelete(true)}>
            <span className={styles.trashIcon} />
          </button>
        </div>
      </div>
      <div className={styles.tabs}>
        {TABS.map((item) => <button key={item} type="button" className={`${styles.tab} ${tab === item ? styles.on : ""}`} onClick={() => setTabChoice(item)}>{item}</button>)}
      </div>
      {tab === "Обзор" && (
        <div className={styles.card}>
          <div className={styles.formGrid}>
            <label className={styles.field}>Название<input value={project.title} onChange={(event) => patch((draft) => { draft.title = event.target.value; })} /></label>
            <label className={styles.field}>Подпись<input value={project.subtitle} onChange={(event) => patch((draft) => { draft.subtitle = event.target.value; })} /></label>
            <div className={styles.field}>Статус
              <StatusMenu value={project.status} onChange={(status) => patch((draft) => { draft.status = status; })} />
            </div>
          </div>
        </div>
      )}
      {tab === "Помещения" && (
        project.rooms.length === 0 ? (
          <p className={styles.empty}>Помещений пока нет. Откройте вкладку «Планы», загрузите чертёж и поставьте точку.</p>
        ) : (
          <div className={styles.card}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Помещение</th>
                  {objectLayers(project).map((layer) => <th key={layer.id}>{layer.short}</th>)}
                  <th>Панорама</th>
                  <th>Элементов</th>
                </tr>
              </thead>
              <tbody>
                {project.rooms.map((room) => {
                  const capture = latestCapture(room);
                  return (
                    <tr key={room.id}>
                      <td><span className={styles.num}>{room.num}</span></td>
                      <td><Link href={`/admin/editor/?project=${project.id}&room=${room.id}`}>{room.title}</Link><span className={styles.sub}>{room.id}</span></td>
                      {objectLayers(project).map((layer) => {
                        const own = roomLayers(project, room).some((item) => item.id === layer.id);
                        return <td key={layer.id}>{own ? <i className={`${styles.dot} ${styles[layerState(room, layer.id)]}`} title={layer.name} /> : <span className={styles.note}>—</span>}</td>;
                      })}
                      <td>{capture ? `${capture.label}${capture.time ? ` · ${capture.time}` : ""}` : <span className={styles.status + " " + styles.review}>нет фото</span>}</td>
                      <td>{annotationCount(room)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
      {tab === "Планы" && (
        <div className={styles.card}>
          <div className={styles.filters}>
            {project.floors.map((item) => <button key={item.id} type="button" className={item.id === floor?.id ? styles.on : ""} onClick={() => { setFloorId(item.id); setAddingPin(false); }}>{item.title}</button>)}
          </div>
          <div className={styles.uploadRow}>
            <label className={styles.uploadBtn}>
              <span className={`${styles.navIcon} ${styles.uploadGlyph}`} style={{ "--icon": "url(/icons/nav-document.svg)" } as CSSProperties} />
              Загрузить план
              <input type="file" accept="image/png,image/jpeg" onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file || !floor) return;
                const ext = file.name.match(/\.[a-z0-9]+$/i)?.[0] || ".png";
                const src = `/plans/${project.id}/${floor.id}${ext.toLowerCase()}`;
                void rememberFile(src, file);
                patch((draft) => {
                  const target = draft.floors.find((item) => item.id === floor.id);
                  if (target) target.plan = src;
                });
              }} />
            </label>
            <button
              type="button"
              className={addingPin ? styles.addBtn : styles.quiet}
              disabled={!floor?.plan}
              onClick={() => setAddingPin((value) => !value)}
            >
              {addingPin ? "Кликните по плану" : "+ Точка на плане"}
            </button>
            <span className={styles.note}>{floor?.plan ? floor.plan : "PNG или JPG"}</span>
          </div>
          <p className={styles.note}>Загрузите чертёж, поставьте точку на плане, затем откройте её и загрузите фото 360°.</p>
          <PlanCard
            projectId={project.id}
            floorTitle={floor?.title || "План"}
            plan={floor?.plan || null}
            preview={floor?.plan ? previewFor(floor.plan) : undefined}
            rooms={rooms}
            adding={addingPin}
            onAddRoom={addRoomAt}
          />
        </div>
      )}
      {tab === "Съёмки" && <CaptureList projectId={project.id} />}
      {tab === "Акты" && (
        <ul>{project.documents.map((doc) => <li key={doc.id}><a href={doc.href}>{doc.title}</a> <span className={styles.note}>{formatRuDate(doc.date)}</span></li>)}</ul>
      )}
      {confirmDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmDelete(false); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); removeProject(project.id); window.location.href = "/admin/"; }}>
            <header>
              <div>
                <h3>Удалить объект?</h3>
                <p>{project.title}</p>
              </div>
              <button type="button" className={styles.dialogClose} aria-label="Закрыть" onClick={() => setConfirmDelete(false)}>×</button>
            </header>
            <p>Планы, точки и заметки объекта будут удалены без возможности восстановления.</p>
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

function PlanCard({
  projectId,
  floorTitle,
  plan,
  preview,
  rooms,
  adding = false,
  onAddRoom,
}: {
  projectId: string;
  floorTitle: string;
  plan: string | null;
  preview?: string;
  rooms: { id: string; num: number; title: string; planX: number; planY: number }[];
  adding?: boolean;
  onAddRoom?: (x: number, y: number) => void;
}) {
  return (
    <div
      className={`${styles.planBox} ${adding ? styles.planBoxAdding : ""}`}
      onClick={(event) => {
        if (!adding || !plan || !onAddRoom) return;
        const image = event.currentTarget.querySelector("img");
        const rect = (image || event.currentTarget).getBoundingClientRect();
        onAddRoom(((event.clientX - rect.left) / rect.width) * 100, ((event.clientY - rect.top) / rect.height) * 100);
      }}
    >
      {plan ? (
        <div className={styles.planImage}>
          <img src={preview || plan} alt={floorTitle} />
          {rooms.map((room) => (
            <Link
              key={room.id}
              href={`/admin/editor/?project=${projectId}&room=${room.id}`}
              className={styles.pin}
              style={{ left: `${room.planX}%`, top: `${room.planY}%` }}
              onClick={(event) => { if (adding) event.preventDefault(); event.stopPropagation(); }}
            >
              {room.num}
            </Link>
          ))}
        </div>
      ) : <div className={styles.planEmpty}>Сначала загрузите чертёж</div>}
    </div>
  );
}

function CaptureList({ projectId }: { projectId: string }) {
  const { projects } = useCatalog();
  const project = projects.find((item) => item.id === projectId);
  if (!project) return null;
  const rows = listCaptures(project).sort((a, b) => b.capture.date.localeCompare(a.capture.date));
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
