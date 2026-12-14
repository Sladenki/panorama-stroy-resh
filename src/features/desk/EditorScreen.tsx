"use client";

import { useEffect, useState } from "react";
import { PanoramaWorkspace } from "@/features/panorama/PanoramaWorkspace";
import { SaveBar } from "@/features/catalog/SaveBar";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import styles from "./EditorScreen.module.scss";

function readEditorQuery() {
  if (typeof window === "undefined") return { projectId: "", roomId: "" };
  const params = new URLSearchParams(window.location.search);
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
  const [syncKey, setSyncKey] = useState(0);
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
  if (!project || !roomId) return <p style={{ padding: 24 }}>В объекте пока нет помещений. Добавьте точку на плане в карточке объекта.</p>;

  return (
    <div className={styles.page}>
      <SaveBar />
      <PanoramaWorkspace
        key={`${project.id}-${roomId}`}
        mode="editor"
        project={project}
        roomId={roomId}
        syncKey={syncKey}
        onProjectChange={(next) => catalog.updateProject(next)}
        onOpenRoom={(id) => {
          const params = new URLSearchParams(window.location.search);
          params.set("project", project.id);
          params.set("room", id);
          window.history.replaceState(null, "", `/admin/editor/?${params.toString()}`);
          setRoomId(id);
        }}
        onExport={() => catalog.exportProject(project)}
        onImport={async (file) => {
          await catalog.importProject(file);
          setSyncKey((value) => value + 1);
        }}
        onRememberFile={catalog.rememberFile}
        previewFor={catalog.previewFor}
      />
    </div>
  );
}
