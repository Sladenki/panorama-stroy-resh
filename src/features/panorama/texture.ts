import * as THREE from "three";

export function preparePanoramaTexture(texture: THREE.Texture, maxEdge: number) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const image = texture.image as { width?: number; height?: number } | undefined;
  const width = image?.width || 0;
  const height = image?.height || 0;
  if (!width || !height || Math.max(width, height) <= maxEdge) return texture;

  const scale = maxEdge / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return texture;
  context.drawImage(image as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  texture.dispose();

  const next = new THREE.CanvasTexture(canvas);
  next.colorSpace = THREE.SRGBColorSpace;
  next.generateMipmaps = false;
  next.minFilter = THREE.LinearFilter;
  next.magFilter = THREE.LinearFilter;
  next.needsUpdate = true;
  return next;
}
