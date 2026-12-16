import type { Annotation, LayerId, Vec3 } from "@/lib/types";
import { LAYER_META } from "@/lib/types";

export type ScreenPoint = { x: number; y: number; visible: boolean };

type Handlers = {
  mode: "editor" | "viewer";
  gost: boolean;
  isocpeur: boolean;
  fontSize: number;
  locked: boolean;
  selectedId: string | null;
  visible: Record<LayerId, boolean>;
  onSelect: (id: string) => void;
  onEdit: (id: string, clientX: number, clientY: number) => void;
  onTextDrag: (id: string, event: PointerEvent, angle: number, para: number, perp: number) => void;
  onHandleDrag: (id: string, key: "p1" | "p2", event: PointerEvent) => void;
  onLineDrag: (id: string, event: PointerEvent) => void;
  onMarkerDrag: (id: string, event: PointerEvent) => void;
  onHotspot: (item: Annotation) => void;
};

function svgEl<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

function esc(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function fontFamily(isocpeur: boolean) {
  return isocpeur ? "'ISOCPEUR', 'IBM Plex Sans', sans-serif" : "'IBM Plex Sans', sans-serif";
}

export function renderOverlay(
  lines: SVGGElement,
  preview: SVGGElement,
  markers: HTMLElement,
  items: Annotation[],
  projectPoint: (point: Vec3) => ScreenPoint,
  previewLine: { kind: "dimension" | "callout"; a: Vec3; b: Vec3; layer: LayerId } | null,
  state: Handlers,
) {
  lines.replaceChildren();
  preview.replaceChildren();
  markers.replaceChildren();

  const ordered = [...items].sort((a, b) => {
    if (a.id === state.selectedId) return 1;
    if (b.id === state.selectedId) return -1;
    return 0;
  });

  for (const item of ordered) {
    if (!state.visible[item.layer]) continue;
    if (item.type === "dimension" && item.p2) {
      const p1 = projectPoint(item.p1);
      const p2 = projectPoint(item.p2);
      if (p1.visible && p2.visible) drawDimension(lines, item, p1, p2, false, state);
    } else if (item.type === "callout" && item.p2) {
      const p1 = projectPoint(item.p1);
      const p2 = projectPoint(item.p2);
      if (p1.visible && p2.visible) drawCallout(lines, item, p1, p2, false, state);
    } else if (item.type === "label" || item.type === "hotspot") {
      const p = projectPoint(item.p1);
      if (p.visible) drawMarker(markers, item, p, state);
    }
  }

  if (previewLine) {
    const p1 = projectPoint(previewLine.a);
    const p2 = projectPoint(previewLine.b);
    if (p1.visible && p2.visible) {
      const ghost: Annotation = { id: "preview", type: previewLine.kind, layer: previewLine.layer, text: "", p1: previewLine.a, p2: previewLine.b };
      if (previewLine.kind === "dimension") drawDimension(preview, ghost, p1, p2, true, state);
      else drawCallout(preview, ghost, p1, p2, true, state);
    }
  }
}

function drawDimension(
  group: SVGGElement,
  item: Annotation,
  p1: ScreenPoint,
  p2: ScreenPoint,
  isPreview: boolean,
  state: Handlers,
) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const selected = state.selectedId === item.id;
  const color = isPreview ? "#00b7c7" : selected ? "#00b7c7" : state.gost ? "#18212c" : LAYER_META[item.layer].color;
  let angle = Math.atan2(dy, dx) * (180 / Math.PI);
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  const angleRad = (angle * Math.PI) / 180;
  const para = item.offsetPara || 0;
  const perp = item.offsetPerp ?? (state.gost ? -13 : 0);
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const textX = midX + cos * para + sin * perp;
  const textY = midY + sin * para - cos * perp;
  const g = svgEl("g", {});
  const nx = -dy / len;
  const ny = dx / len;
  for (const pt of [p1, p2]) {
    g.appendChild(svgEl("line", {
      x1: pt.x - nx * 8, y1: pt.y - ny * 8, x2: pt.x + nx * 8, y2: pt.y + ny * 8,
      stroke: color, "stroke-width": 2,
    }));
  }
  if (state.gost && !isPreview) {
    g.appendChild(svgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: "rgba(255,255,255,.72)", "stroke-width": 5 }));
  }
  const line = svgEl("line", {
    x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: color,
    "stroke-width": selected ? 3.2 : 2.4,
  });
  if (isPreview) line.setAttribute("stroke-dasharray", "6 4");
  if (!isPreview && state.mode === "editor") {
    line.style.pointerEvents = "stroke";
    line.style.cursor = "pointer";
    line.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.onSelect(item.id);
      if (state.locked && state.selectedId !== item.id) return;
      const svg = (event.currentTarget as SVGElement).ownerSVGElement;
      const rect = svg?.getBoundingClientRect();
      if (!rect) return;
      const lx = event.clientX - rect.left;
      const ly = event.clientY - rect.top;
      const d1 = Math.hypot(lx - p1.x, ly - p1.y);
      const d2 = Math.hypot(lx - p2.x, ly - p2.y);
      if (Math.min(d1, d2) <= 28) state.onHandleDrag(item.id, d1 <= d2 ? "p1" : "p2", event);
      else state.onLineDrag(item.id, event);
    });
  }
  g.appendChild(line);
  if (!isPreview && Math.hypot(textX - midX, textY - midY) > 24) {
    g.appendChild(svgEl("line", {
      x1: midX, y1: midY, x2: textX, y2: textY, stroke: color, "stroke-width": 1.2, "stroke-dasharray": "3 3",
    }));
  }
  if (!isPreview && item.text) {
    const textGroup = svgEl("g", { transform: `translate(${textX} ${textY}) rotate(${angle})` });
    if (state.mode === "editor") {
      textGroup.style.cursor = "grab";
      textGroup.style.pointerEvents = "auto";
    }
    const size = state.fontSize;
    if (!state.gost || selected) {
      const boxW = Math.max(42, item.text.length * size * 0.62 + 16);
      const boxH = size + 10;
      textGroup.appendChild(svgEl("rect", {
        x: -boxW / 2, y: -boxH / 2, width: boxW, height: boxH, rx: 6,
        fill: selected ? "#10241c" : "rgba(16, 28, 24, .92)",
        stroke: color, "stroke-width": selected ? 2 : 1.5,
      }));
    }
    const text = svgEl("text", {
      x: 0, y: Math.round(size * 0.34), "text-anchor": "middle",
      "font-family": fontFamily(state.isocpeur),
      "font-style": state.isocpeur ? "italic" : "normal",
      "font-weight": 700, "font-size": size,
    });
    if (state.gost && !selected) {
      text.setAttribute("fill", "#18212c");
      text.setAttribute("stroke", "rgba(255,255,255,.9)");
      text.setAttribute("stroke-width", "3.5");
      text.setAttribute("paint-order", "stroke");
    } else {
      text.setAttribute("fill", selected ? "#7ee7f0" : "#f8fafc");
    }
    text.textContent = item.text;
    textGroup.appendChild(text);
    if (state.mode === "editor") {
      textGroup.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.onSelect(item.id);
        state.onTextDrag(item.id, event, angleRad, para, perp);
      });
      textGroup.addEventListener("dblclick", (event) => {
        event.stopPropagation();
        state.onEdit(item.id, event.clientX, event.clientY);
      });
    }
    g.appendChild(textGroup);
  }
  if (!isPreview && state.mode === "editor" && (selected || !state.locked)) {
    (["p1", "p2"] as const).forEach((key) => {
      const pt = key === "p1" ? p1 : p2;
      const hit = svgEl("circle", {
        cx: pt.x, cy: pt.y, r: 14, fill: "transparent",
      });
      hit.style.pointerEvents = "all";
      hit.style.cursor = "move";
      const handle = svgEl("circle", {
        cx: pt.x, cy: pt.y, r: selected ? 7 : 5, fill: "#00b7c7", stroke: "#10241c", "stroke-width": 2,
      });
      handle.style.pointerEvents = "none";
      hit.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.onSelect(item.id);
        state.onHandleDrag(item.id, key, event);
      });
      g.appendChild(hit);
      g.appendChild(handle);
    });
  }
  group.appendChild(g);
}

function drawCallout(
  group: SVGGElement,
  item: Annotation,
  p1: ScreenPoint,
  p2: ScreenPoint,
  isPreview: boolean,
  state: Handlers,
) {
  const selected = state.selectedId === item.id;
  const color = isPreview ? "#00b7c7" : selected ? "#00b7c7" : state.gost ? "#18212c" : LAYER_META[item.layer].color;
  const dir = p2.x >= p1.x ? 1 : -1;
  const shelf = isPreview ? 56 : Math.max(72, item.text.length * state.fontSize * 0.55 + 18);
  const endX = p2.x + dir * shelf;
  const g = svgEl("g", {});
  if (state.gost && !isPreview) {
    g.appendChild(svgEl("polyline", {
      points: `${p1.x},${p1.y} ${p2.x},${p2.y} ${endX},${p2.y}`,
      fill: "none", stroke: "rgba(255,255,255,.72)", "stroke-width": 5,
    }));
  }
  const poly = svgEl("polyline", {
    points: `${p1.x},${p1.y} ${p2.x},${p2.y} ${endX},${p2.y}`,
    fill: "none", stroke: color, "stroke-width": selected ? 3 : 2.2,
  });
  if (isPreview) poly.setAttribute("stroke-dasharray", "6 4");
  if (!isPreview && state.mode === "editor") {
    poly.style.pointerEvents = "stroke";
    poly.style.cursor = "pointer";
    poly.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.onSelect(item.id);
      if (state.locked && state.selectedId !== item.id) return;
      const svg = (event.currentTarget as SVGElement).ownerSVGElement;
      const rect = svg?.getBoundingClientRect();
      if (!rect) return;
      const lx = event.clientX - rect.left;
      const ly = event.clientY - rect.top;
      const d1 = Math.hypot(lx - p1.x, ly - p1.y);
      const d2 = Math.hypot(lx - p2.x, ly - p2.y);
      if (Math.min(d1, d2) <= 28) state.onHandleDrag(item.id, d1 <= d2 ? "p1" : "p2", event);
      else state.onLineDrag(item.id, event);
    });
  }
  g.appendChild(poly);
  const head = svgEl("polygon", {
    points: `${p1.x},${p1.y} ${p1.x + 10},${p1.y - 4} ${p1.x + 10},${p1.y + 4}`,
    fill: color,
    transform: `rotate(${Math.atan2(p1.y - p2.y, p1.x - p2.x) * 180 / Math.PI} ${p1.x} ${p1.y})`,
  });
  g.appendChild(head);
  if (!isPreview && item.text) {
    const text = svgEl("text", {
      x: p2.x + dir * 8,
      y: p2.y - 8,
      "text-anchor": dir > 0 ? "start" : "end",
      "font-family": fontFamily(state.isocpeur),
      "font-style": state.isocpeur ? "italic" : "normal",
      "font-weight": 700,
      "font-size": state.fontSize,
      fill: state.gost && !selected ? "#18212c" : "#f8fafc",
    });
    if (state.gost && !selected) {
      text.setAttribute("stroke", "rgba(255,255,255,.92)");
      text.setAttribute("stroke-width", "3.5");
      text.setAttribute("paint-order", "stroke");
    }
    text.textContent = item.text;
    if (state.mode === "editor") {
      text.style.cursor = "pointer";
      text.style.pointerEvents = "auto";
      text.addEventListener("dblclick", (event) => {
        event.stopPropagation();
        state.onEdit(item.id, event.clientX, event.clientY);
      });
      text.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.onSelect(item.id);
      });
    }
    g.appendChild(text);
  }
  if (!isPreview && state.mode === "editor" && (selected || !state.locked) && item.p2) {
    (["p1", "p2"] as const).forEach((key) => {
      const pt = key === "p1" ? p1 : p2;
      const hit = svgEl("circle", { cx: pt.x, cy: pt.y, r: 14, fill: "transparent" });
      hit.style.pointerEvents = "all";
      hit.style.cursor = "move";
      const handle = svgEl("circle", { cx: pt.x, cy: pt.y, r: 6, fill: "#00b7c7", stroke: "#10241c", "stroke-width": 2 });
      handle.style.pointerEvents = "none";
      hit.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        state.onSelect(item.id);
        state.onHandleDrag(item.id, key, event);
      });
      g.appendChild(hit);
      g.appendChild(handle);
    });
  }
  group.appendChild(g);
}

const HOTSPOT_ICON: Record<string, string> = {
  photo: "Ф",
  video: "▶",
  doc: "А",
  scene: "→",
};

function drawMarker(container: HTMLElement, item: Annotation, point: ScreenPoint, state: Handlers) {
  const el = document.createElement("div");
  el.className = "anno-marker";
  el.style.left = `${point.x}px`;
  el.style.top = `${point.y}px`;
  const selected = state.selectedId === item.id;
  if (item.type === "label") {
    el.classList.add(state.gost && !selected ? "anno-label-gost" : "anno-label");
    el.style.fontSize = `${state.fontSize}px`;
    el.style.fontFamily = fontFamily(state.isocpeur);
    if (!state.gost || selected) el.style.borderColor = selected ? "#00b7c7" : LAYER_META[item.layer].color;
    el.innerHTML = `<span>${esc(item.text)}</span>`;
    if (state.mode === "editor") {
      el.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
        state.onSelect(item.id);
        state.onMarkerDrag(item.id, event);
      });
      el.addEventListener("dblclick", (event) => {
        event.stopPropagation();
        state.onEdit(item.id, event.clientX, event.clientY);
      });
    }
  } else {
    const kind = item.mediaType || "scene";
    el.classList.add("anno-hotspot");
    el.innerHTML = `<span class="anno-hotspot-badge anno-${kind}">${HOTSPOT_ICON[kind] || "•"}</span><span class="anno-hotspot-text${selected ? " is-selected" : ""}">${esc(item.text)}</span>`;
    let downX = 0;
    let downY = 0;
    el.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      downX = event.clientX;
      downY = event.clientY;
      if (state.mode === "editor" && (!state.locked || selected)) {
        state.onSelect(item.id);
        state.onMarkerDrag(item.id, event);
      }
    });
    el.addEventListener("click", (event) => {
      event.stopPropagation();
      if (Math.hypot(event.clientX - downX, event.clientY - downY) > 6) return;
      state.onHotspot(item);
    });
  }
  container.appendChild(el);
}
