// Admin controls for the Documents page (upload, tag picking, delete, preview generation).
import { lastThumbnailError, makeThumbnail } from '../lib/doc-thumbnail';

// Admin-only controls; every element is absent for members, so this is a no-op for them.
const form = document.getElementById('gr-form') as HTMLFormElement | null;
if (form) {
  const errBox = document.getElementById('gr-error')!;
  const btn = document.getElementById('gr-btn') as HTMLButtonElement;
  const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
  const fail = (msg: string) => {
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Upload';
  };
  const readAsDataURL = (f: Blob) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(f);
    });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('hidden');
    const file = (document.getElementById('gr-file') as HTMLInputElement).files?.[0];
    if (!file) return fail('Choose a file.');
    if (file.size > 3 * 1024 * 1024) return fail('The file must be 3 MB or smaller.');
    btn.disabled = true;
    btn.textContent = 'Uploading…';
    const [data, thumb] = await Promise.all([readAsDataURL(file), makeThumbnail(file, file.name)]);
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: val('gr-title'),
        description: val('gr-desc'),
        tags: val('gr-tags'),
        filename: file.name,
        mime: file.type,
        data,
        thumb,
      }),
    });
    if (res.ok) window.location.reload();
    else fail(((await res.json().catch(() => ({}))) as { error?: string }).error || 'Upload failed');
  });

  const tagsInput = document.getElementById('gr-tags') as HTMLInputElement;
  document.querySelectorAll<HTMLElement>('[data-add-tag]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = b.getAttribute('data-add-tag')!;
      const cur = tagsInput.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
      if (!cur.includes(t)) cur.push(t);
      tagsInput.value = cur.join(', ');
    })
  );
}

document.querySelectorAll<HTMLButtonElement>('[data-delete-id]').forEach((b) =>
  b.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!confirm('Delete this document?')) return;
    const res = await fetch('/api/documents', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: b.getAttribute('data-delete-id') }),
    });
    if (res.ok) window.location.reload();
  })
);

// Documents uploaded before previews existed: fetch the file, render it here, store the image.
document.querySelectorAll<HTMLButtonElement>('[data-gen-id]').forEach((b) =>
  b.addEventListener('click', async (e) => {
    e.preventDefault();
    const id = b.getAttribute('data-gen-id')!;
    b.disabled = true;
    b.textContent = 'Rendering…';
    const file = await fetch(`/api/documents?id=${id}`).then((r) => (r.ok ? r.blob() : null));
    const thumb = file && (await makeThumbnail(file, b.getAttribute('data-gen-name') || ''));
    if (!thumb) {
      b.textContent = 'No preview available';
      return;
    }
    const res = await fetch('/api/documents', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, thumb }),
    });
    if (res.ok) window.location.reload();
    else b.textContent = 'Failed';
  })
);
