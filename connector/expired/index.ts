// Moreeh connector for Expired! — Supabase Edge Function "moreeh" in the Expired! project (Verify JWT off).
// Needs connector/setup.sql and connector/expired/setup.sql to have been run first.
// Single sign-in: Moreeh sends a 10-minute pass for this app only; the role you have in Cuidella (home) is used here.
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
      if (o.safety_open) alerts.push({ tone: "bad", text: `${o.safety_open} blocked photo${o.safety_open > 1 ? "s" : ""} waiting for review.`, sub: "Open Safety review.", page: "safety" });
      if (o.reports_new) alerts.push({ tone: "warn", text: `${o.reports_new} new bug report${o.reports_new > 1 ? "s" : ""} waiting.`, sub: "Open Support to read them.", page: "support" });
      return json({
        kpis: [
          { key: "users", label: "Users", value: n(o.users), sub: `+${n(o.new_users)} new this week`, detail: "users" },
          { key: "active", label: "Active users", value: n(o.active_users), sub: "used a ticket this week" },
          { key: "tickets", label: "Tickets used", value: n(o.tickets), sub: `${n(o.tickets_today)} today · ${n(o.scans)} scans, ${n(o.recipes)} recipes` },
          { key: "limits", label: "Daily limit reached", value: n(o.limit_hits), sub: "times this week", tone: o.limit_hits ? "warn" : "" },
          { key: "safety", label: "Safety", value: n(o.safety_open), sub: `${n(o.checks)} photo checks this week`, tone: o.safety_open ? "bad" : "good" },
          { key: "reports", label: "Open bug reports", value: n(o.reports_open), sub: o.reports_new ? `${n(o.reports_new)} new` : "all looked at", tone: o.reports_new ? "warn" : "good" }
        ],
        chart: { title: "Tickets used per day", note: "last 14 days", points: o.per_day }, alerts
      });
    }
    case "detail": {
      if (!["users", "new_users", "active_users"].includes(body.kind)) return json({ error: "bad_kind" }, 400);
      return json(await rpc("moreeh_detail", { p_kind: body.kind, p_days: 7 }));
    }

    case "insights": {
      const i = await rpc("moreeh_insights", { p_days: days });
      const by = i.by_action || {}, lim = i.limit_hits || {};
      const refused = Math.max(0, Number(by.scan_gate || 0) - Number(by.scan || 0));
      return json({
        title: "Insights", subtitle: `How people use their tickets in Expired! (last ${days} days). Each photo scan or recipe idea uses one ticket.`,
        kpis: [
          { label: "Tickets used", value: n(i.tickets), sub: `${n(by.scan || 0)} scans · ${n(by.recipe || 0)} recipes` },
          { label: "Users using tickets", value: n(i.users), sub: `of ${n(i.users_total)} · ${n(i.never_used)} never used one` },
          { label: "Tickets per active user", value: i.users ? (i.tickets / i.users).toFixed(1) : "—", sub: `${n(i.active_days)} active user-days` },
          { label: "Daily limit reached", value: n((lim.scan || 0) + (lim.recipe || 0)), sub: `scans ${n(lim.scan || 0)} · recipes ${n(lim.recipe || 0)}`, tone: (lim.scan || lim.recipe) ? "warn" : "" },
          { label: "Photo checks", value: n(by.scan_gate || 0), sub: `about ${n(refused)} refused`, tone: refused ? "warn" : "" }
        ],
        sections: [
          { type: "bars", title: "Tickets by feature", items: [{ label: "Photo scans", value: by.scan || 0, text: n(by.scan || 0) }, { label: "Recipe ideas", value: by.recipe || 0, text: n(by.recipe || 0) }] },
          { type: "chart", title: "Scans per day", note: "last 14 days", points: (i.per_day || []).map((d: any) => ({ day: d.day, value: d.scan })) },
          { type: "chart", title: "Recipe ideas per day", note: "last 14 days", points: (i.per_day || []).map((d: any) => ({ day: d.day, value: d.recipe })) },
          { type: "table", title: "Top ticket users", columns: ["Email", "Tickets", "Scans", "Recipes", "Days active"], rows: (i.top_users || []).map((u: any) => [u.email, n(u.tickets), n(u.scans), n(u.recipes), n(u.days)]) },
          { type: "bars", title: "What people track", note: "items by category", items: (i.categories || []).map((c: any) => ({ label: c.category, value: c.n, text: n(c.n) })) }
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
        title: "Finance", subtitle: "Ticket costs: each ticket is an AI call. No purchases are recorded in Expired!’s database yet, so revenue shows 0. AI cost is estimated from the cost per call below.",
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
          { label: "Active users", value: n(s.active_30d), sub: "used a ticket, last 30 days" },
          { label: "Tickets used", value: n(s.tickets_30d), sub: "last 30 days" },
          { label: "Open bug reports", value: n(s.reports_open), sub: "new or being looked into", tone: s.reports_open ? "warn" : "", page: "support" }
        ],
        filters: [["all", "All"], ["new", "New this week"], ["active", "Used tickets (30 days)"], ["reported", "Sent a bug report"], ["suspended", "Suspended"]],
        columns: ["Email", "Name", "User ID", "Tickets used", "Scans / recipes", "Items", "Last ticket", "Joined", "Status"],
        rows: (r.users || []).map((u: any) => ({ id: u.id, cells: [u.email || "(no email)", u.display_name || "—", { id: u.id }, n(u.tickets), `${n(u.scans)} / ${n(u.recipes)}`, n(u.items), u.last_use ? ago(u.last_use) : "never", String(u.created_at).slice(0, 10), u.banned_until && Date.parse(u.banned_until) > Date.now() ? { tag: "Suspended", tone: "bad" } : { tag: "Active", tone: "good" }] }))
      });
    }
    case "user": {
      const id = String(body.id || ""); if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
      const d = await rpc("moreeh_user", { p_id: id });
      if (!d.user) return json({ error: "not_found" }, 404);
      const u = d.user, banned = u.banned_until && Date.parse(u.banned_until) > Date.now();
      const ai: Record<string, any> = {}; (d.ai || []).forEach((x: any) => { ai[x.action] = x; });
      const tk = Number(ai.scan?.calls || 0) + Number(ai.recipe?.calls || 0), today = d.today || {};
      return json({
        id: u.id, title: u.email || "(no email)", subtitle: [u.name, `joined ${String(u.created_at).slice(0, 10)}`, `last sign-in ${ago(u.last_sign_in_at)}`].filter(Boolean).join(" · "),
        tags: banned ? [{ tag: "Suspended", tone: "bad" }] : [{ tag: "Active", tone: "good" }],
        kpis: [
          { label: "Tickets used", value: n(tk), sub: `${n(ai.scan?.calls || 0)} scans · ${n(ai.recipe?.calls || 0)} recipes` },
          { label: "Today", value: n(Number(today.scan || 0) + Number(today.recipe || 0)), sub: `scans ${n(today.scan || 0)}/20 · recipes ${n(today.recipe || 0)}/20` },
          { label: "Days active", value: n(Math.max(Number(ai.scan?.days || 0), Number(ai.recipe?.days || 0))), sub: ai.scan?.last_day || ai.recipe?.last_day ? `last ticket ${[ai.scan?.last_day, ai.recipe?.last_day].filter(Boolean).sort().pop()}` : "never used a ticket" },
          { label: "Items tracked", value: n(d.items), sub: "in their fridge list" },
          { label: "Safety", value: n(d.safety), sub: "blocked photos", tone: d.safety ? "bad" : "good" },
          { label: "Bug reports", value: n((d.reports || []).length), sub: (d.reports || []).filter((r: any) => r.status === "new" || r.status === "investigating").length + " open" }
        ],
        sections: [
          { type: "table", title: "Ticket history", note: "last 30 days with activity", columns: ["Day", "Scans", "Recipes", "Photo checks"], rows: (d.history || []).map((h: any) => [h.day, n(h.scans || 0), n(h.recipes || 0), n(h.checks || 0)]), empty: "No tickets used yet." },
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
      if (op === "suspend" && (target.email === admin.email || (await rest(`admins?select=user_id&user_id=eq.${id}`) as any[]).length)) return json({ error: "not_allowed" }, 403);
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
            ...(write ? [{ op: "clear", label: "Mark reviewed", confirm: "" }] : []),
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
      if (!write) return json({ error: "not_allowed" }, 403);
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
    if (k.rotate_months && base) { const d = new Date(base), dom = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + Number(k.rotate_months)); if (d.getUTCDate() !== dom) d.setUTCDate(0); c.push([d.getTime(), "replacement due"]); }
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
  const admin = { role: String(hm.role), email: String(hm.email || "") };
  let body: Record<string, any> = {}; try { body = await req.json(); } catch (_) { /* empty */ }
  try { return await api(admin, body); } catch (e) { console.error("moreeh", e); return json({ error: "server_error" }, 500); }
});
