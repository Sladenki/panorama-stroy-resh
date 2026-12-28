import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  annotationCount,
  captureDateFromFileName,
  cloneProject,
  dateFromFileName,
  formatRuDate,
  todayIso,
  uniqueCaptureDates,
  listRoomShots,
  reorderRoomShots,
  removeRoomCapture,
  removeRoomCapturesOnDate,
  roomShotsOnDate,
  shotKey,
  isDeskProject,
  isProjectShape,
  isPublicProject,
  latestCapture,
  latestProjectDate,
  layerState,
  listCaptures,
  patchProject,
  projectMediaSrcs,
  validateProject,
} from "./project";
import type { Project } from "./types";

function sample(overrides: Partial<Project> = {}): Project {
  return {
    id: "house",
    title: "Дом",
    subtitle: "Адрес",
    meta: "",
    status: "active",
    progress: { eom: 0, vk: 0, ov: 0 },
    floors: [{ id: "floor-1", title: "1 этаж", plan: null }],
    rooms: [{
      id: "room-1",
      num: 1,
      title: "Кухня",
      floorId: "floor-1",
      planX: 40,
      planY: 50,
      images: [],
      points: [{
        id: "p1",
        title: "Точка 1",
        captures: [{ id: "2026-01-02-1", date: "2026-01-02", label: "02.01.2026", src: "/panoramas/a.jpg" }],
        annotations: [{
          id: "a1",
          type: "label",
          layer: "eom",
          text: "Щит",
          p1: { x: 1, y: 0, z: 0 },
        }],
      }],
    }],
    remarks: [],
    documents: [],
    ...overrides,
  };
}

describe("project contracts", () => {
  it("recognizes a published space JSON as a project", () => {
    const raw = JSON.parse(readFileSync("public/data/spaces/zaostrovye.json", "utf8")) as unknown;
    expect(isProjectShape(raw)).toBe(true);
    expect(validateProject(raw as Project).filter((item) => item.level === "error")).toEqual([]);
  });

  it("rejects objects without id, title and rooms", () => {
    expect(isProjectShape({ title: "x", rooms: [] })).toBe(false);
    expect(isProjectShape(null)).toBe(false);
  });

  it("hides demo from public and study/demo from desk", () => {
    expect(isPublicProject(sample({ status: "demo" }))).toBe(false);
    expect(isPublicProject(sample({ status: "active" }))).toBe(true);
    expect(isDeskProject(sample({ id: "study", status: "active" }))).toBe(false);
    expect(isDeskProject(sample({ status: "demo" }))).toBe(false);
    expect(isDeskProject(sample())).toBe(true);
  });

  it("clones independently and applies patches on a copy", () => {
    const project = sample();
    const copy = cloneProject(project);
    copy.title = "Другое";
    expect(project.title).toBe("Дом");
    const patched = patchProject(project, (draft) => {
      draft.remarks.push({ id: "r1", text: "проверка", date: "2026-01-01" });
    });
    expect(project.remarks).toEqual([]);
    expect(patched.remarks).toHaveLength(1);
  });

  it("derives capture, date, annotation and layer state", () => {
    const project = sample();
    const room = project.rooms[0];
    expect(latestCapture(room)?.id).toBe("2026-01-02-1");
    expect(latestProjectDate(project)).toBe("2026-01-02");
    expect(annotationCount(room)).toBe(1);
    expect(layerState(room, "eom")).toBe("done");
    expect(layerState(room, "vk")).toBe("progress");
    expect(listCaptures(project)).toHaveLength(1);
    expect(formatRuDate("2026-01-02")).toBe("02.01.2026");
    expect(formatRuDate(null)).toBe("—");
  });

  it("reads capture date from a file name", () => {
    expect(dateFromFileName("pano_2026-11-09.jpg")).toBe("2026-11-09");
    expect(dateFromFileName("plain.jpg")).toBeNull();
    expect(captureDateFromFileName("pano_2026-11-09.jpg", new Date(2020, 0, 1))).toBe("2026-11-09");
    expect(captureDateFromFileName("plain.jpg", new Date(2020, 0, 2, 12))).toBe("2020-01-02");
    expect(todayIso(new Date(2020, 0, 2, 23))).toBe("2020-01-02");
  });

  it("flattens captures from every shooting point in a room", () => {
    const room = sample().rooms[0];
    room.points.push({
      id: "p2",
      title: "Точка 2",
      captures: [{ id: "2026-01-02-2", date: "2026-01-02", label: "02.01.2026", src: "/panoramas/b.jpg" }],
      annotations: [],
    });
    expect(listRoomShots(room)).toHaveLength(2);
    expect(roomShotsOnDate(room, "2026-01-02")).toHaveLength(2);
  });

  it("reorders and deletes room shots", () => {
    const room = sample().rooms[0];
    room.points[0].captures.push({ id: "2026-01-02-2", date: "2026-01-02", label: "02.01.2026", src: "/panoramas/b.jpg" });
    room.points[0].annotations[0].captureId = "2026-01-02-1";
    reorderRoomShots(room, [shotKey("p1", "2026-01-02-2"), shotKey("p1", "2026-01-02-1")]);
    expect(listRoomShots(room).map((item) => item.capture.id)).toEqual(["2026-01-02-2", "2026-01-02-1"]);
    removeRoomCapture(room, "p1", "2026-01-02-1");
    expect(listRoomShots(room).map((item) => item.capture.id)).toEqual(["2026-01-02-2"]);
    expect(room.points[0].annotations).toHaveLength(0);
    room.points[0].captures.push({ id: "2026-02-01-1", date: "2026-02-01", label: "01.02.2026", src: "/panoramas/c.jpg" });
    removeRoomCapturesOnDate(room, "2026-01-02");
    expect(listRoomShots(room).map((item) => item.capture.id)).toEqual(["2026-02-01-1"]);
  });

  it("lists unique capture dates newest first", () => {
    expect(uniqueCaptureDates([
      { id: "a", date: "2026-01-02", label: "02.01.2026" },
      { id: "b", date: "2026-03-01", label: "01.03.2026" },
      { id: "c", date: "2026-01-02", label: "02.01.2026" },
    ])).toEqual(["2026-03-01", "2026-01-02"]);
  });

  it("collects media paths from a project", () => {
    const project = sample();
    project.floors[0].plan = "/plans/floor-1.png";
    project.rooms[0].points[0].annotations[0].mediaUrl = "/images/shot.jpg";
    expect(projectMediaSrcs(project)).toEqual(["/plans/floor-1.png", "/panoramas/a.jpg", "/images/shot.jpg"]);
  });

  it("flags a capture without a file", () => {
    const project = sample();
    project.rooms[0].points[0].captures[0].src = undefined;
    const errors = validateProject(project).filter((item) => item.level === "error");
    expect(errors.some((item) => item.message.includes("без файла"))).toBe(true);
  });
});
