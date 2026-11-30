// Moreeh connector for Expired! — Supabase Edge Function "moreeh" in the Expired! project (Verify JWT off).
// Needs connector/setup.sql and connector/expired/setup.sql to have been run first.
// Single sign-in: Moreeh calls this with your Cuidella (home) sign-in; the role you have there is used here.
// Pages are sent in Moreeh's generic page format (ui: "generic"): kpis + sections (bars, table, chart, list).

const APP_NAME = "Expired!";
const HUB_MOREEH = "https://joiqrksolnlkhkedsqly.supabase.co/functions/v1/moreeh";   // Cuidella: Moreeh's home project
const URL_ = Deno.env.get("SUPABASE_URL")!;
function firstKey(jsonName: string, legacyName: string): string {
  try { const all = JSON.parse(Deno.env.get(jsonName) || "{}"); if (all.default) return all.default; const v = Object.values(all); if (v.length) return String(v[0]); } catch (_) { /* legacy */ }
  return Deno.env.get(legacyName) || "";
}
const PUBLISHABLE = firstKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const SECRET = firstKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
function headers(extra: Record<string, string> = {}): Record<string, string> { const h: Record<string, string> = { apikey: SECRET, "Content-Type": "application/json", ...extra }; if (!SECRET.startsWith("sb_")) h.Authorization = `Bearer ${SECRET}`; return h; }
async function rest(path: string, init: RequestInit = {}, prefer = "return=representation") {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: headers({ Prefer: prefer }) });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status}: ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, args: Record<string, unknown>) => rest(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });
async function authAdmin(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/auth/v1/admin/${path}`, { ...init, headers: headers() });
  if (!r.ok) throw new Error(`auth ${path} ${r.status}: ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const n = (x: unknown) => Number(x || 0).toLocaleString("en-US");
const t0 = (x: unknown, m: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, m);
const int = (x: unknown, lo: number, hi: number) => { const v = Math.round(Number(x)); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const money = (m: Record<string, number> | null) => { const k = Object.keys(m || {}); return k.length ? k.map((c) => `${c} ${Number((m as any)[c] || 0).toFixed(2)}`).join(" · ") : "0"; };
const ago = (iso: string | null) => { if (!iso) return "never"; const d = (Date.now() - Date.parse(iso)) / 864e5; return d < 1 ? "today" : d < 2 ? "yesterday" : `${Math.floor(d)} days ago`; };
const ymd = (x: unknown) => { const v = String(x ?? "").trim(); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : null; };
const STATUS: Record<string, string> = { new: "New", investigating: "Looking into it", fixed: "Fixed", wont_fix: "Won’t fix" };
const AI_LABEL: Record<string, string> = { scan: "Photo scans", recipe: "Recipe ideas", scan_gate: "Scan checks" };
async function audit(email: string, action: string, detail: Record<string, unknown>, target?: string) {
  await rest("admin_audit", { method: "POST", body: JSON.stringify({ admin_id: null, action, detail: { ...detail, admin_email: email }, target_user: target || null }) }, "return=minimal").catch((e) => console.error("audit", e));
}

async function api(admin: { role: string; email: string }, body: Record<string, any>): Promise<Response> {
  const a = String(body.action || ""), role = admin.role, write = role === "owner" || role === "admin";
  const days = int(body.days || 30, 1, 365);
  switch (a) {
    case "me":
      return json({ role, email: admin.email, app: APP_NAME, ui: "generic", features: ["overview", "insights", "finance", "users", "support", "safety", "keys", "audit"], connector: 3 });

    case "overview": {
      const o = await rpc("moreeh_overview", { p_days: int(body.days || 7, 1, 90) });
      const alerts: Record<string, unknown>[] = [];
      if (o.reports_new) alerts.push({ tone: "warn", text: `${o.reports_new} new bug report${o.reports_new > 1 ? "s" : ""} waiting.`, sub: "Open Support to read them.", page: "support" });
      return json({
        kpis: [
          { key: "users", label: "Users", value: n(o.users), sub: `+${n(o.new_users)} new this week`, detail: "users" },
          { key: "active", label: "Signed in", value: n(o.active_users), sub: "this week", detail: "active_users" },
          { key: "items", label: "Items tracked", value: n(o.items), sub: `+${n(o.items_new)} this week · ${n(o.in_fridge)} in fridges` },
          { key: "saved", label: "Food used up", value: n(o.used), sub: `this week · ${money(o.saved)} saved`, tone: "good" },
          { key: "tossed", label: "Thrown away", value: n(o.tossed), sub: `this week · ${money(o.wasted)} wasted`, tone: o.tossed > o.used ? "bad" : "" },
          { key: "reports", label: "Open bug reports", value: n(o.reports_open), sub: o.reports_new ? `${n(o.reports_new)} new` : "all looked at", tone: o.reports_new ? "warn" : "good" }
        ],
        chart: { title: "Items added per day", note: "last 14 days", points: o.per_day }, alerts
      });
    }
    case "detail": {
      if (!["users", "new_users", "active_users"].includes(body.kind)) return json({ error: "bad_kind" }, 400);
      return json(await rpc("moreeh_detail", { p_kind: body.kind, p_days: 7 }));
    }

    case "insights": {
      const i = await rpc("moreeh_insights", { p_days: days });
      const st = i.status || {}, tot = (st.used || 0) + (st.tossed || 0);
      return json({
        title: "Insights", subtitle: "How people use Expired!: what they track, what gets used up and what gets thrown away.",
        kpis: [
          { label: "Used up", value: n(st.used), sub: tot ? `${Math.round((st.used || 0) / tot * 100)}% of finished items` : "no finished items yet", tone: "good" },
          { label: "Thrown away", value: n(st.tossed), sub: tot ? `${Math.round((st.tossed || 0) / tot * 100)}% of finished items` : "—" },
          { label: "Still in fridges", value: n(st.active), sub: "active items" },
          { label: "Average shelf life", value: i.avg_days_left != null ? `${i.avg_days_left} days` : "—", sub: "from adding to expiry date" }
        ],
        sections: [
          { type: "bars", title: "Items by category", note: "used up / thrown away", items: (i.categories || []).map((c: any) => ({ label: c.category, value: c.n, text: `${n(c.n)} · ${n(c.used)} used / ${n(c.tossed)} thrown` })) },
          { type: "table", title: "Value by currency", columns: ["Currency", "Saved (used up)", "Wasted (thrown)", "Still in fridges"], rows: (i.value || []).map((v: any) => [v.currency_code, Number(v.saved || 0).toFixed(2), Number(v.wasted || 0).toFixed(2), Number(v.in_fridge || 0).toFixed(2)]) },
          { type: "chart", title: "Items used up per day", note: "last 14 days", points: (i.resolved_per_day || []).map((d: any) => ({ day: d.day, value: d.used })) },
          { type: "chart", title: "Items thrown away per day", note: "last 14 days", points: (i.resolved_per_day || []).map((d: any) => ({ day: d.day, value: d.tossed })) },
          { type: "bars", title: `AI use (last ${days} days)`, items: (i.ai_actions || []).map((x: any) => ({ label: AI_LABEL[x.action] || x.action, value: x.calls, text: `${n(x.calls)} calls · ${n(x.users)} users` })) },
          { type: "chart", title: "AI calls per day", note: "last 14 days", points: i.ai_per_day || [] },
          { type: "table", title: "Most active users", columns: ["Email", "Items", "Used up", "Thrown away"], rows: (i.top_users || []).map((u: any) => [u.email, n(u.items), n(u.used), n(u.tossed)]) }
        ]
      });
    }

    case "finance": {
      if (role === "support") return json({ error: "not_allowed" }, 403);
      const [u, cs] = await Promise.all([rpc("moreeh_ai_usage", { p_days: days }), rest("moreeh_settings?select=value&key=eq.ai_cost")]);
      const cost: Record<string, number> = (cs as any[])[0]?.value || {};
      const sumCost = (by: Record<string, number>) => Object.keys(by || {}).reduce((s, k) => s + Number(by[k] || 0) * Number(cost[k] || 0), 0);
      const calls = (by: Record<string, number>) => Object.values(by || {}).reduce((s: number, v) => s + Number(v || 0), 0);
      const pc = sumCost(u.by_action), mc = sumCost(u.month);
      return json({
        title: "Finance", subtitle: "Expired! doesn’t sell anything yet, so this page shows its running costs. AI cost is estimated from the cost per call below.",
        kpis: [
          { label: "Revenue", value: "$0.00", sub: "no purchases recorded" },
          { label: `AI cost (${days} days)`, value: `$${pc.toFixed(2)}`, sub: `${n(calls(u.by_action))} calls · estimate` },
          { label: "AI cost this month", value: `$${mc.toFixed(2)}`, sub: `${n(calls(u.month))} calls` },
          { label: "AI cost per user", value: u.users ? `$${(pc / u.users).toFixed(3)}` : "—", sub: `${n(u.users)} users used AI` },
          { label: "Nett", value: `−$${pc.toFixed(2)}`, sub: "revenue minus AI cost", tone: pc > 0 ? "warn" : "" }
        ],
        sections: [
          { type: "table", title: "AI cost by feature", columns: ["Feature", "Calls", "Cost per call", "Estimated cost"], rows: Object.keys(u.by_action || {}).map((k) => [AI_LABEL[k] || k, n(u.by_action[k]), `$${Number(cost[k] || 0).toFixed(4)}`, `$${(Number(u.by_action[k]) * Number(cost[k] || 0)).toFixed(2)}`]) },
          { type: "chart", title: "Estimated AI cost per day (USD)", note: "last 14 days", points: (u.per_day || []).map((d: any) => ({ day: d.day, value: Math.round(sumCost(d.by) * 100) / 100 })) },
          { type: "form", title: "Cost per AI call (USD)", note: "Check your AI provider’s bill and set the average cost of one call of each kind.", action: "finance-settings",
            fields: ["scan", "recipe", "scan_gate"].map((k) => ({ key: k, label: AI_LABEL[k] || k, value: cost[k] ?? 0, type: "number", step: "0.0001" })), button: "Save costs" }
        ]
      });
    }
    case "finance-settings": {
      if (!write) return json({ error: "not_allowed" }, 403);
      const v: Record<string, number> = {};
      for (const k of ["scan", "recipe", "scan_gate"]) v[k] = Math.max(0, Math.min(10, Number(body.values?.[k]) || 0));
      await rest("moreeh_settings?on_conflict=key", { method: "POST", body: JSON.stringify([{ key: "ai_cost", value: v, updated_at: new Date().toISOString() }]) }, "resolution=merge-duplicates,return=minimal");
      await audit(admin.email, "finance.settings", v);
      return json({ ok: true });
    }

    case "users": {
      const f = ["all", "new", "active", "suspended", "reported"].includes(body.filter) ? body.filter : "all";
      const r = await rpc("moreeh_users", { p_q: t0(body.q, 100), p_filter: f });
      const s = r.summary || {};
      return json({
        title: "Users", subtitle: "Search by email, name or user ID. Click a row to open the account.",
        kpis: [
          { label: "Total users", value: n(s.users), sub: `+${n(s.new_7d)} this week` },
          { label: "Active users", value: n(s.active_30d), sub: "signed in, last 30 days" },
          { label: "Items tracked", value: n(s.items), sub: "all users" },
          { label: "Open bug reports", value: n(s.reports_open), sub: "new or being looked into", tone: s.reports_open ? "warn" : "", page: "support" }
        ],
        filters: [["all", "All"], ["new", "New this week"], ["active", "Active"], ["reported", "Sent a bug report"], ["suspended", "Suspended"]],
        columns: ["Email", "Name", "User ID", "Items", "Used / thrown", "AI calls", "Last sign-in", "Joined", "Status"],
        rows: (r.users || []).map((u: any) => ({ id: u.id, cells: [u.email || "(no email)", u.display_name || "—", { id: u.id }, n(u.items), `${n(u.used)} / ${n(u.tossed)}`, n(u.ai_calls), ago(u.last_sign_in_at), String(u.created_at).slice(0, 10), u.banned_until && Date.parse(u.banned_until) > Date.now() ? { tag: "Suspended", tone: "bad" } : { tag: "Active", tone: "good" }] }))
      });
    }
    case "user": {
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      const d = await rpc("moreeh_user", { p_id: id });
      if (!d.user) return json({ error: "not_found" }, 404);
      const u = d.user, c = d.counts || {}, banned = u.banned_until && Date.parse(u.banned_until) > Date.now();
      const saved: Record<string, number> = {}, wasted: Record<string, number> = {};
      (d.value || []).forEach((v: any) => { saved[v.currency_code] = Number(v.saved || 0); wasted[v.currency_code] = Number(v.wasted || 0); });
      return json({
        id: u.id, title: u.email || "(no email)", subtitle: [u.name, `joined ${String(u.created_at).slice(0, 10)}`, `last sign-in ${ago(u.last_sign_in_at)}`].filter(Boolean).join(" · "),
        tags: banned ? [{ tag: "Suspended", tone: "bad" }] : [{ tag: "Active", tone: "good" }],
        kpis: [
          { label: "Items", value: n(c.items), sub: `${n(c.active)} in the fridge · ${n(c.expiring_3d)} expiring in 3 days` },
          { label: "Used up", value: n(c.used), sub: `${money(saved)} saved`, tone: "good" },
          { label: "Thrown away", value: n(c.tossed), sub: `${money(wasted)} wasted` },
          { label: "AI calls", value: n((d.ai || []).reduce((s: number, x: any) => s + Number(x.calls || 0), 0)), sub: (d.ai || []).map((x: any) => `${AI_LABEL[x.action] || x.action} ${n(x.calls)}`).join(" · ") || "none" },
          { label: "Bug reports", value: n((d.reports || []).length), sub: (d.reports || []).filter((r: any) => r.status === "new" || r.status === "investigating").length + " open" }
        ],
        sections: [
          { type: "table", title: "Recent items", columns: ["Item", "Category", "Status", "Expires", "Value"], rows: (d.items || []).map((i: any) => [i.name, i.category, i.status === "used" ? "Used up" : i.status === "tossed" ? "Thrown away" : "In fridge", String(i.expires_at || "").slice(0, 10), `${i.currency_code} ${Number(i.value || 0).toFixed(2)}`]) },
          { type: "list", title: "Bug reports", empty: "No bug reports.", items: (d.reports || []).map((r: any) => ({ title: STATUS[r.status] || r.status, text: r.description, sub: String(r.created_at).slice(0, 16).replace("T", " ") + (r.admin_note ? ` · note: ${r.admin_note}` : "") })) }
        ],
        notes: (d.notes || []).map((x: any) => ({ at: x.created_at, note: x.note, by: x.admin_email })),
        actions: write ? [
          { op: "reset_login", label: "Send password reset", confirm: "Email a password reset link to this user?" },
          banned ? { op: "unsuspend", label: "Lift suspension", confirm: "Let this user sign in again?" } : { op: "suspend", label: "Suspend", tone: "bad", confirm: "Suspend this user? They won’t be able to sign in.", reason: true }
        ] : [{ op: "reset_login", label: "Send password reset", confirm: "Email a password reset link to this user?" }]
      });
    }
    case "user-action": {
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      const op = String(body.op || ""), reason = t0(body.reason, 300);
      const target = (await rpc("moreeh_user", { p_id: id })).user;
      if (!target) return json({ error: "not_found" }, 404);
      if (op === "note") {
        const note = String(body.note || "").trim().slice(0, 2000); if (!note) return json({ error: "bad_note" }, 400);
        await rest("admin_notes", { method: "POST", body: JSON.stringify({ user_id: id, admin_email: admin.email, note }) }, "return=minimal");
        await audit(admin.email, "user.note", { email: target.email }, id);
        return json({ ok: true });
      }
      if (op === "reset_login") {
        const r = await fetch(`${URL_}/auth/v1/recover`, { method: "POST", headers: { apikey: PUBLISHABLE, "Content-Type": "application/json" }, body: JSON.stringify({ email: target.email }) });
        if (!r.ok) return json({ error: "reset_failed" }, 502);
        await audit(admin.email, "user.reset_login", { email: target.email }, id);
        return json({ ok: true, message: "Password reset email sent." });
      }
      if (!write) return json({ error: "not_allowed" }, 403);
      if (op === "suspend" || op === "unsuspend") {
        await authAdmin(`users/${id}`, { method: "PUT", body: JSON.stringify({ ban_duration: op === "suspend" ? "876000h" : "none" }) });
        await audit(admin.email, `user.${op}`, { email: target.email, reason }, id);
        return json({ ok: true, message: op === "suspend" ? "User suspended." : "Suspension lifted." });
      }
      return json({ error: "bad_op" }, 400);
    }

    case "support": {
      const s = ["open", "new", "investigating", "fixed", "wont_fix", "all"].includes(body.status) ? body.status : "open";
      const r = await rpc("moreeh_support", { p_status: s });
      const c = r.counts || {};
      return json({
        title: "Support", subtitle: "Bug reports sent from the Expired! app. Change the status as you work on them and keep notes. (Replies inside the app need a reply feature in Expired! first.)",
        tabs: [["open", "Open", c.open], ["new", "New", c.new], ["investigating", "Looking into it", c.investigating], ["fixed", "Fixed", c.fixed], ["wont_fix", "Won’t fix", c.wont_fix], ["all", "All", c.all]],
        status_options: Object.keys(STATUS).map((k) => [k, STATUS[k]]),
        items: (r.items || []).map((x: any) => ({ id: x.id, user_id: x.user_id, email: x.email || "(deleted user)", text: x.description, status: x.status, note: x.admin_note || "", at: x.created_at }))
      });
    }
    case "report-status": {
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.status != null) { if (!STATUS[body.status]) return json({ error: "bad_status" }, 400); patch.status = body.status; }
      if (body.note != null) patch.admin_note = String(body.note).trim().slice(0, 2000);
      await rest(`expired_bug_reports?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(patch) }, "return=minimal");
      await audit(admin.email, body.status != null ? "report.status" : "report.note", { id, status: body.status ?? undefined });
      return json({ ok: true });
    }

    case "safety": {
      const s = ["open", "retake", "reviewed", "all"].includes(body.status) ? body.status : "open";
      const r = await rpc("moreeh_safety", { p_status: s });
      const c = r.counts || {};
      return json({
        title: "Safety review", subtitle: "Photos the scan’s safety check refused. Blocked photos showed something not allowed (weapons, drugs, nudity, documents, a person or animal as the subject…). Expired! doesn’t keep the photo, only the decision.",
        kpis: [
          { label: "To review", value: n(c.open), sub: "blocked, not looked at", tone: c.open ? "warn" : "good" },
          { label: "Blocked (7 days)", value: n(c.blocked_7d), sub: "photos refused" },
          { label: "Retakes (7 days)", value: n(c.retake_7d), sub: "asked to reframe" },
          { label: "Repeat users", value: n((r.repeat || []).length), sub: "3+ blocks in 30 days", tone: (r.repeat || []).length ? "bad" : "" }
        ],
        tabs: [["open", "To review", c.open], ["retake", "Retakes"], ["reviewed", "Reviewed"], ["all", "All", c.all]],
        item_action: "safety-action",
        items: (r.items || []).map((x: any) => ({
          id: String(x.id), user_id: x.user_id, email: x.email || "(deleted user)", at: x.created_at,
          title: x.decision === "block" ? "Photo blocked" : "Asked to retake",
          tags: [x.decision === "block" ? { tag: "Blocked", tone: "bad" } : { tag: "Retake", tone: "warn" }, x.reviewed_at ? { tag: "Reviewed", tone: "good" } : null, x.blocks >= 3 ? { tag: `${x.blocks} blocks in total`, tone: "bad" } : null, x.banned_until && Date.parse(x.banned_until) > Date.now() ? { tag: "Suspended", tone: "bad" } : null].filter(Boolean),
          text: x.note ? `Note: ${x.note}` : "",
          actions: x.reviewed_at ? [] : [
            { op: "clear", label: "Mark reviewed", confirm: "" },
            ...(write && x.user_id ? [{ op: "suspend", label: "Suspend user", tone: "bad", confirm: "Suspend this user? They won’t be able to sign in.", reason: true }] : [])
          ]
        }))
      });
    }
    case "safety-action": {
      const id = int(body.id, 1, 9e15); const op = String(body.op || ""), reason = t0(body.reason, 300);
      const ev = ((await rest(`safety_events?select=id,user_id,decision&id=eq.${id}`)) as any[])[0];
      if (!ev) return json({ error: "not_found" }, 404);
      const now = new Date().toISOString();
      if (op === "clear") {
        await rest(`safety_events?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ reviewed_at: now, note: reason || "Reviewed" }) }, "return=minimal");
        await audit(admin.email, "safety.clear", { event: id }, ev.user_id || undefined);
        return json({ ok: true, message: "Marked reviewed." });
      }
      if (op === "suspend") {
        if (!write) return json({ error: "not_allowed" }, 403);
        if (!ev.user_id) return json({ error: "no_user" }, 400);
        await authAdmin(`users/${ev.user_id}`, { method: "PUT", body: JSON.stringify({ ban_duration: "876000h" }) });
        await rest(`safety_events?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ reviewed_at: now, note: "Suspended" + (reason ? ": " + reason : "") }) }, "return=minimal");
        await audit(admin.email, "safety.suspend", { event: id, reason }, ev.user_id);
        return json({ ok: true, message: "User suspended." });
      }
      return json({ error: "bad_op" }, 400);
    }
    case "keys": {
      if (role === "support") return json({ error: "not_allowed" }, 403);
      const keys = await rest("moreeh_keys?select=*&order=app.asc,created_at.asc");
      return json({ keys, health: { at: new Date().toISOString(), checks: [] }, due: keysDue(keys as any[]) });
    }
    case "key-save": {
      if (!write) return json({ error: "not_allowed" }, 403);
      const k = body.key || {}; const name = t0(k.name, 80); if (!name) return json({ error: "no_name" }, 400);
      const looksSecret = (v: unknown) => /(sk-ant-|sk-[A-Za-z0-9]{20,}|sb_secret_|eyJ[A-Za-z0-9_-]{20,}|-----BEGIN|xkeysib-|xsmtpsib-|AIza[0-9A-Za-z_-]{20,})/.test(String(v ?? ""));
      if ([k.name, k.app, k.service, k.stored_in, k.purpose, k.notes, k.console_url].some(looksSecret)) return json({ error: "looks_like_key" }, 400);
      const url = t0(k.console_url, 300); if (url && !/^https:\/\//.test(url)) return json({ error: "bad_url" }, 400);
      const row = { name, app: t0(k.app, 60) || APP_NAME, service: t0(k.service, 60), stored_in: t0(k.stored_in, 160), purpose: t0(k.purpose, 200), console_url: url || null,
        created_on: ymd(k.created_on), expires_on: ymd(k.expires_on), last_rotated: ymd(k.last_rotated), rotate_months: k.rotate_months ? int(k.rotate_months, 1, 60) : null,
        health_check: null, notes: String(k.notes ?? "").trim().slice(0, 600), updated_at: new Date().toISOString() };
      const id = UUID.test(String(k.id || "")) ? String(k.id) : null;
      const saved = id ? await rest(`moreeh_keys?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(row) }) : await rest("moreeh_keys", { method: "POST", body: JSON.stringify(row) });
      await audit(admin.email, id ? "key.update" : "key.add", { name });
      return json({ key: (saved as any[])[0] });
    }
    case "key-rotated": {
      if (!write) return json({ error: "not_allowed" }, 403);
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      const today = new Date().toISOString().slice(0, 10);
      await rest(`moreeh_keys?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ last_rotated: today, created_on: today, expires_on: ymd(body.expires_on), updated_at: new Date().toISOString() }) }, "return=minimal");
      await audit(admin.email, "key.rotated", { id });
      return json({ ok: true });
    }
    case "key-delete": {
      if (!write) return json({ error: "not_allowed" }, 403);
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      await rest(`moreeh_keys?id=eq.${id}`, { method: "DELETE" }, "return=minimal");
      await audit(admin.email, "key.delete", { id });
      return json({ ok: true });
    }

    case "audit": return json({ audit: await rest("admin_audit?select=*&order=created_at.desc&limit=100") });
    default: return json({ error: "bad_action" }, 400);
  }
}
function keysDue(keys: any[]) {
  const today = Date.parse(new Date().toISOString().slice(0, 10)), soon = today + 14 * 864e5;
  const out: any[] = [];
  for (const k of keys) {
    const c: [number, string][] = [];
    if (k.expires_on) c.push([Date.parse(k.expires_on), "expires"]);
    const base = k.last_rotated || k.created_on;
    if (k.rotate_months && base) { const d = new Date(base); d.setUTCMonth(d.getUTCMonth() + Number(k.rotate_months)); c.push([d.getTime(), "replacement due"]); }
    const f = c.sort((x, y) => x[0] - y[0])[0];
    if (f && f[0] <= soon) out.push({ id: k.id, name: k.name, app: k.app, due: new Date(f[0]).toISOString().slice(0, 10), why: f[1], overdue: f[0] < today });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  let admin: { role: string; email: string } | null = null;
  // 1) This app's own admins (signed in with an Expired! account).
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { Authorization: auth, apikey: PUBLISHABLE } });
  if (u.ok) {
    const lu = await u.json();
    const la = (await rest(`admins?select=role&user_id=eq.${lu.id}`).catch(() => []))[0];
    if (la) admin = { role: la.role, email: lu.email || "" };
  } else await u.body?.cancel();
  // 2) Moreeh single sign-in: ask the home project (Cuidella) who this is.
  if (!admin) {
    const h = await fetch(HUB_MOREEH, { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ action: "me" }) }).catch(() => null);
    if (!h || !h.ok) { await h?.body?.cancel(); return json({ error: h && h.status === 403 ? "not_admin" : "unauthorized" }, h && h.status === 403 ? 403 : 401); }
    const hm = await h.json();
    if (!["owner", "admin", "support"].includes(hm.role)) return json({ error: "not_admin" }, 403);
    admin = { role: hm.role, email: hm.email || "" };
  }
  let body: Record<string, any> = {}; try { body = await req.json(); } catch (_) { /* empty */ }
  try { return await api(admin, body); } catch (e) { console.error("moreeh", e); return json({ error: "server_error" }, 500); }
});
