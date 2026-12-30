"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/components/layout/AdminShell.module.scss";
import { SelectMenu } from "@/components/ui/SelectMenu";
import { useCatalog } from "@/features/catalog";
import { cardCanvas, canvasPdf, qrDataUrl, qrSvg } from "@/features/qr";
import { absoluteRoomUrl } from "@/lib/data";
import { downloadBlob } from "@/lib/download";
import { readQuery } from "@/lib/query";

export function QrScreen() {
  const { projects, origin } = useCatalog();
  const [projectId, setProjectId] = useState("zaostrovye");
  const [roomId, setRoomId] = useState("");
  const [images, setImages] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState("");
  const [scanId, setScanId] = useState("");
  const [scanImage, setScanImage] = useState("");
  const highlightRef = useRef<HTMLElement>(null);
  const owner = projects.find((item) => item.rooms.some((room) => room.id === roomId));
  const project = projects.find((item) => item.id === projectId) || owner || projects[0];
  const scanRoom = project?.rooms.find((room) => room.id === scanId);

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

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(""), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  useEffect(() => {
    if (!scanId) {
      setScanImage("");
      return;
    }
    let cancelled = false;
    qrDataUrl(absoluteRoomUrl(origin, scanId), 720).then((image) => {
      if (!cancelled) setScanImage(image);
    }).catch(() => undefined);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setScanId("");
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [scanId, origin]);

  if (!project) return <p>Нет объектов.</p>;

  async function copyLink(id: string) {
    const url = absoluteRoomUrl(origin, id);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.left = "-9999px";
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopiedId(id);
  }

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
        </div>
      </div>
      <div className={styles.qrPicker}>
        <SelectMenu
          value={project.id}
          ariaLabel="Объект"
          options={projects.map((item) => ({ value: item.id, label: item.title }))}
          onChange={setProjectId}
        />
      </div>
      <div className={styles.cards}>
        {project.rooms.map((room) => (
          <article
            key={room.id}
            ref={room.id === roomId ? highlightRef : undefined}
            className={room.id === roomId ? `${styles.qrCard} ${styles.qrCardOn}` : styles.qrCard}
          >
            <button
              type="button"
              className={styles.qrPreview}
              aria-label={`Открыть QR-код: ${room.title}`}
              disabled={!images[room.id]}
              onClick={() => setScanId(room.id)}
            >
              {images[room.id] ? <img src={images[room.id]} alt="" /> : <div className={styles.note}>Код…</div>}
            </button>
            <div className={styles.qrBody}>
              <strong>{room.title}</strong>
              <div className={styles.qrMeta}>
                <span className={styles.qrId}>{room.id}</span>
                {room.id === roomId ? <span className={styles.qrMark}>Эта панорама</span> : null}
              </div>
              <span className={styles.qrUrl} title={absoluteRoomUrl(origin, room.id)}>{absoluteRoomUrl(origin, room.id)}</span>
              <div className={styles.qrActions}>
                <button type="button" onClick={() => download(room.id, room.title, "png")}>PNG</button>
                <button type="button" onClick={() => download(room.id, room.title, "svg")}>SVG</button>
                <button type="button" onClick={() => download(room.id, room.title, "pdf")}>PDF</button>
                <button
                  type="button"
                  className={styles.qrCopy}
                  onClick={() => { void copyLink(room.id); }}
                >
                  {copiedId === room.id ? "Скопировано" : "Копировать ссылку"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {scanRoom && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setScanId(""); }}>
          <article className={styles.qrScan} role="dialog" aria-modal="true" aria-labelledby="qr-scan-title">
            <header>
              <div>
                <h3 id="qr-scan-title">{scanRoom.title}</h3>
                <p>Наведите камеру телефона на код</p>
              </div>
              <button type="button" className={styles.dialogClose} aria-label="Закрыть" onClick={() => setScanId("")}>×</button>
            </header>
            <div className={styles.qrScanCode}>
              {scanImage ? <img src={scanImage} alt={`QR-код: ${scanRoom.title}`} /> : <div className={styles.note}>Код…</div>}
            </div>
          </article>
        </div>
      )}
    </>
  );
}
