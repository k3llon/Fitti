// Zielform Token-Server für Strava (Cloudflare Worker).
// Hält das Client Secret geheim und reicht Aktivitäten-Abrufe an Strava durch.
// Geheimnisse (wrangler secret put …): STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET
// Variable: ALLOWED_ORIGIN, z. B. https://deinname.github.io
export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    const json = (body, status = 200) =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status, headers: { ...cors, 'Content-Type': 'application/json' } });

    try {
      if (req.method === 'POST' && (url.pathname === '/token' || url.pathname === '/refresh')) {
        const input = await req.json();
        const form = new URLSearchParams({
          client_id: env.STRAVA_CLIENT_ID,
          client_secret: env.STRAVA_CLIENT_SECRET,
        });
        if (url.pathname === '/token') { form.set('code', input.code); form.set('grant_type', 'authorization_code'); }
        else { form.set('refresh_token', input.refresh_token); form.set('grant_type', 'refresh_token'); }
        const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', body: form });
        return json(await r.text(), r.status);
      }
      if (req.method === 'GET' && url.pathname === '/activities') {
        const auth = req.headers.get('Authorization') || '';
        const q = new URLSearchParams();
        for (const k of ['after', 'before', 'page', 'per_page']) if (url.searchParams.get(k)) q.set(k, url.searchParams.get(k));
        const r = await fetch('https://www.strava.com/api/v3/athlete/activities?' + q, { headers: { Authorization: auth } });
        return json(await r.text(), r.status);
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json({ error: 'server_error' }, 500);
    }
  },
};
