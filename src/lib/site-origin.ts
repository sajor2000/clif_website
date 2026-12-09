/**
 * Public origin for links placed in emails, Slack messages and slides.
 *
 * Never use `url.origin` for these: cron and server-to-server requests arrive
 * on the deployment's own *.vercel.app host, which sits behind Vercel auth and
 * sends recipients to a Vercel login page. `site` in astro.config is the
 * canonical public origin.
 */
export function publicOrigin(fallback?: string): string {
  return (import.meta.env.SITE || fallback || 'https://clif-icu.com').replace(/\/$/, '');
}
