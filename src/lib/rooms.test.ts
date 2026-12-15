import { describe, expect, it } from "vitest";
import { allocateRoomId, makeRoom, reservedRoomId, reservedRoomIds, RESERVED_ROOM_LIMIT } from "./rooms";
import type { Project } from "./types";

const empty: Project = {
  id: "zaostrovye",
  title: "Заостровье",
  subtitle: "",
  meta: "",
  status: "active",
  progress: { eom: 0, vk: 0, ov: 0 },
  floors: [],
  rooms: [],
  remarks: [],
  documents: [],
};

describe("reserved room ids", () => {
  it("covers the static-export slot range", () => {
    const ids = reservedRoomIds();
    expect(ids).toHaveLength(RESERVED_ROOM_LIMIT);
    expect(ids[0]).toBe("zao-01");
    expect(ids.at(-1)).toBe("zao-48");
    expect(reservedRoomId(7)).toBe("zao-07");
  });

  it("allocates the first free zaostrovye slot", () => {
    const project: Project = {
      ...empty,
      rooms: [{ id: "zao-01", num: 1, title: "1", floorId: "f", planX: 0, planY: 0, points: [], images: [] }],
    };
    expect(allocateRoomId(project)).toBe("zao-02");
  });

  it("returns null when reserved zaostrovye ids are exhausted", () => {
    const project = {
      ...empty,
      rooms: reservedRoomIds().map((id, index) => ({
        id,
        num: index + 1,
        title: id,
        floorId: "f",
        planX: 0,
        planY: 0,
        points: [],
        images: [],
      })),
    };
    expect(allocateRoomId(project)).toBeNull();
  });

  it("uses sequential project-prefixed ids outside zaostrovye", () => {
    const project = { ...empty, id: "other" };
    expect(allocateRoomId(project)).toBe("other-01");
    expect(allocateRoomId({
      ...project,
      rooms: [{ id: "other-01", num: 1, title: "1", floorId: "f", planX: 0, planY: 0, points: [], images: [] }],
    })).toBe("other-02");
  });

  it("builds a room with a capture point on the given floor", () => {
    const room = makeRoom({ ...empty, id: "other" }, "floor-1", 40, 60);
    expect(room?.floorId).toBe("floor-1");
    expect(room?.planX).toBe(40);
    expect(room?.planY).toBe(60);
    expect(room?.points).toHaveLength(1);
    expect(room?.points[0].captures).toEqual([]);
  });
});
