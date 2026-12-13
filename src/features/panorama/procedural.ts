import * as THREE from "three";

export function proceduralTexture(kind: "hall" | "stairs") {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas недоступен");
  const width = canvas.width;
  const height = canvas.height;
  ctx.fillStyle = kind === "hall" ? "#d6cfc7" : "#dce0e3";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = kind === "hall" ? "rgba(160,150,140,.35)" : "rgba(120,128,135,.55)";
  ctx.lineWidth = 2;
  for (let y = Math.floor(height * 0.25); y < Math.floor(height * 0.75); y += 38) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    const offset = ((y / 38) % 2) * 47;
    for (let x = offset; x < width; x += 95) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 38);
      ctx.stroke();
    }
  }
  const ceiling = ctx.createLinearGradient(0, 0, 0, height * 0.27);
  ceiling.addColorStop(0, "#575b5e");
  ceiling.addColorStop(1, "#9ca0a2");
  ctx.fillStyle = ceiling;
  ctx.fillRect(0, 0, width, height * 0.27);
  const floor = ctx.createLinearGradient(0, height * 0.73, 0, height);
  floor.addColorStop(0, "#6e7275");
  floor.addColorStop(1, "#474a4e");
  ctx.fillStyle = floor;
  ctx.fillRect(0, height * 0.73, width, height * 0.27);

  if (kind === "hall") {
    ctx.fillStyle = "#e2f1ff";
    ctx.fillRect(width * 0.25, height * 0.3, width * 0.12, height * 0.41);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 10;
    ctx.strokeRect(width * 0.25, height * 0.3, width * 0.12, height * 0.41);
    ctx.fillStyle = "#b8b2a8";
    ctx.fillRect(width * 0.62, height * 0.36, width * 0.09, height * 0.37);
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(width * 0.735, height * 0.44, width * 0.038, height * 0.085);
  } else {
    ctx.fillStyle = "#9ea4aa";
    ctx.fillRect(width * 0.15, height * 0.42, width * 0.35, height * 0.05);
    for (let step = 0; step < 7; step += 1) {
      ctx.fillStyle = step % 2 ? "#8d949b" : "#b0b6bc";
      ctx.fillRect(width * 0.12 + step * 38, height * 0.47 + step * 34, width * 0.22, 34);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}
