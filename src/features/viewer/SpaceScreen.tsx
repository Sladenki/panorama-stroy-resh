"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PanoramaWorkspace } from "@/features/panorama";
import { fetchPublishedCatalog, findRoom, loadAllMedia, readDraft } from "@/lib/data";
import { roomLayers } from "@/lib/layers";
import { readQuery } from "@/lib/query";
import type { LayerId, Project } from "@/lib/types";

export function SpaceScreen({ roomId }: { roomId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [missing, setMissing] = useState(false);
  const [layer, setLayer] = useState<LayerId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    const requested = readQuery().get("layer");
    let cancelled = false;
    (async () => {
      try {
        const draft = readDraft();
        const draftHit = draft?.projects?.length ? findRoom(draft.projects, roomId) : null;
        let nextProject: Project | null = null;
        if (draftHit) {
          nextProject = draftHit.project;
        } else {
          const { projects } = await fetchPublishedCatalog();
          if (cancelled) return;
          const found = findRoom(projects, roomId);
          if (!found) {
            setMissing(true);
            return;
          }
          nextProject = found.project;
        }
        if (cancelled || !nextProject) return;

        setProject(nextProject);
        const foundRoom = nextProject.rooms.find((item) => item.id === roomId) || nextProject.rooms[0];
        if (requested && roomLayers(nextProject, foundRoom).some((item) => item.id === requested)) {
          setLayer(requested);
        }

        try {
          const media = await loadAllMedia();
          if (cancelled) return;
          const next: Record<string, string> = {};
          const urls: string[] = [];
          for (const [src, file] of media) {
            const url = URL.createObjectURL(file);
            next[src] = url;
            urls.push(url);
          }
          urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
          urlsRef.current = urls;
          setPreviews(next);
        } catch {
          // Local copies are only needed before the files are on the site.
        }
      } catch (reason: unknown) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Ошибка чтения данных");
      }
    })();

    return () => {
      cancelled = true;
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    };
  }, [roomId]);

  if (error) return <main style={{ padding: 24 }}>{error}</main>;
  if (missing) {
    return (
      <main style={{ padding: 24 }}>
        <h1>Помещение не найдено</h1>
        <p>Откройте панораму по QR-коду нужного помещения.</p>
        <Link href="/">На главную</Link>
      </main>
    );
  }
  if (!project) return <main style={{ padding: 24 }}>Открываем панораму…</main>;
  return (
    <PanoramaWorkspace
      mode="viewer"
      project={project}
      roomId={roomId}
      initialLayer={layer}
      previewFor={(src) => previews[src]}
    />
  );
}
