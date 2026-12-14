import fs from "node:fs";
import path from "node:path";
import { reservedRoomIds } from "@/lib/rooms";

export function staticRoomIds(): string[] {
  const indexPath = path.join(process.cwd(), "public", "data", "rooms-index.json");
  const known = Object.keys(JSON.parse(fs.readFileSync(indexPath, "utf8")) as Record<string, unknown>);
  return Array.from(new Set([...known, ...reservedRoomIds()]));
}
