/**
 * First-page preview images for shared documents, rendered in the admin's
 * browser (serverless functions cannot convert Word or PDF files). Heavy
 * renderers are imported on demand so members never download them.
 *
 * Returns a JPEG data URL, or null when the type is unsupported or rendering
 * fails; a missing preview must never block an upload.
 */

const W = 360;
const H = 480;

/** Scale the top of a page image to the card's 3:4 tile on a white background. */
function toTile(src: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const scale = W / src.width;
  const srcH = Math.min(src.height, H / scale);
  ctx.drawImage(src, 0, 0, src.width, srcH, 0, 0, W, srcH * scale);
  return out.toDataURL('image/jpeg', 0.8);
}

async function pdfFirstPage(blob: Blob): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: (W * 2) / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport } as any).promise;
  return toTile(canvas);
}

/** True when a rendered page has no visible ink (a failed render often comes out white). */
function isBlank(src: HTMLCanvasElement): boolean {
  const probe = document.createElement('canvas');
  probe.width = 36;
  probe.height = 48;
  const ctx = probe.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 36, 48);
  ctx.drawImage(src, 0, 0, 36, 48);
  const px = ctx.getImageData(0, 0, 36, 48).data;
  let ink = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] < 245 || px[i + 1] < 245 || px[i + 2] < 245) ink++;
  return ink < 4;
}

/** Layout render of page 1 (approximate: docx-preview builds HTML, html2canvas snapshots it). */
async function docxLayoutPage(blob: Blob): Promise<string> {
  const { renderAsync } = await import('docx-preview');
  const html2canvas = (await import('html2canvas')).default;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff';
  document.body.appendChild(host);
  try {
    await renderAsync(blob, host, undefined, {
      inWrapper: false,
      breakPages: true,
      useBase64URL: true,
      renderHeaders: false,
      renderFooters: false,
    });
    const page = (host.querySelector('section.docx') as HTMLElement | null) ?? host;
    const canvas = await html2canvas(page, { backgroundColor: '#ffffff', scale: 1, logging: false });
    if (isBlank(canvas)) throw new Error('the layout render came out blank');
    return toTile(canvas);
  } finally {
    host.remove();
  }
}

/** Fallback: the opening text of the document drawn onto a page-shaped tile. */
async function docxTextPage(blob: Blob): Promise<string> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('word/document.xml not found');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'))
    .map((p) => Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent || '').join('').trim())
    .filter(Boolean)
    .slice(0, 60);
  if (paragraphs.length === 0) throw new Error('no text found');

  const canvas = document.createElement('canvas');
  canvas.width = W * 2;
  canvas.height = H * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const margin = 56;
  const maxW = canvas.width - margin * 2;
  let y = margin;
  paragraphs.forEach((text, i) => {
    const heading = i === 0;
    ctx.font = `${heading ? 'bold 30px' : '20px'} Georgia, 'Times New Roman', serif`;
    ctx.fillStyle = '#1f2937';
    const lineH = heading ? 40 : 28;
    let line = '';
    for (const word of text.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        if (y > canvas.height - margin) return;
        ctx.fillText(line, margin, (y += lineH));
        line = word;
      } else {
        line = test;
      }
    }
    if (y > canvas.height - margin) return;
    if (line) ctx.fillText(line, margin, (y += lineH));
    y += heading ? 14 : 10;
  });
  return toTile(canvas);
}

async function docxFirstPage(blob: Blob): Promise<string> {
  try {
    return await docxLayoutPage(blob);
  } catch (e) {
    console.warn('Word layout preview failed, drawing the opening text instead', e);
    return docxTextPage(blob);
  }
}

/** Why the last makeThumbnail call returned null, for showing to the admin. */
export let lastThumbnailError = '';

export async function makeThumbnail(blob: Blob, filename: string): Promise<string | null> {
  const ext = filename.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'pdf') return await pdfFirstPage(blob);
    if (ext === 'docx') return await docxFirstPage(blob);
  } catch (e) {
    console.warn('Could not render a document preview', e);
    lastThumbnailError = e instanceof Error ? e.message : String(e);
  }
  return null;
}
