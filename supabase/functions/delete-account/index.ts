// Zielform: Konto endgültig löschen (Pläne, Einheiten und Strava-Daten fallen per ON DELETE CASCADE weg).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: "Nicht angemeldet" }, 401);

  // Strava-Freigabe zurückziehen, falls vorhanden
  const { data: conn } = await admin.from("strava_connections").select("access_token").eq("user_id", user.id).maybeSingle();
  if (conn) {
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST", headers: { Authorization: "Bearer " + conn.access_token },
    }).catch(() => {});
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: error.message }, 500);
  return json({ deleted: true });
});
