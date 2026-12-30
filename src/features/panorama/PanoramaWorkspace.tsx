"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import * as THREE from "three";
import type { Annotation, LayerId, MediaType, Project, Room, ToolId } from "@/lib/types";
import { isDeskSession, roomPublicPath } from "@/lib/data";
import { allocateLayerId, ensureRoomLayers, layerMeta, nextLayerColor, roomLayers, shortFromName, visibilityMap } from "@/lib/layers";
import { activePoint, dateFromFileName, formatRuDate, listRoomShots, nextShotOrder, patchProject, removeRoomCapture, removeRoomCapturesOnDate, reorderRoomShots, roomShotsOnDate, shotKey, todayIso, uniqueCaptureDates } from "@/lib/project";
import { SelectMenu } from "@/components/ui/SelectMenu";
import { makeRoom } from "@/lib/rooms";
import { renderOverlay } from "./draw";
import { proceduralTexture } from "./procedural";
import { preparePanoramaTexture } from "./texture";
import styles from "./PanoramaWorkspace.module.scss";

const RADIUS = 500;
const TOOLS: { id: ToolId; label: string; key: string; icon: string }[] = [
  { id: "orbit", label: "Обзор / двигать", key: "V", icon: "/icons/tool-orbit.svg" },
  { id: "dimension", label: "Размерная линия", key: "D", icon: "/icons/tool-dimension.svg" },
  { id: "callout", label: "Выноска со стрелкой", key: "A", icon: "/icons/tool-callout.svg" },
  { id: "label", label: "Надпись", key: "T", icon: "/icons/tool-label.svg" },
  { id: "hotspot", label: "Заметка", key: "H", icon: "/icons/tool-hotspot.svg" },
];

type Popover = { mode: "create" | "edit"; kind: "dimension" | "callout" | "label"; x: number; y: number; value: string; id?: string };
type HotspotDraft = { text: string; desc: string; mediaType: MediaType; targetScene: string; file: File | null };

const TYPE_ICON: Record<Annotation["type"], string> = {
  dimension: "/icons/tool-dimension.svg",
  callout: "/icons/tool-callout.svg",
  label: "/icons/tool-label.svg",
  hotspot: "/icons/tool-hotspot.svg",
};

const TYPE_LABEL: Record<Annotation["type"], string> = {
  dimension: "Размер",
  callout: "Выноска",
  label: "Надпись",
  hotspot: "Заметка",
};

const MEDIA_TITLE: Record<MediaType, string> = {
  photo: "Фото",
  video: "Видео",
  doc: "Документ",
  scene: "Переход",
};

function fileExt(name: string) {
  return (name.match(/\.([a-z0-9]+)$/i)?.[1] || "FILE").toUpperCase();
}

function formatBytes(size: number) {
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1).replace(".", ",")} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}

export function PanoramaWorkspace({
  mode,
  project,
  roomId,
  syncKey = 0,
  initialLayer,
  onProjectChange,
  onOpenRoom,
  onRememberFile,
  previewFor,
}: {
  mode: "editor" | "viewer";
  project: Project;
  roomId: string;
  syncKey?: number;
  initialLayer?: LayerId | null;
  onProjectChange?: (project: Project) => void;
  onOpenRoom?: (roomId: string) => void;
  onRememberFile?: (src: string, file: File) => void | Promise<void>;
  previewFor?: (src: string) => string | undefined;
}) {
  const room = project.rooms.find((item) => item.id === roomId) || project.rooms[0];
  const layers = roomLayers(project, room);
  const [pointId, setPointId] = useState(room?.points[0]?.id || "");
  const point = room ? activePoint(room, pointId) : null;
  const [captureId, setCaptureId] = useState(point?.captures.at(-1)?.id || "");
  const capture = point?.captures.find((item) => item.id === captureId) || point?.captures.at(-1);
  const [tool, setTool] = useState<ToolId>("orbit");
  const [layer, setLayer] = useState<LayerId>(() => initialLayer || layers[0]?.id || "eom");
  const [visible, setVisible] = useState<Record<LayerId, boolean>>(() => visibilityMap(layers, initialLayer));
  const [deskSession, setDeskSession] = useState(false);
  const [gost, setGost] = useState(true);
  const [isocpeur, setIsocpeur] = useState(true);
  const [fontSize, setFontSize] = useState(16);
  const [locked, setLocked] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [annVersion, setAnnVersion] = useState(0);
  const [popover, setPopover] = useState<Popover | null>(null);
  const [hotspotOpen, setHotspotOpen] = useState(false);
  const [hotspot, setHotspot] = useState<HotspotDraft>({ text: "", desc: "", mediaType: "photo", targetScene: "", file: null });
  const [media, setMedia] = useState<Annotation | null>(null);
  const [editingHotspotId, setEditingHotspotId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [addingPin, setAddingPin] = useState(false);
  const [planMode, setPlanMode] = useState<"hidden" | "compact" | "large">("compact");
  const dirtyRef = useRef(true);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [pendingShots, setPendingShots] = useState<File[] | null>(null);
  const [pendingDate, setPendingDate] = useState(todayIso);
  const [localPreview, setLocalPreview] = useState<Record<string, string>>({});
  const [layerDraft, setLayerDraft] = useState<{ mode: "add" } | { mode: "rename"; id: LayerId } | null>(null);
  const [layerName, setLayerName] = useState("");
  const [layerError, setLayerError] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);
  const [pendingLayerDelete, setPendingLayerDelete] = useState<LayerId | null>(null);
  const [pendingShotDelete, setPendingShotDelete] = useState<"photo" | "shoot" | null>(null);
  const [shotDateDraft, setShotDateDraft] = useState("");
  const [dragShotKey, setDragShotKey] = useState<string | null>(null);
  const planImageRef = useRef<HTMLDivElement | null>(null);
  const captureIdRef = useRef(capture?.id || "");
  captureIdRef.current = capture?.id || "";
  const previewForRef = useRef(previewFor);
  previewForRef.current = previewFor;
  const mountRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<SVGGElement>(null);
  const previewRef = useRef<SVGGElement>(null);
  const markersRef = useRef<HTMLDivElement>(null);
  const annRef = useRef<Annotation[]>([]);
  const pointIdRef = useRef(pointId);
  const projectRef = useRef(project);
  const propsRef = useRef({ project, roomId, onProjectChange, mode });
  const liveRef = useRef({ tool, layer, visible, gost, isocpeur, fontSize, locked, selectedId, mode });
  const drawRef = useRef({ step: 0, a: null as THREE.Vector3 | null, b: null as THREE.Vector3 | null });
  const dragRef = useRef<
    | { kind: "text"; id: string; x: number; y: number; para: number; perp: number; angle: number }
    | { kind: "handle"; id: string; key: "p1" | "p2" }
    | { kind: "line"; id: string; last: THREE.Vector3 | null }
    | { kind: "marker"; id: string }
    | null
  >(null);
  const pendingHotspot = useRef<THREE.Vector3 | null>(null);
  const hotspotPressRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const popoverRef = useRef<HTMLFormElement>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sphereRef = useRef<THREE.Mesh | null>(null);
  const loadedPoint = useRef("");

  pointIdRef.current = point?.id || pointId;
  propsRef.current = { project, roomId: room?.id || roomId, onProjectChange, mode };

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    setDeskSession(isDeskSession());
  }, []);
  liveRef.current = { tool, layer, visible, gost, isocpeur, fontSize, locked, selectedId, mode };
  void annVersion;

  useEffect(() => {
    dirtyRef.current = true;
  }, [annVersion, captureId, visible, gost, isocpeur, fontSize, selectedId, locked, tool, layer, planMode]);

  useEffect(() => {
    if (window.matchMedia("(max-width: 720px)").matches) setPlanMode("hidden");
  }, []);

  useEffect(() => {
    const next = roomLayers(project, room);
    setVisible((current) => {
      const map: Record<LayerId, boolean> = {};
      for (const item of next) map[item.id] = current[item.id] ?? true;
      return map;
    });
    setLayer((current) => (next.some((item) => item.id === current) ? current : next[0]?.id || current));
  }, [project.layers, project.id, room?.id, room?.layers]);

  useEffect(() => {
    if (!popover) return;
    const onPointer = (event: PointerEvent) => {
      if (popoverRef.current?.contains(event.target as Node)) return;
      drawRef.current = { step: 0, a: null, b: null };
      setPopover(null);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [popover]);

  useEffect(() => {
    const current = room?.points.find((item) => item.id === pointId) || room?.points[0];
    if (!current) return;
    const token = `${room?.id}:${current.id}:${syncKey}`;
    if (loadedPoint.current === token) return;
    const cloned = structuredClone(current.annotations || []);
    const activeCapture = current.captures.some((item) => item.id === captureId) ? captureId : current.captures.at(-1)?.id || "";
    let stamped = false;
    cloned.forEach((item) => {
      if (!item.captureId && activeCapture) {
        item.captureId = activeCapture;
        stamped = true;
      }
    });
    loadedPoint.current = token;
    annRef.current = cloned;
    setSelectedId(null);
    setAnnVersion((value) => value + 1);
    if (!current.captures.some((item) => item.id === captureId)) {
      setCaptureId(current.captures.at(-1)?.id || "");
    }
    if (stamped) commitAnnotations(cloned);
  }, [room, pointId, syncKey, captureId]);

  useEffect(() => {
    const current = propsRef.current.project.rooms.find((item) => item.id === roomId);
    const shots = listRoomShots(current);
    const latest = uniqueCaptureDates(shots.map((item) => item.capture))[0];
    const pick = (latest ? roomShotsOnDate(current, latest).at(-1) : null) || shots.at(-1);
    setPointId(pick?.pointId || current?.points[0]?.id || "");
    setCaptureId(pick?.capture.id || "");
    drawRef.current = { step: 0, a: null, b: null };
  }, [roomId]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2800);
  }

  function publishProject(next: Project) {
    projectRef.current = next;
    propsRef.current = { ...propsRef.current, project: next };
    onProjectChange?.(next);
  }

  function commitAnnotations(nextAnnotations = annRef.current) {
    annRef.current = nextAnnotations;
    const current = propsRef.current;
    if (!current.onProjectChange || current.mode !== "editor") return;
    publishProject(patchProject(projectRef.current, (next) => {
      const targetRoom = next.rooms.find((item) => item.id === current.roomId);
      const targetPoint = targetRoom?.points.find((item) => item.id === pointIdRef.current);
      if (targetPoint) targetPoint.annotations = structuredClone(nextAnnotations);
    }));
    setAnnVersion((value) => value + 1);
  }

  function mutateProject(change: (draft: Project) => void) {
    if (!onProjectChange) return;
    publishProject(patchProject(projectRef.current, (draft) => {
      const targetRoom = draft.rooms.find((item) => item.id === room?.id);
      const targetPoint = targetRoom?.points.find((item) => item.id === (pointIdRef.current || point?.id));
      if (targetPoint) targetPoint.annotations = structuredClone(annRef.current);
      change(draft);
    }));
  }

  useEffect(() => {
    const mount = mountRef.current;
    const viewport = viewportRef.current;
    const lines = linesRef.current;
    const preview = previewRef.current;
    const markers = markersRef.current;
    if (!mount || !viewport || !lines || !preview || !markers) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(72, 1, 1, 1100);
    cameraRef.current = camera;
    const geometry = new THREE.SphereGeometry(RADIUS, 64, 48);
    geometry.scale(-1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    materialRef.current = material;
    const sphere = new THREE.Mesh(geometry, material);
    sphereRef.current = sphere;
    scene.add(sphere);
    const mobile = window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance", alpha: false });
    renderer.setPixelRatio(mobile ? 1 : Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);
    viewport.style.touchAction = "none";
    const raycaster = new THREE.Raycaster();
    const target = new THREE.Vector3();
    let lon = -90;
    let lat = 0;
    let frame = 0;
    let pointing = false;
    let orbiting = false;
    let startX = 0;
    let startY = 0;
    let startLon = 0;
    let startLat = 0;
    let space = false;

    const fit = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      const svg = lines.ownerSVGElement;
      if (svg) {
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.setAttribute("width", String(width));
        svg.setAttribute("height", String(height));
      }
    };
    const observer = new ResizeObserver(() => {
      fit();
      dirtyRef.current = true;
    });
    observer.observe(mount);
    fit();

    const hit = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(mouse, camera);
      const found = raycaster.intersectObject(sphere);
      return found[0]?.point.clone() || null;
    };

    const snap = (a: THREE.Vector3, b: THREE.Vector3) => {
      const snapped = b.clone();
      if (Math.abs(b.y - a.y) > Math.hypot(b.x - a.x, b.z - a.z)) {
        snapped.x = a.x;
        snapped.z = a.z;
      } else {
        snapped.y = a.y;
      }
      return snapped.normalize().multiplyScalar(RADIUS);
    };

    const projectPoint = (point: { x: number; y: number; z: number }) => {
      const vector = new THREE.Vector3(point.x, point.y, point.z);
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      if (vector.clone().normalize().dot(direction) <= 0.05) {
        return { x: 0, y: 0, visible: false };
      }
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      vector.project(camera);
      return {
        x: (vector.x * 0.5 + 0.5) * width,
        y: (-vector.y * 0.5 + 0.5) * height,
        visible: true,
      };
    };

    const paint = () => {
      const live = liveRef.current;
      const draw = drawRef.current;
      const forDate = annRef.current.filter((item) => !item.captureId || item.captureId === captureIdRef.current);
      renderOverlay(lines, preview, markers, forDate, projectPoint, draw.step === 1 && draw.a && draw.b ? {
        kind: live.tool === "callout" ? "callout" : "dimension",
        a: { x: draw.a.x, y: draw.a.y, z: draw.a.z },
        b: { x: draw.b.x, y: draw.b.y, z: draw.b.z },
        layer: live.layer,
      } : null, {
        mode: live.mode,
        gost: live.gost,
        isocpeur: live.isocpeur,
        fontSize: live.fontSize,
        locked: live.locked,
        selectedId: live.selectedId,
        visible: live.visible,
        layerColor: (id) => {
          const currentProject = propsRef.current.project;
          const currentRoom = currentProject.rooms.find((item) => item.id === (propsRef.current.roomId || roomId)) || currentProject.rooms[0];
          return layerMeta(currentProject, id, currentRoom).color;
        },
        onSelect: (id) => setSelectedId(id),
        onEdit: (id, x, y) => {
          const item = annRef.current.find((entry) => entry.id === id);
          if (!item) return;
          setPopover({ mode: "edit", kind: item.type === "callout" ? "callout" : item.type === "label" ? "label" : "dimension", x, y, value: item.text, id });
        },
        onTextDrag: (id, event, angle, para, perp) => {
          dragRef.current = { kind: "text", id, x: event.clientX, y: event.clientY, para, perp, angle };
        },
        onHandleDrag: (id, key) => {
          dragRef.current = { kind: "handle", id, key };
        },
        onLineDrag: (id) => {
          dragRef.current = { kind: "line", id, last: null };
        },
        onMarkerDrag: (id) => {
          dragRef.current = { kind: "marker", id };
        },
        onHotspotPress: (item, clientX, clientY) => {
          hotspotPressRef.current = { id: item.id, x: clientX, y: clientY };
        },
      });
    };

    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (!dirtyRef.current && !pointing && !dragRef.current && drawRef.current.step === 0) return;
      dirtyRef.current = false;
      const phi = THREE.MathUtils.degToRad(90 - lat);
      const theta = THREE.MathUtils.degToRad(lon);
      target.set(RADIUS * Math.sin(phi) * Math.cos(theta), RADIUS * Math.cos(phi), RADIUS * Math.sin(phi) * Math.sin(theta));
      camera.lookAt(target);
      renderer.render(scene, camera);
      paint();
    };
    loop();

    const distToSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
      const abx = bx - ax;
      const aby = by - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 < 1) return Math.hypot(px - ax, py - ay);
      const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2));
      return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
    };

    const pickEdit = (event: PointerEvent) => {
      const live = liveRef.current;
      if (live.mode !== "editor" || event.button !== 0) return null;
      const rect = mount.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      let handle: { id: string; key: "p1" | "p2"; dist: number } | null = null;
      let line: { id: string; dist: number } | null = null;
      let selectId: string | null = null;

      for (const item of annRef.current) {
        if (item.captureId && item.captureId !== captureIdRef.current) continue;
        if (!live.visible[item.layer]) continue;
        if ((item.type !== "dimension" && item.type !== "callout") || !item.p2) continue;
        const p1 = projectPoint(item.p1);
        const p2 = projectPoint(item.p2);
        if (!p1.visible || !p2.visible) continue;
        const editable = !live.locked || live.selectedId === item.id;
        const d1 = Math.hypot(x - p1.x, y - p1.y);
        const d2 = Math.hypot(x - p2.x, y - p2.y);
        if (editable) {
          if (d1 <= 18 && (!handle || d1 < handle.dist)) handle = { id: item.id, key: "p1", dist: d1 };
          if (d2 <= 18 && (!handle || d2 < handle.dist)) handle = { id: item.id, key: "p2", dist: d2 };
        }
        const dLine = distToSeg(x, y, p1.x, p1.y, p2.x, p2.y);
        if (dLine <= 14) {
          if (editable) {
            if (!line || dLine < line.dist) line = { id: item.id, dist: dLine };
          } else if (!selectId) {
            selectId = item.id;
          }
        }
      }

      if (handle) return { type: "handle" as const, id: handle.id, key: handle.key };
      if (line) return { type: "line" as const, id: line.id };
      if (selectId) return { type: "select" as const, id: selectId };
      return null;
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let pinchStart = 0;
    let pinchFov = camera.fov;
    const pinchDistance = () => {
      const points = [...pointers.values()];
      if (points.length < 2) return 0;
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest("button, input, textarea, select, a, .anno-marker")) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      viewport.setPointerCapture?.(event.pointerId);
      if (pointers.size === 2) {
        pointing = false;
        orbiting = false;
        pinchStart = pinchDistance();
        pinchFov = camera.fov;
        dirtyRef.current = true;
        return;
      }
      pointing = true;
      startX = event.clientX;
      startY = event.clientY;
      startLon = lon;
      startLat = lat;
      dirtyRef.current = true;
      const live = liveRef.current;
      const pick = pickEdit(event);
      if (pick) {
        orbiting = false;
        setSelectedId(pick.id);
        if (pick.type === "handle") {
          dragRef.current = { kind: "handle", id: pick.id, key: pick.key };
        } else if (pick.type === "line") {
          dragRef.current = { kind: "line", id: pick.id, last: hit(event) };
        }
        return;
      }
      orbiting = event.button === 2 || space || live.mode === "viewer" || live.tool === "orbit";
    };
    const onMove = (event: PointerEvent) => {
      if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2 && pinchStart > 0) {
        const next = pinchDistance();
        if (next > 0) {
          camera.fov = Math.max(25, Math.min(95, pinchFov * (pinchStart / next)));
          camera.updateProjectionMatrix();
          dirtyRef.current = true;
        }
        return;
      }
      const drag = dragRef.current;
      if (!pointing && !drag && drawRef.current.step === 0) return;
      dirtyRef.current = true;
      if (drag?.kind === "text") {
        const item = annRef.current.find((entry) => entry.id === drag.id);
        if (item) {
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          const cos = Math.cos(drag.angle);
          const sin = Math.sin(drag.angle);
          item.offsetPara = Math.round(drag.para + dx * cos + dy * sin);
          item.offsetPerp = Math.round(drag.perp - (-dx * sin + dy * cos));
        }
        return;
      }
      if (drag?.kind === "handle" || drag?.kind === "marker") {
        const found = hit(event);
        const item = annRef.current.find((entry) => entry.id === drag.id);
        if (found && item) {
          const next = drag.kind === "handle" && event.shiftKey && item.p2 && drag.key === "p2"
            ? snap(new THREE.Vector3(item.p1.x, item.p1.y, item.p1.z), found)
            : found;
          if (drag.kind === "marker") item.p1 = { x: next.x, y: next.y, z: next.z };
          else item[drag.key] = { x: next.x, y: next.y, z: next.z };
        }
        return;
      }
      if (drag?.kind === "line") {
        const found = hit(event);
        const item = annRef.current.find((entry) => entry.id === drag.id);
        if (found && item?.p2) {
          if (!drag.last) {
            drag.last = found.clone();
            return;
          }
          const from = drag.last.clone().normalize();
          const to = found.clone().normalize();
          if (from.dot(to) > 0.9999) return;
          const q = new THREE.Quaternion().setFromUnitVectors(from, to);
          const a = new THREE.Vector3(item.p1.x, item.p1.y, item.p1.z).applyQuaternion(q).normalize().multiplyScalar(RADIUS);
          const b = new THREE.Vector3(item.p2.x, item.p2.y, item.p2.z).applyQuaternion(q).normalize().multiplyScalar(RADIUS);
          item.p1 = { x: a.x, y: a.y, z: a.z };
          item.p2 = { x: b.x, y: b.y, z: b.z };
          drag.last = found.clone();
        }
        return;
      }
      if (pointing && orbiting) {
        const sensitivity = camera.fov / 420;
        lon = (startX - event.clientX) * sensitivity + startLon;
        lat = Math.max(-85, Math.min(85, (event.clientY - startY) * sensitivity + startLat));
        return;
      }
      const draw = drawRef.current;
      const live = liveRef.current;
      if (draw.step === 1 && draw.a && (live.tool === "dimension" || live.tool === "callout")) {
        const found = hit(event);
        if (found) draw.b = event.shiftKey && live.tool === "dimension" ? snap(draw.a, found) : found;
      }
    };
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchStart = 0;
      dirtyRef.current = true;
      const press = hotspotPressRef.current;
      hotspotPressRef.current = null;
      if (press && event.button === 0 && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 6) {
        const item = annRef.current.find((entry) => entry.id === press.id);
        if (item?.type === "hotspot") {
          dragRef.current = null;
          pointing = false;
          orbiting = false;
          setSelectedId(item.id);
          setMedia(item);
          return;
        }
      }
      if (dragRef.current) {
        dragRef.current = null;
        pointing = false;
        commitAnnotations();
        return;
      }
      const moved = Math.hypot(event.clientX - startX, event.clientY - startY);
      const wasOrbit = orbiting;
      pointing = false;
      orbiting = false;
      const live = liveRef.current;
      if (wasOrbit || moved > 6 || event.button !== 0 || live.mode !== "editor" || live.tool === "orbit") return;
      const found = hit(event);
      if (!found) return;
      const draw = drawRef.current;
      if (live.tool === "dimension" || live.tool === "callout") {
        if (draw.step === 0) {
          draw.a = found;
          draw.b = found.clone();
          draw.step = 1;
        } else {
          draw.b = event.shiftKey && live.tool === "dimension" && draw.a ? snap(draw.a, found) : found;
          draw.step = 2;
          setPopover({ mode: "create", kind: live.tool, x: event.clientX, y: event.clientY, value: "" });
        }
      } else if (live.tool === "label") {
        draw.a = found;
        setPopover({ mode: "create", kind: "label", x: event.clientX, y: event.clientY, value: "" });
      } else if (live.tool === "hotspot") {
        pendingHotspot.current = found;
        setEditingHotspotId(null);
        setHotspot({ text: "", desc: "", mediaType: "photo", targetScene: "", file: null });
        setHotspotOpen(true);
      }
    };

    viewport.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    viewport.addEventListener("contextmenu", (event) => event.preventDefault());
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.fov = Math.max(25, Math.min(95, camera.fov + event.deltaY * 0.04));
      camera.updateProjectionMatrix();
      dirtyRef.current = true;
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.code === "Space") space = true;
      if (event.key === "Escape") {
        drawRef.current = { step: 0, a: null, b: null };
        setPopover(null);
        setHotspotOpen(false);
        setEditingHotspotId(null);
        setDatesOpen(false);
        setMedia(null);
        setPendingDelete(null);
        setSelectedId(null);
      }
      if (liveRef.current.mode !== "editor") return;
      if (event.code === "KeyV") setTool("orbit");
      if (event.code === "KeyD") setTool("dimension");
      if (event.code === "KeyA") setTool("callout");
      if (event.code === "KeyT") setTool("label");
      if (event.code === "KeyH") setTool("hotspot");
      if ((event.key === "Delete" || event.key === "Backspace") && liveRef.current.selectedId) {
        event.preventDefault();
        setPendingDelete(liveRef.current.selectedId);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") space = false;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      viewport.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      viewport.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      materialRef.current = null;
      cameraRef.current = null;
    };
    // The WebGL session lives for the lifetime of the workspace.
  }, []);

  const captureSrc = capture?.src || "";
  const localCaptureUrl = captureSrc
    ? localPreview[captureSrc] || previewFor?.(captureSrc)
    : undefined;

  useEffect(() => {
    const material = materialRef.current;
    if (!material || !capture) {
      setLoadError(capture ? null : "Для этой точки ещё нет панорамы");
      return;
    }
    let cancelled = false;
    let texture: THREE.Texture | null = null;
    const apply = (next: THREE.Texture) => {
      if (cancelled) {
        next.dispose();
        return;
      }
      const mobile = window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
      const ready = preparePanoramaTexture(next, mobile ? 2048 : 4096);
      material.map?.dispose();
      material.map = ready;
      material.needsUpdate = true;
      texture = ready;
      dirtyRef.current = true;
      setLoadError(null);
    };
    if (capture.procedural) {
      apply(proceduralTexture(capture.procedural));
    } else if (capture.src) {
      const src = capture.src;
      const url = localCaptureUrl || src;
      const fromBrowser = Boolean(localCaptureUrl);
      const loader = new THREE.TextureLoader();
      if (url.startsWith("blob:") || url.startsWith("data:")) loader.setCrossOrigin("");
      loader.load(url, apply, undefined, () => {
        if (cancelled) return;
        setLoadError(fromBrowser
          ? "Не удалось прочитать файл панорамы."
          : "Файл панорамы ещё не на сайте. Добавленный снимок хранится в этом браузере — если сообщение осталось после обновления, загрузите фото ещё раз.");
      });
    } else {
      material.map?.dispose();
      material.map = null;
      material.needsUpdate = true;
      setLoadError("Для этой точки ещё нет панорамы");
    }
    return () => {
      cancelled = true;
      texture?.dispose();
    };
  }, [capture, localCaptureUrl]);

  function confirmPopover() {
    if (!popover) return;
    const text = popover.value.trim();
    if (!text) {
      notify("Введите значение");
      return;
    }
    if (popover.mode === "edit" && popover.id) {
      const item = annRef.current.find((entry) => entry.id === popover.id);
      if (item) item.text = text;
    } else {
      const draw = drawRef.current;
      if (!draw.a) return;
      const item: Annotation = {
        id: crypto.randomUUID(),
        type: popover.kind,
        layer,
        captureId: captureIdRef.current,
        text,
        p1: { x: draw.a.x, y: draw.a.y, z: draw.a.z },
      };
      if (popover.kind !== "label" && draw.b) item.p2 = { x: draw.b.x, y: draw.b.y, z: draw.b.z };
      if (popover.kind === "dimension") {
        item.offsetPara = 0;
        item.offsetPerp = -14;
      }
      annRef.current = [...annRef.current, item];
    }
    drawRef.current = { step: 0, a: null, b: null };
    setPopover(null);
    commitAnnotations();
  }

  function openHotspot(item: Annotation) {
    setSelectedId(item.id);
    setMedia(item);
  }

  function beginEditHotspot(item: Annotation) {
    setMedia(null);
    pendingHotspot.current = new THREE.Vector3(item.p1.x, item.p1.y, item.p1.z);
    setEditingHotspotId(item.id);
    setHotspot({
      text: item.text,
      desc: item.desc || "",
      mediaType: item.mediaType || "photo",
      targetScene: item.targetScene || "",
      file: null,
    });
    setHotspotOpen(true);
  }

  function saveHotspot() {
    const spot = pendingHotspot.current;
    if (!spot || !hotspot.text.trim() || !room || !point) return;
    let mediaUrl = "";
    if (hotspot.file) {
      const ext = hotspot.file.name.match(/\.[a-z0-9]+$/i)?.[0] || "";
      mediaUrl = `/images/${project.id}/${room.id}/${crypto.randomUUID()}${ext}`;
      void onRememberFile?.(mediaUrl, hotspot.file);
      const url = URL.createObjectURL(hotspot.file);
      setLocalPreview((current) => ({ ...current, [mediaUrl]: url }));
    }
    if (editingHotspotId) {
      annRef.current = annRef.current.map((item) => {
        if (item.id !== editingHotspotId) return item;
        return {
          ...item,
          text: hotspot.text.trim(),
          desc: hotspot.desc.trim(),
          mediaType: hotspot.mediaType,
          mediaUrl: hotspot.file ? mediaUrl : item.mediaUrl,
          targetScene: hotspot.mediaType === "scene" ? hotspot.targetScene : undefined,
        };
      });
    } else {
      annRef.current = [...annRef.current, {
        id: crypto.randomUUID(),
        type: "hotspot",
        layer,
        captureId: captureIdRef.current,
        text: hotspot.text.trim(),
        desc: hotspot.desc.trim(),
        mediaType: hotspot.mediaType,
        mediaUrl,
        targetScene: hotspot.mediaType === "scene" ? hotspot.targetScene : undefined,
        p1: { x: spot.x, y: spot.y, z: spot.z },
      }];
    }
    setEditingHotspotId(null);
    setHotspotOpen(false);
    commitAnnotations();
  }

  function queueShots(list: File[]) {
    const files = [...list].filter((file) => file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name));
    if (!files.length) return;
    const guessed = files.map((file) => dateFromFileName(file.name));
    const same = guessed[0] && guessed.every((value) => value === guessed[0]) ? guessed[0] : todayIso();
    setPendingDate(same);
    setPendingShots(files);
  }

  function openShot(nextPointId: string, nextCaptureId: string) {
    if (nextPointId !== point?.id) commitAnnotations();
    setPointId(nextPointId);
    setCaptureId(nextCaptureId);
  }

  async function addCaptures(files: File[], date: string) {
    if (!room || !onProjectChange || !date || !files.length) return;
    const host = point || room.points[0];
    if (!host) return;
    const label = formatRuDate(date);
    const added: { id: string; src: string; file: File; pointId: string }[] = [];
    mutateProject((draft) => {
      const targetRoom = draft.rooms.find((item) => item.id === room.id);
      const target = targetRoom?.points.find((item) => item.id === host.id) || targetRoom?.points[0];
      if (!target || !targetRoom) return;
      for (const file of files) {
        const rawExt = file.name.match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase() || ".jpg";
        const ext = [".jpg", ".jpeg", ".png", ".webp"].includes(rawExt) ? rawExt : ".jpg";
        let index = target.captures.filter((item) => item.date === date).length + 1;
        while (target.captures.some((item) => item.id === `${date}-${index}`)) index += 1;
        const id = `${date}-${index}`;
        const src = `/panoramas/${project.id}/${room.id}/${target.id}/${id}${ext}`;
        target.captures.push({ id, date, label, src, order: nextShotOrder(targetRoom) });
        added.push({ id, src, file, pointId: target.id });
      }
    });
    const previews = Object.fromEntries(added.map((item) => [item.src, URL.createObjectURL(item.file)]));
    setLocalPreview((current) => ({ ...current, ...previews }));
    const last = added.at(-1);
    if (last) openShot(last.pointId, last.id);
    try {
      for (const item of added) await onRememberFile?.(item.src, item.file);
      notify(added.length > 1
        ? `${added.length} фото добавлены. Сохранение на сайт идёт само.`
        : "Фото добавлено. Сохранение на сайт идёт само.");
    } catch {
      notify("Съёмка добавлена, но файл может пропасть после обновления страницы.");
    }
  }

  function openNeighborShot(roomAfter: Room | undefined) {
    const shots = listRoomShots(roomAfter);
    const next = shots.find((item) => item.capture.date === capture?.date) || shots[0];
    if (next) openShot(next.pointId, next.capture.id);
    else {
      setCaptureId("");
      setPointId(roomAfter?.points[0]?.id || "");
    }
  }

  function confirmShotDelete() {
    if (!room || !pendingShotDelete) return;
    const modeDelete = pendingShotDelete;
    mutateProject((draft) => {
      const target = draft.rooms.find((item) => item.id === room.id);
      if (!target) return;
      if (modeDelete === "shoot" && capture?.date) removeRoomCapturesOnDate(target, capture.date);
      else if (point && capture) removeRoomCapture(target, point.id, capture.id);
    });
    setPendingShotDelete(null);
    const nextRoom = patchProject(project, (draft) => {
      const target = draft.rooms.find((item) => item.id === room.id);
      if (!target) return;
      if (modeDelete === "shoot" && capture?.date) removeRoomCapturesOnDate(target, capture.date);
      else if (point && capture) removeRoomCapture(target, point.id, capture.id);
    }).rooms.find((item) => item.id === room.id);
    openNeighborShot(nextRoom);
    notify(modeDelete === "shoot" ? "Съёмка удалена" : "Фото удалено");
  }

  function moveShot(fromKey: string, toKey: string) {
    if (!room || fromKey === toKey) return;
    const keys = listRoomShots(room).map((item) => shotKey(item.pointId, item.capture.id));
    const from = keys.indexOf(fromKey);
    const to = keys.indexOf(toKey);
    if (from < 0 || to < 0) return;
    const next = [...keys];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    mutateProject((draft) => {
      const target = draft.rooms.find((item) => item.id === room.id);
      if (target) reorderRoomShots(target, next);
    });
  }

  function saveShotDate(date: string) {
    if (!room || !point || !capture || !date) return;
    mutateProject((draft) => {
      const targetPoint = draft.rooms.find((item) => item.id === room.id)?.points.find((item) => item.id === point.id);
      const target = targetPoint?.captures.find((item) => item.id === capture.id);
      if (!target) return;
      target.date = date;
      target.label = formatRuDate(date);
    });
    setShotDateDraft("");
    notify(`Фото перенесено на ${formatRuDate(date)}`);
  }

  function addRoomAt(x: number, y: number) {
    if (!room) return;
    const floor = project.floors.find((item) => item.id === room.floorId) || project.floors[0];
    const nextRoom = makeRoom(project, floor?.id || room.floorId, x, y);
    if (!nextRoom) {
      notify(project.id === "zaostrovye"
        ? "Свободные адреса zao-01 … zao-48 закончились. Для нового адреса нужна повторная сборка сайта."
        : "Не удалось выдать адрес помещению.");
      return;
    }
    mutateProject((draft) => {
      draft.rooms.push(nextRoom);
    });
    setAddingPin(false);
    onOpenRoom?.(nextRoom.id);
    notify(`Создано ${nextRoom.id}. Загрузите панораму кнопкой «+ Фото 360°».`);
  }

  function saveLayerDraft() {
    const name = layerName.trim();
    if (!name || !layerDraft) return;
    const taken = roomLayers(project, room).some((item) => (
      item.name.toLowerCase() === name.toLowerCase()
      && (layerDraft.mode === "add" || item.id !== layerDraft.id)
    ));
    if (taken) {
      setLayerError("Раздел с таким названием уже есть");
      return;
    }
    setLayerError("");
    if (layerDraft.mode === "add") {
      mutateProject((draft) => {
        const target = draft.rooms.find((item) => item.id === room?.id);
        if (!target) return;
        const current = ensureRoomLayers(draft, target);
        const id = allocateLayerId(name, current);
        target.layers = [...current, { id, name, short: shortFromName(name), color: nextLayerColor(current) }];
      });
      notify(`Раздел «${name}» добавлен в это помещение`);
    } else {
      const id = layerDraft.id;
      mutateProject((draft) => {
        const target = draft.rooms.find((item) => item.id === room?.id);
        if (!target) return;
        target.layers = ensureRoomLayers(draft, target).map((item) => (
          item.id === id ? { ...item, name, short: shortFromName(name) } : item
        ));
      });
    }
    setLayerDraft(null);
    setLayerName("");
  }

  function askRemoveLayer(id: LayerId) {
    if (roomLayers(project, room).length <= 1) {
      notify("Нужен хотя бы один раздел");
      return;
    }
    setPendingLayerDelete(id);
  }

  function confirmRemoveLayer() {
    const id = pendingLayerDelete;
    if (!id) return;
    const current = roomLayers(project, room);
    const fallback = current.find((item) => item.id !== id)?.id || id;
    mutateProject((draft) => {
      const target = draft.rooms.find((item) => item.id === room?.id);
      if (!target) return;
      target.layers = ensureRoomLayers(draft, target).filter((item) => item.id !== id);
      for (const point of target.points) {
        point.annotations = point.annotations.filter((item) => item.layer !== id);
      }
    });
    setLayer((active) => (active === id ? fallback : active));
    setPendingLayerDelete(null);
  }

  const floor = project.floors.find((item) => item.id === room?.floorId) || project.floors[0];
  const floorRooms = project.rooms.filter((item) => item.floorId === floor?.id);
  const selected = annRef.current.find((item) => item.id === selectedId) || null;
  const annotations = annRef.current;
  const shown = annotations.filter((item) => !item.captureId || item.captureId === capture?.id);
  const roomShots = listRoomShots(room);
  const captureDates = uniqueCaptureDates(roomShots.map((item) => item.capture));
  const dayShots = capture ? roomShotsOnDate(room, capture.date) : [];
  const dayIndex = dayShots.findIndex((item) => item.pointId === point?.id && item.capture.id === capture?.id);

  function nudge(para: number, perp: number) {
    const item = annRef.current.find((entry) => entry.id === selectedId);
    if (!item || item.type !== "dimension") return;
    item.offsetPara = (item.offsetPara || 0) + para;
    item.offsetPerp = (item.offsetPerp || 0) + perp;
    commitAnnotations();
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    annRef.current = annRef.current.filter((item) => item.id !== pendingDelete);
    setSelectedId((current) => (current === pendingDelete ? null : current));
    setPendingDelete(null);
    commitAnnotations();
  }

  const deleteTarget = annotations.find((item) => item.id === pendingDelete) || null;

  function openRoom(id: string) {
    if (id === room?.id) return;
    commitAnnotations();
    if (onOpenRoom) onOpenRoom(id);
    else window.location.href = roomPublicPath(id);
  }

  return (
    <div className={`${styles.workspace} ${mode === "viewer" ? styles.viewer : ""}`}>
      <header className={styles.top}>
        <a className={styles.brand} href={mode === "editor" || deskSession ? "/admin/" : "/"}>
          <span className={styles.logo}>360</span>
          <span>
            <strong>Панорама</strong>
            <small>{project.title}</small>
          </span>
        </a>
        {mode === "editor" ? (
          <nav className={styles.modes}>
            <Link href={`/admin/object/?id=${project.id}`}>Помещения</Link>
            <span className={styles.modeOn}>Инженер ПТО</span>
            <a href={room?.id ? roomPublicPath(room.id) : "/space/"}>Глазами заказчика</a>
          </nav>
        ) : (
          <div className={styles.viewerTitle}>{room?.title}</div>
        )}
        <div className={styles.topActions}>
          {mode === "editor" && (
            <>
              <button type="button" className={gost ? styles.chipOn : styles.chip} onClick={() => setGost((value) => !value)}>{gost ? "Чёрный ГОСТ" : "Плашки"}</button>
              <button type="button" className={styles.chip} onClick={() => setIsocpeur((value) => !value)}>{isocpeur ? "ISOCPEUR" : "Стандарт"}</button>
              <label className={styles.font}>
                {fontSize} pt
                <input type="range" min={13} max={24} value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} />
              </label>
              <label className={styles.primary}>
                + Фото 360°
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => {
                  queueShots([...event.target.files || []]);
                  event.target.value = "";
                }} />
              </label>
            </>
          )}
          {mode === "editor" && (
            <a className={styles.quiet} href={`/admin/qr/?project=${project.id}&room=${room?.id || ""}`}>QR-код</a>
          )}
          {mode === "viewer" && deskSession && (
            <a className={styles.quiet} href="/admin/">В админку</a>
          )}
        </div>
      </header>

      <div className={styles.body}>
        {mode === "editor" && (
          <aside className={styles.tools}>
            <p>Инструменты</p>
            {TOOLS.map((item) => (
              <button key={item.id} type="button" className={tool === item.id ? styles.toolOn : styles.tool} onClick={() => { setTool(item.id); drawRef.current = { step: 0, a: null, b: null }; }}>
                <span className={styles.toolIcon} style={{ "--icon": `url(${item.icon})` } as CSSProperties} aria-hidden />
                <span>{item.label}</span>
                <kbd>{item.key}</kbd>
              </button>
            ))}
            <div className={styles.toolDivider} />
            <p>Защита</p>
            <button
              type="button"
              className={locked ? styles.lockOn : styles.lock}
              role="switch"
              aria-checked={locked}
              onClick={() => setLocked((value) => !value)}
            >
              <span className={styles.toolIcon} style={{ "--icon": "url(/icons/tool-lock.svg)" } as CSSProperties} aria-hidden />
              <span className={styles.lockText}>
                <strong>Фиксация концов</strong>
                <small>{locked ? "Концы зафиксированы" : "Все точки открыты"}</small>
              </span>
              <span className={locked ? styles.layerSwitchOn : styles.layerSwitch} aria-hidden />
            </button>
            <div className={styles.toolDivider} />
            <div className={styles.layersHead}>
              <p>Разделы</p>
              <button type="button" className={styles.layerAdd} onClick={() => { setLayerDraft({ mode: "add" }); setLayerName(""); setLayerError(""); }}>+ Раздел</button>
            </div>
            {layers.map((item) => (
              <div key={item.id} className={styles.layerRow}>
                <button type="button" className={layer === item.id ? styles.layerActive : undefined} onClick={() => setLayer(item.id)}>
                  <i style={{ background: item.color }} />
                  {item.name}
                </button>
                <button type="button" className={styles.layerEdit} aria-label={`Переименовать ${item.name}`} onClick={() => { setLayerDraft({ mode: "rename", id: item.id }); setLayerName(item.name); setLayerError(""); }}>✎</button>
                <button
                  type="button"
                  className={visible[item.id] ? styles.layerSwitchOn : styles.layerSwitch}
                  role="switch"
                  aria-checked={Boolean(visible[item.id])}
                  aria-label={`Видимость слоя ${item.name}`}
                  onClick={() => setVisible((current) => ({ ...current, [item.id]: !current[item.id] }))}
                />
                {layers.length > 1 ? (
                  <button type="button" className={styles.layerRemove} aria-label={`Удалить ${item.name}`} onClick={() => askRemoveLayer(item.id)}>×</button>
                ) : null}
              </div>
            ))}
          </aside>
        )}

        <div
          className={styles.stage}
          ref={viewportRef}
          onDragOver={(event) => { if (mode === "editor") event.preventDefault(); }}
          onDrop={(event) => {
            if (mode !== "editor") return;
            event.preventDefault();
            queueShots([...event.dataTransfer.files]);
          }}
        >
          <div className={styles.dates}>
            <button
              type="button"
              className={styles.dateTrigger}
              aria-label="Дата съёмки"
              aria-expanded={datesOpen}
              disabled={!captureDates.length}
              onClick={() => setDatesOpen((open) => !open)}
            >
              <span>Съёмка</span>
              <strong>{captureDates.length ? formatRuDate(capture?.date || captureDates[0]) : "нет фото"}</strong>
            </button>
            {mode === "editor" && capture && (
              <div className={styles.shotTools}>
                <button type="button" onClick={() => setShotDateDraft(capture.date)}>Дата фото</button>
                <button type="button" onClick={() => setPendingShotDelete("photo")}>Удалить фото</button>
                <button type="button" onClick={() => setPendingShotDelete("shoot")}>Удалить съёмку</button>
              </div>
            )}
            {datesOpen && captureDates.length > 0 && (
              <div className={styles.dateMenu} role="listbox" aria-label="Даты съёмки">
                {captureDates.map((date) => {
                  const count = roomShotsOnDate(room, date).length;
                  const active = date === (capture?.date || "");
                  return (
                    <button
                      key={date}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={active ? styles.dateOptionOn : styles.dateOption}
                      onClick={() => {
                        const shots = roomShotsOnDate(room, date);
                        const keep = shots.find((item) => item.pointId === point?.id && item.capture.id === capture?.id) || shots.at(-1);
                        if (keep) openShot(keep.pointId, keep.capture.id);
                        setDatesOpen(false);
                      }}
                    >
                      <b>{formatRuDate(date)}</b>
                      {count > 1 ? <em>{count}</em> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <div ref={mountRef} className={styles.mount} />
          <svg className={styles.overlay}>
            <g ref={linesRef} />
            <g ref={previewRef} />
          </svg>
          <div ref={markersRef} className={styles.markers} />
          {loadError && <div className={styles.errorBanner}>{loadError}</div>}
          {dayShots.length > 1 && (
            <div className={styles.shotSlider} aria-label="Ракурсы за эту дату">
              <button
                type="button"
                className={styles.shotNav}
                disabled={dayIndex <= 0}
                aria-label="Предыдущий ракурс"
                onClick={() => { const next = dayShots[dayIndex - 1]; if (next) openShot(next.pointId, next.capture.id); }}
              >
                ‹
              </button>
              <div className={styles.shotTrack}>
                {dayShots.map((item, index) => {
                  const src = item.capture.src ? localPreview[item.capture.src] || previewFor?.(item.capture.src) || item.capture.src : "";
                  const current = item.pointId === point?.id && item.capture.id === capture?.id;
                  return (
                    <button
                      key={`${item.pointId}:${item.capture.id}`}
                      type="button"
                      className={current ? styles.shotThumbOn : styles.shotThumb}
                      aria-current={current ? "true" : undefined}
                      aria-label={`Ракурс ${index + 1} из ${dayShots.length}`}
                      title={mode === "editor" ? "Перетащите, чтобы изменить порядок" : undefined}
                      draggable={mode === "editor"}
                      onDragStart={() => { if (mode === "editor") setDragShotKey(shotKey(item.pointId, item.capture.id)); }}
                      onDragEnd={() => setDragShotKey(null)}
                      onDragOver={(event) => { if (mode === "editor") event.preventDefault(); }}
                      onDrop={(event) => {
                        if (mode !== "editor" || !dragShotKey) return;
                        event.preventDefault();
                        moveShot(dragShotKey, shotKey(item.pointId, item.capture.id));
                        setDragShotKey(null);
                      }}
                      onClick={() => openShot(item.pointId, item.capture.id)}
                    >
                      {src ? <img src={src} alt="" draggable={false} /> : <span>{index + 1}</span>}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className={styles.shotNav}
                disabled={dayIndex < 0 || dayIndex >= dayShots.length - 1}
                aria-label="Следующий ракурс"
                onClick={() => { const next = dayShots[dayIndex + 1]; if (next) openShot(next.pointId, next.capture.id); }}
              >
                ›
              </button>
            </div>
          )}
          <div className={styles.zoom}>
            <button type="button" onClick={() => { if (cameraRef.current) { cameraRef.current.fov = Math.max(25, cameraRef.current.fov - 6); cameraRef.current.updateProjectionMatrix(); dirtyRef.current = true; } }}>+</button>
            <button type="button" onClick={() => { if (cameraRef.current) { cameraRef.current.fov = Math.min(95, cameraRef.current.fov + 6); cameraRef.current.updateProjectionMatrix(); dirtyRef.current = true; } }}>−</button>
            <button type="button" onClick={() => { if (cameraRef.current) { cameraRef.current.fov = 72; cameraRef.current.updateProjectionMatrix(); dirtyRef.current = true; } }}>Сброс</button>
          </div>
          {mode === "viewer" && (
            <div className={styles.viewerLayers}>
              {layers.map((item) => (
                <button key={item.id} type="button" className={visible[item.id] ? styles.layerOn : ""} onClick={() => setVisible((current) => ({ ...current, [item.id]: !current[item.id] }))}>
                  <i style={{ background: item.color }} />{item.short}
                </button>
              ))}
            </div>
          )}
          {planMode === "hidden" ? (
          <button type="button" className={styles.planShow} onClick={() => setPlanMode("compact")}>План</button>
          ) : (
          <div className={`${styles.plan} ${planMode === "large" ? styles.planLarge : ""}`}>
            <header>
              <div>
                <strong>{floor?.title || "План"}</strong>
                {room && <em className={styles.planHere}>Сейчас: {room.title}</em>}
              </div>
              <div className={styles.planActions}>
                <button type="button" onClick={() => setPlanMode(planMode === "large" ? "compact" : "large")}>
                  {planMode === "large" ? "Меньше" : "Больше"}
                </button>
                <button type="button" onClick={() => setPlanMode("hidden")}>Скрыть</button>
              </div>
            </header>
            {mode === "editor" && (
              <button type="button" className={addingPin ? styles.pointOn : styles.planAdd} onClick={() => setAddingPin((value) => !value)}>
                {addingPin ? "Кликните по плану" : "+ Точка на плане"}
              </button>
            )}
            <div
              className={styles.planStage}
              onClick={(event) => {
                if (!addingPin || mode !== "editor") return;
                const box = planImageRef.current;
                if (!box) return;
                const rect = box.getBoundingClientRect();
                addRoomAt(((event.clientX - rect.left) / rect.width) * 100, ((event.clientY - rect.top) / rect.height) * 100);
              }}
            >
              <div className={styles.planImage} ref={planImageRef}>
              {floor?.plan ? (
                <img
                  src={localPreview[floor.plan] || previewFor?.(floor.plan) || floor.plan}
                  alt={floor.title}
                />
              ) : (
                <div className={styles.planEmpty}>План не загружен</div>
              )}
              {floorRooms.map((item) => {
                const here = item.id === room?.id;
                return (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.pin} ${here ? styles.pinOn : ""}`}
                  style={{ left: `${item.planX}%`, top: `${item.planY}%` }}
                  aria-current={here ? "true" : undefined}
                  title={here ? `Сейчас: ${item.title}` : item.title}
                  onPointerDown={(event) => {
                    if (mode !== "editor" || addingPin) return;
                    event.stopPropagation();
                    const stage = planImageRef.current;
                    if (!stage) return;
                    const move = (ev: PointerEvent) => {
                      const rect = stage.getBoundingClientRect();
                      mutateProject((draft) => {
                        const target = draft.rooms.find((roomItem) => roomItem.id === item.id);
                        if (!target) return;
                        target.planX = Math.min(96, Math.max(4, ((ev.clientX - rect.left) / rect.width) * 100));
                        target.planY = Math.min(96, Math.max(4, ((ev.clientY - rect.top) / rect.height) * 100));
                      });
                    };
                    const up = () => {
                      window.removeEventListener("pointermove", move);
                      window.removeEventListener("pointerup", up);
                    };
                    window.addEventListener("pointermove", move);
                    window.addEventListener("pointerup", up);
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!addingPin) openRoom(item.id);
                  }}
                >
                  {item.num}
                  {here && <span className={item.planX > 58 ? styles.pinNameLeft : styles.pinName}>{item.title}</span>}
                </button>
                );
              })}
              </div>
            </div>
          </div>
          )}
        </div>

        {mode === "editor" && (
          <aside className={styles.elements}>
            <header>
              <strong>Элементы</strong>
              <span className={styles.countPill}>{shown.length}</span>
            </header>
            <div className={styles.list}>
              {shown.length === 0 && <p className={styles.empty}>На этой съёмке пока пусто</p>}
              {layers.map((section) => {
                const items = shown.filter((item) => item.layer === section.id);
                if (!items.length) return null;
                return (
                  <section key={section.id} className={styles.elementGroup}>
                    <div className={styles.elementGroupHead} style={{ "--layer": section.color } as CSSProperties}>
                      <i style={{ background: section.color }} />
                      <strong>{section.name}</strong>
                      <em>{items.length}</em>
                    </div>
                    {items.map((item) => {
                      const meta = layerMeta(project, item.layer, room);
                      const title = item.type === "dimension"
                        ? `${item.text || "—"} мм`
                        : (item.text || "Без текста");
                      return (
                        <div
                          key={item.id}
                          className={item.id === selectedId ? styles.cardOn : styles.card}
                          style={{ "--layer": meta.color } as CSSProperties}
                          onClick={() => {
                            setSelectedId(item.id);
                            if (item.type === "hotspot") openHotspot(item);
                          }}
                        >
                          <span className={styles.cardAccent} aria-hidden />
                          <span
                            className={styles.cardIcon}
                            style={{ "--icon": `url(${TYPE_ICON[item.type]})`, color: meta.color } as CSSProperties}
                            aria-hidden
                          />
                          <div className={styles.cardBody}>
                            <span className={styles.cardTitle}>{title}</span>
                            <span className={styles.cardMeta}>
                              <em style={{ background: `${meta.color}22`, color: meta.color }}>{meta.short}</em>
                              <small>{TYPE_LABEL[item.type]}</small>
                            </span>
                          </div>
                          <button type="button" aria-label="Удалить" onClick={(event) => { event.stopPropagation(); setPendingDelete(item.id); }}>×</button>
                        </div>
                      );
                    })}
                  </section>
                );
              })}
              {shown.some((item) => !layers.some((section) => section.id === item.layer)) && (
                <section className={styles.elementGroup}>
                  <div className={styles.elementGroupHead}>
                    <strong>Прочее</strong>
                  </div>
                  {shown.filter((item) => !layers.some((section) => section.id === item.layer)).map((item) => (
                    <div
                      key={item.id}
                      className={item.id === selectedId ? styles.cardOn : styles.card}
                      onClick={() => {
                        setSelectedId(item.id);
                        if (item.type === "hotspot") openHotspot(item);
                      }}
                    >
                      <span
                        className={styles.cardIcon}
                        style={{ "--icon": `url(${TYPE_ICON[item.type]})` } as CSSProperties}
                        aria-hidden
                      />
                      <div className={styles.cardBody}>
                        <span className={styles.cardTitle}>{item.text || "Без текста"}</span>
                        <span className={styles.cardMeta}><small>{TYPE_LABEL[item.type]}</small></span>
                      </div>
                      <button type="button" aria-label="Удалить" onClick={(event) => { event.stopPropagation(); setPendingDelete(item.id); }}>×</button>
                    </div>
                  ))}
                </section>
              )}
            </div>
            {selected?.type === "dimension" && (
              <div className={styles.nudge}>
                <span>Текст</span>
                <div>
                  <button type="button" onClick={() => nudge(-14, 0)}>←</button>
                  <button type="button" onClick={() => nudge(14, 0)}>→</button>
                  <button type="button" onClick={() => nudge(0, -10)}>↑</button>
                  <button type="button" onClick={() => nudge(0, 10)}>↓</button>
                </div>
              </div>
            )}
            {(room?.images.length || 0) > 0 && <button type="button" className={styles.quietBtn} onClick={() => setPhotosOpen(true)}>Фото</button>}
          </aside>
        )}
        {mode === "viewer" && !!room?.images.length && (
          <button type="button" className={styles.photoFab} onClick={() => setPhotosOpen(true)}>Фото</button>
        )}
      </div>

      {popover && (
        <form
          ref={popoverRef}
          className={styles.popover}
          style={{ left: Math.min(popover.x, window.innerWidth - 300), top: Math.min(popover.y, window.innerHeight - 240) }}
          onSubmit={(event) => { event.preventDefault(); confirmPopover(); }}
        >
          <header>
            <strong>{popover.kind === "dimension" ? "Размер" : popover.kind === "callout" ? "Выноска" : "Надпись"}</strong>
            <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => { setPopover(null); drawRef.current = { step: 0, a: null, b: null }; }}>×</button>
          </header>
          <label>
            <span>{popover.kind === "dimension" ? "Значение, мм" : "Текст"}</span>
            <input autoFocus value={popover.value} onChange={(event) => setPopover({ ...popover, value: event.target.value })} />
          </label>
          {popover.kind === "dimension" && (
            <div className={styles.presets}>
              {["300", "400", "1975", "3069"].map((value) => (
                <button key={value} type="button" className={popover.value === value ? styles.presetOn : styles.preset} onClick={() => setPopover({ ...popover, value })}>{value}</button>
              ))}
            </div>
          )}
          <footer>
            <button type="button" className={styles.btnGhost} onClick={() => { setPopover(null); drawRef.current = { step: 0, a: null, b: null }; }}>Отмена</button>
            <button type="submit" className={styles.btnPrimary}>Сохранить</button>
          </footer>
        </form>
      )}

      {hotspotOpen && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) { setHotspotOpen(false); setEditingHotspotId(null); } }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); saveHotspot(); }}>
            <header>
              <div>
                <h2>Заметка · {MEDIA_TITLE[hotspot.mediaType]}</h2>
                <p>
                  {hotspot.mediaType === "scene"
                    ? `${room?.title || "Помещение"}${point ? ` · ${point.title}` : ""}`
                    : hotspot.file
                      ? "Файл выбран"
                      : editingHotspotId
                        ? "Файл уже прикреплён"
                        : "Выберите файл"}
                </p>
              </div>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => { setHotspotOpen(false); setEditingHotspotId(null); }}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <div className={styles.mediaTypes}>
                {(["photo", "video", "doc", "scene"] as MediaType[]).map((kind) => (
                  <button key={kind} type="button" className={hotspot.mediaType === kind ? styles.presetOn : styles.preset} onClick={() => setHotspot({ ...hotspot, mediaType: kind })}>
                    {MEDIA_TITLE[kind]}
                  </button>
                ))}
              </div>
              {hotspot.mediaType === "scene" ? (
                <label>Куда перейти
                  <SelectMenu
                    value={hotspot.targetScene}
                    placeholder="Выберите помещение"
                    ariaLabel="Помещение для перехода"
                    options={[
                      { value: "", label: "Выберите помещение" },
                      ...project.rooms.map((item) => ({ value: item.id, label: item.title })),
                    ]}
                    onChange={(next) => setHotspot({ ...hotspot, targetScene: next })}
                  />
                </label>
              ) : (
                <label className={styles.fileCard}>
                  <span className={styles.fileBadge}>{hotspot.file ? fileExt(hotspot.file.name) : "FILE"}</span>
                  <span className={styles.fileMeta}>
                    <strong>{hotspot.file?.name || "Файл не выбран"}</strong>
                    <small>{hotspot.file ? formatBytes(hotspot.file.size) : "JPG, PNG, MP4 или PDF"}</small>
                  </span>
                  <em>{hotspot.file ? "Заменить" : "Выбрать"}</em>
                  <input
                    type="file"
                    accept={hotspot.mediaType === "photo" ? "image/*" : hotspot.mediaType === "video" ? "video/*" : ".pdf,.doc,.docx,.png,.jpg"}
                    onChange={(event) => setHotspot({ ...hotspot, file: event.target.files?.[0] || null })}
                  />
                </label>
              )}
              <label>Подпись<input value={hotspot.text} onChange={(event) => setHotspot({ ...hotspot, text: event.target.value })} required /></label>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => { setHotspotOpen(false); setEditingHotspotId(null); }}>Отмена</button>
              <button type="submit" className={styles.btnPrimary}>{editingHotspotId ? "Сохранить" : "Создать"}</button>
            </footer>
          </form>
        </div>
      )}

      {layerDraft && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setLayerDraft(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); saveLayerDraft(); }}>
            <header>
              <h2>{layerDraft.mode === "add" ? "Новый раздел" : "Переименовать раздел"}</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setLayerDraft(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <label>Название
                <input
                  autoFocus
                  value={layerName}
                  onChange={(event) => { setLayerName(event.target.value); setLayerError(""); }}
                  placeholder="Вентиляция"
                  required
                />
              </label>
              {layerError ? <p className={styles.fieldError}>{layerError}</p> : null}
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setLayerDraft(null)}>Отмена</button>
              <button type="submit" className={styles.btnPrimary} disabled={!layerName.trim()}>
                {layerDraft.mode === "add" ? "Добавить" : "Сохранить"}
              </button>
            </footer>
          </form>
        </div>
      )}

      {pendingShots && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingShots(null); }}>
          <form
            className={styles.dialog}
            onSubmit={(event) => {
              event.preventDefault();
              const files = pendingShots;
              const date = pendingDate;
              setPendingShots(null);
              void addCaptures(files, date);
            }}
          >
            <header>
              <h2>Дата съёмки</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setPendingShots(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <p>
                {pendingShots.length === 1
                  ? pendingShots[0].name
                  : `${pendingShots.length} фото на одну дату`}
              </p>
              <label>На какую дату загрузить
                <div className={styles.dateRow}>
                  <input type="date" value={pendingDate} onChange={(event) => setPendingDate(event.target.value)} required />
                  <button type="button" className={styles.btnGhost} onClick={() => setPendingDate(todayIso())}>Сегодня</button>
                </div>
              </label>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setPendingShots(null)}>Отмена</button>
              <button type="submit" className={styles.btnPrimary} disabled={!pendingDate}>Загрузить</button>
            </footer>
          </form>
        </div>
      )}

      {pendingShotDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingShotDelete(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); confirmShotDelete(); }}>
            <header>
              <h2>{pendingShotDelete === "shoot" ? "Удалить съёмку?" : "Удалить фото?"}</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setPendingShotDelete(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <p>
                {pendingShotDelete === "shoot"
                  ? `Все фото помещения за ${formatRuDate(capture?.date)} будут удалены.`
                  : "Это фото будет удалено из помещения."}
              </p>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setPendingShotDelete(null)}>Отмена</button>
              <button type="submit" className={styles.btnDanger}>Удалить</button>
            </footer>
          </form>
        </div>
      )}

      {shotDateDraft && capture && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setShotDateDraft(""); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); saveShotDate(shotDateDraft); }}>
            <header>
              <h2>Дата фото</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setShotDateDraft("")}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <label>Перенести фото на дату
                <input type="date" value={shotDateDraft} onChange={(event) => setShotDateDraft(event.target.value)} required />
              </label>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setShotDateDraft("")}>Отмена</button>
              <button type="submit" className={styles.btnPrimary} disabled={!shotDateDraft}>Сохранить</button>
            </footer>
          </form>
        </div>
      )}

      {pendingDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); confirmDelete(); }}>
            <header>
              <h2>Удалить элемент?</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setPendingDelete(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <p>{deleteTarget?.text ? `«${deleteTarget.text}» будет удалён из помещения.` : "Элемент будет удалён из помещения."}</p>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setPendingDelete(null)}>Отмена</button>
              <button type="submit" className={styles.btnDanger}>Удалить</button>
            </footer>
          </form>
        </div>
      )}

      {pendingLayerDelete && (
        <div className={styles.modal} onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingLayerDelete(null); }}>
          <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); confirmRemoveLayer(); }}>
            <header>
              <h2>Удалить раздел?</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setPendingLayerDelete(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <p>
                {room?.points.some((point) => point.annotations.some((item) => item.layer === pendingLayerDelete))
                  ? `Раздел «${layerMeta(project, pendingLayerDelete, room).name}» и разметка этого помещения в нём будут удалены.`
                  : `Раздел «${layerMeta(project, pendingLayerDelete, room).name}» будет удалён из этого помещения.`}
              </p>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setPendingLayerDelete(null)}>Отмена</button>
              <button type="submit" className={styles.btnDanger}>Удалить</button>
            </footer>
          </form>
        </div>
      )}

      {media && (
        <div className={styles.modal} onClick={() => setMedia(null)}>
          <article className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <header>
              <h2>{media.text || "Заметка"}</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setMedia(null)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              {media.desc ? <p className={styles.mediaDesc}>{media.desc}</p> : null}
              {media.mediaType === "scene" && media.targetScene ? (
                <button type="button" className={styles.btnPrimary} onClick={() => openRoom(media.targetScene || "")}>Открыть помещение</button>
              ) : media.mediaUrl && !media.mediaUrl.startsWith("builtin:") ? (
                media.mediaType === "photo" ? (
                  <img src={localPreview[media.mediaUrl] || previewFor?.(media.mediaUrl) || media.mediaUrl} alt="" />
                ) : media.mediaType === "video" ? (
                  <video src={localPreview[media.mediaUrl] || previewFor?.(media.mediaUrl) || media.mediaUrl} controls />
                ) : (
                  <a href={localPreview[media.mediaUrl] || previewFor?.(media.mediaUrl) || media.mediaUrl} target="_blank" rel="noreferrer">Открыть документ</a>
                )
              ) : !media.desc ? (
                <p className={styles.note}>Текст и вложение не указаны — заметка пока пустая.</p>
              ) : null}
            </div>
            <footer>
              {mode === "editor" ? (
                <button type="button" className={styles.btnPrimary} onClick={() => beginEditHotspot(media)}>Изменить</button>
              ) : null}
              <button type="button" className={styles.btnGhost} onClick={() => setMedia(null)}>Закрыть</button>
            </footer>
          </article>
        </div>
      )}

      {photosOpen && room && (
        <div className={styles.modal} onClick={() => setPhotosOpen(false)}>
          <article className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <header>
              <h2>Фотографии</h2>
              <button type="button" className={styles.iconBtn} aria-label="Закрыть" onClick={() => setPhotosOpen(false)}>×</button>
            </header>
            <div className={styles.dialogBody}>
              <div className={styles.gallery}>
                {room.images.map((image) => <figure key={image.id}><img src={image.src} alt={image.title} /><figcaption>{image.title}</figcaption></figure>)}
              </div>
            </div>
            <footer>
              <button type="button" className={styles.btnGhost} onClick={() => setPhotosOpen(false)}>Закрыть</button>
            </footer>
          </article>
        </div>
      )}
      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
