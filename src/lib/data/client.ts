import type { Project, SiteIndex } from "@/lib/types";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Не удалось прочитать ${url}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchPublishedCatalog(): Promise<{ index: SiteIndex; projects: Project[] }> {
  const index = await fetchJson<SiteIndex>("/data/index.json");
  const projects = await Promise.all(index.projects.map((item) => fetchJson<Project>(item.file)));
  return { index, projects };
}

export function findRoom(projects: Project[], roomId: string): { project: Project; roomIndex: number } | null {
  for (const project of projects) {
    const roomIndex = project.rooms.findIndex((room) => room.id === roomId);
    if (roomIndex >= 0) return { project, roomIndex };
  }
  return null;
}

const DRAFT_KEY = "panorama-stroy-draft-v1";

export type DraftFile = {
  savedAt: string;
  projects: Project[];
  publicOrigin: string;
};

export function readDraft(): DraftFile | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DraftFile;
    if (!Array.isArray(parsed.projects)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeDraft(draft: DraftFile) {
  window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export function clearDraft() {
  window.localStorage.removeItem(DRAFT_KEY);
}

export function downloadText(filename: string, contents: string, type = "application/json") {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function roomPublicPath(roomId: string, layer?: string) {
  const path = `/space/${roomId}/`;
  return layer ? `${path}?layer=${layer}` : path;
}

export function absoluteRoomUrl(origin: string, roomId: string, layer?: string) {
  const base = (origin || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
  return `${base}${roomPublicPath(roomId, layer)}`;
}
