/**
 * Le Bon keep-alive: a Cloudflare Worker that calls the backend's /health/ every 5 minutes
 * (cron in wrangler.toml), so Render's free plan never puts the API to sleep (it sleeps after
 * 15 idle minutes) and Supabase sees a query often enough never to pause the database.
 *
 * Deploy once from this folder:  npx wrangler login  then  npx wrangler deploy
 * Open the Worker's URL to see the last ping's result, or ?ping=1 to ping now.
 */

async function ping(env) {
  const url = `${env.BACKEND_URL.replace(/\/+$/, "")}/health/`;
  const started = Date.now();
  try {
    const response = await fetch(url, { headers: { "user-agent": "lebon-keepalive" }, cf: { cacheTtl: 0 } });
    const body = await response.text();
    return { ok: response.ok, status: response.status, ms: Date.now() - started, body: body.slice(0, 200), url };
  } catch (error) {
    return { ok: false, status: 0, ms: Date.now() - started, body: String(error), url };
  }
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      ping(env).then((result) => {
        // shows in the Worker's logs (Cloudflare dashboard → Workers → lebon-keepalive → Logs)
        console.log(JSON.stringify({ at: new Date().toISOString(), ...result }));
      }),
    );
  },

  async fetch(request, env) {
    const result = await ping(env);
    return new Response(JSON.stringify({ at: new Date().toISOString(), ...result }, null, 2), {
      status: result.ok ? 200 : 502,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  },
};
