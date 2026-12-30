const DESK_KEY = "panorama-desk";

export function markDeskSession() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DESK_KEY, "1");
}

export function isDeskSession() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(DESK_KEY) === "1" || Boolean(window.localStorage.getItem("panorama-save-key"));
}
