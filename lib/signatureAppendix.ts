'use client';

// The signature appendix is rendered on a canvas and embedded into the PDF as an
// image, because the browser can shape Arabic and pdf-lib cannot. The layout is
// fixed by the API owner: office name, title, rule, the three values (each on its
// own left-to-right line so they can be compared character by character), the
// signature image in a bordered box, and the closing line.

export type AppendixInput = {
  officeName: string;
  reference: string;
  signedAt: string;
  documentHash: string;
  signatureDataUrl: string;
};

const W = 1000;
const H = 1400;
const PAD = 70;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildAppendixCanvas(input: AppendixInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  let y = PAD;

  // Office name
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 34px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(input.officeName, W - PAD, y);
  y += 56;

  // Title
  ctx.font = 'bold 44px Cairo, "Segoe UI", sans-serif';
  ctx.fillText('ملحق التوقيع الإلكتروني', W - PAD, y);
  y += 66;

  // Rule
  ctx.strokeStyle = '#C9A227';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 44;

  const labelFont = '22px Cairo, "Segoe UI", sans-serif';
  const valueFont = '24px "Courier New", monospace';

  const block = (label: string, value: string, mono: boolean) => {
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5b6b7f';
    ctx.font = labelFont;
    ctx.fillText(label, W - PAD, y);
    y += 36;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0B1F3A';
    ctx.font = mono ? valueFont : '26px Cairo, "Segoe UI", sans-serif';
    for (const line of wrap(ctx, value, W - PAD * 2)) {
      ctx.fillText(line, PAD, y);
      y += 34;
    }
    y += 18;
  };

  block('مرجع التوقيع', input.reference, true);
  block('وقت التسجيل بالتوقيت العالمي', input.signedAt, true);
  block('بصمة المستند الأصلي', input.documentHash, true);

  // Signature image in a bordered box
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5b6b7f';
  ctx.font = labelFont;
  ctx.fillText('التوقيع', W - PAD, y);
  y += 34;

  const boxW = W - PAD * 2;
  const boxH = 240;
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD, y, boxW, boxH);

  try {
    const img = await loadImage(input.signatureDataUrl);
    const scale = Math.min((boxW - 40) / img.width, (boxH - 40) / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, PAD + (boxW - w) / 2, y + (boxH - h) / 2, w, h);
  } catch {
    // A missing image must not stop the appendix: the reference and hash still count.
  }
  y += boxH + 44;

  // Closing line
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0B1F3A';
  ctx.font = '24px Cairo, "Segoe UI", sans-serif';
  for (const line of wrap(ctx, 'استخدم مرجع التوقيع للتحقق من المستند الأصلي في نظام المكتب.', W - PAD * 2)) {
    ctx.fillText(line, W - PAD, y);
    y += 34;
  }

  return canvas;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('signature image failed'));
    img.src = src;
  });
}

/** Stamp the appendix as a new final page and return the stamped PDF bytes. */
export async function stampPdf(basePdf: ArrayBuffer | Uint8Array, appendix: HTMLCanvasElement): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(basePdf);
  const png = await doc.embedPng(appendix.toDataURL('image/png'));
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const margin = 36;
  const maxW = page.getWidth() - margin * 2;
  const maxH = page.getHeight() - margin * 2;
  const scale = Math.min(maxW / png.width, maxH / png.height);
  const w = png.width * scale;
  const h = png.height * scale;
  page.drawImage(png, { x: (page.getWidth() - w) / 2, y: (page.getHeight() - h) / 2, width: w, height: h });
  return doc.save();
}
