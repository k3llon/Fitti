// Zielform: Strava-Anbindung (OAuth-Tausch, Status, Abruf, Trennen).
// Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET (SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY setzt Supabase selbst).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const RUN_TYPES = ["easy", "interval", "tempo", "long", "race"];
const STRAVA_RUN = ["run", "lauf", "trail run", "virtual run", "treadmill"];
const STRAVA_STR = ["weight training", "weighttraining", "krafttraining", "workout", "crossfit", "hiit", "training"];
function classify(t: string) {
  t = (t || "").toLowerCase();
  if (STRAVA_RUN.some((x) => t.includes(x))) return "run";
  if (STRAVA_STR.some((x) => t.includes(x))) return "strength";
  return "other";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: "Nicht angemeldet" }, 401);

  const { action, code } = await req.json().catch(() => ({}));
  const clientId = Deno.env.get("STRAVA_CLIENT_ID");
  const clientSecret = Deno.env.get("STRAVA_CLIENT_SECRET");
  if (!clientId || !clientSecret) return json({ error: "Strava ist auf dem Server nicht eingerichtet" }, 500);

  async function tokenRequest(params: Record<string, string>) {
    const r = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      body: new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, ...params }),
    });
    const t = await r.json();
    if (!r.ok) throw new Error(t.message || "Strava hat die Anmeldung abgelehnt");
    return t;
  }

  try {
    if (action === "exchange") {
      if (!code) return json({ error: "Code fehlt" }, 400);
      const t = await tokenRequest({ code, grant_type: "authorization_code" });
      const athlete = [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(" ");
      const { error } = await admin.from("strava_connections").upsert({
        user_id: user.id, athlete_id: t.athlete?.id ?? null, athlete_name: athlete,
        access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at,
      });
      if (error) throw error;
      return json({ connected: true, athlete });
    }

    const { data: conn } = await admin.from("strava_connections").select("*").eq("user_id", user.id).maybeSingle();
    if (action === "status") {
      return json(conn ? { connected: true, athlete: conn.athlete_name, last_sync: conn.last_sync } : { connected: false });
    }
    if (!conn) return json({ error: "Strava ist nicht verbunden" }, 400);

    let access = conn.access_token as string;
    if (conn.expires_at * 1000 < Date.now() + 60_000) {
      const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: conn.refresh_token });
      access = t.access_token;
      await admin.from("strava_connections")
        .update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at })
        .eq("user_id", user.id);
    }

    if (action === "disconnect") {
      await fetch("https://www.strava.com/oauth/deauthorize", { method: "POST", headers: { Authorization: "Bearer " + access } }).catch(() => {});
      await admin.from("strava_connections").delete().eq("user_id", user.id);
      return json({ connected: false });
    }

    if (action === "sync") {
      const { data: plan } = await admin.from("plans").select("id,start_date")
        .eq("user_id", user.id).eq("active", true).maybeSingle();
      const since = plan?.start_date ? new Date(plan.start_date) : new Date(Date.now() - 28 * 864e5);
      const after = Math.floor(since.getTime() / 1000) - 86400;

      // deno-lint-ignore no-explicit-any
      let acts: any[] = [];
      for (let page = 1; page <= 5; page++) {
        const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`,
          { headers: { Authorization: "Bearer " + access } });
        if (r.status === 429) return json({ error: "Strava-Limit erreicht, bitte später erneut versuchen" }, 429);
        if (!r.ok) return json({ error: "Strava-Abruf fehlgeschlagen (" + r.status + ")" }, 502);
        const list = await r.json();
        acts = acts.concat(list);
        if (list.length < 100) break;
      }

      const { data: known } = await admin.from("strava_activities").select("id").eq("user_id", user.id);
      const knownIds = new Set((known || []).map((k) => k.id));
      const fresh = acts.filter((a) => !knownIds.has("api-" + a.id));

      // deno-lint-ignore no-explicit-any
      let open: any[] = [];
      if (plan) {
        const { data } = await admin.from("sessions").select("id,date,type,done")
          .eq("plan_id", plan.id).eq("user_id", user.id).eq("done", false);
        open = data || [];
      }

      let matched = 0;
      const rows = [];
      for (const a of fresh) {
        const date = String(a.start_date_local || "").slice(0, 10);
        const type = a.sport_type || a.type;
        const kind = classify(type);
        const cand = open.find((s) => s.date === date && !s.done &&
          (kind === "run" ? RUN_TYPES.includes(s.type) : kind === "strength" ? ["strength", "hyrox"].includes(s.type) : false));
        const km = (a.distance || 0) / 1000, min = (a.moving_time || 0) / 60;
        if (cand) {
          cand.done = true;
          matched++;
          await admin.from("sessions").update({
            done: true,
            actual: { km: km ? Math.round(km * 10) / 10 : null, min: Math.round(min), note: a.name || "", source: "Strava" },
          }).eq("id", cand.id).eq("user_id", user.id);
        }
        rows.push({ user_id: user.id, id: "api-" + a.id, date, name: a.name, type, km, min, matched_session: cand?.id ?? null });
      }
      if (rows.length) {
        const { error } = await admin.from("strava_activities").upsert(rows);
        if (error) throw error;
      }
      await admin.from("strava_connections").update({ last_sync: new Date().toISOString() }).eq("user_id", user.id);
      return json({ read: acts.length, new: fresh.length, matched });
    }

    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "Serverfehler" }, 500);
  }
});
