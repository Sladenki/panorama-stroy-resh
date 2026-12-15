import type { Project, Room } from "@/lib/types";

export const RESERVED_ROOM_LIMIT = 48;

export function reservedRoomId(index: number) {
  return `zao-${String(index).padStart(2, "0")}`;
}

export function reservedRoomIds(limit = RESERVED_ROOM_LIMIT) {
  return Array.from({ length: limit }, (_, index) => reservedRoomId(index + 1));
}

export function allocateRoomId(project: Project): string | null {
  if (project.id === "zaostrovye") {
    return reservedRoomIds().find((id) => !project.rooms.some((room) => room.id === id)) || null;
  }
  return `${project.id}-${crypto.randomUUID().slice(0, 8)}`;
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
