import type { Project, SiteIndex } from "@/lib/types";
import { isProjectShape } from "@/lib/project";
import { isSiteIndex } from "./parse";

async function fetchJson(url: string): Promise<unknown> {
  const stamp = url.includes("?") ? "&" : "?";
  const response = await fetch(`${url}${stamp}v=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Не удалось прочитать ${url}`);
  }
  return response.json();
}

export async function fetchPublishedCatalog(): Promise<{ index: SiteIndex; projects: Project[] }> {
  const index = await fetchJson("/data/index.json");
  if (!isSiteIndex(index)) {
    throw new Error("Файл /data/index.json не похож на каталог");
  }
  const projects = await Promise.all(index.projects.map(async (item) => {
    const file = await fetchJson(item.file);
    if (!isProjectShape(file)) {
      throw new Error(`Файл ${item.file} не похож на описание объекта`);
    }
    return file;
  }));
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

export function roomPublicPath(roomId: string, layer?: string) {
  // Static export cannot serve unknown /space/[id]/ paths at runtime.
  // Query form works for draft rooms and any id without a rebuild.
  const params = new URLSearchParams({ room: roomId });
  if (layer) params.set("layer", layer);
  return `/space/?${params.toString()}`;
}

export function absoluteRoomUrl(origin: string, roomId: string, layer?: string) {
  const base = (origin || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/$/, "");
  return `${base}${roomPublicPath(roomId, layer)}`;
}
