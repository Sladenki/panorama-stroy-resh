"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SaveBar, useCatalog } from "@/features/catalog";
import { PanoramaWorkspace } from "@/features/panorama";
import { readQuery } from "@/lib/query";
import styles from "./EditorScreen.module.scss";

function readEditorQuery() {
  const params = readQuery();
  return {
    projectId: params.get("project") || "",
    roomId: params.get("room") || "",
  };
}

export function EditorScreen() {
  const catalog = useCatalog();
  const [projectId, setProjectId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [queryReady, setQueryReady] = useState(false);
  const project = catalog.projects.find((item) => item.id === projectId) || catalog.projects[0];

  useEffect(() => {
    if (!catalog.ready || queryReady) return;
    const next = readEditorQuery();
    const selected = catalog.projects.find((item) => item.id === next.projectId) || catalog.projects[0];
    const validRoom = next.roomId && selected?.rooms.some((room) => room.id === next.roomId)
      ? next.roomId
      : selected?.rooms[0]?.id || "";
    setProjectId(selected?.id || "");
    setRoomId(validRoom);
    setQueryReady(true);
  }, [catalog.ready, catalog.projects, queryReady]);

  if (!catalog.ready || !queryReady) return <p style={{ padding: 24 }}>Читаем каталог…</p>;
  if (!project || !roomId) {
    return (
      <main style={{ padding: 24 }}>
        <p>В объекте пока нет помещений.</p>
        <p>Откройте карточку, вкладка «Планы»: загрузите чертёж и поставьте точку, затем загрузите фото 360°.</p>
        {project ? <p><Link href={`/admin/object/?id=${project.id}`}>К карточке объекта</Link></p> : null}
      </main>
    );
  }

  return (
    <div className={styles.page}>
      <SaveBar />
      <PanoramaWorkspace
        key={`${project.id}-${roomId}`}
        mode="editor"
        project={project}
        roomId={roomId}
        onProjectChange={(next) => catalog.updateProject(next)}
        onOpenRoom={(id) => {
          const params = new URLSearchParams(window.location.search);
          params.set("project", project.id);
          params.set("room", id);
          window.history.replaceState(null, "", `/admin/editor/?${params.toString()}`);
          setRoomId(id);
        }}
        onRememberFile={catalog.rememberFile}
        previewFor={catalog.previewFor}
      />
    </div>
  );
}
