import QRCode from "qrcode";

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("QR не построен"));
    image.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, line: number) {
  const words = text.split(" ");
  let row = "";
  let top = y;
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (ctx.measureText(next).width > max) {
      ctx.fillText(row, x, top);
      row = word;
      top += line;
    } else {
      row = next;
    }
  }
  if (row) ctx.fillText(row, x, top);
}

export async function qrDataUrl(text: string) {
  return QRCode.toDataURL(text, { margin: 1, width: 280, color: { dark: "#18212c", light: "#ffffff" } });
}

export async function qrSvg(text: string) {
  return QRCode.toString(text, { type: "svg", margin: 1, color: { dark: "#18212c", light: "#ffffff" } });
}

export async function cardCanvas(url: string, title: string, caption: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas недоступен");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#174c3b";
  ctx.fillRect(0, 0, canvas.width, 92);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 28px sans-serif";
  ctx.fillText("Панорама 360", 36, 56);
  const image = await loadImage(await qrDataUrl(url));
  ctx.drawImage(image, 130, 140, 460, 460);
  ctx.fillStyle = "#26332e";
  ctx.font = "700 28px sans-serif";
  wrap(ctx, title, 40, 650, 640, 34);
  ctx.fillStyle = "#5c685f";
  ctx.font = "18px sans-serif";
  wrap(ctx, caption, 40, 740, 640, 26);
  ctx.font = "14px sans-serif";
  wrap(ctx, url, 40, 840, 640, 22);
  return canvas;
}

export async function canvasPdf(canvas: HTMLCanvasElement) {
  const jpeg = new Uint8Array(await new Promise<ArrayBuffer>((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) reject(new Error("Не удалось подготовить PDF"));
      else resolve(await blob.arrayBuffer());
    }, "image/jpeg", 0.92);
  }));
  const pageWidth = 420;
  const pageHeight = Math.round(pageWidth * (canvas.height / canvas.width));
  const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im0 Do\nQ\n`;
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let position = 0;
  const offsets: number[] = [];
  const push = (part: string | Uint8Array, mark = false) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    if (mark) offsets.push(position);
    chunks.push(bytes);
    position += bytes.length;
  };
  push("%PDF-1.4\n");
  push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", true);
  push("2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n", true);
  push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`, true);
  push(`4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`, true);
  push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, true);
  push(jpeg);
  push("\nendstream\nendobj\n");
  const xref = position;
  let table = "xref\n0 6\n0000000000 65535 f \n";
  offsets.forEach((offset) => {
    table += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  table += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  push(table);
  return new Blob(chunks.map((chunk) => Uint8Array.from(chunk)), { type: "application/pdf" });
}

export function saveBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
