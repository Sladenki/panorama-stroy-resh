import { describe, expect, it } from "vitest";
import { allocateLayerId, ensureRoomLayers, nextLayerColor, objectLayers, projectLayers, roomLayers, shortFromName, visibilityMap } from "./layers";
import { DEFAULT_LAYERS, type Project, type Room } from "./types";

const sample = {
  id: "p1",
  title: "Объект",
  subtitle: "",
  meta: "",
  status: "active",
  progress: {},
  floors: [],
  rooms: [],
  remarks: [],
  documents: [],
} as Project;

describe("layers", () => {
  it("falls back to default MEP set", () => {
    expect(projectLayers(sample)).toEqual(DEFAULT_LAYERS);
  });

  it("uses project layers when present", () => {
    const layers = [{ id: "water", name: "Вода", short: "В", color: "#0369a1" }];
    expect(projectLayers({ ...sample, layers })).toEqual(layers);
  });

  it("keeps room layers independent from the object defaults", () => {
    const room = {
      id: "room-1",
      num: 1,
      title: "Кухня",
      floorId: "floor-1",
      planX: 10,
      planY: 10,
      layers: [{ id: "vent", name: "Вентиляция", short: "ВЕНТ", color: "#15803d" }],
      points: [],
      images: [],
    };
    const project = { ...sample, rooms: [room] };
    expect(roomLayers(project, room).map((item) => item.id)).toEqual(["vent"]);
    expect(roomLayers(project, { ...room, layers: undefined }).map((item) => item.id)).toEqual(["eom", "vk", "ov"]);
    const draftRoom: Room = { ...room, layers: undefined };
    ensureRoomLayers(project, draftRoom);
    draftRoom.layers?.push({ id: "water", name: "Вода", short: "В", color: "#0369a1" });
    expect(draftRoom.layers?.map((item) => item.id)).toEqual(["eom", "vk", "ov", "water"]);
    expect(projectLayers(project).map((item) => item.id)).toEqual(["eom", "vk", "ov"]);
    expect(objectLayers({ ...project, rooms: [draftRoom] }).map((item) => item.id)).toContain("water");
  });

  it("builds visibility map", () => {
    expect(visibilityMap(DEFAULT_LAYERS, null)).toEqual({ eom: true, vk: true, ov: true });
    expect(visibilityMap(DEFAULT_LAYERS, "vk")).toEqual({ eom: false, vk: true, ov: false });
  });

  it("allocates unique ids and short names", () => {
    expect(shortFromName("Вентиляция")).toBe("ВЕНТ");
    expect(allocateLayerId("Вода", DEFAULT_LAYERS)).toBe("voda");
    expect(allocateLayerId("Электрика (ЭОМ)", DEFAULT_LAYERS)).toMatch(/^elektrika/);
    expect(nextLayerColor(DEFAULT_LAYERS)).toBe("#15803d");
  });
});
