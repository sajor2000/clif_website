export const prerender = false;

import type { APIRoute } from 'astro';
import { getDb } from '../../../lib/turso';
import { buildIcs, isValidDate, isValidTime } from '../../../lib/ics';

/**
 * Download a calendar event as an invite (.ics), for any approved member.
 *
 *   GET ?id=…&date=YYYY-MM-DD            that one meeting
 *   GET ?id=…&date=YYYY-MM-DD&series=1   the weekly series starting that date (recurring events only)
 */
export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.user?.is_approved) return new Response('Forbidden', { status: 403 });

  const id = url.searchParams.get('id') || '';
  const date = url.searchParams.get('date') || '';
  const series = url.searchParams.get('series') === '1';
  if (!id || !isValidDate(date)) return new Response('A valid event id and date are required.', { status: 400 });

  const res = await getDb().execute({ sql: 'SELECT * FROM calendar_events WHERE id = ?', args: [id] });
  const ev: any = res.rows[0];
  if (!ev) return new Response('Not found', { status: 404 });

  const startTime = String(ev.start_time || '');
  const duration = Number(ev.duration_minutes);
  if (!isValidTime(startTime) || !(duration > 0)) return new Response('This event has no start time set.', { status: 409 });
  if (series && !Number(ev.is_recurring)) return new Response('This event is not a recurring series.', { status: 400 });

  const description = [
    ev.description,
    ev.meeting_link ? `Join: ${ev.meeting_link}` : null,
    ev.slides_link ? `Slides: ${ev.slides_link}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const body = buildIcs([
    {
      id: String(ev.id),
      title: String(ev.title),
      date,
      startTime,
      durationMinutes: duration,
      description: description || null,
      location: ev.meeting_link || ev.location || null,
      url: ev.meeting_link || null,
      weekly: series,
    },
  ]);

  const slug = String(ev.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${slug}${series ? '-series' : `-${date}`}.ics"`,
      'Cache-Control': 'private, no-store',
    },
  });
};
