import type { Project } from "@/lib/types";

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
