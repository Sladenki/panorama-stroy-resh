import type { Project, SiteIndex } from "@/lib/types";

const KEY = "panorama-save-key";

export type HostingProbe = { available: boolean; configured: boolean; local: boolean };

export function readSaveKey() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY) || "";
}

export function storeSaveKey(key: string) {
  window.localStorage.setItem(KEY, key);
}

export function clearSaveKey() {
  window.localStorage.removeItem(KEY);
}

export async function probeHosting(): Promise<HostingProbe> {
  try {
    const response = await fetch("/save.php", { cache: "no-store" });
    const data = (await response.json()) as { ok?: boolean; configured?: boolean; local?: boolean };
    if (!response.ok || !data.ok) return { available: false, configured: false, local: false };
    return { available: true, configured: Boolean(data.configured), local: Boolean(data.local) };
  } catch {
    return { available: false, configured: false, local: false };
  }
}

export async function checkSaveKey(key: string) {
  const body = new FormData();
  body.append("action", "check");
  body.append("key", key);
  const response = await fetch("/save.php", { method: "POST", body });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
  return { ok: response.ok && Boolean(data?.ok), message: data?.error || "Сайт не принял пароль." };
}

export async function publishCatalog(
  index: SiteIndex,
  projects: Project[],
  files: Map<string, File>,
  key: string,
): Promise<"ok" | "stale"> {
  const body = new FormData();
  body.append("key", key);
  body.append("index", JSON.stringify({
    ...index,
    projects: projects.map((project) => ({ id: project.id, file: `/data/spaces/${project.id}.json` })),
  }));
  body.append("projects", JSON.stringify(projects));
  body.append("stamp", String(Date.now()));
  const entries = [...files.entries()];
  body.append("fileCount", String(entries.length));
  entries.forEach(([src, file], index) => {
    body.append(`path_${index}`, src);
    body.append(`file_${index}`, file, file.name);
  });
  const response = await fetch("/save.php", { method: "POST", body });
  const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; stale?: boolean } | null;
  if (data?.stale) return "stale";
  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || "Сайт не сохранил изменения.");
  }
  return "ok";
}
