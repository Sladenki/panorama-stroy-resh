export type LayerId = string;
export type ProjectStatus = "active" | "review" | "done" | "demo";
export type MediaType = "photo" | "video" | "doc" | "scene";
export type ToolId = "orbit" | "dimension" | "callout" | "label" | "hotspot";

export type ProjectLayer = {
  id: LayerId;
  name: string;
  short: string;
  color: string;
};

export type Vec3 = { x: number; y: number; z: number };

export type Annotation = {
  id: string;
  type: "dimension" | "callout" | "label" | "hotspot";
  layer: LayerId;
  text: string;
  p1: Vec3;
  p2?: Vec3;
  offsetPara?: number;
  offsetPerp?: number;
  mediaType?: MediaType;
  desc?: string;
  mediaUrl?: string;
  targetScene?: string;
  captureId?: string;
};

export type Capture = {
  id: string;
  date: string;
  time?: string;
  label: string;
  src?: string;
  procedural?: "hall" | "stairs";
  order?: number;
};

export type PanoramaPoint = {
  id: string;
  title: string;
  area?: string;
  captures: Capture[];
  annotations: Annotation[];
};

export type RoomImage = {
  id: string;
  title: string;
  src: string;
};

export type Room = {
  id: string;
  num: number;
  title: string;
  floorId: string;
  planX: number;
  planY: number;
  layers?: ProjectLayer[];
  points: PanoramaPoint[];
  images: RoomImage[];
};

export type Floor = {
  id: string;
  title: string;
  plan: string | null;
};

export type Remark = {
  id: string;
  text: string;
  date: string;
  roomId?: string;
};

export type ProjectDocument = {
  id: string;
  title: string;
  date: string;
  href: string;
};

export type Project = {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  status: ProjectStatus;
  layers?: ProjectLayer[];
  progress: Record<string, number>;
  floors: Floor[];
  rooms: Room[];
  remarks: Remark[];
  documents: ProjectDocument[];
};

export type StaffProfile = {
  name: string;
  role: string;
  initials: string;
};

export type SiteIndex = {
  company: string;
  product: string;
  publicOrigin: string;
  staff: StaffProfile;
  projects: { id: string; file: string }[];
};

export const STATUS_LABEL: Record<Exclude<ProjectStatus, "demo">, string> = {
  active: "В работе",
  review: "На согласовании",
  done: "Завершён",
};

export const DEFAULT_LAYERS: ProjectLayer[] = [
  { id: "eom", name: "Электрика (ЭОМ)", short: "ЭОМ", color: "#d97706" },
  { id: "vk", name: "Водоснабжение (ВК)", short: "ВК", color: "#0369a1" },
  { id: "ov", name: "Отопление (ОВ)", short: "ОВ", color: "#be123c" },
];

export const LAYER_META: Record<string, ProjectLayer> = Object.fromEntries(
  DEFAULT_LAYERS.map((layer) => [layer.id, layer]),
);

export const LAYER_PALETTE = [
  "#d97706",
  "#0369a1",
  "#be123c",
  "#15803d",
  "#7c3aed",
  "#0f766e",
  "#b45309",
  "#475569",
  "#c026d3",
  "#1d4ed8",
];
