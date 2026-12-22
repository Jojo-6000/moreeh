// Moreeh connector — Supabase Edge Function "moreeh".
// Deploy it in the app's Supabase project with "Verify JWT" turned OFF (it checks the sign-in itself),
// then add the project in Moreeh → Projects. Needs connector/setup.sql to have been run first.
// No secrets to set: Supabase gives every function its own URL and keys.
//
// Single sign-in: there's no separate login per app. Moreeh sends a pass that works for this app only and for
// 10 minutes. The connector asks Cuidella (Moreeh's home project) whose pass it is and uses the role
// that person has there (owner, admin or support).

const APP_NAME = "My app";               // shown in Moreeh's project switcher
const HUB_MOREEH = "https://joiqrksolnlkhkedsqly.supabase.co/functions/v1/moreeh";   // Cuidella: Moreeh's home project
const URL_ = Deno.env.get("SUPABASE_URL")!;
function firstKey(jsonName: string, legacyName: string): string {
  try { const all = JSON.parse(Deno.env.get(jsonName) || "{}"); if (all.default) return all.default; const v = Object.values(all); if (v.length) return String(v[0]); } catch (_) { /* legacy */ }
  return Deno.env.get(legacyName) || "";
}
const SECRET = firstKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
function headers(): Record<string, string> { const h: Record<string, string> = { apikey: SECRET, "Content-Type": "application/json" }; if (!SECRET.startsWith("sb_")) h.Authorization = `Bearer ${SECRET}`; return h; }
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...headers(), Prefer: "return=representation" } });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status}: ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, args: Record<string, unknown>) => rest(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
const n = (x: unknown) => Number(x || 0).toLocaleString("en-US");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  // Who is asking? Moreeh sends a pass made for this app only; the home project (Cuidella) says whose it is.
  // A full sign-in is still accepted so Moreeh keeps working while it is being updated. It gets the same checks,
  // 2-step included, because the home project does them. Remove that branch once the new Moreeh is live.
  const token = auth.slice(7), isPass = token.startsWith("mp1.");
  const h = await fetch(HUB_MOREEH, { method: "POST", headers: { "Content-Type": "application/json", ...(isPass ? {} : { Authorization: auth }) },
    body: JSON.stringify(isPass ? { action: "check-pass", pass: token, app: new URL(URL_).origin } : { action: "me" }) }).catch(() => null);
  if (!h) return json({ error: "home_unreachable" }, 502);
  if (!h.ok) { await h.body?.cancel(); return h.status === 403 ? json({ error: "not_admin" }, 403) : h.status >= 500 ? json({ error: "home_unreachable" }, 502) : json({ error: "unauthorized" }, 401); }
  const hm = await h.json();
  if (!["owner", "admin", "support"].includes(hm.role)) return json({ error: "not_admin" }, 403);
  const user = { email: String(hm.email || "") }, admin = { role: String(hm.role) };
  let body: Record<string, any> = {}; try { body = await req.json(); } catch (_) { /* empty */ }
  try {
    switch (body.action) {
      case "me": return json({ role: admin.role, email: user.email, app: APP_NAME, features: ["overview", "audit"], connector: 2 });
      case "overview": {
        const o = await rpc("moreeh_overview", { p_days: 7 });
        return json({
          kpis: [
            { key: "users", label: "Users", value: n(o.users), sub: `+${n(o.new_users)} new this week`, detail: "users" },
            { key: "new", label: "New users", value: n(o.new_users), sub: "this week", detail: "new_users" },
            { key: "active", label: "Signed in", value: n(o.active_users), sub: "this week", detail: "active_users" }
          ],
          chart: { title: "Sign-ups per day", note: "last 14 days", points: o.per_day }, alerts: []
        });
      }
      case "detail": {
        if (!["users", "new_users", "active_users"].includes(body.kind)) return json({ error: "bad_kind" }, 400);
        return json(await rpc("moreeh_detail", { p_kind: body.kind, p_days: 7 }));
      }
      case "audit": return json({ audit: await rest("admin_audit?select=*&order=created_at.desc&limit=100") });
      default: return json({ error: "bad_action" }, 400);
    }
  } catch (e) { console.error("moreeh", e); return json({ error: "server_error" }, 500); }
});
