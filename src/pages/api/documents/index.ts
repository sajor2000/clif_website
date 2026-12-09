export const prerender = false;

import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/turso';
import { normalizeTags } from '../../../lib/document-tags';

/**
 * Shared documents stored in the database, with free-form tags.
 *
 *   GET    ?id=…                                   download the file (any approved member)
 *   POST   { title, description?, tags?, filename, mime, data: <base64> }   upload (admin)
 *   DELETE { id }                                  remove (admin)
 */

const MAX_BYTES = 3 * 1024 * 1024;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const isMember = (l: App.Locals) => !!l.user && l.user.is_approved;
const isAdmin = (l: App.Locals) => isMember(l) && l.user!.role === 'admin';

export const GET: APIRoute = async ({ locals, url }) => {
  if (!isMember(locals)) return json({ error: 'Forbidden' }, 403);
  const id = url.searchParams.get('id') || '';
  const res = await getDb().execute({ sql: 'SELECT filename, mime, data FROM documents WHERE id = ?', args: [id] });
  const row = res.rows[0];
  if (!row) return json({ error: 'Not found' }, 404);
  const raw: unknown = row.data;
  const data = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw instanceof Uint8Array ? raw : new Uint8Array(0);
  const filename = String(row.filename).replace(/[^\w.\- ]/g, '_');
  return new Response(data, {
    status: 200,
    headers: {
      'Content-Type': String(row.mime),
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
};

export const POST: APIRoute = async ({ locals, request }) => {
  if (!isAdmin(locals)) return json({ error: 'Forbidden' }, 403);
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '';
  const filename = typeof body.filename === 'string' ? body.filename.trim().slice(0, 200) : '';
  const tags = normalizeTags(body.tags);
  const mime = typeof body.mime === 'string' && body.mime ? body.mime.slice(0, 150) : 'application/octet-stream';
  const b64 = typeof body.data === 'string' ? body.data.replace(/^data:[^;]*;base64,/, '') : '';
  if (!title || !filename || !b64) return json({ error: 'A title and a file are required.' }, 400);
  if (b64.length > (MAX_BYTES * 4) / 3 + 4) return json({ error: 'The file must be 3 MB or smaller.' }, 400);
  const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return json({ error: 'The file must be 3 MB or smaller.' }, 400);

  const id = crypto.randomUUID();
  await getDb().execute({
    sql: `INSERT INTO documents (id, title, description, filename, mime, size, data, uploaded_by, tags, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, title, description || null, filename, mime, bytes.length, bytes, locals.user!.id, JSON.stringify(tags), new Date().toISOString()],
  });
  return json({ success: true, id }, 200);
};

export const DELETE: APIRoute = async ({ locals, request }) => {
  if (!isAdmin(locals)) return json({ error: 'Forbidden' }, 403);
  const body = await request.json().catch(() => ({}));
  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) return json({ error: 'An id is required.' }, 400);
  await getDb().execute({ sql: 'DELETE FROM documents WHERE id = ?', args: [id] });
  return json({ success: true }, 200);
};
