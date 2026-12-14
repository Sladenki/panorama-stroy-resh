"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { useCatalog } from "@/features/catalog";
import { cardCanvas, canvasPdf, qrDataUrl, qrSvg } from "@/features/qr";
import { absoluteRoomUrl } from "@/lib/data";
import { downloadBlob } from "@/lib/download";
import { readQuery } from "@/lib/query";

export function QrScreen() {
  const { projects, origin, setOrigin } = useCatalog();
  const [projectId, setProjectId] = useState("zaostrovye");
  const [roomId, setRoomId] = useState("");
  const [images, setImages] = useState<Record<string, string>>({});
  const highlightRef = useRef<HTMLElement>(null);
  const owner = projects.find((item) => item.rooms.some((room) => room.id === roomId));
  const project = projects.find((item) => item.id === projectId) || owner || projects[0];

  useEffect(() => {
    const query = readQuery();
    const requestedProject = query.get("project");
    const requestedRoom = query.get("room") || "";
    setRoomId(requestedRoom);
    if (requestedProject) setProjectId(requestedProject);
    else if (requestedRoom) {
      const found = projects.find((item) => item.rooms.some((room) => room.id === requestedRoom));
      if (found) setProjectId(found.id);
    }
  }, [projects]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    Promise.all(project.rooms.map(async (room) => {
      const url = absoluteRoomUrl(origin, room.id);
      return [room.id, await qrDataUrl(url)] as const;
    })).then((pairs) => {
      if (!cancelled) setImages(Object.fromEntries(pairs));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [project, origin]);

  useEffect(() => {
    if (!roomId) return;
    highlightRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [roomId, project?.id, images]);

  if (!project) return <p>Нет объектов.</p>;

  async function download(roomId: string, title: string, kind: "png" | "svg" | "pdf") {
    const url = absoluteRoomUrl(origin, roomId);
    if (kind === "svg") {
      downloadBlob(`${roomId}.svg`, new Blob([await qrSvg(url)], { type: "image/svg+xml" }));
      return;
    }
    const canvas = await cardCanvas(url, title, "Сканируйте камерой телефона. Откроется только просмотр.");
    if (kind === "png") {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) downloadBlob(`${roomId}.png`, blob);
      return;
    }
    downloadBlob(`${roomId}.pdf`, await canvasPdf(canvas));
  }

  return (
    <>
      <div className={styles.pageTitle}>
        <div>
          <h2>QR-коды для листов</h2>
          <p className={styles.note}>Код открывает публичную страницу помещения. Редактор по нему не открывается, число сканирований без сервера не считается.</p>
        </div>
        <a className={styles.quiet} href={`/space/${project.rooms[0]?.id || ""}/`}>Режим заказчика</a>
      </div>
      <label className={styles.field}>Адрес сайта, который попадёт в код
        <input value={origin} placeholder={typeof window !== "undefined" ? window.location.origin : "https://domain.ru"} onChange={(event) => setOrigin(event.target.value)} />
      </label>
      <label className={styles.field}>Объект
        <select value={project.id} onChange={(event) => setProjectId(event.target.value)}>
          {projects.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <div className={styles.cards}>
        {project.rooms.map((room) => (
          <article
            key={room.id}
            ref={room.id === roomId ? highlightRef : undefined}
            className={room.id === roomId ? `${styles.qrCard} ${styles.qrCardOn}` : styles.qrCard}
          >
            {images[room.id] ? <img src={images[room.id]} alt="" /> : <div className={styles.note}>Код…</div>}
            <div>
              <strong>{room.title}</strong>
              {room.id === roomId ? <span className={styles.qrMark}>Эта панорама</span> : null}
              <span className={styles.sub}>{room.id}</span>
              <span className={styles.sub}>{absoluteRoomUrl(origin, room.id)}</span>
              <div className={styles.actions}>
                <button type="button" onClick={() => download(room.id, room.title, "png")}>PNG</button>
                <button type="button" onClick={() => download(room.id, room.title, "svg")}>SVG</button>
                <button type="button" onClick={() => download(room.id, room.title, "pdf")}>PDF</button>
                <button type="button" onClick={() => navigator.clipboard.writeText(absoluteRoomUrl(origin, room.id))}>Копировать ссылку</button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
