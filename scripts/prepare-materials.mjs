import fs from "node:fs";
import path from "node:path";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/prepare-materials.mjs <materials-folder>");
  process.exit(1);
}

const root = process.cwd();
const publicDir = path.join(root, "public");
const panoOut = path.join(publicDir, "panoramas", "zaostrovye");
const plansOut = path.join(publicDir, "plans");
const docsOut = path.join(publicDir, "documents");
const dataDir = path.join(publicDir, "data", "spaces");

for (const dir of [panoOut, plansOut, docsOut, dataDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

const ROOM_TITLES = {
  1: "Помещение 1",
  2: "Кухня-гостиная",
  3: "Кладовая",
  4: "Котельная",
  5: "Прихожая",
  6: "Санузел",
  7: "Спальня",
  8: "Спальня",
  9: "Коридор",
  10: "Санузел",
  11: "Спальня",
  12: "Санузел",
};

const MAIN_AREA = {
  1: "room",
  2: "kitchen",
  3: "storage",
  4: "boiler",
  5: "hall",
  6: "bath",
  7: "bedroom",
  8: "bedroom",
  9: "corridor",
  10: "bath",
  11: "bedroom",
  12: "bath",
};

const AREA_LABEL = {
  kitchen: "Кухня-гостиная",
  storage: "Кладовая",
  boiler: "Котельная",
  hall: "Прихожая",
  bath: "Санузел",
  bedroom: "Спальня",
  wardrobe: "Гардероб",
  balcony: "Балкон",
  corridor: "Коридор",
  room: "Помещение",
  part: "Фрагмент",
};

const AREA_ALIAS = {
  "кухня гостинная": "kitchen",
  "кухня гостиная": "kitchen",
  кладовая: "storage",
  котельная: "boiler",
  прихожая: "hall",
  санузел: "bath",
  спальня: "bedroom",
  гардероб: "wardrobe",
  балкон: "balcony",
  коридор: "corridor",
};

const PLAN = {
  1: [22, 28],
  2: [48, 26],
  3: [76, 30],
  4: [24, 62],
  5: [50, 70],
  6: [78, 64],
  7: [22, 30],
  8: [48, 28],
  9: [74, 36],
  10: [22, 68],
  11: [50, 66],
  12: [78, 68],
};

function pad(n) {
  return String(n).padStart(2, "0");
}

function roomId(num) {
  return `zao-${pad(num)}`;
}

function floorId(num) {
  return num <= 6 ? "floor-1" : "floor-2";
}

function isoDate(day, month, year) {
  const y = year < 100 ? 2000 + year : year;
  return `${y}-${pad(month)}-${pad(day)}`;
}

function labelFromIso(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function dateFromFolder(name) {
  const match = name.match(/(\d{2})[.-](\d{2})[.-](\d{2,4})/);
  if (!match) return null;
  return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

function areaKey(title) {
  const key = title.toLowerCase().replaceAll("ё", "е").trim();
  return AREA_ALIAS[key] || "room";
}

function parseNamed(base) {
  const norm = base.replaceAll("_", " ").replace(/\s+/g, " ").trim();
  const match = norm.match(/^(\d+)\s*пом\.?\s*-?\s*(.+)$/i);
  if (!match) return null;
  let title = match[2].trim();
  let point = 1;
  const parenNum = title.match(/^(.*?)\s*\((\d+)\)\s*$/);
  if (parenNum) {
    title = parenNum[1].trim();
    point = Number(parenNum[2]);
  } else if (/\(часть\)/i.test(title)) {
    title = title.replace(/\(часть\)/i, "").trim();
    return { room: Number(match[1]), point: 1, area: "part", partial: true };
  } else {
    const trailing = title.match(/^(.*\D)\s*(\d+)$/);
    if (trailing) {
      title = trailing[1].trim();
      point = Number(trailing[2]);
    }
  }
  return { room: Number(match[1]), point, area: areaKey(title), partial: false };
}

function parseNumeric(base) {
  const match = base.match(/^(\d+)(?:\.(\d+))?_*-_(\d{2})\.(\d{2})$/);
  if (!match) return null;
  return {
    room: Number(match[1]),
    point: match[2] ? Number(match[2]) : 1,
    date: isoDate(Number(match[3]), Number(match[4]), 2026),
  };
}

function walk(dir, inheritedDate, bucket) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "Thumbs.db" || /устарело/i.test(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, dateFromFolder(entry.name) || inheritedDate, bucket);
      continue;
    }
    if (!/\.jpe?g$/i.test(entry.name)) continue;
    bucket.push({
      full,
      base: entry.name.replace(/\.jpe?g$/i, ""),
      ext: path.extname(entry.name).toLowerCase(),
      size: fs.statSync(full).size,
      folderDate: inheritedDate,
    });
  }
}

const panoRoot = fs.readdirSync(source, { withFileTypes: true }).find((entry) => entry.isDirectory());
if (!panoRoot) {
  console.error("Panorama folder not found");
  process.exit(1);
}

const files = [];
walk(path.join(source, panoRoot.name), null, files);

const groups = new Map();

function groupKey(room, area, point) {
  return `${room}|${area}|${point}`;
}

function ensureGroup(room, area, point) {
  const key = groupKey(room, area, point);
  if (!groups.has(key)) {
    groups.set(key, { room, area, point, captures: [], images: [] });
  }
  return groups.get(key);
}

for (const file of files) {
  const named = parseNamed(file.base);
  const numeric = parseNumeric(file.base);
  const partial = named?.partial || named?.area === "part" || file.size < 500_000;
  if (named && !numeric) {
    const group = ensureGroup(named.room, named.partial ? "part" : named.area, named.point);
    const date = file.folderDate || "2026-09-09";
    const item = { ...file, date };
    if (partial) group.images.push(item);
    else group.captures.push(item);
    continue;
  }
  if (numeric) {
    const area = MAIN_AREA[numeric.room] || "room";
    const group = ensureGroup(numeric.room, area, numeric.point);
    const item = { ...file, date: numeric.date };
    if (partial) group.images.push(item);
    else group.captures.push(item);
    continue;
  }
  console.warn("Skipped unrecognized file:", file.base);
}

const byRoom = new Map();
for (const group of groups.values()) {
  if (!byRoom.has(group.room)) byRoom.set(group.room, []);
  byRoom.get(group.room).push(group);
}

function pointTitle(room, area, point, totalMain) {
  if (area !== (MAIN_AREA[room] || "room")) {
    const label = AREA_LABEL[area] || area;
    return point > 1 ? `${label} · ${point}` : label;
  }
  if (totalMain <= 1) return ROOM_TITLES[room] || `Помещение ${room}`;
  return `Точка ${point}`;
}

const rooms = [];
let copiedPanos = 0;
let copiedImages = 0;

for (const num of [...byRoom.keys()].sort((a, b) => a - b)) {
  const id = roomId(num);
  const groupsOfRoom = byRoom.get(num).sort((a, b) => a.point - b.point || a.area.localeCompare(b.area));
  const mainCount = groupsOfRoom.filter((group) => group.area === (MAIN_AREA[num] || "room") && group.captures.length).length;
  const points = [];
  const images = [];

  for (const group of groupsOfRoom) {
    const pid = `${id}-${group.area}-p${group.point}`;
    const captures = [];
    const sorted = [...group.captures].sort((a, b) => a.date.localeCompare(b.date) || a.base.localeCompare(b.base));
    sorted.forEach((file, index) => {
      const captureId = `${file.date}-${index + 1}`;
      const filename = `${captureId}${file.ext}`;
      const rel = `/panoramas/zaostrovye/${id}/${pid}/${filename}`;
      const dest = path.join(publicDir, rel.replace(/^\//, "").replaceAll("/", path.sep));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file.full, dest);
      copiedPanos += 1;
      captures.push({
        id: captureId,
        date: file.date,
        label: labelFromIso(file.date),
        src: rel,
      });
    });
    if (captures.length) {
      points.push({
        id: pid,
        title: pointTitle(num, group.area, group.point, mainCount),
        area: group.area,
        captures,
        annotations: [],
      });
    }
    group.images.forEach((file, index) => {
      const filename = `photo-${index + 1}${file.ext}`;
      const rel = `/images/zaostrovye/${id}/${filename}`;
      const dest = path.join(publicDir, rel.replace(/^\//, "").replaceAll("/", path.sep));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file.full, dest);
      copiedImages += 1;
      images.push({
        id: `${id}-img-${index + 1}`,
        title: file.base,
        src: rel,
      });
    });
  }

  if (!points.length && !images.length) continue;
  if (!points.length) {
    points.push({
      id: `${id}-room-p1`,
      title: ROOM_TITLES[num] || `Помещение ${num}`,
      area: "room",
      captures: [],
      annotations: [],
    });
  }
  const [x, y] = PLAN[num] || [50, 50];
  rooms.push({
    id,
    num,
    title: ROOM_TITLES[num] || `Помещение ${num}`,
    floorId: floorId(num),
    planX: x,
    planY: y,
    points,
    images,
  });
}

function copyMatch(dir, pattern, destName) {
  const found = fs.readdirSync(dir).find((name) => pattern.test(name));
  if (!found) return null;
  const dest = path.join(dir === source ? plansOut : docsOut, destName);
  const targetDir = pattern.source.includes("png") ? plansOut : docsOut;
  const finalDest = path.join(targetDir, destName);
  fs.copyFileSync(path.join(dir, found), finalDest);
  return destName;
}

const floor1 = fs.readdirSync(source).find((name) => /^1\s/.test(name) && name.endsWith(".png"));
const floor2 = fs.readdirSync(source).find((name) => /^2\s/.test(name) && name.endsWith(".png"));
const floor1pdf = fs.readdirSync(source).find((name) => /^1\s/.test(name) && name.endsWith(".pdf"));
const floor2pdf = fs.readdirSync(source).find((name) => /^2\s/.test(name) && name.endsWith(".pdf"));
const passport = fs.readdirSync(source).find((name) => name.endsWith(".pdf") && !name.startsWith("1") && !name.startsWith("2"));

if (floor1) fs.copyFileSync(path.join(source, floor1), path.join(plansOut, "floor-1.png"));
if (floor2) fs.copyFileSync(path.join(source, floor2), path.join(plansOut, "floor-2.png"));
if (floor1pdf) fs.copyFileSync(path.join(source, floor1pdf), path.join(docsOut, "floor-1.pdf"));
if (floor2pdf) fs.copyFileSync(path.join(source, floor2pdf), path.join(docsOut, "floor-2.pdf"));
if (passport) fs.copyFileSync(path.join(source, passport), path.join(docsOut, "passport-example.pdf"));

let latest = "";
for (const room of rooms) {
  for (const point of room.points) {
    for (const capture of point.captures) {
      if (capture.date > latest) latest = capture.date;
    }
  }
}

const documents = [];
if (floor1pdf) documents.push({ id: "doc-floor-1", title: "План 1 этажа", date: latest || "2026-11-09", href: "/documents/floor-1.pdf" });
if (floor2pdf) documents.push({ id: "doc-floor-2", title: "План 2 этажа", date: latest || "2026-11-09", href: "/documents/floor-2.pdf" });
if (passport) documents.push({ id: "doc-passport", title: "Пример оформления паспорта", date: "2026-12-11", href: "/documents/passport-example.pdf" });

const project = {
  id: "zaostrovye",
  title: "Жилой дом в пос. Заостровье",
  subtitle: "Заостровье · КН 39:05:040101:188",
  meta: "КН 39:05:040101:188 · Исполнительная документация",
  status: "active",
  progress: { eom: 0, vk: 0, ov: 0 },
  floors: [
    { id: "floor-1", title: "План 1 этажа", plan: floor1 ? "/plans/floor-1.png" : null },
    { id: "floor-2", title: "План 2 этажа", plan: floor2 ? "/plans/floor-2.png" : null },
  ],
  rooms,
  remarks: [],
  documents,
};

const study = {
  id: "study",
  title: "Учебный стенд",
  subtitle: "Демонстрационная разметка",
  meta: "Процедурные панорамы и пример размеров",
  status: "demo",
  progress: { eom: 40, vk: 0, ov: 60 },
  floors: [{ id: "study-plan", title: "Учебный план", plan: null }],
  rooms: [
    {
      id: "study-hall",
      num: 1,
      title: "Помещение 1 (Гостиная)",
      floorId: "study-plan",
      planX: 74,
      planY: 42,
      images: [],
      points: [
        {
          id: "study-hall-p1",
          title: "Демо",
          area: "room",
          captures: [{ id: "proc-hall", date: "2026-01-01", label: "Демо", procedural: "hall" }],
          annotations: [
            { id: "dim-1", type: "dimension", layer: "eom", text: "1975", p1: { x: -42, y: 15, z: -497 }, p2: { x: -42, y: -158, z: -472 }, offsetPara: 0, offsetPerp: -14 },
            { id: "dim-2", type: "dimension", layer: "eom", text: "3069", p1: { x: -245, y: 8, z: -435 }, p2: { x: 85, y: 8, z: -492 }, offsetPara: 0, offsetPerp: -14 },
            { id: "dim-3", type: "dimension", layer: "eom", text: "830", p1: { x: 255, y: -25, z: -428 }, p2: { x: 358, y: -25, z: -348 }, offsetPara: 0, offsetPerp: -14 },
            { id: "call-1", type: "callout", layer: "eom", text: "Блок розеток 220V + TV + LAN (4 поста)", p1: { x: -25, y: 12, z: -498 }, p2: { x: -115, y: 85, z: -478 } },
            { id: "dim-ov-1", type: "dimension", layer: "ov", text: "1260", p1: { x: -468, y: -92, z: -145 }, p2: { x: -388, y: -92, z: -302 }, offsetPara: 0, offsetPerp: -14 },
            { id: "hs-photo-1", type: "hotspot", mediaType: "photo", layer: "eom", text: "Фото щита ЩР-1 вблизи", desc: "Встраиваемый распределительный щит. Автоматы, маркировка кабельных линий.", mediaUrl: "builtin:shield-photo", p1: { x: 325, y: 20, z: -380 } },
            { id: "hs-video-1", type: "hotspot", mediaType: "video", layer: "ov", text: "Видео: укладка тёплого пола", desc: "Шаг укладки трубы перед заливкой стяжки. Файл видео подключается отдельно.", mediaUrl: "builtin:floor-video", p1: { x: 185, y: -150, z: -440 } },
            { id: "hs-scene-1", type: "hotspot", mediaType: "scene", layer: "eom", text: "Лестничный марш", targetScene: "study-stairs", p1: { x: 192, y: -30, z: -460 } },
          ],
        },
      ],
    },
    {
      id: "study-stairs",
      num: 2,
      title: "Лестничный марш",
      floorId: "study-plan",
      planX: 44,
      planY: 58,
      images: [],
      points: [
        {
          id: "study-stairs-p1",
          title: "Демо",
          area: "room",
          captures: [{ id: "proc-stairs", date: "2026-01-01", label: "Демо", procedural: "stairs" }],
          annotations: [
            { id: "st-dim-1", type: "dimension", layer: "eom", text: "2250", p1: { x: -290, y: 88, z: -395 }, p2: { x: -65, y: 88, z: -487 }, offsetPara: 0, offsetPerp: -14 },
            { id: "st-dim-2", type: "dimension", layer: "eom", text: "3069", p1: { x: 20, y: 74, z: -493 }, p2: { x: 465, y: 74, z: -165 }, offsetPara: 0, offsetPerp: -14 },
            { id: "st-dim-3", type: "dimension", layer: "eom", text: "400", p1: { x: 145, y: -102, z: -466 }, p2: { x: 145, y: -195, z: -438 }, offsetPara: 0, offsetPerp: -16 },
            { id: "st-call-1", type: "callout", layer: "eom", text: "Подсветка лестницы светодиодной лентой №18", p1: { x: 148, y: -135, z: -458 }, p2: { x: 235, y: -55, z: -435 } },
            { id: "st-hs-doc", type: "hotspot", mediaType: "doc", layer: "eom", text: "Схема подключения ленты №18", desc: "Лента под ступенями, датчик движения, блок питания 24V в щите ЩР-1.", mediaUrl: "", p1: { x: 65, y: -85, z: -485 } },
            { id: "st-hs-1", type: "hotspot", mediaType: "scene", layer: "eom", text: "Вернуться в помещение 1", targetScene: "study-hall", p1: { x: -185, y: -70, z: -458 } },
          ],
        },
      ],
    },
  ],
  remarks: [],
  documents: [],
};

fs.writeFileSync(path.join(dataDir, "zaostrovye.json"), JSON.stringify(project, null, 2));
fs.writeFileSync(path.join(dataDir, "study.json"), JSON.stringify(study, null, 2));

const index = {
  company: "ООО «Строительные Решения»",
  product: "Панорама",
  publicOrigin: "",
  staff: { name: "Ирина Ковалёва", role: "Инженер ПТО", initials: "ИК" },
  projects: [
    { id: "zaostrovye", file: "/data/spaces/zaostrovye.json" },
    { id: "study", file: "/data/spaces/study.json" },
  ],
};
fs.writeFileSync(path.join(publicDir, "data", "index.json"), JSON.stringify(index, null, 2));

const roomsIndex = {};
for (const room of [...project.rooms, ...study.rooms]) {
  roomsIndex[room.id] = {
    projectId: room.id.startsWith("study") ? "study" : "zaostrovye",
    file: room.id.startsWith("study") ? "/data/spaces/study.json" : "/data/spaces/zaostrovye.json",
  };
}
fs.writeFileSync(path.join(publicDir, "data", "rooms-index.json"), JSON.stringify(roomsIndex, null, 2));

console.log(`Rooms: ${rooms.length}`);
console.log(`Panoramas copied: ${copiedPanos}`);
console.log(`Extra photos: ${copiedImages}`);
console.log(`Latest capture: ${latest}`);
for (const room of rooms) {
  const caps = room.points.reduce((sum, point) => sum + point.captures.length, 0);
  console.log(`  ${room.id} ${room.title} floor=${room.floorId} points=${room.points.length} captures=${caps} images=${room.images.length}`);
}
