import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const PORT = Number(process.env.PANORAMA_SAVE_PORT || 3847);

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

function deny(res, message, status = 400) {
  send(res, status, { ok: false, error: message });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!match) return { fields: {}, files: {} };
  const boundary = Buffer.from(`--${(match[1] || match[2]).trim()}`);
  const fields = {};
  const files = {};
  let offset = 0;
  while (offset < buffer.length) {
    const start = buffer.indexOf(boundary, offset);
    if (start < 0) break;
    let partStart = start + boundary.length;
    if (buffer[partStart] === 13 && buffer[partStart + 1] === 10) partStart += 2;
    if (buffer[partStart] === 45 && buffer[partStart + 1] === 45) break;
    const next = buffer.indexOf(boundary, partStart);
    if (next < 0) break;
    let partEnd = next;
    if (partEnd >= 2 && buffer[partEnd - 2] === 13 && buffer[partEnd - 1] === 10) partEnd -= 2;
    const headerEnd = buffer.indexOf(Buffer.from("\r\n\r\n"), partStart);
    if (headerEnd < 0 || headerEnd > partEnd) {
      offset = next;
      continue;
    }
    const headers = buffer.slice(partStart, headerEnd).toString("utf8");
    const body = buffer.slice(headerEnd + 4, partEnd);
    const name = /name="([^"]+)"/i.exec(headers)?.[1];
    const filename = /filename="([^"]*)"/i.exec(headers)?.[1];
    if (!name) {
      offset = next;
      continue;
    }
    if (filename != null && filename !== "") files[name] = body;
    else fields[name] = body.toString("utf8");
    offset = next;
  }
  return { fields, files };
}

function allowedPath(relative) {
  const normalized = `/${relative.replaceAll("\\", "/").replace(/^\/+/, "")}`;
  if (normalized.includes("..") || normalized.includes("//")) return null;
  let allowed = normalized === "/data/index.json";
  for (const prefix of ["/data/spaces/", "/panoramas/", "/images/", "/plans/", "/documents/"]) {
    if (normalized.startsWith(prefix)) allowed = true;
  }
  if (!allowed) return null;
  const isJson = normalized === "/data/index.json" || normalized.startsWith("/data/spaces/");
  if (isJson && !normalized.toLowerCase().endsWith(".json")) return null;
  if (!isJson && !/\.(jpe?g|png|webp|gif|pdf)$/i.test(normalized)) return null;
  return path.join(publicDir, ...normalized.split("/").filter(Boolean));
}

async function putFile(target, contents) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, contents);
  await fs.rename(temporary, target);
}

async function handlePost(req, res) {
  const raw = await readBody(req);
  const { fields, files } = parseMultipart(raw, req.headers["content-type"] || "");
  if ((fields.action || "") === "check") {
    send(res, 200, { ok: true, local: true });
    return;
  }

  let projects;
  let index;
  try {
    projects = JSON.parse(fields.projects || "");
    index = JSON.parse(fields.index || "");
  } catch {
    deny(res, "В запросе нет данных объекта.");
    return;
  }
  if (!Array.isArray(projects) || !index || typeof index !== "object") {
    deny(res, "В запросе нет данных объекта.");
    return;
  }

  const stampPath = path.join(publicDir, "data", ".save-stamp");
  const stamp = Number(fields.stamp || 0);
  let previous = 0;
  try {
    previous = Number(await fs.readFile(stampPath, "utf8")) || 0;
  } catch {
    previous = 0;
  }
  if (stamp !== 0 && stamp < previous) {
    send(res, 409, { ok: false, stale: true, error: "На сайт уже записана более новая версия." });
    return;
  }

  const projectList = [];
  for (const project of projects) {
    if (!project || typeof project !== "object") {
      deny(res, "Объект повреждён.");
      return;
    }
    const id = String(project.id || "");
    if (!/^[a-z0-9-]{1,64}$/.test(id) || !project.title || !Array.isArray(project.rooms)) {
      deny(res, "У объекта нет корректного идентификатора, названия или списка помещений.");
      return;
    }
    const target = allowedPath(`/data/spaces/${id}.json`);
    if (!target) {
      deny(res, "Не удалось записать JSON объекта.");
      return;
    }
    await putFile(target, Buffer.from(JSON.stringify(project, null, 2), "utf8"));
    projectList.push({ id, file: `/data/spaces/${id}.json` });
  }

  index.projects = projectList;
  const indexTarget = allowedPath("/data/index.json");
  if (!indexTarget) {
    deny(res, "Не удалось записать список объектов.");
    return;
  }
  await putFile(indexTarget, Buffer.from(JSON.stringify(index, null, 2), "utf8"));

  const count = Number(fields.fileCount || 0);
  if (count > 120) {
    deny(res, "Слишком много файлов за один раз.");
    return;
  }
  for (let i = 0; i < count; i += 1) {
    const relative = String(fields[`path_${i}`] || "");
    const body = files[`file_${i}`];
    if (!body) {
      deny(res, `Не пришёл файл ${relative}`);
      return;
    }
    const target = allowedPath(relative);
    if (!target) {
      deny(res, `Недопустимый путь файла: ${relative}`);
      return;
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, body);
  }

  await fs.mkdir(path.dirname(stampPath), { recursive: true });
  await fs.writeFile(stampPath, String(Math.max(stamp, previous)));
  send(res, 200, { ok: true, local: true });
}

export function createSaveServer() {
  return http.createServer((req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "content-type,x-save-key",
      });
      res.end();
      return;
    }
    if (req.method === "GET") {
      send(res, 200, { ok: true, configured: true, local: true });
      return;
    }
    if (req.method !== "POST") {
      deny(res, "Нужен запрос POST.", 405);
      return;
    }
    handlePost(req, res).catch((error) => {
      deny(res, error instanceof Error ? error.message : "Не удалось сохранить.", 500);
    });
  });
}

export function listenSaveServer() {
  const server = createSaveServer();
  return new Promise((resolve) => {
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}
