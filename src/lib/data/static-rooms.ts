import fs from "node:fs";
import path from "node:path";

export function staticRoomIds(): string[] {
  const indexPath = path.join(process.cwd(), "public", "data", "rooms-index.json");
  const known = Object.keys(JSON.parse(fs.readFileSync(indexPath, "utf8")) as Record<string, unknown>);
  const reserved = Array.from({ length: 48 }, (_, index) => `zao-${String(index + 1).padStart(2, "0")}`);
  return Array.from(new Set([...known, ...reserved]));
}
