"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Project, SiteIndex } from "@/lib/types";
import { clearDraft, downloadBlob, downloadText, fetchPublishedCatalog, readDraft, writeDraft } from "@/lib/data/client";
import { cloneProject, isProjectShape, validateProject, type Issue } from "@/lib/project";

type CatalogValue = {
  ready: boolean;
  error: string | null;
  index: SiteIndex | null;
  projects: Project[];
  dirty: boolean;
  issues: Issue[];
  origin: string;
  pendingCount: number;
  setOrigin: (value: string) => void;
  updateProject: (project: Project) => void;
  importProject: (file: File) => Promise<void>;
  resetDraft: () => void;
  rememberFile: (src: string, file: File) => void;
  previewFor: (src: string) => string | undefined;
  exportProject: (project: Project) => Promise<void>;
  exportAll: () => Promise<void>;
};

const CatalogContext = createContext<CatalogValue | null>(null);

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState<SiteIndex | null>(null);
  const [published, setPublished] = useState<Project[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [dirty, setDirty] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [origin, setOriginState] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const pending = useRef(new Map<string, File>());
  const previews = useRef(new Map<string, string>());
  const originRef = useRef("");

  useEffect(() => {
    fetchPublishedCatalog()
      .then(({ index: site, projects: files }) => {
        const publishedFiles = files.filter((item) => item.id !== "study" && item.status !== "demo");
        setIndex(site);
        setPublished(publishedFiles);
        const draft = readDraft();
        const draftProjects = draft?.projects?.filter((item) => item.id !== "study" && item.status !== "demo");
        if (draftProjects?.length) {
          setProjects(draftProjects);
          originRef.current = draft?.publicOrigin || site.publicOrigin || "";
          setDirty(true);
        } else {
          setProjects(publishedFiles);
          originRef.current = site.publicOrigin || "";
        }
        setOriginState(originRef.current);
        setReady(true);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Не удалось прочитать каталог");
        setReady(true);
      });
  }, []);

  function persist(nextProjects: Project[], nextOrigin = originRef.current) {
    writeDraft({ savedAt: new Date().toISOString(), projects: nextProjects, publicOrigin: nextOrigin });
    setDirty(true);
  }

  const value = useMemo<CatalogValue>(() => ({
    ready,
    error,
    index,
    projects,
    dirty,
    issues,
    origin,
    pendingCount,
    setOrigin: (next) => {
      originRef.current = next;
      setOriginState(next);
      persist(projects, next);
    },
    updateProject: (project) => {
      const next = projects.map((item) => (item.id === project.id ? project : item));
      const exists = projects.some((item) => item.id === project.id);
      const withNew = exists ? next : [...projects, project];
      setProjects(withNew);
      persist(withNew);
    },
    importProject: async (file) => {
      try {
        const parsed = JSON.parse(await file.text()) as unknown;
        if (!isProjectShape(parsed)) {
          setIssues([{ level: "error", message: "В файле нет полей id, title и rooms" }]);
          return;
        }
        const found = validateProject(parsed);
        setIssues(found);
        if (found.some((item) => item.level === "error")) return;
        const next = projects.some((item) => item.id === parsed.id)
          ? projects.map((item) => (item.id === parsed.id ? parsed : item))
          : [...projects, parsed];
        setProjects(next);
        persist(next);
      } catch {
        setIssues([{ level: "error", message: "Файл не является корректным JSON" }]);
      }
    },
    resetDraft: () => {
      clearDraft();
      setProjects(published.map((item) => cloneProject(item)));
      originRef.current = index?.publicOrigin || "";
      setOriginState(originRef.current);
      setDirty(false);
      setIssues([]);
    },
    rememberFile: (src, file) => {
      pending.current.set(src, file);
      previews.current.set(src, URL.createObjectURL(file));
      setPendingCount(pending.current.size);
    },
    previewFor: (src) => previews.current.get(src),
    exportProject: async (project) => {
      downloadIndex(index, projects, originRef.current);
      await exportOne(project, pending.current, originRef.current);
    },
    exportAll: async () => {
      downloadIndex(index, projects, originRef.current);
      for (const project of projects) await exportOne(project, pending.current, originRef.current);
    },
  }), [ready, error, index, projects, dirty, issues, origin, pendingCount, published]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

function downloadIndex(index: SiteIndex | null, projects: Project[], origin: string) {
  if (!index) return;
  downloadText("index.json", JSON.stringify({
    ...index,
    publicOrigin: origin,
    projects: projects.map((project) => ({ id: project.id, file: `/data/spaces/${project.id}.json` })),
  }, null, 2));
}

async function exportOne(project: Project, pending: Map<string, File>, origin: string) {
  const found = validateProject(project);
  if (found.some((item) => item.level === "error")) {
    window.alert(found.filter((item) => item.level === "error").map((item) => item.message).join("\n"));
    return;
  }
  const warnings = found.filter((item) => item.level === "warn").map((item) => item.message);
  if (warnings.length) {
    const proceed = window.confirm(`Есть незаполненные поля:\n${warnings.slice(0, 8).join("\n")}\n\nСкачать JSON всё равно?`);
    if (!proceed) return;
  }
  downloadText(`${project.id}.json`, JSON.stringify(project, null, 2));
  const lines = [
    `Объект: ${project.title}`,
    `Адрес для QR: ${(origin || window.location.origin).replace(/\/$/, "")}/space/<id>/`,
    `JSON положить в: /data/spaces/${project.id}.json`,
    "Файлы ниже скачаны отдельно. Имена совпадают с последними частями пути.",
  ];
  const files = [...pending.entries()].filter(([src]) => src.includes(`/${project.id}/`));
  for (const [src, file] of files) {
    lines.push(`${src}`);
    await new Promise((resolve) => window.setTimeout(resolve, 350));
    downloadBlob(src.split("/").filter(Boolean).slice(-1)[0] || file.name, file);
  }
  if (warnings.length) lines.push("", "Предупреждения:", ...warnings);
  await new Promise((resolve) => window.setTimeout(resolve, 350));
  downloadText(`${project.id}-файлы.txt`, lines.join("\n"), "text/plain");
}

export function useCatalog() {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("Каталог доступен только внутри рабочего места");
  return value;
}
