"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Project, SiteIndex } from "@/lib/types";
import { downloadBlob, downloadText } from "@/lib/download";
import {
  checkSaveKey,
  clearDraft,
  clearMedia,
  deleteMedia,
  fetchPublishedCatalog,
  loadAllMedia,
  markDeskSession,
  probeHosting,
  publishCatalog,
  readDraft,
  readSaveKey,
  storeMedia,
  storeSaveKey,
  writeDraft,
} from "@/lib/data";
import { cloneProject, isDeskProject, isProjectShape, projectMediaSrcs, validateProject, type Issue } from "@/lib/project";

export type CatalogValue = {
  ready: boolean;
  error: string | null;
  index: SiteIndex | null;
  projects: Project[];
  dirty: boolean;
  issues: Issue[];
  origin: string;
  pendingCount: number;
  hosting: "off" | "setup" | "ready";
  hostingLocal: boolean;
  saveState: "idle" | "saving" | "saved" | "error";
  saveMessage: string;
  hasSaveKey: boolean;
  rememberSaveKey: (key: string) => Promise<boolean>;
  setOrigin: (value: string) => void;
  updateProject: (project: Project) => void;
  removeProject: (id: string) => void;
  importProject: (file: File) => Promise<void>;
  resetDraft: () => void;
  rememberFile: (src: string, file: File) => Promise<void>;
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
  const [hosting, setHosting] = useState<"off" | "setup" | "ready">("off");
  const [hostingLocal, setHostingLocal] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [hasSaveKey, setHasSaveKey] = useState(false);
  const pending = useRef(new Map<string, File>());
  const previews = useRef(new Map<string, string>());
  const originRef = useRef("");
  const indexRef = useRef<SiteIndex | null>(null);
  const projectsRef = useRef<Project[]>([]);
  const saveKeyRef = useRef("");
  const saveTimer = useRef(0);
  const pushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    markDeskSession();
    saveKeyRef.current = readSaveKey();
    setHasSaveKey(Boolean(saveKeyRef.current));
    probeHosting().then((probe) => {
      setHostingLocal(Boolean(probe.local));
      if (!probe.available) setHosting("off");
      else if (probe.local) {
        setHosting("ready");
        setHasSaveKey(true);
      } else setHosting(probe.configured ? "ready" : "setup");
    });
    fetchPublishedCatalog()
      .then(async ({ index: site, projects: files }) => {
        const publishedFiles = files.filter(isDeskProject);
        setIndex(site);
        indexRef.current = site;
        setPublished(publishedFiles);
        const draft = readDraft();
        const draftProjects = draft?.projects?.filter(isDeskProject);
        const currentProjects = draftProjects?.length ? draftProjects : publishedFiles;
        if (draftProjects?.length) {
          projectsRef.current = draftProjects;
          setProjects(draftProjects);
          originRef.current = draft?.publicOrigin || site.publicOrigin || "";
          setDirty(true);
        } else {
          projectsRef.current = publishedFiles;
          setProjects(publishedFiles);
          originRef.current = site.publicOrigin || "";
        }
        setOriginState(originRef.current);
        await restoreMedia(currentProjects);
        setReady(true);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Не удалось прочитать каталог");
        setReady(true);
      });
  }, []);

  function scheduleSave() {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void pushRef.current();
    }, 900);
  }

  function persist(nextProjects: Project[], nextOrigin = originRef.current) {
    projectsRef.current = nextProjects;
    writeDraft({ savedAt: new Date().toISOString(), projects: nextProjects, publicOrigin: nextOrigin });
    setDirty(true);
    scheduleSave();
  }

  async function pushRemote() {
    const site = indexRef.current;
    const key = saveKeyRef.current;
    if (!site || hosting !== "ready") return;
    if (!key && !hostingLocal) return;
    const nextProjects = projectsRef.current;
    const errors = nextProjects.flatMap((project) => validateProject(project).filter((item) => item.level === "error"));
    if (errors.length) {
      setSaveState("error");
      setSaveMessage(errors[0]?.message || "В данных есть ошибка, на сайт они не отправлены.");
      return;
    }
    setSaveState("saving");
    setSaveMessage("Сохраняем на сайт…");
    const snapshot = projectsRef.current;
    try {
      const files = new Map(pending.current);
      const result = await publishCatalog(site, snapshot, files, key);
      if (result === "stale") {
        scheduleSave();
        return;
      }
      if (projectsRef.current !== snapshot) return;
      forgetFiles([...files.keys()]);
      void deleteMedia([...files.keys()]);
      clearDraft();
      setPublished(snapshot.map((project) => cloneProject(project)));
      setDirty(false);
      setSaveState("saved");
      setSaveMessage(hostingLocal
        ? "Панорамы записаны в папку сайта. Ссылка «глазами заказчика» открывает эти файлы."
        : "Сохранено на сайте. Обновите страницу помещения, чтобы увидеть правки.");
    } catch (reason) {
      setSaveState("error");
      setSaveMessage(reason instanceof Error ? reason.message : "Сайт не сохранил изменения.");
    }
  }

  function forgetFiles(srcList: string[]) {
    srcList.forEach((src) => {
      const preview = previews.current.get(src);
      if (preview) URL.revokeObjectURL(preview);
      previews.current.delete(src);
      pending.current.delete(src);
    });
    setPendingCount(pending.current.size);
  }

  async function restoreMedia(currentProjects: Project[]) {
    try {
      const stored = await loadAllMedia();
      const used = new Set(currentProjects.flatMap(projectMediaSrcs));
      const orphan: string[] = [];
      for (const [src, file] of stored) {
        if (!used.has(src)) {
          orphan.push(src);
          continue;
        }
        pending.current.set(src, file);
        const previous = previews.current.get(src);
        if (previous) URL.revokeObjectURL(previous);
        previews.current.set(src, URL.createObjectURL(file));
      }
      setPendingCount(pending.current.size);
      if (orphan.length) await deleteMedia(orphan);
    } catch {
      // IndexedDB may be unavailable; the JSON draft still loads.
    }
  }

  useEffect(() => {
    pushRef.current = pushRemote;
  });

  useEffect(() => {
    if (hosting === "ready" && hasSaveKey && dirty) scheduleSave();
  }, [hosting, hasSaveKey, dirty]);

  async function rememberSaveKey(key: string) {
    const trimmed = key.trim();
    if (!trimmed) return false;
    const result = await checkSaveKey(trimmed);
    if (!result.ok) {
      setSaveState("error");
      setSaveMessage(result.message);
      return false;
    }
    saveKeyRef.current = trimmed;
    storeSaveKey(trimmed);
    setHasSaveKey(true);
    setSaveState("saved");
    setSaveMessage("Пароль принят. Дальше правки сохраняются сами.");
    if (dirty) scheduleSave();
    return true;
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
    hosting,
    hostingLocal,
    saveState,
    saveMessage,
    hasSaveKey,
    rememberSaveKey,
    setOrigin: (next) => {
      originRef.current = next;
      setOriginState(next);
      persist(projects, next);
    },
    updateProject: (project) => {
      const current = projectsRef.current;
      const next = current.map((item) => (item.id === project.id ? project : item));
      const exists = current.some((item) => item.id === project.id);
      const withNew = exists ? next : [...current, project];
      setProjects(withNew);
      persist(withNew);
    },
    removeProject: (id) => {
      const next = projects.filter((item) => item.id !== id);
      setProjects(next);
      persist(next);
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
      forgetFiles([...pending.current.keys()]);
      void clearMedia();
      setProjects(published.map((item) => cloneProject(item)));
      originRef.current = index?.publicOrigin || "";
      setOriginState(originRef.current);
      setDirty(false);
      setIssues([]);
    },
    rememberFile: async (src, file) => {
      pending.current.set(src, file);
      const previous = previews.current.get(src);
      if (previous) URL.revokeObjectURL(previous);
      previews.current.set(src, URL.createObjectURL(file));
      setPendingCount(pending.current.size);
      await storeMedia(src, file);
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
  }), [ready, error, index, projects, dirty, issues, origin, pendingCount, published, hosting, hostingLocal, saveState, saveMessage, hasSaveKey]);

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
    `Адрес для QR: ${(origin || window.location.origin).replace(/\/$/, "")}/space/?room=<id>`,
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
