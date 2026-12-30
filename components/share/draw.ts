import QRCode from "qrcode";
import { imagePdf, LETTER } from "@/lib/image-pdf";

/** Draws the QR code image and the flyer in the browser, which already has the fonts for any language. */
const INK = "#0F3B37", TEAL = "#0B7A6D", AMBER = "#F59E0B", TEXT = "#1C2F2C";
const HEAD = `Montserrat, Inter, system-ui, sans-serif`;
const BODY = `Inter, system-ui, sans-serif`;

export const shortLink = (url: string) => url.replace(/^https?:\/\//, "");

async function ready() {
  await Promise.all([`800 40px Montserrat`, `600 40px Montserrat`, `500 40px Inter`, `900 40px Nunito`].map((f) => document.fonts.load(f))).catch(() => {});
}

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const g = c.getContext("2d");
  if (!g) throw new Error("No canvas");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, width, height);
  g.textBaseline = "alphabetic";
  return { c, g };
}

/** Square, sharp-edged modules with the quiet margin scanners need. Returns nothing blurry at any size. */
function drawQr(g: CanvasRenderingContext2D, url: string, x: number, y: number, size: number, margin: number) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const n = modules.size + margin * 2;
  const cell = Math.floor(size / n);
  const pad = Math.floor((size - cell * n) / 2) + cell * margin;
  g.fillStyle = "#fff";
  g.fillRect(x, y, size, size);
  g.fillStyle = "#000";
  for (let r = 0; r < modules.size; r++)
    for (let c = 0; c < modules.size; c++) if (modules.get(r, c)) g.fillRect(x + pad + c * cell, y + pad + r * cell, cell, cell);
}

function fitFont(g: CanvasRenderingContext2D, text: string, weight: number, family: string, size: number, max: number) {
  g.font = `${weight} ${size}px ${family}`;
  const w = g.measureText(text).width;
  if (w > max) g.font = `${weight} ${Math.floor((size * max) / w)}px ${family}`;
}

/** Breaks text into lines, splitting a single word only when it's wider than the line. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= max) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const ch of Array.from(word)) {
      if (line && g.measureText(line + ch).width > max) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The QR code with the link under it, so it still helps someone who can't scan it. */
export async function qrImage(url: string, width: number): Promise<Blob> {
  await ready();
  const u = width / 100;
  const { c, g } = canvas(width, Math.round(u * 119));
  drawQr(g, url, 0, 0, width, 3);
  g.textAlign = "center";
  g.fillStyle = INK;
  fitFont(g, "Scan to join the poll", 800, HEAD, u * 7, u * 90);
  g.fillText("Scan to join the poll", width / 2, u * 103);
  g.fillStyle = TEAL;
  fitFont(g, shortLink(url), 600, HEAD, u * 5.6, u * 90);
  g.fillText(shortLink(url), width / 2, u * 112);
  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("No image"))), "image/png"));
}

/** A one-page Letter flyer. Sizes are in points; it's drawn at 300 dots per inch. */
export async function flyerPdf(o: { url: string; pollName: string; organization: string }): Promise<Blob> {
  await ready();
  const { width: W, height: H } = LETTER;
  const k = 300 / 72;
  const { c, g } = canvas(W * k, H * k);
  g.setTransform(k, 0, 0, k, 0, 0);
  const mid = W / 2;
  const link = shortLink(o.url);
  g.textAlign = "center";

  // Heading band
  g.fillStyle = INK;
  g.fillRect(0, 0, W, 190);
  g.fillStyle = AMBER;
  g.fillRect(0, 190, W, 6);
  g.fillStyle = "#CFE6E1";
  fitFont(g, o.organization, 600, HEAD, 18, W - 100);
  g.fillText(o.organization, mid, 50);
  let size = 40;
  let lines: string[] = [];
  for (; size >= 14; size -= 2) {
    g.font = `800 ${size}px ${HEAD}`;
    lines = wrap(g, o.pollName, W - 100);
    if (lines.length * size * 1.15 <= 112) break;
  }
  g.fillStyle = "#fff";
  const step = size * 1.15;
  const top = 122 - (lines.length * step) / 2;
  lines.forEach((l, i) => g.fillText(l, mid, top + step * i + size * 0.88));

  // QR code
  g.fillStyle = INK;
  g.font = `800 32px ${HEAD}`;
  g.fillText("Scan to join the poll", mid, 246);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const qr = 300;
  drawQr(g, o.url, Math.round((mid - qr / 2) * k), Math.round(256 * k), Math.round(qr * k), 3);
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = TEXT;
  g.font = `500 15px ${BODY}`;
  g.fillText("or go to", mid, 574);
  g.fillStyle = TEAL;
  fitFont(g, link, 800, HEAD, 28, W - 100);
  g.fillText(link, mid, 604);
  const linkWidth = g.measureText(link).width;

  // Steps
  const steps = ["Point your phone's camera at the code and open the link.", "Keep the page open. The poll appears when it starts.", "Answer each question as it comes up."];
  g.textAlign = "left";
  steps.forEach((t, i) => {
    const y = 648 + i * 27;
    g.fillStyle = INK;
    g.beginPath();
    g.arc(122, y - 5, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.font = `800 12px ${HEAD}`;
    g.fillText(String(i + 1), 122, y - 0.8);
    g.textAlign = "left";
    g.fillStyle = TEXT;
    g.font = `500 15px ${BODY}`;
    g.fillText(t, 142, y);
  });

  // Foot
  g.fillStyle = "#4F6662";
  g.font = `500 12px ${BODY}`;
  g.fillText("No app or account needed.", 50, 760);
  g.save();
  g.translate(W - 118, 738);
  g.scale(28 / 64, 28 / 64);
  const shape = (d: string, fill: string) => { g.fillStyle = fill; g.fill(new Path2D(d)); };
  const dot = (x: number, y: number, r: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  shape("M14 20c-1-9 7-15 15-12-6 2-8 6-7 9z", "#0E8F80");
  dot(28, 36, 21, "#0E8F80");
  shape("M42 24c12 1 18 10 15 22-3-6-8-8-14-7z", AMBER);
  dot(35, 29, 6, "#fff");
  dot(36.5, 29, 3, "#10201F");
  g.restore();
  g.fillStyle = INK;
  g.font = `900 24px Nunito, ${HEAD}`;
  g.fillText("Polly", W - 86, 761);

  const jpeg = await new Promise<Blob>((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("No image"))), "image/jpeg", 0.92));
  const pdf = imagePdf({
    jpeg: new Uint8Array(await jpeg.arrayBuffer()),
    pixelWidth: c.width,
    pixelHeight: c.height,
    title: `Join the poll: ${o.pollName}`,
    altText: `${o.organization}. ${o.pollName}. Scan the QR code to join the poll, or go to ${link}. ${steps.join(" ")} No app or account needed.`,
    link: { url: o.url, x: mid - linkWidth / 2, y: 578, width: linkWidth, height: 32 },
  });
  return new Blob([pdf], { type: "application/pdf" });
}

/** A file name that works on any computer: letters of any language, digits, spaces, dots and dashes. */
export function fileName(pollName: string, ending: string): string {
  const base = pollName.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().replace(/^[. ]+|[. ]+$/g, "").slice(0, 60).trim();
  return `${base || "Poll"} - ${ending}`;
}
