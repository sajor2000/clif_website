export const prerender = false;

import type { APIRoute } from 'astro';
import { publicOrigin } from '../../../lib/site-origin';
import { collectGrants, insertGrantsSlide } from '../../../lib/grants-slide';

/**
 * Grants slide for the standing meeting deck (see src/lib/grants-slide.ts):
 * counts and approved letters from the letter-of-support tracker. Admin only,
 * run by hand; `?dry=1` returns the tally without touching the deck.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  if (locals.user?.role !== 'admin') return json({ error: 'Unauthorized' }, 401);
  try {
    if (url.searchParams.get('dry') === '1')
      return json({ success: true, dry: true, tally: await collectGrants() });
    const outcome = await insertGrantsSlide(publicOrigin(url.origin));
    console.log(
      `[grants-slide] ${outcome.created ? 'created' : 'already had'} ${outcome.slideId} (${outcome.approved} approved)`
    );
    return json({ success: true, ...outcome });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[grants-slide] failed:', message);
    return json({ success: false, error: message }, 500);
  }
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
