import { describe, expect, it } from "vitest";
import { allocateProjectId, slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("transliterates a Russian object title", () => {
    expect(slugify("Новый объект")).toBe("novyy-obekt");
  });

  it("falls back when the title has no letters", () => {
    expect(slugify("...")).toBe("object");
  });
});

describe("allocateProjectId", () => {
  it("keeps the first slug free", () => {
    expect(allocateProjectId("Новый объект", ["zaostrovye"])).toBe("novyy-obekt");
  });

  it("adds a suffix when the slug is taken", () => {
    expect(uniqueSlug("novyy-obekt", ["novyy-obekt"])).toBe("novyy-obekt-2");
    expect(allocateProjectId("Заостровье", ["zaostrove"])).toBe("zaostrove-2");
  });
});
