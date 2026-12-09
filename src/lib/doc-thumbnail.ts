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

async function docxFirstPage(blob: Blob): Promise<string> {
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
    return toTile(canvas);
  } finally {
    host.remove();
  }
}

export async function makeThumbnail(blob: Blob, filename: string): Promise<string | null> {
  const ext = filename.split('.').pop()?.toLowerCase();
  try {
    if (ext === 'pdf') return await pdfFirstPage(blob);
    if (ext === 'docx') return await docxFirstPage(blob);
  } catch (e) {
    console.warn('Could not render a document preview', e);
  }
  return null;
}
