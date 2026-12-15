import type { Project, Room } from "@/lib/types";

export const RESERVED_ROOM_LIMIT = 48;

export function reservedRoomId(index: number) {
  return `zao-${String(index).padStart(2, "0")}`;
}

export function reservedRoomIds(limit = RESERVED_ROOM_LIMIT) {
  return Array.from({ length: limit }, (_, index) => reservedRoomId(index + 1));
}

export function allocateRoomId(project: Project): string | null {
  const used = new Set(project.rooms.map((room) => room.id));
  if (project.id === "zaostrovye") {
    return reservedRoomIds().find((id) => !used.has(id)) || null;
  }
  for (let index = 1; index <= 99; index += 1) {
    const id = `${project.id}-${String(index).padStart(2, "0")}`;
    if (!used.has(id)) return id;
  }
  return null;
}

export function makeRoom(project: Project, floorId: string, planX: number, planY: number): Room | null {
  const id = allocateRoomId(project);
  if (!id) return null;
  return {
    id,
    num: project.rooms.length + 1,
    title: `Помещение ${project.rooms.length + 1}`,
    floorId,
    planX,
    planY,
    images: [],
    points: [{ id: `${id}-p1`, title: "Точка 1", captures: [], annotations: [] }],
  };
}
