import type { LayerId, Project, ProjectLayer } from "@/lib/types";
import { DEFAULT_LAYERS, LAYER_PALETTE } from "@/lib/types";
import { slugify } from "@/lib/slug";

export function projectLayers(project: Project | null | undefined): ProjectLayer[] {
  if (project?.layers?.length) return project.layers;
  return DEFAULT_LAYERS;
}

export function layerMeta(project: Project | null | undefined, id: LayerId): ProjectLayer {
  const found = projectLayers(project).find((item) => item.id === id);
  if (found) return found;
  const fallback = DEFAULT_LAYERS.find((item) => item.id === id);
  if (fallback) return fallback;
  return { id, name: id, short: id.slice(0, 4).toUpperCase() || "СЛОЙ", color: "#64748b" };
}

export function visibilityMap(layers: ProjectLayer[], initialLayer?: LayerId | null): Record<LayerId, boolean> {
  const map: Record<LayerId, boolean> = {};
  for (const layer of layers) {
    map[layer.id] = !initialLayer || initialLayer === layer.id;
  }
  return map;
}

export function shortFromName(name: string): string {
  const cleaned = name.replace(/[()]/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const letters = parts.map((part) => part[0] || "").join("").toUpperCase();
    if (letters.length >= 2) return letters.slice(0, 4);
  }
  const word = parts[0] || "Слой";
  return word.slice(0, 4).toUpperCase();
}

export function allocateLayerId(name: string, existing: ProjectLayer[]): LayerId {
  const base = slugify(name) || `layer-${Date.now().toString(36)}`;
  const used = new Set(existing.map((item) => item.id));
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

export function nextLayerColor(existing: ProjectLayer[]): string {
  const used = new Set(existing.map((item) => item.color.toLowerCase()));
  return LAYER_PALETTE.find((color) => !used.has(color.toLowerCase())) || LAYER_PALETTE[existing.length % LAYER_PALETTE.length];
}

export function emptyProgress(layers: ProjectLayer[]): Record<string, number> {
  return Object.fromEntries(layers.map((layer) => [layer.id, 0]));
}
