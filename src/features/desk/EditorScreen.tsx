"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PanoramaWorkspace } from "@/features/panorama/PanoramaWorkspace";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { validateProject } from "@/lib/project";

export function EditorScreen() {
  const catalog = useCatalog();
  const [projectId, setProjectId] = useState("zaostrovye");
  const [roomId, setRoomId] = useState("");
  const [syncKey, setSyncKey] = useState(0);
  const project = catalog.projects.find((item) => item.id === projectId) || catalog.projects[0];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextProject = params.get("project");
    const nextRoom = params.get("room");
    if (nextProject) setProjectId(nextProject);
    if (nextRoom) setRoomId(nextRoom);
  }, []);

  useEffect(() => {
    if (!project) return;
    if (!roomId || !project.rooms.some((room) => room.id === roomId)) {
      setRoomId(project.rooms[0]?.id || "");
    }
  }, [project, roomId]);

  if (!catalog.ready) return <p style={{ padding: 24 }}>Читаем каталог…</p>;
  if (!project || !roomId) return <p style={{ padding: 24 }}>В объекте пока нет помещений. Добавьте точку на плане в карточке объекта.</p>;

  return (
    <>
      {catalog.dirty && (
        <div style={{ background: "#fff7e8", color: "#7c4a03", padding: "8px 12px", fontSize: 12 }}>
          Черновик хранится в браузере. <button type="button" onClick={() => catalog.exportProject(project)}>Скачать JSON и файлы</button>
          {" "}<button type="button" onClick={catalog.resetDraft}>Сбросить черновик</button>
          {" "}Файлов к выкладке: {catalog.pendingCount}. Ошибок структуры: {validateProject(project).filter((item) => item.level === "error").length}.
          {" "}<Link href="/admin/">К объектам</Link>
        </div>
      )}
      <PanoramaWorkspace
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
    </>
  );
}
