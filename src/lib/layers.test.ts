import { describe, expect, it } from "vitest";
import { allocateLayerId, nextLayerColor, projectLayers, shortFromName, visibilityMap } from "./layers";
import { DEFAULT_LAYERS, type Project } from "./types";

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
