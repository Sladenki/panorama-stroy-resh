import type { SiteIndex } from "@/lib/types";

export function isSiteIndex(value: unknown): value is SiteIndex {
  if (!value || typeof value !== "object") return false;
  const index = value as Partial<SiteIndex>;
  return typeof index.company === "string"
    && typeof index.product === "string"
    && Array.isArray(index.projects)
    && index.projects.every((item) => Boolean(item) && typeof item.id === "string" && typeof item.file === "string");
}
