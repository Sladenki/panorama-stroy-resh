import type { Annotation, Capture, PanoramaPoint, Project, Room } from "@/lib/types";

export function isPublicProject(project: Project) {
  return project.status !== "demo";
}

export function isDeskProject(project: Project) {
  return project.id !== "study" && isPublicProject(project);
}

export function patchProject(project: Project, change: (draft: Project) => void): Project {
  const next = cloneProject(project);
  change(next);
  return next;
}

export function listCaptures(project: Project) {
  return project.rooms.flatMap((room) =>
    room.points.flatMap((point) => point.captures.map((capture) => ({ room, point, capture }))),
  );
}

export function todayIso(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromFileName(name: string): string | null {
  const parsed = name.match(/(\d{4})[-_.](\d{2})[-_.](\d{2})/);
  return parsed ? `${parsed[1]}-${parsed[2]}-${parsed[3]}` : null;
}

export function captureDateFromFileName(name: string, now = new Date()) {
  return dateFromFileName(name) || todayIso(now);
}

export function uniqueCaptureDates(captures: Capture[]): string[] {
  return [...new Set(captures.map((item) => item.date).filter(Boolean))].sort((a, b) => b.localeCompare(a));
}

export type RoomShot = { pointId: string; capture: Capture };

export function shotKey(pointId: string, captureId: string) {
  return `${pointId}:${captureId}`;
}

export function listRoomShots(room: Room | null | undefined): RoomShot[] {
  if (!room) return [];
  const shots = room.points.flatMap((point) => point.captures.map((capture) => ({ pointId: point.id, capture })));
  return shots
    .map((shot, index) => ({ shot, index }))
    .sort((a, b) => {
      const left = a.shot.capture.order;
      const right = b.shot.capture.order;
      if (left == null && right == null) return a.index - b.index;
      return (left ?? Number.MAX_SAFE_INTEGER) - (right ?? Number.MAX_SAFE_INTEGER) || a.index - b.index;
    })
    .map((item) => item.shot);
}

export function nextShotOrder(room: Room | null | undefined) {
  const orders = listRoomShots(room).map((item) => item.capture.order).filter((value): value is number => value != null);
  return (orders.length ? Math.max(...orders) : listRoomShots(room).length) + 1;
}

export function reorderRoomShots(room: Room, keys: string[]) {
  const rank = new Map(keys.map((key, index) => [key, index]));
  for (const point of room.points) {
    for (const capture of point.captures) {
      const next = rank.get(shotKey(point.id, capture.id));
      if (next != null) capture.order = next;
    }
  }
}

export function removeRoomCapture(room: Room, pointId: string, captureId: string) {
  const point = room.points.find((item) => item.id === pointId);
  if (!point) return;
  point.captures = point.captures.filter((item) => item.id !== captureId);
  point.annotations = point.annotations.filter((item) => item.captureId !== captureId);
}

export function removeRoomCapturesOnDate(room: Room, date: string) {
  for (const point of room.points) {
    const removed = new Set(point.captures.filter((item) => item.date === date).map((item) => item.id));
    point.captures = point.captures.filter((item) => item.date !== date);
    point.annotations = point.annotations.filter((item) => !item.captureId || !removed.has(item.captureId));
  }
}

export function roomShotsOnDate(room: Room | null | undefined, date: string): RoomShot[] {
  return listRoomShots(room).filter((item) => item.capture.date === date);
}

export function projectMediaSrcs(project: Project): string[] {
  const srcs: string[] = [];
  for (const floor of project.floors) {
    if (floor.plan) srcs.push(floor.plan);
  }
  for (const room of project.rooms) {
    for (const image of room.images) srcs.push(image.src);
    for (const point of room.points) {
      for (const capture of point.captures) {
        if (capture.src) srcs.push(capture.src);
      }
      for (const item of point.annotations) {
        if (item.mediaUrl) srcs.push(item.mediaUrl);
      }
    }
  }
  return srcs;
}

export type Issue = { level: "error" | "warn"; message: string };

function isVec3(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const point = value as { x?: unknown; y?: unknown; z?: unknown };
  return [point.x, point.y, point.z].every((n) => typeof n === "number" && Number.isFinite(n));
}

function checkAnnotation(item: Annotation, where: string, issues: Issue[]) {
  if (!item.id || !item.type || !item.layer) {
    issues.push({ level: "error", message: `${where}: у элемента нет id, типа или слоя` });
    return;
  }
  if (!isVec3(item.p1)) {
    issues.push({ level: "error", message: `${where}: нет точки привязки` });
  }
  if ((item.type === "dimension" || item.type === "callout") && !isVec3(item.p2)) {
    issues.push({ level: "error", message: `${where}: для размера или выноски нужна вторая точка` });
  }
  if (!item.text?.trim()) {
    issues.push({ level: "warn", message: `${where}: пустой текст` });
  }
  if (item.type === "hotspot" && item.mediaType === "scene" && !item.targetScene) {
    issues.push({ level: "warn", message: `${where}: переход без целевого помещения` });
  }
}

export function validateProject(project: Project): Issue[] {
  const issues: Issue[] = [];
  if (!project || typeof project !== "object") {
    return [{ level: "error", message: "Файл не похож на описание объекта" }];
  }
  if (!project.id?.trim()) issues.push({ level: "error", message: "Не заполнен идентификатор объекта" });
  if (!project.title?.trim()) issues.push({ level: "error", message: "Не заполнено название объекта" });
  if (!Array.isArray(project.rooms) || project.rooms.length === 0) {
    issues.push({ level: "warn", message: "В объекте пока нет помещений" });
    return issues;
  }
  const ids = new Set<string>();
  project.rooms.forEach((room, index) => {
    const where = room.title || `Помещение ${index + 1}`;
    if (!room.id?.trim()) issues.push({ level: "error", message: `${where}: нет идентификатора` });
    if (room.id && ids.has(room.id)) issues.push({ level: "error", message: `${where}: повторяющийся идентификатор` });
    if (room.id) ids.add(room.id);
    if (!room.title?.trim()) issues.push({ level: "error", message: `${room.id || where}: не заполнено название` });
    if (!Array.isArray(room.points) || room.points.length === 0) {
      issues.push({ level: "warn", message: `${where}: нет точек съёмки` });
    }
    room.points?.forEach((point) => {
      if (!point.captures?.length) {
        issues.push({ level: "warn", message: `${where} / ${point.title || point.id}: нет панорамы` });
      }
      point.captures?.forEach((capture) => {
        if (!capture.src && !capture.procedural) {
          issues.push({ level: "error", message: `${where}: съёмка ${capture.label || capture.id} без файла` });
        }
      });
      point.annotations?.forEach((item) => checkAnnotation(item, `${where} / ${item.text || item.id}`, issues));
    });
  });
  return issues;
}

export function isProjectShape(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<Project>;
  return typeof project.id === "string" && typeof project.title === "string" && Array.isArray(project.rooms);
}

export function latestCapture(room: Room): Capture | null {
  let latest: Capture | null = null;
  for (const point of room.points) {
    for (const capture of point.captures) {
      const stamp = `${capture.date}T${capture.time || "00:00"}`;
      const prev = latest ? `${latest.date}T${latest.time || "00:00"}` : "";
      if (stamp >= prev) latest = capture;
    }
  }
  return latest;
}

export function latestProjectDate(project: Project): string | null {
  let latest = "";
  for (const room of project.rooms) {
    const capture = latestCapture(room);
    if (capture && capture.date > latest) latest = capture.date;
  }
  return latest || null;
}

export function annotationCount(room: Room): number {
  return room.points.reduce((sum, point) => sum + (point.annotations?.length || 0), 0);
}

export function layerState(room: Room, layer: string): "done" | "progress" | "empty" {
  const hasPhoto = room.points.some((point) => point.captures.some((capture) => capture.src || capture.procedural));
  const hasMark = room.points.some((point) => point.annotations?.some((item) => item.layer === layer));
  if (hasMark) return "done";
  if (hasPhoto) return "progress";
  return "empty";
}

export function activePoint(room: Room, pointId?: string | null): PanoramaPoint | null {
  if (!room.points.length) return null;
  return room.points.find((point) => point.id === pointId) || room.points[0];
}

export function formatRuDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

export function cloneProject(project: Project): Project {
  return structuredClone(project);
}
