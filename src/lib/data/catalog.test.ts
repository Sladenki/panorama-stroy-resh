import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { absoluteRoomUrl, findRoom, roomPublicPath } from "./client";
import { isSiteIndex } from "./parse";
import type { Project } from "@/lib/types";

describe("catalog JSON and public URLs", () => {
  it("accepts the published site index", () => {
    const index = JSON.parse(readFileSync("public/data/index.json", "utf8")) as unknown;
    expect(isSiteIndex(index)).toBe(true);
  });

  it("rejects a broken index", () => {
    expect(isSiteIndex({ company: "x" })).toBe(false);
    expect(isSiteIndex({ company: "x", product: "y", projects: [{ id: 1 }] })).toBe(false);
  });

  it("finds a room across projects", () => {
    const projects = [{
      id: "a",
      rooms: [{ id: "zao-02" }, { id: "zao-03" }],
    }, {
      id: "b",
      rooms: [{ id: "other" }],
    }] as Project[];
    expect(findRoom(projects, "zao-03")?.project.id).toBe("a");
    expect(findRoom(projects, "missing")).toBeNull();
  });

  it("builds public room paths via query for static export", () => {
    expect(roomPublicPath("zao-02")).toBe("/space/?room=zao-02");
    expect(roomPublicPath("zao-02", "eom")).toBe("/space/?room=zao-02&layer=eom");
    expect(absoluteRoomUrl("https://example.ru/", "zao-02")).toBe("https://example.ru/space/?room=zao-02");
  });
});
