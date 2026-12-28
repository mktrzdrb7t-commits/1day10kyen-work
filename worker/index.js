/**
 * Cloudflare Worker for First-Party Privacy-Safe Event Logging (/api/event).
 *
 * - All static HTML/CSS/JS/XML pages in ./site are served directly by Cloudflare
 *   Static Assets without invoking this Worker.
 * - Only `/api/*` requests invoke this Worker (`run_worker_first: ["/api/*"]`).
 * - Validates event names and bucketed amount bands (rejecting any raw sales yen)
 *   and writes structured JSON logs to Cloudflare Workers Observability Logs.
 */

const ALLOWED_EVENTS = new Set([
  'simulator_start',
  'simulator_complete',
  'result_cta_click',
  'ranking_cta_click',
  'sticky_cta_click',
  'industry_guide_click',
  'faq_open',
  'affiliate_outbound'
]);

const ALLOWED_BANDS = new Set([
  'under_30man',
  '30_to_58man',
  '59_to_73man_parity',
  '74_to_149man',
  '150man_plus'
]);

function sanitizeToken(value, maxLen = 64) {
  if (typeof value !== 'string') return 'none';
  return value.replace(/[^\w:.-]/g, '_').slice(0, maxLen) || 'none';
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/api/event' && request.method === 'POST') {
      try {
        const raw = await request.text();
        if (raw.length > 2048) {
          return new Response(null, { status: 413 });
        }
        const body = JSON.parse(raw);
        const eventName = String(body.event || '');
        if (!ALLOWED_EVENTS.has(eventName)) {
          return new Response(null, { status: 400 });
        }
        const band = ALLOWED_BANDS.has(body.monthly_card_band)
          ? body.monthly_card_band
          : 'unknown';

        console.log(JSON.stringify({
          type: 'pos_analytics',
          event: eventName,
          placement: sanitizeToken(body.placement, 48),
          monthly_card_band: band,
          industry: sanitizeToken(body.industry, 64),
          recommended_plan: sanitizeToken(body.recommended_plan, 32),
          destination_id: sanitizeToken(body.destination_id, 48),
          link_type: sanitizeToken(body.link_type, 24),
          page_path: sanitizeToken(body.page_path, 96),
          country: (request.cf && request.cf.country) || 'XX'
        }));

        return new Response(null, {
          status: 204,
          headers: { 'Cache-Control': 'no-store' }
        });
      } catch {
        return new Response(null, { status: 400 });
      }
    }

    return new Response('Not Found', { status: 404 });
  }
};
