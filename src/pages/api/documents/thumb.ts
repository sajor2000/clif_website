export const prerender = false;

import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/turso';

/** GET ?id=… the document's preview image (any approved member). */
export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.user?.is_approved) return new Response('Forbidden', { status: 403 });
  const res = await getDb().execute({ sql: 'SELECT thumb FROM documents WHERE id = ?', args: [url.searchParams.get('id') || ''] });
  const raw: unknown = res.rows[0]?.thumb;
  const data = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw instanceof Uint8Array ? raw : null;
  if (!data || data.length === 0) return new Response('Not found', { status: 404 });
  return new Response(data, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
};
