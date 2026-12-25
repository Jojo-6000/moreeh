/* ---------- projects & connections ---------- */
// The home project (Cuidella) keeps Moreeh's own settings, including the list of other projects.
var HOME = {
  id: "home", name: "Cuidella", color: "#5B2EFF", env: "production", home: true,
  supabase_url: "https://joiqrksolnlkhkedsqly.supabase.co",
  publishable_key: "sb_publishable_YKx3A2YLokGQkg5sWPF9-Q_qLt-s-t6",   // publishable key: safe in a web page
  api_url: "https://joiqrksolnlkhkedsqly.supabase.co/functions/v1/moreeh"
};
try { var hp0 = JSON.parse(localStorage.getItem("moreeh_home") || "null"); if (hp0 && hp0.name) { HOME.name = hp0.name; if (hp0.color) HOME.color = hp0.color; } } catch (e) {}
function applyHome(h) { if (!h || !h.name) return; HOME.name = h.name; if (/^#[0-9a-fA-F]{6}$/.test(h.color || "")) HOME.color = h.color; try { localStorage.setItem("moreeh_home", JSON.stringify({ name: HOME.name, color: HOME.color })); } catch (e) {} }
function newForm() { return { kind: "shared", gTickets: true, tickets: 20, gPlus: false, plus_days: 30, gStorage: false, storage_gb: 5, storage_days: 30, per_user: 1, count: 100 }; }
var M = {
  projects: [HOME], cur: "home", conn: {}, page: "overview", ov: null, coupons: null, audit: null, detail: null, dd: false,
  pform: null, login: null, busy: false, err: "",
  form: newForm(), created: null
};
try { M.cur = localStorage.getItem("moreeh_cur") || "home"; } catch (e) {}
var CLIENTS = {};
function proj(id) { return M.projects.filter(function (p) { return p.id === (id || M.cur); })[0] || HOME; }
function client(p) {
  p = p || proj();
  if (!CLIENTS[p.id]) CLIENTS[p.id] = window.supabase.createClient(p.supabase_url, p.publishable_key, { auth: { storageKey: "moreeh-" + p.id, persistSession: true }, global: { fetch: function (u, o) { return timedFetch(u, o); } } });
  return CLIENTS[p.id];
}
var $ = function (id) { return document.getElementById(id); };
function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function n(x) { return Number(x || 0).toLocaleString(); }
function day(iso) { return iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—"; }
function when(iso) { if (!iso) return "—"; var d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); }
function toast(m) { var t = document.createElement("div"); t.className = "toast"; t.textContent = m; $("toasts").appendChild(t); setTimeout(function () { t.remove(); }, Math.max(4000, String(m).length * 90)); }
// Spreadsheet programs run cells that start with = + - @, so those get a leading apostrophe.
function csvCell(v) { v = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function saveCsv(name, rows) { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n")], { type: "text/csv" })); a.download = name.replace(/[^\w.-]+/g, "-") + ".csv"; a.click(); }
// A page that couldn't load says so and offers another try. The page is the one that asked.
function failed(msg, retry, page) {
  page = page || M.page;
  return function (e) {
    if (authFail(e)) return;
    var why = e && e.error === "not_allowed" ? "Your role can’t open this page." : e && e.error === "timeout" ? msg + " The server took too long to answer." : e && e.error === "unreachable" ? msg + " Check your internet connection." : msg;
    M.fail = { page: page, msg: why, retry: e && e.error === "not_allowed" ? null : retry }; render();
  };
}

// One sign-in for everything. Your real sign-in only ever goes to Cuidella (home). A connected app gets a pass that
// works for that app alone and runs out after 10 minutes.
// - Every call has a time limit.
// - Replies that belong to a project you have since left are dropped, so one app's numbers never show under another's name.
// - For lists, only the newest request counts. A change that is still being sent can't be sent twice.
var EPOCH = 0, SEQ = {}, SENDING = {}, NEVER = new Promise(function () {});
var READS = ["me", "projects", "overview", "insights", "insight-detail", "finance", "users", "user", "support", "thread", "safety", "coupons", "broadcasts", "broadcast-count", "keys", "audit", "detail", "ai-usage", "console", "prices"];
var LATEST = ["users", "support", "thread", "user", "broadcast-count"];
var LIMITS = { "broadcast-send": 120000, "broadcast-image": 60000, keys: 60000 };
function timedFetch(url, opt, ms) {
  var c = new AbortController(), late = false, t = setTimeout(function () { late = true; c.abort(); }, ms || 20000);
  return fetch(url, Object.assign({}, opt, { signal: c.signal })).then(function (r) {
    return r.text().then(function (txt) { clearTimeout(t); return new Response([101, 204, 205, 304].indexOf(r.status) >= 0 ? null : txt, { status: r.status, headers: r.headers }); });
  }).catch(function (e) { clearTimeout(t); if (late) throw { error: "timeout" }; throw e; });
}
var PASSES = {};
function session() {
  return client(HOME).auth.getSession().then(function (r) {
    var s = r.data && r.data.session; if (!s) throw { error: r.error && r.error.status !== 400 && r.error.status !== 403 ? "unreachable" : "signed_out" };
    return s.access_token;
  });
}
function post(url, token, body, ms) {
  return timedFetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body }, ms)
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw Object.assign({ status: r.status }, j); return j; }); });
}
function passFor(p) {
  var c = PASSES[p.id]; if (c && c.until > Date.now()) return c.get;
  c = PASSES[p.id] = { until: Date.now() + 60000 };
  c.get = session().then(function (t) {
    return post(HOME.api_url, t, JSON.stringify({ action: "pass", project_id: p.id })).then(function (j) { c.until = Date.now() + 8 * 60000; return j.pass; }, function (e) {
      throw Object.assign({ home: true }, e && e.error ? e : { error: "unreachable" });
    });
  });
  c.get.catch(function () { if (PASSES[p.id] === c) delete PASSES[p.id]; });
  return c.get;
}
// An app can refuse a pass that has just run out. It refuses before doing anything, so asking once more is safe.
function send(p, body, ms, again) {
  if (p.home) return session().then(function (t) { return post(p.api_url, t, body, ms); });
  return passFor(p).then(function (t) {
    return post(p.api_url, t, body, ms).catch(function (e) { if (e && e.status === 401 && !again) { delete PASSES[p.id]; return send(p, body, ms, true); } throw e; });
  });
}
function api(action, extra, only) {
  var p = only || proj(), ep = EPOCH, read = READS.indexOf(action) >= 0, body = JSON.stringify(Object.assign({ action: action }, extra || {}));
  var key = p.id + "|" + body, seq = 0, slot = p.id + "|" + action;
  if (!read) { if (SENDING[key]) return NEVER; SENDING[key] = true; }
  if (LATEST.indexOf(action) >= 0) seq = SEQ[slot] = (SEQ[slot] || 0) + 1;
  function stale() { return (!only && ep !== EPOCH) || (seq && SEQ[slot] !== seq); }
  return send(p, body, LIMITS[action]).then(function (j) { delete SENDING[key]; return stale() ? NEVER : j; },
    function (e) { delete SENDING[key]; if (stale()) return NEVER; throw e && e.error ? e : e && e.status ? Object.assign({ error: "server_error" }, e) : { error: "unreachable" }; });
}
var CONN_TXT = {
  signed_out: "Not signed in", not_admin: "This account isn’t an admin in this project", unauthorized: "Signed out — sign in again",
  timeout: "The connector took too long to answer. Try again.", server_error: "The connector had a problem. Try again.",
  unreachable: "Can’t reach the connector (check the Moreeh API URL and that the function is deployed)", bad_action: "Connector is out of date",
  needs_sso: "This app’s connector didn’t accept your pass. Install or update its connector (see How to connect an app).",
  home_unreachable: "The app couldn’t reach Cuidella to check who you are. Try again.", bad_api: "This app’s address isn’t on supabase.co, so Moreeh won’t contact it. The owner can fix it in Projects."
};
function connect(p) {
  M.conn[p.id] = { state: "checking" }; render();
  return api("me", {}, p).then(function (j) { M.conn[p.id] = { state: "ok", me: j }; render(); return true; })
    .catch(function (e) {
      var code = e && e.error ? e.error : "unreachable";
      if ((p.home || e.home) && authFail(e, true)) return false;
      if (e && e.status === 404) code = "unreachable";
      if (!p.home && (code === "unauthorized" || code === "signed_out")) code = client(HOME) && M.conn.home && M.conn.home.state === "ok" ? "needs_sso" : code;
      M.conn[p.id] = { state: p.home && (code === "signed_out" || code === "unauthorized") ? "signin" : "error", code: code }; render(); return false;
    });
}
function me() { var c = M.conn[M.cur]; return c && c.state === "ok" ? c.me : null; }
function has(f) { var m = me(); return !!(m && (m.features || []).indexOf(f) >= 0); }
function loadProjects() {
  return api("projects", {}, HOME).then(function (j) {
    applyHome(j.home);
    M.projects = [HOME].concat((j.projects || []).map(function (p) { return Object.assign({}, p, { id: p.id }); }));
    if (!M.projects.some(function (p) { return p.id === M.cur; })) M.cur = "home";
    M.projFail = false; render();
  }).catch(function () { M.projFail = true; if (!M.projects.some(function (p) { return p.id === M.cur; })) M.cur = "home"; toast("Couldn’t load your list of apps. Open Projects to try again."); render(); });
}
function switchTo(id, page, item) {
  EPOCH++; M.hold = true; M.busy = false; M.fail = null; M.menu = false; M.nfAsk = false; M.nf = null; M.nfUsers = null; M.nfUkey = null; M.nfUq = ""; M.kedit = null; M.pedit = null; M.finForm = null; M.fin = M.finCon = M.prices = M.con = M.keys = M.khealth = M.usum = null; M.uq = ""; M.uf = "all";
  M.cur = id; M.dd = false; M.ov = M.coupons = M.audit = M.detail = M.bc = null; M.nfCnt = null; M.created = null; M.form = newForm(); M.err = "";
  try { localStorage.setItem("moreeh_cur", id); } catch (e) {}
  if (["projects", "help"].indexOf(M.page) >= 0) M.page = "overview";
  M.idet = null; M.ai = M.ins = M.users = M.usel = M.udata = M.saf = M.sup = M.thr = null; M.supUnread = 0; M.gen = {}; M.gq = {}; M.gu = null;
  connect(proj()).then(function (ok) { if (M.cur !== id) return; if (ok) goPage(page || (has(M.page) ? M.page : "overview"), null, item); });
}

/* ---------- sign-in ---------- */
function vLogin(p) {
  var other = !p.home;
  return '<div class="login"><form class="card" id="f-login" data-proj="' + esc(p.id) + '"><div class="brand" style="padding:0"><span>M</span><b style="font-size:18px">Moreeh</b></div>' +
    (other ? '<div class="callout" style="margin-top:14px"><span class="pdot" style="background:' + esc(p.color) + '"></span> <b>' + esc(p.name) + '</b><br>Sign in with your admin account <b>in this app</b>. Each project has its own login.</div>'
      : '<p class="sub" style="margin:10px 0 6px">Admin sign-in. Use your Cuidella account; only admins get in.</p>') +
    '<label class="lab" for="em">EMAIL</label><input class="in" id="em" type="email" autocomplete="username" required>' +
    '<label class="lab" for="pw">PASSWORD</label><input class="in" id="pw" type="password" autocomplete="current-password" required>' +
    (M.err ? '<div class="err">' + esc(M.err) + "</div>" : "") +
    '<button class="b p" type="submit" style="width:100%;margin-top:16px;height:42px"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Signing in…" : "Sign in") + "</button>" +
    (other ? '<button type="button" class="b" data-a="cancel-login" style="width:100%;margin-top:8px">Back to Cuidella</button>' : "") + "</form></div>";
}

/* ---------- 2-step sign-in (a code from an authenticator app) ---------- */
// Cuidella's server insists on the code; these pages only collect it.
function startStep(code) {
  var a = client(HOME).auth, had = M.conn.home && M.conn.home.state === "step";
  if (had) return;
  M.conn.home = { state: "step" }; M.detail = null; M.menu = false; M.busy = false; M.err = "";
  var st = M.step = { setup: code === "setup_needed", loading: true }; render();
  a.mfa.listFactors().then(function (r) {
    if (r.error) throw r.error;
    if (!st.setup) { st.factor = (r.data.totp || [])[0]; if (!st.factor) throw 0; st.factor = st.factor.id; return; }
    // Clear out setups that were started but never finished, then start a fresh one.
    var old = (r.data.all || []).filter(function (f) { return f.status !== "verified"; });
    return Promise.all(old.map(function (f) { return a.mfa.unenroll({ factorId: f.id }); })).then(function () {
      return a.mfa.enroll({ factorType: "totp", friendlyName: "Moreeh", issuer: "Moreeh" });
    }).then(function (e) { if (e.error) throw e.error; st.factor = e.data.id; st.qr = e.data.totp.qr_code; st.secret = e.data.totp.secret; });
  }).then(function () { if (M.step !== st) return; st.loading = false; M.focus = "st-code"; render(); })
    .catch(function () { if (M.step !== st) return; st.loading = false; st.failed = true; render(); });
}
function vStep() {
  var st = M.step || {}, qr = /^data:image\/svg\+xml/.test(st.qr || "") ? '<img src="' + esc(st.qr) + '" alt="QR code for your authenticator app" style="display:block;width:180px;height:180px;margin:14px auto;background:#fff">' : "";
  return '<div class="login"><form class="card" id="f-step"><div class="brand" style="padding:0"><span>M</span><b style="font-size:18px">Moreeh</b></div>' +
    '<h1 style="font-size:16px;margin:16px 0 4px">' + (st.setup ? "Set up 2-step sign-in" : "Enter your code") + "</h1>" +
    (st.loading ? '<p class="sub">One moment…</p>' : st.failed ? '<div class="err" role="alert">Couldn’t ' + (st.setup ? "start the setup" : "get ready for your code") + '. Check your internet connection and try again.</div><button type="button" class="b p" data-a="step-again" style="width:100%;margin-top:16px;height:42px">Try again</button>' :
      '<p class="sub" style="margin:0">' + (st.setup ? "Moreeh now needs a code from your phone as well as your password. Scan this with an authenticator app, such as Google Authenticator or 1Password." : "Open your authenticator app and type the 6-digit code for Moreeh.") + "</p>" +
      (st.setup ? qr + '<details><summary class="ks" style="cursor:pointer">Can’t scan it?</summary><p class="ks">Type this key into the app instead:</p><code style="overflow-wrap:anywhere;font-size:12.5px">' + esc(st.secret) + "</code></details>" : "") +
      '<label class="lab" for="st-code">6-DIGIT CODE</label><input class="in" id="st-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required style="font-size:20px;letter-spacing:.2em;height:46px">' +
      (M.err ? '<div class="err" role="alert">' + esc(M.err) + "</div>" : "") +
      '<button class="b p" type="submit" style="width:100%;margin-top:16px;height:42px"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Checking…" : st.setup ? "Turn on 2-step sign-in" : "Continue") + "</button>" +
      (st.setup ? '<p class="ks" style="margin:10px 0 0">This signs you out of the Cuidella app once. Sign in there again as usual; it won’t ask for a code.</p>' : '<p class="ks" style="margin:10px 0 0">Lost your phone? The owner can remove the old code in Supabase, then you set up a new one.</p>')) +
    '<button type="button" class="b" data-a="logout" style="width:100%;margin-top:8px;height:42px">Sign out</button></form></div>';
}
function sendStep() {
  var st = M.step, code = (($("st-code") || {}).value || "").replace(/\D/g, ""); if (!st || M.busy) return;
  if (code.length !== 6) { M.err = "Type all 6 digits."; render(); return; }
  M.busy = true; M.err = ""; render();
  client(HOME).auth.mfa.challengeAndVerify({ factorId: st.factor, code: code }).then(function (r) {
    if (r.error) throw r.error;
    M.busy = false; M.step = null; M.wipe = true; PASSES = {}; startHome();
  }).catch(function (e) {
    M.busy = false; M.wipe = true; M.focus = "st-code";
    M.err = e && e.status === 429 ? "Too many tries. Wait a few minutes, then try again." : e && (e.status === 422 || e.status === 400 || e.status === 403) ? "That code didn’t work. Use the newest one, and check that your phone’s clock is right." : "Can’t reach the sign-in server. Check your internet connection and try again.";
    render();
  });
}

/* ---------- shell ---------- */
var NAV = [["overview", "▦", "Overview"], ["insights", "◔", "Insights"], ["finance", "¤", "Finance"], ["users", "◉", "Users"], ["support", "✉", "Support"], ["safety", "⚑", "Safety review"], ["coupons", "◆", "Coupons"], ["notify", "✦", "Notifications"], ["keys", "⚿", "Key monitoring"], ["audit", "≡", "Audit log"]];
function shell(body) {
  var p = proj(), m = me() || {};
  var nav = NAV.filter(function (x) { return x[0] === "overview" || x[0] === "audit" || (has(x[0]) && !(x[0] === "finance" && role() === "support")); }).map(function (x) {
    var badge = x[0] === "safety" && M.ov && M.ov.safety_holds ? "<i>" + M.ov.safety_holds + "</i>" : x[0] === "support" && M.supUnread ? "<i>" + M.supUnread + "</i>" : "";
    var grp = !gen() && (x[0] === "insights" || x[0] === "finance"), target = x[0] === "finance" && !gen() ? "fin" : x[0];
    var inGrp = x[0] === "insights" ? /^ins/.test(M.page) : x[0] === "finance" ? /^fin/.test(M.page) : false;
    M.navOpen = M.navOpen || {}; if (M.navOpen[x[0]] == null) M.navOpen[x[0]] = inGrp;
    var open = M.navOpen[x[0]], onTop = M.page === target;
    var main = grp ? '<div class="navg' + (onTop ? " on" : "") + '"><button class="nav' + (onTop ? " on" : "") + '"' + (onTop ? ' aria-current="page"' : "") + ' data-p="' + target + '"><span style="width:16px;text-align:center">' + x[1] + "</span>" + x[2] + '</button><button class="navt" data-a="nav-tog" data-v="' + x[0] + '" aria-expanded="' + open + '" aria-label="' + (open ? "Collapse " : "Expand ") + x[2] + '"><span style="transform:rotate(' + (open ? 90 : 0) + 'deg)">›</span></button></div>'
      : '<button class="nav' + (M.page === x[0] ? ' on" aria-current="page' : "") + '" ' + (x[3] ? "disabled" : 'data-p="' + x[0] + '"') + '><span style="width:16px;text-align:center">' + x[1] + "</span>" + x[2] + (x[3] ? "<small>soon</small>" : badge) + "</button>";
    var subs = "";
    if (x[0] === "insights") subs = INS.filter(function (s) { return s[0] !== "ai" || has("ai_usage"); }).map(function (s) { return '<button class="nav sub' + (M.page === "ins:" + s[0] ? ' on" aria-current="page' : "") + '" data-p="ins:' + s[0] + '">' + esc(s[1]) + "</button>"; }).join("");
    if (x[0] === "finance") subs = FIN.filter(function (s) { return s[0] !== "fin"; }).map(function (s) { return '<button class="nav sub' + (M.page === s[0] ? ' on" aria-current="page' : "") + '" data-p="' + s[0] + '">' + esc(FIN_NAV[s[0]]) + "</button>"; }).join("");
    if (grp) main += '<div class="navsub' + (open ? " open" : "") + '"><div>' + subs + "</div></div>";
    return main;
  }).join("");
  var dd = M.dd ? '<div class="dd">' + M.projects.map(function (q) {
    return '<button data-a="switch" data-id="' + esc(q.id) + '"><span class="pdot" style="background:' + esc(q.color) + '"></span>' + esc(q.name) + (q.env === "test" ? ' <span class="tag done">test</span>' : "") + (q.id === M.cur ? '<span style="margin-left:auto">✓</span>' : "") + "</button>";
  }).join("") + '<button data-p="projects" style="color:#5B2EFF;font-weight:700">＋ Manage projects</button></div>' : "";
  var em = m.email || "";
  return '<div class="app"' + (M.detail ? " inert" : "") + '><div class="mtop"><button data-a="menu" aria-label="Open menu" aria-expanded="' + !!M.menu + '">☰</button><b>' + esc(pageName()) + '</b><small>' + esc(p.name) + '</small></div><aside class="side' + (M.menu ? " open" : "") + '" aria-label="Menu"><div class="brand"><span>M</span><b style="font-size:16px">Moreeh</b></div>' +
    '<button class="appsw" data-a="dd" aria-expanded="' + M.dd + '"><span class="pdot" style="background:' + esc(p.color) + ';margin-top:3px"></span><span style="min-width:0;flex:1"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(p.name) + '</b><span style="color:#9C90D6;font-size:11px">' + esc(p.env) + '</span></span><span style="color:#9C90D6">▾</span></button>' + dd +
    '<nav style="display:flex;flex-direction:column;gap:2px">' + nav +
    '<div style="height:1px;background:rgba(255,255,255,.1);margin:10px 8px"></div>' +
    '<button class="nav' + (M.page === "projects" ? ' on" aria-current="page' : "") + '" data-p="projects"><span style="width:16px;text-align:center">⧉</span>Projects</button>' +
    '<button class="nav' + (M.page === "help" ? ' on" aria-current="page' : "") + '" data-p="help"><span style="width:16px;text-align:center">?</span>Help</button></nav>' +
    '<div class="who"><span>' + esc(em.charAt(0).toUpperCase() || "?") + '</span><div><b>' + esc(em || "Not signed in") + '</b><div style="color:#9C90D6;font-size:11px">' + esc(m.role || "") + ' · <a href="#" data-a="logout" style="color:#D4FF3A">Sign out</a></div></div></div></aside><button class="side-bg" data-a="menu" aria-label="Close menu"></button>' +
    '<main class="main"' + (M.menu ? " inert" : "") + '>' + body + "</main></div>" + (M.detail ? vDetail() : "");
}

/* ---------- overview ---------- */
function vOverview() {
  var o = M.ov, p = proj();
  if (!o) return '<h1 class="h">Overview</h1><p class="sub">Loading…</p>';
  var kpis = o.kpis || [];
  var cards = kpis.map(function (k) {
    var tag = k.detail ? "button" : "div";
    return "<" + tag + ' class="card' + (k.detail ? " click" : "") + (k.tone ? " " + k.tone : "") + '"' + (k.detail ? ' data-a="kpi" data-k="' + esc(k.detail) + '" aria-label="' + esc(k.label + ": " + k.value + ". Show the list") + '"' : "") + '><div class="kl">' + esc(String(k.label).toUpperCase()) + '</div><div class="kv">' + esc(k.value) + '</div><div class="ks">' + esc(k.sub || "") + "</div>" + (k.detail ? '<div class="more">View list →</div>' : "") + "</" + tag + ">";
  }).join("");
  var ch = o.chart, chart = "";
  if (ch && ch.points && ch.points.length) {
    var pd = ch.points, mx = Math.max.apply(null, pd.map(function (d) { return d.value; }).concat([1])), W = 40, H = 150;
    var bars = pd.map(function (d, i) { var h = Math.max(2, d.value / mx * H); return '<rect x="' + (i * W) + '" y="' + (H - h + 14) + '" width="26" height="' + h + '" rx="6" fill="' + (i === pd.length - 1 ? "#5B2EFF" : "#C9BEFF") + '"><title>' + esc(d.day) + ": " + d.value + '</title></rect><text x="' + (i * W + 13) + '" y="' + (H + 30) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + String(d.day).slice(8) + "</text>" + (d.value ? '<text x="' + (i * W + 13) + '" y="' + (H - h + 9) + '" font-size="10" font-weight="700" fill="#5B2EFF" text-anchor="middle">' + d.value + "</text>" : ""); }).join("");
    chart = '<div class="card" style="margin-top:14px"><div style="display:flex;justify-content:space-between"><b>' + esc(ch.title) + '</b><span class="ks">' + esc(ch.note || "") + '</span></div><svg width="100%" height="190" viewBox="0 0 ' + (pd.length * W) + ' 190" preserveAspectRatio="xMinYMid meet" role="img" aria-label="' + esc(ch.title) + '">' + bars + "</svg></div>";
  }
  var alerts = (o.alerts || []).map(function (a) { var go = a.page && has(a.page); return "<" + (go ? 'button data-p="' + esc(a.page) + '"' : "div") + ' class="card' + (go ? " click" : "") + '" style="display:block;width:100%;margin-top:14px;border-left:4px solid ' + (a.tone === "bad" ? "#B3261E" : a.tone === "warn" ? "#FF8A00" : "#5B2EFF") + '"><b>' + esc(a.text) + '</b><div class="ks">' + esc(a.sub || "") + "</div>" + (go ? '<div class="more">Open →</div>' : "") + "</" + (go ? "button" : "div") + ">"; }).join("");
  var m = me() || {};
  return '<div style="display:flex;justify-content:space-between;align-items:center"><div><h1 class="h">Hello' + (m.email ? ", " + esc(m.email.split("@")[0]) : "") + '</h1><div class="sub">' + esc(p.name) + ' · last 7 days unless noted · click a box to see the list</div></div>' + (has("coupons") ? '<button class="b l" data-p="coupons">+ New coupon</button>' : "") + "</div>" +
    '<div class="kpis">' + cards + "</div>" + chart + alerts;
}

/* ---------- drill-down panel ---------- */
function vDetail() {
  var d = M.detail, body;
  if (d.kind === "ins" && !d.loading && !d.error) body = insBoxBody(d);
  else if (d.loading) body = '<p class="sub">Loading…</p>';
  else if (d.error) body = '<div class="err">Couldn’t load this list (' + esc(d.error) + ").</div>";
  else {
    var cols = (d.data.columns || []).map(function (c) { var x = String(c).split(":"); return { label: x[0], type: x[1] || "text" }; });
    var q = (d.q || "").toLowerCase();
    var rows = (d.data.rows || []).filter(function (r) { return !q || r.join(" ").toLowerCase().indexOf(q) >= 0; });
    function cell(v, c) {
      if (v == null || v === "") return '<td class="ks">—</td>';
      if (c.type === "date") return "<td>" + when(v) + "</td>";
      if (c.type === "num") return '<td style="text-align:right;font-variant-numeric:tabular-nums">' + n(v) + "</td>";
      if (c.type === "tag") return '<td><span class="tag" style="background:#EEE9FF;color:#5B2EFF">' + esc(v) + "</span></td>";
      return "<td>" + esc(v) + "</td>";
    }
    body = '<div style="display:flex;gap:8px;margin-top:14px"><input class="in" id="d-q" placeholder="Filter this list" value="' + esc(d.q || "") + '" style="flex:1"><button class="b" data-a="d-csv">Download CSV</button></div>' +
      '<div class="ks" style="margin-top:8px">' + rows.length + " of " + (d.data.rows || []).length + " rows</div>" +
      '<div style="overflow:auto;margin-top:8px"><table class="tb"><tr>' + cols.map(function (c) { return "<th" + (c.type === "num" ? ' style="text-align:right"' : "") + ">" + esc(c.label) + "</th>"; }).join("") + "</tr>" +
      (rows.length ? rows.map(function (r) { return "<tr>" + r.map(function (v, i) { return cell(v, cols[i] || {}); }).join("") + "</tr>"; }).join("") : '<tr><td colspan="' + cols.length + '" class="sub">Nothing here yet.</td></tr>') + "</table></div>";
  }
  return '<div class="panel-bg" data-a="close-detail"><div class="panel" role="dialog" aria-modal="true" aria-label="' + esc(d.title) + '" data-stop="1">' +
    '<div style="display:flex;justify-content:space-between;align-items:center"><h2 class="h" style="font-size:20px">' + esc((d.kind !== "ins" && d.data && d.data.title) || d.title) + '</h2><button class="b" data-a="close-detail" aria-label="Close">✕ Close</button></div>' + body + "</div></div>";
}
function openDetail(kind, label) {
  M.detail = { kind: kind, title: label, loading: true }; render();
  api("detail", { kind: kind }).then(function (j) { if (M.detail && M.detail.kind === kind) { M.detail = { kind: kind, title: label, data: j }; render(); } })
    .catch(function (e) { if (M.detail) { M.detail = { kind: kind, title: label, error: (e && e.error) || "error" }; render(); } });
}
function detailCsv() {
  var d = M.detail; if (!d || !d.data) return;
  saveCsv(proj().name + "-" + d.kind + "-" + new Date().toISOString().slice(0, 10), [(d.data.columns || []).map(function (c) { return String(c).split(":")[0]; })].concat(d.data.rows || []));
}

/* ---------- projects page ---------- */
var COLORS = ["#5B2EFF", "#1A7F3C", "#E0457B", "#FF8A00", "#1E5FA8", "#0F9D9A"];
function connLine(p) {
  var c = M.conn[p.id];
  if (!c) return '<span class="tag done">Not checked</span>';
  if (c.state === "checking") return '<span class="tag done">Checking…</span>';
  if (c.state === "ok") return '<span class="tag live">Connected · ' + esc(c.me.role) + "</span>";
  if (c.state === "signin") return '<span class="tag" style="background:#FFF0D6;color:#8A5300">Not connected yet</span>';
  return '<span class="tag off">' + esc(CONN_TXT[c.code] || c.code) + "</span>";
}
function vProjects() {
  var homeOk = M.conn.home && M.conn.home.state === "ok", owner = homeOk && M.conn.home.me.role === "owner";
  var cards = M.projects.map(function (p) {
    var host = p.supabase_url.replace("https://", "");
    return '<div class="card"><div class="pcard"><span class="pdot" style="width:36px;height:36px;border-radius:12px;background:' + esc(p.color) + '"></span><div style="flex:1;min-width:0"><b style="font-size:15px">' + esc(p.name) + '</b> ' + (p.env === "test" ? '<span class="tag done">test</span>' : "") + (p.home ? ' <span class="tag" style="background:#EEE9FF;color:#5B2EFF">home</span>' : "") +
      '<div class="ks" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(host) + "</div></div></div>" +
      '<div style="margin-top:12px">' + connLine(p) + "</div>" +
      '<div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap"><button class="b s p" data-a="switch" data-id="' + esc(p.id) + '">Open</button><button class="b s" data-a="test" data-id="' + esc(p.id) + '">Test connection</button>' +
      '' + (owner ? '<button class="b s" data-a="edit-proj" data-id="' + esc(p.id) + '">Edit</button>' : "") + (p.home || !owner ? "" : '<button class="b s r" data-a="del-proj" data-id="' + esc(p.id) + '">Remove</button>') + "</div></div>";
  }).join("");
  return '<div style="display:flex;justify-content:space-between;align-items:center"><div><h1 class="h">Projects</h1><div class="sub">Every app Moreeh manages. Each one keeps its own users and data.</div></div>' +
    '<div style="display:flex;gap:8px"><button class="b" data-p="help">How to connect an app</button>' + (owner ? '<button class="b l" data-a="new-proj">+ Add project</button>' : "") + '</div></div>' + (M.projFail ? '<div class="card warn" style="margin-top:14px"><b>Couldn’t load your list of apps.</b> <button class="b s" data-a="reload-proj">Try again</button></div>' : "") +
    (M.pform ? vProjectForm() : "") + '<div class="pgrid">' + cards + "</div>";
}
function vProjectForm() {
  var f = M.pform;
  return '<form class="card" id="f-proj" style="margin-top:16px;max-width:720px"><b style="font-size:16px">' + (f.id ? "Edit project" : "Add a project") + '</b>' +
    (f.home ? '<p class="ks" style="margin:4px 0 0">This is Moreeh’s home project. You can change its name and colour; its connection details are built into Moreeh.</p>' : '<p class="ks" style="margin:4px 0 0">You’ll find these in the app’s Supabase dashboard → Project Settings → API Keys. <a href="#" data-p="help" data-sec="connect">Step-by-step guide</a></p>') +
    '<div class="row2"><div><label class="lab" for="p-name">NAME</label><input class="in" id="p-name" maxlength="60" placeholder="e.g. My second app" value="' + esc(f.name || "") + '"></div>' +
    '<div><span class="lab">COLOUR</span><div class="sw">' + COLORS.map(function (c) { return '<button type="button" data-a="pcolor" data-c="' + c + '" class="' + (f.color === c ? "on" : "") + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>'; }).join("") + "</div></div></div>" +
    (f.home ? "" : '<label class="lab" for="p-url">SUPABASE PROJECT URL<span class="tip"><button type="button" data-a="tip" aria-label="How to get this" aria-describedby="tip-url">?</button><span class="tipbox" role="tooltip" id="tip-url"><b>Where to find it</b><ol><li>Open the project in <b>supabase.com/dashboard</b>.</li><li>Go to <b>Project Settings → Data API</b>.</li><li>Copy the <b>Project URL</b>, e.g. <code>https://abcdefgh.supabase.co</code></li></ol></span></span></label><input class="in" id="p-url" placeholder="https://abcdefgh.supabase.co" value="' + esc(f.supabase_url || "") + '">' +
    '<label class="lab" for="p-key">PUBLISHABLE KEY (starts with sb_publishable_ or is the “anon” key)<span class="tip"><button type="button" data-a="tip" aria-label="How to get this" aria-describedby="tip-key">?</button><span class="tipbox" role="tooltip" id="tip-key"><b>Where to find it</b><ol><li>In the same project, go to <b>Project Settings → API Keys</b>.</li><li>Copy the <b>Publishable key</b>, which starts with <code>sb_publishable_</code>.</li><li>Older projects: use the <b>anon public</b> key on the Legacy API Keys tab.</li></ol>Never use a <code>sb_secret_</code> or <b>service_role</b> key: Moreeh refuses them.</span></span></label><input class="in" id="p-key" placeholder="sb_publishable_…" value="' + esc(f.publishable_key || "") + '">' +
    '<div class="callout warn">Never paste the <b>secret</b> or <b>service_role</b> key here. Moreeh refuses it.</div>' +
    '<label class="lab" for="p-api">MOREEH API URL (the connector function)<span class="tip"><button type="button" data-a="tip" aria-label="How to get this" aria-describedby="tip-api">?</button><span class="tipbox" role="tooltip" id="tip-api"><b>What it is</b><br>Your project URL followed by <code>/functions/v1/moreeh</code>. It’s filled in for you.<ol><li>It only works once that project has the <b>moreeh</b> connector function installed (Supabase → <b>Edge Functions</b> should list <code>moreeh</code>).</li><li>Your login email must also be an admin in that project.</li></ol></span></span></label><input class="in" id="p-api" placeholder="https://abcdefgh.supabase.co/functions/v1/moreeh" value="' + esc(f.api_url || "") + '">' +
    '<div class="ks" style="margin-top:4px">Filled in for you from the project URL. Change it only if you named the function differently.</div>' +
    '<span class="lab">TYPE</span><div class="seg"><button type="button" class="b' + (f.env !== "test" ? " on" : "") + '" data-a="penv" data-v="production">Production</button><button type="button" class="b' + (f.env === "test" ? " on" : "") + '" data-a="penv" data-v="test">Test</button></div>') +
    (M.err ? '<div class="err">' + esc(M.err) + "</div>" : "") +
    '<div style="display:flex;gap:8px;margin-top:16px"><button type="button" class="b" data-a="cancel-proj">Cancel</button><button class="b p" type="submit"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Saving…" : f.home ? "Save" : f.id ? "Save changes" : "Save and connect") + "</button></div></form>";
}
function readProj() {
  var f = M.pform; if (!f || !$("f-proj")) return f;
  f.name = $("p-name").value.trim(); if (f.home) return f;
  f.supabase_url = $("p-url").value.trim().replace(/\/+$/, ""); f.publishable_key = $("p-key").value.trim(); f.api_url = $("p-api").value.trim();
  return f;
}
var PERR = { bad_name: "Give the project a name.", bad_url: "The project URL should look like https://abcdefgh.supabase.co", bad_key: "That isn’t a publishable key. Use the publishable (or anon) key, never the secret key.", bad_api: "The Moreeh API URL must be on supabase.co, like https://abcdefgh.supabase.co/functions/v1/moreeh", not_allowed: "Your role can’t change projects." };
function saveProject() {
  var f = readProj();
  if (f.home) {
    if (!f.name) { M.err = PERR.bad_name; render(); return; }
    M.busy = true; M.err = ""; render();
    api("home-save", { name: f.name, color: f.color }, HOME).then(function (j) { M.busy = false; M.pform = null; applyHome(j.home); toast("Renamed to " + HOME.name + "."); render(); })
      .catch(function (e) { M.busy = false; M.err = PERR[e && e.error] || "Couldn’t save."; render(); });
    return;
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\//.test(f.api_url)) { M.err = PERR.bad_api; render(); return; }
  M.busy = true; M.err = ""; render();
  api("project-save", { project: f }, HOME).then(function (j) {
    M.busy = false; M.pform = null;
    return loadProjects().then(function () { var p = proj(j.project.id); toast("Saved. Connecting to " + p.name + " with your Cuidella sign-in…"); switchTo(p.id); });
  }).catch(function (e) { M.busy = false; M.err = PERR[e && e.error] || "Couldn’t save (" + ((e && e.error) || "error") + ")."; render(); });
}

/* ---------- help ---------- */
var REPO = "https://github.com/Jojo-6000/moreeh/blob/main/connector/";
function pre(t) { return '<div class="pre"><button class="cp" data-a="copy-pre">Copy</button>' + esc(t) + "</div>"; }
function vHelp() {
  var sec = function (id, t) { return '<h2 id="h-' + id + '">' + t + "</h2>"; };
  return '<div class="help"><h1 class="h">Help</h1><div class="sub">How Moreeh works, and how to connect an app to it.</div>' +
    '<div class="toc">' + [["how", "How it works"], ["connect", "Connect a new app"], ["jard", "Cuidella (already connected)"], ["admins", "Add admins and staff"], ["trouble", "Troubleshooting"], ["safe", "Security rules"], ["dev", "For developers"]].map(function (x) { return '<button class="b s" data-a="jump" data-sec="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +

    sec("how", "How it works") +
    '<div class="flow"><div class="card"><b>Moreeh</b>this website</div>→<div class="card"><b>Connector</b>a small function inside each app’s server</div>→<div class="card"><b>The app’s database</b>users, tickets, coupons…</div></div>' +
    "<p>Moreeh holds no data and no secret keys. For each project it calls that app’s <b>connector</b>, and the connector checks who you are before it answers. You sign in once, with your Cuidella account, and that works for every app.</p>" +

    sec("connect", "Connect a new app") +
    '<div class="callout">You need: the app’s Supabase project and about 10 minutes. No separate login: Moreeh uses your Cuidella sign-in for every app, with the same role you have in Cuidella.</div>' +
    "<ol>" +
    "<li><b>Find two values.</b> In the app’s Supabase dashboard go to <b>Project Settings → API Keys</b> (and <b>Data API</b> for the URL). Copy the <b>Project URL</b> (https://xxxx.supabase.co) and the <b>publishable key</b> (sb_publishable_… or the anon key).</li>" +
    '<li><b>Create the admin tables.</b> Open <b>SQL Editor → New query</b>, paste <a href="' + REPO + 'setup.sql" target="_blank" rel="noopener">connector/setup.sql</a> and press <b>Run</b>.</li>' +

    '<li><b>Deploy the connector.</b> Go to <b>Edge Functions → Deploy a new function → Via editor</b>. Name it <code>moreeh</code>, replace the code with <a href="' + REPO + 'moreeh/index.ts" target="_blank" rel="noopener">connector/moreeh/index.ts</a>, change <code>APP_NAME</code> at the top, and press <b>Deploy</b>. Then open the function’s <b>Details</b> and turn <b>Verify JWT</b> (or “Enforce JWT”) <b>off</b>: the connector checks the sign-in itself.</li>' +
    '<li><b>Add it here.</b> In Moreeh go to <a href="#" data-p="projects">Projects</a> → <b>Add project</b>. Paste the URL and publishable key. The Moreeh API URL fills itself in (<code>https://xxxx.supabase.co/functions/v1/moreeh</code>). Press <b>Save and connect</b>.</li>' +
    "<li><b>Done.</b> Moreeh connects with your Cuidella sign-in. The project card should say <b>Connected · owner</b> (your Cuidella role). Use the project switcher at the top left to move between apps.</li></ol>" +
    "<p>The basic connector gives you Overview (users, new users, sign-ins, a sign-up chart, each box clickable) and the Audit log. More pages, such as coupons or support, need matching connector actions; see <a href=\"#\" data-a=\"jump\" data-sec=\"dev\">For developers</a>.</p>" +

    sec("jard", "Cuidella (already connected)") +
    "<p>Cuidella is Moreeh’s <b>home project</b>: Moreeh’s own settings, including this list of projects, are kept in Cuidella’s database. Cuidella’s connector is its own <code>moreeh</code> function too, with extra actions, so it has more pages (Coupons, and later Users, Safety review and Support).</p>" +

    sec("admins", "Add admins and staff") +
    "<p>Roles come from Cuidella’s admin list and apply to every connected app. The person must first have a Cuidella account. Then run in Cuidella’s SQL Editor:</p>" +
    pre("insert into public.admins (user_id, role)\nselect id, 'support' from auth.users where email = 'staff@example.com'\non conflict (user_id) do update set role = excluded.role;") +
    '<table class="tb" style="max-width:640px"><tr><th>Role</th><th>Can</th></tr><tr><td><b>owner</b></td><td>Everything, including adding, editing and removing projects</td></tr><tr><td><b>admin</b></td><td>Everything except adding, editing or removing projects</td></tr><tr><td><b>support</b></td><td>See dashboards and lists; can’t create coupons or change projects</td></tr></table>' +
    "<p>To remove someone: <code>delete from public.admins where user_id = (select id from auth.users where email = 'staff@example.com');</code></p>" +

    sec("trouble", "Troubleshooting") +
    '<table class="tb"><tr><th>You see</th><th>What to do</th></tr>' +
    "<tr><td>Doesn’t accept your Cuidella sign-in</td><td>The project’s connector is missing or older than the single sign-in version. Deploy the latest <code>connector/moreeh</code> function in that project.</td></tr>" +
    "<tr><td>This account isn’t an admin</td><td>Ask the owner to add you to Cuidella’s admin list. Some apps also need support staff added to their own list.</td></tr>" +
    "<tr><td>Can’t reach the connector</td><td>Check the function is deployed and named <code>moreeh</code>, Verify JWT is off, and the Moreeh API URL matches.</td></tr>" +
    "<tr><td>Signed out — sign in again</td><td>Sign-ins expire. Sign in again with your Cuidella account.</td></tr>" +
    "<tr><td>That isn’t a publishable key</td><td>You pasted the secret / service_role key. Use the publishable or anon key.</td></tr>" +
    "<tr><td>A box shows 0 or a list is empty</td><td>That app has no data for it yet, or setup.sql wasn’t run.</td></tr></table>" +

    sec("safe", "Security rules") +
    "<ul><li>Never put a <b>secret</b> or <b>service_role</b> key into Moreeh or any web page. Moreeh only needs publishable keys.</li><li>Only people on the <b>admins</b> list get in; everyone else is turned away by the server.</li><li>Your sign-in only goes to Cuidella. A connected app gets a pass that works for that app alone, for 10 minutes.</li><li>Every change made from Moreeh is written to that app’s <b>Audit log</b>.</li><li>Sign out on shared computers (bottom left).</li><li>Every admin needs a 6-digit code from an authenticator app as well as a password. If someone loses their phone, the owner removes the old code in Cuidella’s SQL Editor: <code>delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'staff@example.com');</code></li></ul>" +

    sec("dev", "For developers: the connector contract") +
    "<p>Moreeh sends <code>POST</code> to the Moreeh API URL with <code>Authorization: Bearer &lt;pass&gt;</code>. The connector asks Cuidella’s <code>check-pass</code> whose it is, giving its own project address. Each request also has a JSON body <code>{ \"action\": … }</code>. The connector must reply with JSON:</p>" +
    '<table class="tb"><tr><th>action</th><th>Returns</th></tr>' +
    "<tr><td><code>me</code></td><td><code>{ role, email, app, features: [\"overview\", \"audit\", …] }</code>. Moreeh shows only the pages in <code>features</code>.</td></tr>" +
    "<tr><td><code>overview</code></td><td><code>{ kpis: [{ label, value, sub, detail?, tone? }], chart?: { title, note, points: [{ day, value }] }, alerts?: [{ tone, text, sub }] }</code></td></tr>" +
    "<tr><td><code>detail</code></td><td>Called with <code>{ kind }</code> from a box’s <code>detail</code>. Returns <code>{ title, columns: [\"Email\", \"Joined:date\", \"Tickets:num\", \"Plan:tag\"], rows: [[…]] }</code></td></tr>" +
    "<tr><td><code>audit</code></td><td><code>{ audit: [{ created_at, admin_id, action, detail }] }</code></td></tr>" +
    "<tr><td><code>coupons</code>, <code>coupon-create</code>, <code>coupon-toggle</code></td><td>Optional; add <code>\"coupons\"</code> to <code>features</code>. See Cuidella’s server for the shapes. <code>me</code> can add <code>coupons: { prefix, max_tickets, kinds, gives, new_days }</code> and <code>notify: { audiences, filters, images }</code>.</td></tr></table>" +
    "<p>Errors: <code>401 unauthorized</code>, <code>403 not_admin</code>, <code>400 bad_action</code>.</p></div>";
}

/* ---------- coupons ---------- */
// Each app can say what its coupons support: how batch codes start, the most tickets one code may give,
// kinds (["shared"]), gives (["tickets"]) and new_days (a fixed length for "new accounts only").
function couponRules() { var c = (me() || {}).coupons || {}; return { prefix: c.prefix || "JARD", max: Number(c.max_tickets) || 10000, batch: !c.kinds || c.kinds.indexOf("batch") >= 0, gives: function (g) { return !c.gives || c.gives.indexOf(g) >= 0; }, newDays: Number(c.new_days) || 0 }; }
function reward(c) {
  var p = [];
  if (c.tickets) p.push("+" + c.tickets + " ◆");
  if (c.plus_days) p.push(c.plus_days + " d Plus");
  if (c.storage_gb) p.push(c.storage_gb + " GB · " + c.storage_days + " d");
  return p.join(" + ");
}
function rules(c) {
  var p = [c.kind === "batch" ? "single-use codes" : c.per_user === 1 ? "1 / account" : c.per_user + " / account"];
  if (c.new_users_days) p.push("new ≤ " + c.new_users_days + " d");
  return p.join(" · ");
}
function status(c) {
  if (!c.active) return '<span class="tag off">Switched off</span>';
  if (c.ends_at && Date.parse(c.ends_at) < Date.now()) return '<span class="tag done">Expired</span>';
  var cap = c.kind === "batch" ? c.codes : c.max_uses;
  if (cap && c.uses >= cap) return '<span class="tag done">Used up</span>';
  return '<span class="tag live">Live</span>';
}
function vCoupons() {
  var list = M.coupons;
  var rows = !list ? '<tr><td colspan="7" class="sub">Loading…</td></tr>' : !list.length ? '<tr><td colspan="7" class="sub">No coupons yet.</td></tr>' : list.map(function (c) {
    var cap = c.kind === "batch" ? c.codes : c.max_uses, pct = cap ? Math.min(100, c.uses / cap * 100) : 0;
    return "<tr><td><b>" + esc(c.kind === "shared" ? c.label : couponRules().prefix + "-····") + "</b>" + (c.kind === "batch" ? ' <span class="ks">×' + n(c.codes) + "</span>" : "") + "</td><td>" + esc(c.campaign || "—") + "</td><td>" + esc(reward(c)) + "</td><td>" + esc(rules(c)) + "</td>" +
      '<td>' + (cap ? '<div class="bar"><div style="width:' + pct + '%"></div></div>' : "") + '<span class="ks">' + n(c.uses) + " / " + (cap ? n(cap) : "∞") + "</span></td><td>" + (c.ends_at ? day(c.ends_at) : "—") + "</td><td>" + status(c) +
      (!canManage() ? "" : ' <button style="display:block;margin-top:5px" class="b s' + (c.active ? " r" : "") + '" data-a="toggle" data-id="' + c.id + '" data-on="' + (c.active ? 0 : 1) + '">' + (c.active ? "Switch off" : "Switch on") + "</button>") + "</td></tr>";
  }).join("");
  var tot = (list || []).reduce(function (s, c) { return s + c.uses; }, 0), tix = (list || []).reduce(function (s, c) { return s + (c.tickets_given == null ? c.uses * c.tickets : Number(c.tickets_given)); }, 0);
  return '<div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1;min-width:min(520px,100%)">' +
    '<h1 class="h">Coupons</h1><div class="kpis"><div class="card"><div class="kl">REDEEMED (ALL TIME)</div><div class="kv">' + n(tot) + '</div></div><div class="card"><div class="kl">TICKETS GIVEN</div><div class="kv">' + n(tix) + ' ◆</div></div><div class="card"><div class="kl">COUPONS</div><div class="kv">' + n((list || []).length) + "</div></div></div>" +
    '<div class="card" style="margin-top:14px;overflow:auto"><table class="tb"><tr><th>Code</th><th>Campaign</th><th>Gives</th><th>Rules</th><th>Used</th><th>Ends</th><th><span class="vh">Actions</span></th></tr>' + rows + "</table></div></div>" +
    (canManage() ? vNewCoupon() : "") + "</div>";
}
function vNewCoupon() {
  var f = M.form, shared = f.kind === "shared", cr = couponRules();
  if (M.created) {
    var c = M.created;
    return '<div class="card" style="width:350px;max-width:100%;padding:20px"><b style="font-size:16px">Coupon created</b><p class="sub">' + (c.codes.length > 1 ? n(c.codes.length) + " codes. <b>Download them now:</b> " + esc(proj().name) + " only stores them scrambled, so they can’t be shown again." : "Share this code:") + "</p>" +
      '<div class="codes">' + esc(c.codes.slice(0, 50).join("\n")) + (c.codes.length > 50 ? "\n… and " + (c.codes.length - 50) + " more in the CSV" : "") + "</div>" +
      '<div style="display:flex;gap:8px;margin-top:14px">' + (c.codes.length > 1 ? '<button class="b p" style="flex:1" data-a="csv">Download CSV</button>' : '<button class="b p" style="flex:1" data-a="copy">Copy code</button>') + '<button class="b" data-a="new">New coupon</button></div></div>';
  }
  function chk(id, on, label, inputs) { return '<label class="chk"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + ">" + label + inputs + "</label>"; }
  return '<form class="card" id="f-coupon" style="width:350px;max-width:100%;padding:20px"><b style="font-size:16px">New coupon</b>' +
    (!cr.batch ? "" : '<span class="lab">TYPE</span><div class="seg"><button type="button" class="b' + (shared ? " on" : "") + '" data-a="kind" data-k="shared">One shared code</button><button type="button" class="b' + (!shared ? " on" : "") + '" data-a="kind" data-k="batch">Batch of unique codes</button></div>') +
    (shared ? '<label class="lab" for="c-code">CODE</label><input class="in" id="c-code" placeholder="e.g. LAUNCH50" maxlength="20" style="text-transform:uppercase;font-weight:700" value="' + esc(f.code || "") + '">'
      : '<label class="lab" for="c-count">HOW MANY CODES</label><input class="in" id="c-count" type="number" min="1" max="5000" value="' + f.count + '">') +
    '<span class="lab">GIVES' + (cr.gives("plus") || cr.gives("storage") ? " (pick one or more)" : "") + '</span><div style="display:flex;flex-direction:column;gap:6px">' +
    chk("g-t", f.gTickets, "Tickets", '<input type="number" id="c-tickets" min="1" max="' + couponRules().max + '" value="' + f.tickets + '" aria-label="Tickets">') +
    (!cr.gives("plus") ? "" : chk("g-p", f.gPlus, "Cuidella Plus (days)", '<input type="number" id="c-plus" min="1" max="3650" value="' + f.plus_days + '" aria-label="Plus days">')) +
    (!cr.gives("storage") ? "" : chk("g-s", f.gStorage, "Storage GB / days", '<input type="number" id="c-sgb" min="1" max="1000" value="' + f.storage_gb + '" style="width:60px;margin-left:auto" aria-label="GB"><input type="number" id="c-sdays" min="1" max="3650" value="' + f.storage_days + '" style="width:60px;margin-left:6px" aria-label="Days">')) + "</div>" +
    '<div class="row2"><div><label class="lab" for="c-ends">ENDS (optional)</label><input class="in" id="c-ends" type="date" value="' + esc(f.ends || "") + '"></div>' +
    (shared ? '<div><label class="lab" for="c-max">TOTAL USES (optional)</label><input class="in" id="c-max" type="number" min="1" placeholder="no limit" value="' + esc(f.max_uses || "") + '"></div>' : "<div></div>") + "</div>" +
    '<div class="row2"><div>' + (cr.newDays ? '<label class="lab" for="c-new">WHO CAN USE IT</label><select class="in" id="c-new"><option value="">Anyone</option><option value="' + cr.newDays + '"' + (f.new_users_days ? " selected" : "") + ">New accounts (first " + cr.newDays + " days)</option></select>"
      : '<label class="lab" for="c-new">NEW ACCOUNTS ONLY (days)</label><input class="in" id="c-new" type="number" min="1" placeholder="anyone" value="' + esc(f.new_users_days || "") + '">') + "</div>" +
    '<div><label class="lab" for="c-camp">CAMPAIGN TAG</label><input class="in" id="c-camp" maxlength="80" placeholder="e.g. Launch week" value="' + esc(f.campaign || "") + '"></div></div>' +
    '<p class="ks" style="margin:12px 0 0">Each account can use a coupon once. ' + (cr.batch ? "Batch codes look like " + esc(cr.prefix) + "-7KQM-X4PT (8 random characters, no 0/O or 1/I). " : "") + "One code can give up to " + n(cr.max) + " tickets.</p>" +
    (M.err ? '<div class="err">' + esc(M.err) + "</div>" : "") +
    '<button class="b p" style="width:100%;margin-top:14px;height:42px"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Creating…" : shared ? "Create code" : "Create codes") + "</button></form>";
}
function readForm() {
  var f = M.form, v = function (id) { var e = $(id); return e ? e.value : ""; }, c = function (id) { var e = $(id); return !!(e && e.checked); };
  if (!$("f-coupon")) return f;
  Object.assign(f, { code: v("c-code"), count: v("c-count") || f.count, gTickets: c("g-t"), tickets: v("c-tickets"), gPlus: c("g-p"), plus_days: v("c-plus"), gStorage: c("g-s"), storage_gb: v("c-sgb"), storage_days: v("c-sdays"), ends: v("c-ends"), max_uses: v("c-max"), new_users_days: v("c-new"), campaign: v("c-camp") });
  return f;
}
var CERR = { bad_code: "Codes must be 4–20 letters or numbers.", code_taken: "That code already exists. Pick another.", no_reward: "Pick at least one thing the code gives.", bad_end: "The end date must be in the future.", too_many_tickets: "That’s more tickets than one code can give.", not_allowed: "Your role can’t create coupons." };
function createCoupon() {
  var f = readForm();
  var body = { kind: f.kind, campaign: f.campaign, tickets: f.gTickets ? Number(f.tickets) : 0, plus_days: f.gPlus ? Number(f.plus_days) : 0,
    storage_gb: f.gStorage ? Number(f.storage_gb) : 0, storage_days: f.gStorage ? Number(f.storage_days) : 0,
    new_users_days: f.new_users_days ? Number(f.new_users_days) : null, ends_at: f.ends ? new Date(f.ends + "T23:59:59").toISOString() : null };
  if (f.kind === "shared") { body.code = f.code; body.max_uses = f.max_uses ? Number(f.max_uses) : null; } else body.count = Number(f.count);
  M.busy = true; M.err = ""; render();
  api("coupon-create", body).then(function (j) { M.busy = false; M.created = { codes: j.codes, campaign: f.campaign }; M.form = Object.assign(M.form, { code: "", campaign: "" }); loadCoupons(); render(); })
    .catch(function (e) { M.busy = false; M.err = CERR[e && e.error] || "Couldn’t create the coupon (" + ((e && e.error) || "error") + ")."; render(); });
}
function csv() {
  var c = M.created; if (!c) return;
  saveCsv(proj().name + "-codes-" + new Date().toISOString().slice(0, 10), [["code", "campaign"]].concat(c.codes.map(function (x) { return [x, c.campaign || ""]; })));
}


/* ---------- notifications (admin-written, sent to the app and phones) ---------- */
var NF_LINKS = [["notifications", "Notifications page"], ["home", "Home"], ["new", "New check"], ["topup", "Top up / Plus"], ["inventory", "Inventory"], ["goals", "Goals"], ["url", "A web page…"]];
// A connector can list its own app's pages in "me" (links: [[value, label], …]); otherwise J@rd's pages are offered.
function nfLinks() { var m = me(); return m && m.links && m.links.length ? m.links : NF_LINKS; }
var NF_AUD = [["all", "Everyone"], ["plus", "Plus members"], ["free", "Free users"], ["country", "One country"], ["user", "One person"], ["users", "＋ Users"]];
// "me" can also say who a message can go to, how the user list filters, and whether pictures work: notify: { audiences, filters, images }.
function nfRules() { var c = (me() || {}).notify || {}; return { aud: c.audiences && c.audiences.length ? c.audiences : NF_AUD, uf: c.filters && c.filters.length ? c.filters : NF_UF, img: c.images !== false }; }
function nf() { var L = nfLinks(); if (!M.nf) M.nf = { title: "", body: "", link: L[0][0], url: "", aud: "all", audv: "", push: true, image: null, imgBusy: false, picked: {} }; if (!M.nf.picked) M.nf.picked = {}; if (M.nf.link !== "url" && !L.some(function (x) { return x[0] === M.nf.link; })) M.nf.link = L[0][0]; if (!nfRules().aud.some(function (x) { return x[0] === M.nf.aud; })) M.nf.aud = "all"; if (!nfRules().img) M.nf.image = null; return M.nf; }
function nfRead() {
  var f = nf(), v = function (id) { var e = $(id); return e ? e.value : null; };
  if (!$("f-notify")) return f;
  ["title", "body", "url", "audv"].forEach(function (k) { var x = v("nf-" + k); if (x != null) f[k] = x; });
  var lk = v("nf-link"); if (lk) f.link = lk;
  var pu = $("nf-push"); if (pu) f.push = pu.checked;
  return f;
}
function nfAudience() { var f = nf(); if (f.aud === "users") return { type: "users", value: Object.keys(f.picked) }; return { type: f.aud, value: f.aud === "country" ? f.audv.trim().toUpperCase() : f.aud === "user" ? f.audv.trim() : null }; }
function nfLink() { var f = nf(); return f.link === "url" ? f.url.trim() : f.link; }
var nfT = null;
function nfCount() {
  clearTimeout(nfT); var key = JSON.stringify(nfAudience());
  M.nfCnt = null; M.nfCntErr = false; nfCountShow();
  nfT = setTimeout(function () { api("broadcast-count", { audience: nfAudience() }).then(function (j) { if (JSON.stringify(nfAudience()) === key) { M.nfCnt = j; nfCountShow(); } }).catch(function () { M.nfCntErr = true; nfCountShow(); }); }, 350);
}
function nfCountTxt() { var c = M.nfCnt; if (nf().aud === "users" && !Object.keys(nf().picked).length) return "Pick people from the list"; return M.nfCntErr ? "Couldn’t count who gets this. Press Review and send to try again." : !c ? "Counting…" : c.count === 0 ? "No one matches yet" : n(c.count) + (c.count === 1 ? " person" : " people") + " · " + n(c.phones) + (c.phones === 1 ? " phone" : " phones") + " with alerts on"; }
function nfCountShow() { var e = $("nf-cnt"); if (e) e.textContent = nfCountTxt(); }
function nfPreview() {
  var f = nf(), t = f.title.trim() || "Your title", b = f.body.trim() || "Your message shows here.";
  var img = f.image ? '<img src="' + esc(f.image) + '" alt="" style="display:block;width:100%;max-height:150px;object-fit:cover;border-radius:12px;margin-top:8px">' : "";
  return '<span class="lab" style="margin-top:0">IN THE APP</span>' +
    '<div style="background:#1A0B5C;border-radius:18px;padding:14px;color:#fff;display:flex;gap:12px;align-items:flex-start"><span style="flex:none;width:36px;height:36px;border-radius:18px;background:#D4FF3A;color:#1A0B5C;display:flex;align-items:center;justify-content:center;font-size:15px">🔔</span>' +
    '<span style="flex:1;min-width:0"><b style="display:block;font-size:13.5px">' + esc(t) + '</b><span style="display:block;font-size:12.5px;color:rgba(255,255,255,.72);line-height:1.45;margin-top:2px;white-space:pre-wrap">' + esc(b) + "</span>" + img + '<span style="display:block;font-size:11px;color:rgba(255,255,255,.5);margin-top:6px">just now</span></span><span style="flex:none;width:8px;height:8px;border-radius:4px;background:#D4FF3A;margin-top:6px"></span></div>' +
    (f.push ? '<span class="lab">ON THE PHONE</span><div style="background:#F1EFF8;border-radius:18px;padding:12px 14px"><div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#6B6290"><span style="width:16px;height:16px;border-radius:5px;background:#5B2EFF;color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center">' + esc(proj().name.charAt(0)) + "</span>" + esc(proj().name) + ' · now</div>' +
      '<b style="display:block;font-size:13px;margin-top:6px">' + esc(t) + '</b><span style="display:block;font-size:12.5px;color:#3D3566;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">' + esc(b) + "</span>" + img + "</div>" +
      (!nfRules().img ? "" : '<p class="ks" style="margin:8px 0 0">Phones show the picture when the notification is expanded.</p>') : "");
}
function nfPrevShow() { var e = $("nf-prev"); if (e) e.innerHTML = nfPreview(); }
function vNotify() {
  var f = nf(), cm = canManage(), list = M.bc;
  var aud = nfRules().aud.map(function (x) { return '<button type="button" class="b' + (f.aud === x[0] ? " on" : "") + '" data-a="nf-aud" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("");
  var audIn = f.aud === "country" ? '<input class="in" id="nf-audv" maxlength="2" placeholder="Country code, e.g. MY" style="margin-top:8px;text-transform:uppercase;width:220px" value="' + esc(f.audv) + '">' : f.aud === "user" ? '<input class="in" id="nf-audv" type="email" placeholder="Their sign-in email" style="margin-top:8px" value="' + esc(f.audv) + '">' : "";
  var imgBox = f.image ? '<div style="position:relative;margin-top:2px"><img src="' + esc(f.image) + '" alt="Notification picture" style="display:block;width:100%;max-height:180px;object-fit:cover;border-radius:14px;border:1px solid #DDD6F5"><button type="button" class="b s" data-a="nf-img-del" style="position:absolute;top:8px;right:8px">Remove</button></div>'
    : '<label for="nf-file" class="nfdrop" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:110px;border:1.5px dashed #C9BFF0;border-radius:14px;background:#FAF9FE;cursor:pointer;color:#5B2EFF;font-weight:700;font-size:13px">' + (f.imgBusy ? "Uploading…" : "＋ Add a picture") + '<span class="ks" style="font-weight:500">JPG, PNG or WebP · resized to 1200 px</span></label>';
  var form = '<form class="card" id="f-notify" style="padding:20px"><b style="font-size:16px">New notification</b>' +
    '<label class="lab" for="nf-title">TITLE</label><input class="in" id="nf-title" maxlength="80" placeholder="e.g. Something new is here" value="' + esc(f.title) + '">' +
    '<label class="lab" for="nf-body">MESSAGE</label><textarea class="in" id="nf-body" maxlength="500" rows="4" placeholder="Keep it short. Phones show about two lines." style="height:auto;padding:10px 12px;resize:vertical;font:inherit">' + esc(f.body) + "</textarea>" +
    '<div class="ks" style="text-align:right"><span id="nf-len">' + f.body.length + "</span> / 500</div>" +
    (!nfRules().img ? "" : '<span class="lab">PICTURE (optional)</span>' + imgBox + '<input id="nf-file" type="file" accept="image/jpeg,image/png,image/webp" style="display:none">') +
    '<div class="row2"><div style="flex:1"><label class="lab" for="nf-link">TAPPING IT OPENS</label><select class="in" id="nf-link">' + nfLinks().map(function (x) { return '<option value="' + x[0] + '"' + (f.link === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></div></div>" +
    (f.link === "url" ? '<input class="in" id="nf-url" type="url" placeholder="https://aurocene.com/…" style="margin-top:8px" value="' + esc(f.url) + '">' : "") +
    '<span class="lab">SEND TO</span><div class="seg" style="flex-wrap:wrap">' + aud + "</div>" + audIn +
     (f.aud === "users" ? nfPicker() : "") + '<div class="ks" style="margin-top:8px" id="nf-cnt">' + nfCountTxt() + "</div>" +
    '<label class="chk" style="margin-top:12px"><input type="checkbox" id="nf-push"' + (f.push ? " checked" : "") + ">Also send to phones as a push alert" + (list && M.bcPush === false ? ' <span class="tag" style="margin-left:auto;background:#FFF1E0;color:#7A4400">phone alerts not set up</span>' : "") + "</label>" +
    (M.err ? '<div class="err">' + esc(M.err) + "</div>" : "") +
    (M.nfAsk ? '<div style="margin-top:14px;padding:14px;border-radius:14px;background:#F4F2FB"><b>Send to ' + (M.nfCnt ? n(M.nfCnt.count) : "?") + (M.nfCnt && M.nfCnt.count === 1 ? " person" : " people") + "?</b><div class=\"ks\" style=\"margin-top:2px\">It appears in their Notifications right away" + (f.push ? " and on phones with alerts on" : "") + ". You can recall it from the app later, but phone alerts already shown can’t be taken back.</div>" +
      '<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="b p" data-a="nf-send"' + (M.busy ? " disabled" : "") + ">" + (M.busy ? "Sending…" : "Yes, send it") + '</button><button type="button" class="b" data-a="nf-cancel">Cancel</button></div></div>'
      : '<button class="b p" style="width:100%;margin-top:14px;height:42px"' + (cm ? "" : " disabled") + ">" + (cm ? "Review and send" : "Only owners and admins can send") + "</button>") + "</form>";
  var rows = !list ? '<tr><td colspan="6" class="sub">Loading…</td></tr>' : !list.length ? '<tr><td colspan="6" class="sub">Nothing sent yet.</td></tr>' : list.map(function (b) {
    var a = b.audience || {}, al = a.type === "users" ? "Picked · " + n(String(a.value || "").split(",").filter(Boolean).length) : (nfRules().aud.concat(NF_AUD).filter(function (x) { return x[0] === a.type; })[0] || ["", a.type])[1] + (a.value ? " · " + a.value : "");
    var st = b.status === "recalled" ? '<span class="tag" style="background:#F1EFF8;color:#6B6290">Recalled</span>' : b.status === "sending" ? '<span class="tag" style="background:#FFF1E0;color:#7A4400">Sending</span>' : '<span class="tag done">Sent</span>';
    return "<tr><td>" + when(b.created_at) + '</td><td style="max-width:300px"><div style="display:flex;gap:10px;align-items:center">' + (b.image_url ? '<img src="' + esc(b.image_url) + '" alt="" style="width:40px;height:40px;border-radius:8px;object-fit:cover;flex:none">' : "") + '<span style="min-width:0"><b style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(b.title) + '</b><span class="ks" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(b.body) + "</span></span></div></td><td>" + esc(al) + "</td><td>" + n(b.recipients) + (b.opened != null && b.recipients ? ' <span class="ks">· ' + Math.round(b.opened / b.recipients * 100) + "% opened</span>" : "") + "</td><td>" + (b.push ? n(b.pushed) : "—") + "</td><td>" + st +
      (b.status === "sent" && cm ? ' <button class="b s r" data-a="nf-recall" data-id="' + b.id + '">Recall</button>' : "") + ' <button class="b s" data-a="nf-copy" data-id="' + b.id + '">Reuse</button></td></tr>';
  }).join("");
  return '<h1 class="h">Notifications</h1><div class="sub">Write an announcement and send it to ' + esc(proj().name) + ' users. It lands in their Notifications page and, if they allow it, on their phone.</div>' +
    '<div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap;margin-top:16px"><div style="flex:1;min-width:min(440px,100%);max-width:620px">' + form + '</div><div class="card" style="width:340px;max-width:100%;padding:20px;position:sticky;top:20px" id="nf-prev">' + nfPreview() + "</div></div>" +
    '<h2 style="font-size:16px;margin:26px 0 0">Sent</h2><div class="card" style="margin-top:10px;overflow:auto"><table class="tb"><tr><th>When</th><th>Notification</th><th>To</th><th>In the app</th><th>Phones</th><th><span class="vh">Actions</span></th></tr>' + rows + "</table></div>";
}

// "+ Users": search the user list and tick the people who should get it.
var NF_UF = [["all", "All"], ["plus", "Plus"], ["new", "New this week"]];
function nfLoadUsers() {
  var q = M.nfUq || "", fl = M.nfUf || "all", key = q + "|" + fl, keep = function () { var ae = document.activeElement; M.focus = ae && ae.id === "nf-uq" ? "nf-uq" : null; };
  M.nfUkey = key; if (!M.nfUsers || fl !== M.nfUfLast) { M.nfUsers = null; keep(); render(); } M.nfUfLast = fl;
  return api("users", { q: q, filter: fl }).then(function (j) { if (M.nfUkey === key) { M.nfUsers = j.users || []; keep(); render(); } }).catch(function (e) { authFail(e) || toast("Couldn’t load users."); });
}
function nfPicker() {
  var f = nf(), pk = f.picked, ids = Object.keys(pk), list = M.nfUsers;
  var chips = ids.length ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">' + ids.slice(0, 12).map(function (id) {
    return '<span class="tag" style="background:#EEE9FF;color:#3A1FA8;display:inline-flex;align-items:center;gap:6px;padding:4px 6px 4px 10px;font-size:12px">' + esc(pk[id]) + '<button type="button" data-a="nf-unpick" data-id="' + esc(id) + '" aria-label="Remove ' + esc(pk[id]) + '" style="border:0;background:#D9D0FF;color:#3A1FA8;width:18px;height:18px;border-radius:9px;cursor:pointer;font-size:11px;line-height:1">✕</button></span>';
  }).join("") + (ids.length > 12 ? '<span class="tag" style="background:#F1EFF8;color:#6B6290">+' + (ids.length - 12) + " more</span>" : "") + '<button type="button" class="b s" data-a="nf-pick-clear" style="margin-left:auto">Clear all</button></div>' : "";
  var shown = list || [], allOn = shown.length && shown.every(function (u) { return pk[u.id]; });
  var rows = !list ? '<div class="sub" style="padding:14px">Loading users…</div>' : !list.length ? '<div class="sub" style="padding:14px">No users match.</div>' : list.map(function (u) {
    var on = !!pk[u.id];
    return '<label class="nfu" style="display:flex;align-items:center;gap:10px;padding:9px 12px;border-top:1px solid #F1EEFA;cursor:pointer;background:' + (on ? "#F6F3FF" : "#fff") + '"><input type="checkbox" data-a="nf-pick" data-id="' + esc(u.id) + '" data-em="' + esc(u.email || "") + '"' + (on ? " checked" : "") + '>' +
      '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:' + (on ? 700 : 500) + '">' + esc(u.email || "(no email)") + '<code style="display:block;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:400;color:#6B6290">' + esc(u.id) + "</code></span>" +
      (u.plan && u.plan !== "Free" ? '<span class="tag" style="background:#EEE9FF;color:#5B2EFF">' + esc(u.plan) + "</span>" : u.plan === "" ? "" : '<span class="ks">Free</span>') + '<span class="ks" style="width:84px;text-align:right">' + ago(u.last_seen || u.last_sign_in_at) + "</span></label>";
  }).join("");
  return '<div style="margin-top:10px;border:1px solid #DDD6F5;border-radius:14px;overflow:hidden">' +
    '<div style="display:flex;gap:8px;align-items:center;padding:10px 12px;background:#FAF9FE"><input class="in" id="nf-uq" placeholder="Search email or user ID" value="' + esc(M.nfUq || "") + '" style="height:34px;flex:1">' +
    nfRules().uf.map(function (x) { return '<button type="button" class="b s' + ((M.nfUf || "all") === x[0] ? " on" : "") + '" data-a="nf-uf" data-v="' + x[0] + '"' + ((M.nfUf || "all") === x[0] ? ' style="background:#5B2EFF;color:#fff;border-color:#5B2EFF"' : "") + ">" + x[1] + "</button>"; }).join("") + "</div>" +
    '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-top:1px solid #F1EEFA"><span class="ks"><b style="color:#1A0B5C">' + n(ids.length) + " selected</b>" + (list ? " · " + n(list.length) + " shown" + (list.length >= 300 ? " (newest 300, search to narrow)" : "") : "") + "</span>" +
    (list && list.length ? '<button type="button" class="b s" data-a="nf-pick-all" data-on="' + (allOn ? 0 : 1) + '">' + (allOn ? "Unselect shown" : "Select all shown") + "</button>" : "") + "</div>" +
    '<div style="max-height:280px;overflow:auto">' + rows + "</div></div>" + chips;
}
function loadBroadcasts() { return api("broadcasts").then(function (j) { M.bc = j.broadcasts || []; M.bcPush = j.push_ready; render(); }).catch(failed("Couldn’t load sent notifications.", loadBroadcasts, "notify")); }
var NFERR = { no_title: "Add a title.", bad_audience: "Check who it goes to: a 2-letter country code or a full email.", bad_link: "Web links must start with https://", bad_image: "That picture didn’t upload. Try another.", not_allowed: "Your role can’t send notifications." };
function nfAsk() {
  var f = nfRead(); M.err = "";
  if (!f.title.trim()) M.err = NFERR.no_title;
  else if (f.link === "url" && !/^https:\/\/\S+\.\S+/.test(f.url.trim())) M.err = NFERR.bad_link;
  else if (f.aud === "country" && !/^[A-Za-z]{2}$/.test(f.audv.trim())) M.err = NFERR.bad_audience;
  else if (f.aud === "user" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.audv.trim())) M.err = NFERR.bad_audience;
  else if (f.aud === "users" && !Object.keys(f.picked).length) M.err = "Pick at least one person.";
  else if (f.imgBusy) M.err = "Wait for the picture to finish uploading.";
  else if (!M.nfCnt) { M.err = M.nfCntErr ? "Couldn’t count who gets this. Counting again now." : "Still counting who gets this. Try again in a moment."; if (M.nfCntErr) nfCount(); }
  else if (M.nfCnt.count === 0) M.err = "No one matches this audience.";
  else M.nfAsk = true;
  render();
}
function nfSend() {
  var f = nfRead(); M.busy = true; render();
  api("broadcast-send", { title: f.title, body: f.body, image_url: f.image, link: nfLink(), audience: nfAudience(), push: f.push }).then(function (j) {
    M.busy = false; M.nfAsk = false; M.nf = null; nf().aud = f.aud; nf().audv = f.audv; nf().picked = f.picked;
    toast("Sent to " + n(j.recipients) + (j.recipients === 1 ? " person" : " people") + (f.push ? " · " + n(j.pushed) + " phone alerts" : "") + ".");
    loadBroadcasts(); render();
  }).catch(function (e) { M.busy = false; M.nfAsk = false; M.err = NFERR[e && e.error] || (e && (e.error === "timeout" || e.error === "unreachable") ? "No answer from the server, so it may or may not have been sent. Check the Sent list below before trying again." : "Couldn’t send it (" + ((e && e.error) || "error") + ")."); loadBroadcasts(); render(); });
}
// Shrinks the picture in the browser (longest side 1200 px, JPEG) before uploading, so phones load it fast.
function nfImage(file) {
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast("Use a JPG, PNG or WebP picture."); return; }
  var f = nf(); nfRead(); f.imgBusy = true; render();
  var img = new Image(), url = URL.createObjectURL(file);
  img.onload = function () {
    var k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    api("broadcast-image", { data: c.toDataURL("image/jpeg", 0.85) }).then(function (j) { f.imgBusy = false; f.image = j.url; render(); })
      .catch(function (e) { f.imgBusy = false; render(); toast(e && e.error === "too_large" ? "That picture is too big." : "Couldn’t upload the picture."); });
  };
  img.onerror = function () { f.imgBusy = false; URL.revokeObjectURL(url); render(); toast("Couldn’t read that picture."); };
  img.src = url;
}

/* ---------- key monitoring ---------- */
// Health of the secret keys the server holds, plus a schedule of every key's dates. Key values are never shown or stored here.
var KCHECKS = [["", "No automatic check"], ["anthropic_api", "Anthropic API key"], ["anthropic_admin", "Anthropic Admin key"], ["fcm", "Firebase service account"], ["supabase_secret", "Supabase secret key"], ["cron", "Scheduled jobs token"]];
var KST = { ok: ["#DDF7C8", "#1F5C08", "Working"], warn: ["#FFF1E0", "#7A4400", "Check"], fail: ["#FFE3DE", "#8A1C0A", "Not working"] };
function loadKeys(refresh) {
  M.kbusy = !!refresh; if (refresh) render();
  return api("keys", { refresh: !!refresh }).then(function (j) { M.keys = j.keys || []; M.khealth = j.health || null; M.ksched = j.schedule !== false; M.kdue = j.due || []; M.kbusy = false; render(); })
    .catch(function (e) { M.kbusy = false; failed("Couldn’t load keys.", function () { loadKeys(); }, "keys")(e); });
}
function kNext(k) {
  var c = [];
  if (k.expires_on) c.push([k.expires_on, "Expires"]);
  var base = k.last_rotated || k.created_on;
  if (k.rotate_months && base) { var d = new Date(base + "T00:00:00Z"), dom = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + Number(k.rotate_months)); if (d.getUTCDate() !== dom) d.setUTCDate(0); c.push([d.toISOString().slice(0, 10), "Replace"]); }
  c.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  return c[0] || null;
}
function kDays(ymd) { var t = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z"); return Math.round((Date.parse(ymd + "T00:00:00Z") - t) / 864e5); }
function kDueTag(k) {
  var nx = kNext(k);
  if (!nx) return '<span class="tag" style="background:#F1EFF8;color:#6B6290">' + (k.rotate_months || k.expires_on ? "Add a start date" : "Only if leaked") + "</span>";
  var d = kDays(nx[0]), bg = d < 0 ? ["#FFE3DE", "#8A1C0A"] : d <= 14 ? ["#FFF1E0", "#7A4400"] : ["#DDF7C8", "#1F5C08"];
  var txt = d < 0 ? nx[1] + " overdue by " + (-d) + " day" + (d === -1 ? "" : "s") : d === 0 ? nx[1] + " today" : nx[1] + " in " + d + " day" + (d === 1 ? "" : "s");
  return '<span class="tag" style="background:' + bg[0] + ";color:" + bg[1] + '">' + esc(txt) + '</span><div class="ks" style="margin-top:3px">' + day(nx[0] + "T00:00:00Z") + "</div>";
}
function kHealthCard() {
  var h = M.khealth;
  if (h && !h.checks.length) return '<div class="card"><b style="font-size:16px">Key health</b><p class="ks" style="margin:6px 0 0">' + esc(proj().name) + "’s connector doesn’t test keys automatically yet. Use the schedule below to track expiry and replacement dates.</p></div>";
  var rows = !h ? '<div class="sub" style="margin-top:10px">Checking…</div>' : h.checks.map(function (c) {
    var st = KST[c.status] || KST.warn, info = c.info;
    var extra = info ? '<div class="ks" style="margin-top:2px">In Anthropic: “' + esc(info.name || "unnamed") + "”" + (info.hint ? " · " + esc(info.hint) : "") + (info.created_at ? " · created " + day(info.created_at) : "") + " · " + (info.expires_at ? "<b>expires " + day(info.expires_at) + "</b>" : "no expiry date") + "</div>" : "";
    return '<div style="display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-top:1px solid #F1EEFA"><span aria-hidden="true" style="flex:none;width:10px;height:10px;border-radius:5px;margin-top:5px;background:' + st[1] + '"></span>' +
      '<div style="flex:1;min-width:0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>' + esc(c.label) + '</b><span class="tag" style="background:' + st[0] + ";color:" + st[1] + '">' + st[2] + '</span></div><div class="ks" style="margin-top:2px">' + esc(c.what) + " · " + esc(c.detail) + "</div>" + extra + "</div></div>";
  }).join("");
  return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><b style="font-size:16px">Key health</b><div class="ks" style="margin-top:2px">' + (h ? "Checked " + ago(h.at) + (M.ksched ? " · checks again every morning at 9:13 and tells admins if something breaks" : " · a broken key also shows on Overview") : "") + '</div></div><button class="b s" data-a="keys-check"' + (M.kbusy ? " disabled" : "") + ">" + (M.kbusy ? "Checking…" : "Check now") + "</button></div>" + rows +
    (!M.ksched ? "" : '<div class="ks" style="margin-top:10px">Brevo and the auto-deploy token can’t be tested from here. If sign-up emails stop arriving or a GitHub deploy fails, check those first.</div>') + "</div>";
}
function kApps() { var seen = {}; ["Cuidella", "Moreeh", "Aurocene website"].concat((M.keys || []).map(function (k) { return k.app; })).forEach(function (a) { if (a) seen[a] = 1; }); return Object.keys(seen); }
function kForm() {
  var k = M.kedit; if (!k) return "";
  function f(id, label, val, type, ph, extra) { return '<div style="flex:1;min-width:180px"><label class="lab" for="kf-' + id + '">' + label + '</label><input class="in" id="kf-' + id + '" type="' + (type || "text") + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ' value="' + esc(val == null ? "" : val) + '"' + (extra || "") + "></div>"; }
  return '<form class="card" id="f-key" style="margin-top:14px;border:2px solid #5B2EFF"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">' + (k.id ? "Edit key" : "Add a key") + '</b><button type="button" class="b s" data-a="key-cancel">Cancel</button></div>' +
    '<div class="err" style="margin-top:10px;background:#FFF1E0;color:#7A4400;border:0">Only the key’s details go here: never paste the key itself.</div>' +
    '<div class="row2" style="display:flex;gap:12px;flex-wrap:wrap">' + f("app", "APP", k.app || "Cuidella", "text", "e.g. Cuidella", ' maxlength="60" list="kf-apps"') + '<datalist id="kf-apps">' + kApps().map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>" + f("name", "KEY NAME", k.name, "text", "e.g. Anthropic API key", ' maxlength="80" required') + f("service", "SERVICE", k.service, "text", "e.g. Anthropic", ' maxlength="60"') + "</div>" +
    '<div style="display:flex;gap:12px;flex-wrap:wrap">' + f("stored_in", "WHERE IT’S STORED", k.stored_in, "text", "e.g. Supabase secret ANTHROPIC_API_KEY", ' maxlength="160"') + f("purpose", "WHAT IT DOES", k.purpose, "text", "e.g. Runs AI checks", ' maxlength="200"') + "</div>" +
    '<div style="display:flex;gap:12px;flex-wrap:wrap">' + f("created_on", "CREATED ON", k.created_on, "date") + f("expires_on", "EXPIRES ON (if any)", k.expires_on, "date") + f("last_rotated", "LAST REPLACED", k.last_rotated, "date") +
    '<div style="flex:1;min-width:160px"><label class="lab" for="kf-rotate">REPLACE EVERY</label><select class="in" id="kf-rotate"><option value="">Only if leaked</option>' + [1, 3, 6, 12, 24].map(function (m) { return '<option value="' + m + '"' + (Number(k.rotate_months) === m ? " selected" : "") + ">" + (m === 1 ? "month" : m === 12 ? "year" : m === 24 ? "2 years" : m + " months") + "</option>"; }).join("") + "</select></div></div>" +
    '<div style="display:flex;gap:12px;flex-wrap:wrap">' + f("console_url", "WHERE TO MANAGE IT (link)", k.console_url, "url", "https://…", ' maxlength="300"') +
    '<div style="flex:1;min-width:180px"><label class="lab" for="kf-check">AUTOMATIC CHECK</label><select class="in" id="kf-check">' + KCHECKS.map(function (c) { return '<option value="' + c[0] + '"' + ((k.health_check || "") === c[0] ? " selected" : "") + ">" + c[1] + "</option>"; }).join("") + "</select></div></div>" +
    '<label class="lab" for="kf-notes">NOTES</label><textarea class="in" id="kf-notes" rows="2" maxlength="600" style="height:auto;padding:10px 12px;font:inherit;resize:vertical">' + esc(k.notes || "") + "</textarea>" +
    (M.err ? '<div class="err">' + esc(M.err) + "</div>" : "") +
    '<button class="b p" style="margin-top:14px;height:40px;padding:0 22px">' + (k.id ? "Save changes" : "Add key") + "</button></form>";
}
function vKeys() {
  var list = M.keys, cm = canManage(), due = M.kdue || [];
  var health = M.khealth ? M.khealth.checks : [];
  var rows = !list ? '<tr><td colspan="8" class="sub">Loading…</td></tr>' : !list.length ? '<tr><td colspan="8" class="sub">No keys yet. Add the first one.</td></tr>' : list.map(function (k) {
    var hc = k.health_check && health.filter(function (c) { return c.id === k.health_check; })[0], st = hc ? KST[hc.status] || KST.warn : null;
    return '<tr><td><span class="tag" style="background:#EEE9FF;color:#3A1FA8;white-space:nowrap">' + esc(k.app || "—") + '</span></td><td style="max-width:280px;white-space:normal"><div style="display:flex;gap:8px;align-items:center">' + (st ? '<span title="' + esc(st[2]) + '" aria-label="' + esc(st[2]) + '" style="flex:none;width:9px;height:9px;border-radius:5px;background:' + st[1] + '"></span>' : '<span style="flex:none;width:9px"></span>') + "<b>" + esc(k.name) + '</b></div><div class="ks" style="margin-left:17px">' + esc([k.service, k.purpose].filter(Boolean).join(" · ")) + "</div>" +
      (k.notes ? '<div class="ks" style="margin-left:17px;margin-top:2px;color:#6B6290">' + esc(k.notes) + "</div>" : "") + '</td><td class="ks" style="max-width:190px;white-space:normal;overflow-wrap:anywhere">' + esc(k.stored_in || "—") + (k.console_url ? '<div><a href="' + esc(k.console_url) + '" target="_blank" rel="noopener">Manage ↗</a></div>' : "") +
      "</td><td>" + (k.created_on ? day(k.created_on + "T00:00:00Z") : '<span class="ks">—</span>') + (k.last_rotated && k.last_rotated !== k.created_on ? '<div class="ks">replaced ' + day(k.last_rotated + "T00:00:00Z") + "</div>" : "") + "</td><td>" + (k.expires_on ? day(k.expires_on + "T00:00:00Z") : '<span class="ks">Never</span>') +
      '</td><td class="ks">' + (k.rotate_months ? "every " + (k.rotate_months === 12 ? "year" : k.rotate_months === 24 ? "2 years" : k.rotate_months + " month" + (k.rotate_months === 1 ? "" : "s")) : "only if leaked") + "</td><td>" + kDueTag(k) + "</td>" +
      '<td style="text-align:right">' + (cm ? '<div style="display:flex;flex-direction:column;gap:4px;align-items:stretch;min-width:118px"><button class="b s" data-a="key-rotated" data-id="' + esc(k.id) + '" title="I replaced this key today">Replaced today</button><div style="display:flex;gap:4px"><button class="b s" style="flex:1" data-a="key-edit" data-id="' + esc(k.id) + '">Edit</button><button class="b s r" style="flex:1" data-a="key-del" data-id="' + esc(k.id) + '" aria-label="Delete ' + esc(k.name) + '">Delete</button></div></div>' : "") + "</td></tr>";
  }).join("");
  var banner = due.length ? '<div class="card" style="margin-top:14px;border-left:4px solid ' + (due.some(function (d) { return d.overdue; }) ? "#B3261E" : "#E08A00") + '"><b>' + due.length + " key" + (due.length === 1 ? " needs" : "s need") + " attention</b>" + due.map(function (d) { return '<div class="ks" style="margin-top:3px">' + esc((d.app ? d.app + " · " : "") + d.name) + ": " + esc(d.why) + " " + (d.overdue ? "was due " : "on ") + day(d.due + "T00:00:00Z") + "</div>"; }).join("") + "</div>" : "";
  return '<h1 class="h">Key monitoring</h1><div class="sub">Whether ' + esc(proj().name) + '’s secret keys work' + (M.khealth && !M.ksched ? "" : ", and when each one expires or should be replaced") + '. Key values are never shown or stored here.</div>' +
    '<div style="margin-top:16px">' + kHealthCard() + "</div>" + (M.khealth && !M.ksched ? '<div class="card" style="margin-top:14px"><b>Expiry dates</b><p class="ks" style="margin:6px 0 0">These are kept in one list for all apps. Open ' + esc(proj("home").name) + ' → Key monitoring and choose “' + esc(proj().name) + '” as the app.</p></div>' : banner +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:24px"><h2 style="font-size:16px;margin:0">Key schedule</h2>' + (cm ? '<button class="b p" data-a="key-add">＋ Add key</button>' : "") + "</div>" + kForm() +
    '<div class="card" style="margin-top:10px;overflow:auto"><table class="tb"><tr><th>App</th><th>Key</th><th>Stored in</th><th>Created</th><th>Expires</th><th>Replace</th><th>Next due</th><th><span class="vh">Actions</span></th></tr>' + rows + "</table></div>" +
    '<div class="ks" style="margin-top:8px">“Replaced today” sets today as the new start date and asks for the new key’s expiry date. Moreeh tells admins by notification 14 days before a key is due.</div>');
}
function keyRead() {
  function v(id) { var e = $("kf-" + id); return e ? e.value.trim() : ""; }
  return { id: M.kedit && M.kedit.id, app: v("app"), name: v("name"), service: v("service"), stored_in: v("stored_in"), purpose: v("purpose"), created_on: v("created_on"), expires_on: v("expires_on"), last_rotated: v("last_rotated"), rotate_months: v("rotate"), console_url: v("console_url"), health_check: v("check"), notes: ($("kf-notes") || {}).value || "" };
}
var KERR = { no_name: "Give the key a name.", looks_like_key: "That looks like an actual key. Only add its details, never the key itself.", bad_url: "The link must start with https://", not_allowed: "Only owners and admins can change keys." };
function keySave() {
  var k = keyRead(); M.err = "";
  if (!k.name) { M.err = KERR.no_name; render(); return; }
  if ([k.app, k.name, k.service, k.stored_in, k.purpose, k.notes, k.console_url].some(function (x) { return /(sk-ant-|sb_secret_|eyJ[A-Za-z0-9_-]{20,}|-----BEGIN|xkeysib-|xsmtpsib-|AIza[0-9A-Za-z_-]{20,})/.test(String(x || "")); })) { M.err = KERR.looks_like_key; M.kedit = k; render(); return; }
  api("key-save", { key: k }).then(function () { M.kedit = null; toast("Saved."); loadKeys(); }).catch(function (e) { M.err = KERR[e && e.error] || "Couldn’t save."; M.kedit = k; render(); });
}

/* ---------- generic pages (apps other than Cuidella) ---------- */
// Connectors that say ui: "generic" send their pages as data: kpis plus sections (bars, table, chart, list, form).
// Moreeh draws them here, so a new app gets Users, Insights, Finance and Support pages without app-specific code in Moreeh.
// me.native lists pages that use Moreeh's own layout instead (for example Support with replies).
function gen(p) { var m = me(); return !!(m && m.ui === "generic" && !(p && (m.native || []).indexOf(p) >= 0)); }
var GEN_PAGES = ["insights", "finance", "users", "support", "safety"];
function loadGen(p, keep) {
  M.gen = M.gen || {}; if (!keep) M.gen[p] = null; render();
  var g = M.gq || {}, body = p === "users" ? { q: g.q || "", filter: g.filter || "all" } : p === "support" || p === "safety" ? { status: (g.st && g.st[p]) || "open" } : { days: g.days || 30 };
  return api(p, body).then(function (j) { M.gen[p] = j; render(); }).catch(failed("Couldn’t load this page.", function () { loadGen(p, keep); }, p));
}
function gTag(t) { if (!t) return ""; var c = { good: ["#DDF7C8", "#1F5C08"], bad: ["#FFE3DE", "#8A1C0A"], warn: ["#FFF1E0", "#7A4400"] }[t.tone] || ["#F1EFF8", "#3D3566"]; return '<span class="tag" style="background:' + c[0] + ";color:" + c[1] + '">' + esc(t.tag) + "</span>"; }
function gCell(c) {
  if (c && typeof c === "object") { if (c.id) return uidCell(c.id); if (c.tag) return gTag(c); }
  return esc(c == null ? "—" : c);
}
function gKpis(kpis) {
  if (!kpis || !kpis.length) return "";
  return '<div class="kpis" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">' + kpis.map(function (k) { return kcard(k.label, esc(k.value), k.sub, k.tone, k.page ? { p: k.page } : null); }).join("") + "</div>";
}
function gSection(s, i) {
  var head = '<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline"><b>' + esc(s.title || "") + '</b><span class="ks">' + esc(s.note || "") + "</span></div>";
  if (s.type === "chart") return barChart(s.title, s.note, s.points || []) || '<div class="card">' + head + '<p class="ks">No data yet.</p></div>';
  if (s.type === "bars") {
    var it = s.items || [], mx = Math.max.apply(null, it.map(function (x) { return Number(x.value) || 0; }).concat([1]));
    return '<div class="card">' + head + (it.length ? it.map(function (x) { var pc = Math.round((Number(x.value) || 0) / mx * 100); return '<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:13px"><span>' + esc(x.label) + '</span><b style="text-align:right">' + esc(x.text != null ? x.text : n(x.value)) + '</b></div><div style="height:6px;border-radius:3px;background:#EEE9FF;margin-top:4px"><div style="height:6px;border-radius:3px;background:#5B2EFF;width:' + pc + '%"></div></div></div>'; }).join("") : '<p class="ks">No data yet.</p>') + "</div>";
  }
  if (s.type === "table") {
    return '<div class="card" style="overflow:auto">' + head + ((s.rows || []).length ? '<table class="tb" style="margin-top:6px"><tr>' + s.columns.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr>" + s.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + gCell(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>" : '<p class="ks">' + esc(s.empty || "No data yet.") + "</p>") + "</div>";
  }
  if (s.type === "list") {
    return '<div class="card">' + head + ((s.items || []).length ? s.items.map(function (x) { return '<div style="padding:10px 0;border-top:1px solid #F1EEFA"><b style="font-size:13px">' + esc(x.title || "") + '</b><div style="font-size:13px;white-space:pre-wrap;margin-top:2px">' + esc(x.text || "") + '</div><div class="ks" style="margin-top:2px">' + esc(x.sub || "") + "</div></div>"; }).join("") : '<p class="ks">' + esc(s.empty || "Nothing yet.") + "</p>") + "</div>";
  }
  if (s.type === "form") {
    return '<form class="card gform" data-action="' + esc(s.action) + '">' + head + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px">' + (s.fields || []).map(function (f) { return '<div style="flex:1;min-width:150px"><label class="lab" for="gf-' + i + "-" + esc(f.key) + '">' + esc(String(f.label).toUpperCase()) + '</label><input class="in" id="gf-' + i + "-" + esc(f.key) + '" name="' + esc(f.key) + '" type="' + (f.type || "text") + '"' + (f.step ? ' step="' + esc(f.step) + '"' : "") + ' value="' + esc(f.value == null ? "" : f.value) + '"></div>'; }).join("") + "</div>" +
      (canManage() ? '<button class="b p" style="margin-top:12px">' + esc(s.button || "Save") + "</button>" : '<p class="ks">Only owners and admins can change this.</p>') + "</form>";
  }
  return "";
}
function gSections(secs) {
  if (!secs || !secs.length) return "";
  return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;margin-top:14px;align-items:start">' + secs.map(gSection).join("") + "</div>";
}
function vGen(p) {
  var g = M.gen && M.gen[p], names = { insights: "Insights", finance: "Finance", users: "Users", support: "Support", safety: "Safety review" };
  if (p === "users" && M.gu) return vGenUser();
  if (!g) return '<h1 class="h">' + names[p] + '</h1><p class="sub">Loading…</p>';
  var h = '<h1 class="h">' + esc(g.title || names[p]) + '</h1><div class="sub">' + esc(g.subtitle || "") + "</div>" + gKpis(g.kpis);
  if (p === "insights" || p === "finance") {
    h += '<div class="seg" style="margin-top:14px">' + [7, 30, 90, 365].map(function (d) { return '<button type="button" class="b' + ((M.gq && M.gq.days || 30) === d ? " on" : "") + '" data-a="g-days" data-v="' + d + '">' + (d === 365 ? "Year" : d + " days") + "</button>"; }).join("") + "</div>";
  }
  if (p === "users") {
    var q = M.gq || {};
    h += '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><form id="f-gq" style="flex:1;min-width:260px;display:flex;gap:8px"><input class="in" id="gq" placeholder="Email, name or user ID" value="' + esc(q.q || "") + '"><button class="b p">Search</button></form><div class="seg">' +
      (g.filters || []).map(function (f) { return '<button type="button" class="b' + ((q.filter || "all") === f[0] ? " on" : "") + '" data-a="g-filter" data-v="' + esc(f[0]) + '">' + esc(f[1]) + "</button>"; }).join("") + "</div></div>" +
      '<div class="card" style="margin-top:14px;overflow:auto"><table class="tb"><tr>' + (g.columns || []).map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr>" +
      ((g.rows || []).length ? g.rows.map(function (r) { return '<tr class="rowl" data-a="g-open" data-id="' + esc(r.id) + '" tabindex="0">' + r.cells.map(function (c, i) { return "<td>" + (i === 0 ? "<b>" + gCell(c) + "</b>" : gCell(c)) + "</td>"; }).join("") + "</tr>"; }).join("") : '<tr><td colspan="' + (g.columns || []).length + '" class="sub">No users match.</td></tr>') + "</table></div>";
  }
  if (g.item_action) {
    var qs = (M.gq && M.gq.st && M.gq.st[p]) || "open";
    h += '<div class="seg" style="margin-top:14px;flex-wrap:wrap">' + (g.tabs || []).map(function (t) { return '<button type="button" class="b' + (qs === t[0] ? " on" : "") + '" data-a="g-status" data-v="' + esc(t[0]) + '">' + esc(t[1]) + (t[2] != null ? " · " + n(t[2]) : "") + "</button>"; }).join("") + "</div>" +
      '<div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">' + ((g.items || []).length ? g.items.map(function (x) {
        return '<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>' + esc(x.title || "") + "</b>" + (x.tags || []).map(gTag).join(" ") + '<span style="flex:1"></span><span class="ks">' + when(x.at) + "</span></div>" +
          '<div class="ks" style="margin-top:4px">' + esc(x.email || "") + (x.user_id ? ' · <button type="button" data-a="g-open-user" data-id="' + esc(x.user_id) + '" style="border:0;background:none;padding:0;color:#5B2EFF;font:inherit;font-weight:700;cursor:pointer">Open user →</button>' : "") + "</div>" +
          (x.text ? '<div style="white-space:pre-wrap;margin-top:6px;font-size:13px">' + esc(x.text) + "</div>" : "") +
          ((x.actions || []).length ? '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' + x.actions.map(function (a) { return '<button class="b s' + (a.tone === "bad" ? " r" : "") + '" data-a="g-item-act" data-id="' + esc(x.id) + '" data-op="' + esc(a.op) + '">' + esc(a.label) + "</button>"; }).join("") + "</div>" : "") + "</div>";
      }).join("") : '<div class="card"><p class="sub" style="margin:0">Nothing here.</p></div>') + "</div>";
  }
  if (p === "support" && !g.item_action) {
    var st = (M.gq && M.gq.st && M.gq.st.support) || "open";
    h += '<div class="seg" style="margin-top:14px;flex-wrap:wrap">' + (g.tabs || []).map(function (t) { return '<button type="button" class="b' + (st === t[0] ? " on" : "") + '" data-a="g-status" data-v="' + esc(t[0]) + '">' + esc(t[1]) + (t[2] != null ? " · " + n(t[2]) : "") + "</button>"; }).join("") + "</div>" +
      '<div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">' + ((g.items || []).length ? g.items.map(function (x) {
        return '<div class="card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>' + esc(x.email) + '</b><span class="ks">' + when(x.at) + '</span><span style="flex:1"></span>' +
          '<select class="in g-st" aria-label="Report status" data-id="' + esc(x.id) + '" style="height:30px;width:auto;padding:0 8px"' + (canManage() || role() === "support" ? "" : " disabled") + ">" + (g.status_options || []).map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === x.status ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></div>" +
          '<div style="white-space:pre-wrap;margin-top:8px">' + esc(x.text) + "</div>" +
          '<form class="g-note" data-id="' + esc(x.id) + '" style="display:flex;gap:8px;margin-top:10px"><input class="in" name="note" placeholder="Internal note (only admins see it)" value="' + esc(x.note || "") + '" maxlength="2000"><button class="b s">Save note</button></form>' +
          (x.user_id ? '<div class="ks" style="margin-top:6px"><button type="button" data-a="g-open-user" data-id="' + esc(x.user_id) + '" style="border:0;background:none;padding:0;color:#5B2EFF;font:inherit;font-weight:700;cursor:pointer">Open this user →</button></div>' : "") + "</div>";
      }).join("") : '<div class="card"><p class="sub" style="margin:0">No reports here.</p></div>') + "</div>";
  }
  return h + gSections(g.sections);
}
function vGenUser() {
  var u = M.gu;
  var back = '<button class="b" data-a="g-back">← All users</button>';
  if (u.loading) return back + '<p class="sub" style="margin-top:14px">Loading…</p>';
  var acts = (u.actions || []).map(function (a) { return '<button class="b s' + (a.tone === "bad" ? " r" : "") + '" data-a="g-act" data-op="' + esc(a.op) + '">' + esc(a.label) + "</button>"; }).join(" ");
  // An app that keeps no notes about people sends notes: null.
  var notes = u.notes === null ? "" : '<div class="card"><b>Admin notes</b><form id="f-gnote" style="display:flex;gap:8px;margin-top:8px"><input class="in" id="gnote" placeholder="Add a note (only admins see it)" maxlength="2000"><button class="b p">Add</button></form>' +
    ((u.notes || []).length ? u.notes.map(function (x) { return '<div style="padding:8px 0;border-top:1px solid #F1EEFA;margin-top:8px"><div style="white-space:pre-wrap;font-size:13px">' + esc(x.note) + '</div><div class="ks">' + when(x.at) + (x.by ? " · " + esc(x.by) : "") + "</div></div>"; }).join("") : '<p class="ks" style="margin-top:8px">No notes yet.</p>') + "</div>";
  return back + '<h1 class="h" style="margin-top:14px">' + esc(u.title) + " " + (u.tags || []).map(gTag).join(" ") + '</h1><div class="sub">' + esc(u.subtitle || "") + " · User ID " + uidCell(u.id) + "</div>" +
    (acts ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' + acts + "</div>" : "") + gKpis(u.kpis) + gSections(u.sections) + '<div style="margin-top:14px;max-width:720px">' + notes + "</div>";
}
function gOpenUser(id) { M.page = "users"; M.fail = null; if (!M.gu || M.gu.id !== id) M.gu = { loading: true, id: id }; render(); return api("user", { id: id }).then(function (j) { M.gu = j; render(); }).catch(failed("Couldn’t open this user.", function () { gOpenUser(id); }, "users")); }

/* ---------- audit ---------- */
var ACT = { "ai.settings": "Changed AI budgets / ticket price", "finance.settings": "Changed finance settings", "user.add_tickets": "Added tickets", "user.remove_tickets": "Removed tickets", "user.give_plus": "Gave Cuidella Plus", "user.end_plus": "Ended Cuidella Plus", "user.hold": "Paused checks", "user.unhold": "Lifted hold", "user.suspend": "Suspended account", "user.unsuspend": "Unsuspended account", "user.reset_login": "Sent password reset", "user.note": "Added note", "user.delete": "Deleted account",
  "safety.clear": "Cleared safety hold", "safety.ask": "Asked user about a photo", "safety.suspend_report": "Suspended after safety review", "support.reply": "Replied to support", "support.note": "Internal support note", "support.status": "Changed support status", "coupon.create": "Created coupon", "coupon.on": "Switched coupon on", "coupon.off": "Switched coupon off", "notify.send": "Sent a notification", "safety.review": "Reviewed a safety case", "support.reply_failed": "Support reply failed", "report.status": "Changed a report’s status", "key.add": "Added a key to the schedule", "key.update": "Edited a key in the schedule", "key.delete": "Deleted a key from the schedule", "key.rotated": "Marked a key as replaced", "report.refund": "Refunded a reported check", "notify.recall": "Recalled a notification", "project.add": "Added project", "project.update": "Edited project", "project.remove": "Removed project" };
function vAudit() {
  var a = M.audit, myId = M.uid && M.uid[M.cur];
  return '<h1 class="h">Audit log</h1><div class="sub">Every admin action in ' + esc(proj().name) + (a && a.length >= 100 ? ", newest first. Showing the latest 100." : ", newest first.") + '</div><div class="card" style="margin-top:16px;overflow:auto"><table class="tb"><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr>' +
    (!a ? '<tr><td colspan="4" class="sub">Loading…</td></tr>' : !a.length ? '<tr><td colspan="4" class="sub">Nothing yet.</td></tr>' : a.map(function (x) {
      var d = x.detail || {};
      return "<tr><td>" + when(x.created_at) + "</td><td>" + (d.admin_email || d.by ? esc(d.admin_email || d.by) : x.admin_id && x.admin_id === myId ? "You" : esc(String(x.admin_id || "").slice(0, 8))) + "</td><td>" + esc(ACT[x.action] || x.action) + '</td><td class="ks">' + esc([d.email, d.name, d.title, d.recipients != null ? n(d.recipients) + " people" : "", d.campaign, d.codes ? d.codes + " code(s)" : "", d.tickets ? "+" + d.tickets + " ◆" : "", d.n ? (d.n > 0 ? "+" : "") + d.n + " ◆" : "", d.plus_days ? d.plus_days + " d Plus" : "", d.days ? d.days + " d Plus" : "", d.status, d.reason, d.note].filter(Boolean).join(" · ")) + "</td></tr>";
    }).join("")) + "</table></div>";
}

/* ---------- shared bits for the ops pages ---------- */
function role() { return (me() || {}).role || ""; }
function isOwner() { return role() === "owner"; }
function canManage() { return role() === "owner" || role() === "admin"; }
function ago(iso) { if (!iso) return "—"; var s = (Date.now() - Date.parse(iso)) / 1000; if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago"; var d = Math.floor(s / 86400); return d === 1 ? "yesterday" : d < 30 ? d + " days ago" : day(iso); }
function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
function barChart(title, note, pd, color) {
  if (!pd || !pd.length) return "";
  var mx = Math.max.apply(null, pd.map(function (d) { return d.value; }).concat([1])), W = 40, H = 120;
  var bars = pd.map(function (d, i) { var h = Math.max(2, d.value / mx * H); return '<rect x="' + (i * W) + '" y="' + (H - h + 14) + '" width="26" height="' + h + '" rx="6" fill="' + (i === pd.length - 1 ? (color || "#5B2EFF") : "#C9BEFF") + '"><title>' + esc(d.day) + ": " + d.value + '</title></rect><text x="' + (i * W + 13) + '" y="' + (H + 30) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + String(d.day).slice(8) + "</text>" + (d.value ? '<text x="' + (i * W + 13) + '" y="' + (H - h + 9) + '" font-size="10" font-weight="700" fill="#5B2EFF" text-anchor="middle">' + d.value + "</text>" : ""); }).join("");
  return '<div class="card"><div style="display:flex;justify-content:space-between"><b>' + esc(title) + '</b><span class="ks">' + esc(note || "") + '</span></div><svg width="100%" height="160" viewBox="0 0 ' + (pd.length * W) + ' 160" preserveAspectRatio="xMinYMid meet" role="img" aria-label="' + esc(title) + '">' + bars + "</svg></div>";
}
function kcard(label, value, sub, tone, go) {
  var inner = '<div class="kl">' + esc(String(label).toUpperCase()) + '</div><div class="kv">' + value + '</div><div class="ks">' + esc(sub || "") + "</div>";
  if (!go) return '<div class="card' + (tone ? " " + tone : "") + '">' + inner + "</div>";
  var at = go.p ? ' data-p="' + esc(go.p) + '"' + (go.sec ? ' data-sec="' + esc(go.sec) + '"' : "") : ' data-a="ins-box" data-s="' + esc(go.s) + '" data-pick="' + esc(go.pick.join("|")) + '" data-t="' + esc(label) + '"';
  return '<button class="card click' + (tone ? " " + tone : "") + '"' + at + ' aria-label="' + esc(label + ". Show the detail") + '">' + inner + '<div class="more">' + (go.p ? "Open →" : "See the detail →") + "</div></button>";
}
function IB(s, pick) { return { s: s, pick: pick }; }
function hbars(obj, total, fmt) {
  var rows = Array.isArray(obj) ? obj.map(function (x) { return [x.name, x.n]; }) : Object.keys(obj || {}).map(function (k) { return [k, obj[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  if (!rows.length) return '<p class="ks">No data yet.</p>';
  var mx = total || Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
  return rows.map(function (r) { return '<div class="hb"><span class="hbl" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="hbt"><span style="width:' + Math.max(2, r[1] / mx * 100) + '%"></span></span><b>' + (fmt ? fmt(r[1]) : n(r[1])) + "</b></div>"; }).join("");
}
function sec(title, sub) { return '<h2 class="sh">' + esc(title) + (sub ? ' <span class="ks" style="font-weight:600">' + esc(sub) + "</span>" : "") + "</h2>"; }

/* ---------- insights ---------- */
var INS = [["sales", "Sales & conversion"], ["ai", "AI usage & cost"], ["funnel", "Free-ticket funnel"], ["engagement", "Engagement & retention"], ["inventory", "Inventory & wishlist"], ["quality", "Quality & AI health"], ["devices", "Devices"]];
function insTitle(k) { for (var i = 0; i < INS.length; i++) if (INS[i][0] === k) return INS[i][1]; return k; }
function insSummary(d, key) {
  var s = d.sales || {}, f = d.funnel || {}, e = d.engagement || {}, inv = d.inventory || {}, w = d.wishlist || {}, q = d.quality || {}, dv = d.devices || {};
  if (key === "sales") return '<div class="kpis">' +
      kcard("Tickets sold", n(s.tickets_sold) + " ◆", n(s.orders) + " orders" + (s.test_orders ? " · " + n(s.test_orders) + " test (no payment)" : ""), "", IB("sales", ["Tickets sold per day", "Orders by pack size", "Orders"])) +
      kcard("Cuidella Plus", n(s.plus_active), "active right now", "", IB("sales", ["Cuidella Plus members"])) +
      kcard("Paying users", pct(f.bought, f.signed_up) + "%", n(f.bought) + " of " + n(f.signed_up) + " new sign-ups bought", "", IB("funnel", ["Weekly sign-up groups", "Out of free tickets, not bought yet"])) +
      kcard("Coupon tickets", n(s.coupon_tickets) + " ◆", n(f.coupon_users) + " users redeemed · " + n(f.coupon_then_bought) + " bought later", "", IB("sales", ["Coupon tickets given per day", "Where free tickets came from", "Coupon campaigns"])) +
      kcard("Refunded checks", n(s.refunds), "tickets given back when a check failed", "", IB("quality", ["Failed and refunded checks per day", "Refunded checks"])) + "</div>" +
    (s.test_orders && s.test_orders === s.orders ? '<div class="callout" style="margin-top:12px">All orders so far are test top-ups (payments aren’t switched on yet), so sales numbers are for testing only.</div>' : "");
  if (key === "funnel") {
    var steps = [["Signed up", f.signed_up], ["Did a first check", f.first_check], ["Used all 5 free tickets", f.used_all_free], ["Bought tickets or Plus", f.bought]];
    return '<button class="card click" style="width:100%" data-a="ins-box" data-s="funnel" data-pick="Weekly sign-up groups|Signed up but never checked|Out of free tickets, not bought yet|Time from sign-up to first check" data-t="Sign-up funnel">' + steps.map(function (st, i) {
      var base = steps[0][1] || 0, prev = i ? steps[i - 1][1] : base;
      return '<div class="fn"><span class="fnl">' + esc(st[0]) + '</span><span class="hbt" style="height:26px;border-radius:8px"><span style="width:' + (base ? Math.max(2, (st[1] || 0) / base * 100) : 2) + '%;border-radius:8px"></span></span><b>' + n(st[1]) + '</b><span class="ks" style="width:120px">' + (i ? pct(st[1], prev) + "% of the step before" : "") + "</span></div>";
    }).join("") + '<div class="ks" style="margin-top:10px">Median time from sign-up to first check: <b>' + (f.median_mins_to_first_check == null ? "—" : f.median_mins_to_first_check < 60 ? f.median_mins_to_first_check + " min" : (f.median_mins_to_first_check / 60).toFixed(1) + " h") + '</b></div><div class="more">See who’s stuck at each step →</div></button>';
  }
  if (key === "engagement") return '<div class="kpis">' +
      kcard("Daily active", n(e.dau), "last 24 hours", "", IB("engagement", ["Active users per day", "Most active users"])) + kcard("Weekly active", n(e.wau), "last 7 days", "", IB("engagement", ["Active users per day", "Most active users"])) + kcard("Monthly active", n(e.mau), "last 30 days", "", IB("engagement", ["Active users per day", "Most active users"])) +
      kcard("Stickiness", pct(e.dau, e.mau) + "%", "daily ÷ monthly active", "", IB("engagement", ["Active users per day", "Busiest hours (Malaysia time)"])) + "</div>" +
    '<div class="kpis">' +
      kcard("Day 1 return", e.d1 == null ? "—" : e.d1 + "%", "came back a day after joining", "", IB("engagement", ["Return rate by sign-up week"])) + kcard("Day 7 return", e.d7 == null ? "—" : e.d7 + "%", "came back a week later", "", IB("engagement", ["Return rate by sign-up week"])) + kcard("Day 30 return", e.d30 == null ? "—" : e.d30 + "%", "came back a month later", "", IB("engagement", ["Return rate by sign-up week"])) +
      kcard("Sessions", n(e.sessions), "avg " + (e.avg_session_mins == null ? "—" : e.avg_session_mins + " min") +  " · median " + (e.median_session_mins == null ? "—" : e.median_session_mins + " min"), "", IB("engagement", ["Sessions per day", "Session length", "Busiest hours (Malaysia time)"])) +
      kcard("Checks per active user", e.checks_per_active == null ? "—" : e.checks_per_active, "in this period", "", IB("engagement", ["Checks per day", "Checks by type"])) + "</div>" +
    '<div class="callout">Sessions are counted from build 20 of the app (it reports app version, phone model and language when opened; no location). Earlier activity is counted from checks only.</div>';
  if (key === "inventory") {
    var vb = inv.value_by_currency || {}, val = Object.keys(vb).map(function (k) { return k + " " + n(vb[k]); }).join(" · ") || "—", vd = inv.verdicts || {};
    return '<div class="kpis">' +
      kcard("Items in inventories", n(inv.items), n(inv.owners) + " users have items", "", IB("inventory", ["Items added per day", "Categories"])) + kcard("Value tracked", '<span style="font-size:18px">' + esc(val) + "</span>", "unsold items, middle of resale range", "", IB("inventory", ["Most valuable items tracked"])) +
      kcard("Acted on the verdict", (inv.acted_on == null ? "—" : inv.acted_on + "%"), "items with a logged outcome", "", IB("inventory", ["What people did after the verdict"])) +
      kcard("Wishlist watches", n(w.watches), n(w.active) + " active · " + n(w.added) + " added · " + n(w.hits) + " price hits", "", IB("inventory", ["Wishlist watches added per day", "Watch status", "Wishlist watches", "Most watched items"])) + "</div>" +
      '<div class="g2" style="margin-top:14px"><button class="card click" data-a="ins-box" data-s="inventory" data-pick="Categories" data-t="Top categories"><b>Top categories</b><div style="margin-top:10px">' + hbars(inv.categories) + '</div><div class="more">See the detail →</div></button><button class="card click" data-a="ins-box" data-s="inventory" data-pick="Categories|What people did after the verdict" data-t="Verdicts given"><b>Verdicts given</b><div style="margin-top:10px">' + hbars({ Fix: vd.fix || 0, Resell: vd.resell || 0, Keep: vd.keep || 0 }) + '</div><div class="more">See the detail →</div></button></div>';
  }
  if (key === "quality") { var rr = pct(q.refunded, q.checks); return '<div class="kpis">' +
      kcard("Checks", n(q.checks), "quick + deep", "", IB("engagement", ["Checks per day", "Checks by type"])) + kcard("Failed and refunded", rr + "%", n(q.refunded) + " checks · " + n(q.deep_refunded) + " deep", rr > 10 ? "bad" : "", IB("quality", ["Failed and refunded checks per day", "Refunded checks"])) +
      kcard("Watch failures", n(q.watch_failures), "price watches that errored", q.watch_failures ? "bad" : "", IB("quality", ["Price watch failures"])) +
      kcard("Refused photos", n(q.refused_photos), n(q.wrong_call_reports) + " reported as a wrong call", "", IB("quality", ["Refused photos per day", "Refused photos by reason", "“Wrong call” reports from users"])) +
      kcard("Open support", n(q.support_open), "not solved yet", q.support_open ? "" : "good", IB("quality", ["Support requests by topic", "Support response times"])) + "</div>"; }
  if (key === "devices") { var dc = function (t, items, pick) { return '<button class="card click" data-a="ins-box" data-s="devices" data-pick="' + esc(pick) + '" data-t="' + esc(t) + '"><b>' + esc(t) + '</b><div style="margin-top:10px">' + hbars(items) + '</div><div class="more">See the detail →</div></button>'; };
    return '<div class="g3">' + dc("App version", dv.app_version, "App versions|Phone models") + dc("Operating system", dv.os, "Operating system|Operating system versions") + dc("App language", dv.lang, "App language|Platform") + "</div>"; }
  return "";
}
var INS_SUB = { funnel: "new sign-ups in this period", devices: "totals only, users seen in this period" };
function insDaysSeg(opts) { var days = M.insDays || 30; return '<div class="seg">' + opts.map(function (x) { return '<button class="b' + (x === days ? " on" : "") + '" data-a="ins-days" data-v="' + x + '">' + (x === 365 ? "1 year" : x + " days") + "</button>"; }).join("") + "</div>"; }
function vInsights() {
  var d = M.ins, days = M.insDays || 30;
  var head = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><div><h1 class="h">Insights</h1><div class="sub">' + esc(proj().name) + ' · last ' + days + ' days unless a box says otherwise · open a section for the full detail</div></div>' + insDaysSeg([7, 30, 90]) + "</div>";
  if (!d) return head + '<p class="sub">Loading…</p>';
  return head + INS.map(function (x) {
    if (x[0] === "ai" && !has("ai_usage")) return "";
    var h = '<div class="shrow">' + sec(x[1], INS_SUB[x[0]]) + '<button class="b s" data-p="ins:' + x[0] + '">Full detail →</button></div>';
    return h + (x[0] === "ai" ? vAiUsage(true) : insSummary(d, x[0]));
  }).join("");
}
function lineChart(sr) {
  var pd = sr.points || []; if (!pd.length) return "";
  var mx = Math.max.apply(null, pd.map(function (d) { return Number(d.value); }).concat([sr.money ? 0.01 : 1])), N = pd.length, W = Math.max(8, Math.min(40, 1100 / N)), H = 120, bw = Math.max(3, W * 0.65);
  var every = Math.ceil(N / 15), tot = pd.reduce(function (a, d) { return a + Number(d.value); }, 0);
  var fmt = function (v) { return sr.money ? "$" + Number(v).toFixed(v < 1 ? 3 : 2) : n(v); };
  var bars = pd.map(function (d, i) { var v = Number(d.value), h = Math.max(v ? 2 : 0, v / mx * H); return '<rect x="' + (i * W) + '" y="' + (H - h + 14) + '" width="' + bw + '" height="' + h + '" rx="' + Math.min(5, bw / 3) + '" fill="' + (i === N - 1 ? "#5B2EFF" : "#C9BEFF") + '"><title>' + esc(d.day) + ": " + fmt(v) + "</title></rect>" +
    (i % every === 0 || i === N - 1 ? '<text x="' + (i * W + bw / 2) + '" y="' + (H + 30) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + String(d.day).slice(5).replace("-", "/") + "</text>" : "") +
    (v && N <= 31 ? '<text x="' + (i * W + bw / 2) + '" y="' + (H - h + 9) + '" font-size="9" font-weight="700" fill="#5B2EFF" text-anchor="middle">' + (sr.money ? Number(v).toFixed(2) : v) + "</text>" : ""); }).join("");
  return '<div class="card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px"><b>' + esc(sr.title) + '</b><span class="ks">total ' + fmt(tot) + " · peak " + fmt(mx === (sr.money ? 0.01 : 1) && !tot ? 0 : mx) + " · hover a bar for the day</span></div>" +
    '<svg width="100%" height="160" viewBox="-14 0 ' + (N * W + 28) + ' 160" preserveAspectRatio="none" role="img" aria-label="' + esc(sr.title) + '">' + bars + "</svg></div>";
}
function cellFmt(v, type) {
  if (v == null || v === "") return '<td class="ks">—</td>';
  if (type === "date") return "<td>" + when(v) + "</td>";
  if (type === "num") return '<td style="text-align:right;font-variant-numeric:tabular-nums">' + n(v) + "</td>";
  if (type === "pct") return '<td style="text-align:right">' + v + "%</td>";
  if (type === "usd") return '<td style="text-align:right;font-variant-numeric:tabular-nums">$' + Number(v).toFixed(Number(v) < 1 ? 4 : 2) + "</td>";
  if (type === "tag") return '<td><span class="tag" style="background:#EEE9FF;color:#5B2EFF">' + esc(v) + "</span></td>";
  return "<td>" + esc(v) + "</td>";
}
function detTable(t, i) {
  var cols = (t.columns || []).map(function (c) { var x = String(c).split(":"); return { label: x[0], type: x[1] || "text" }; });
  var q = ((M.idq || {})[i] || "").toLowerCase();
  var all = t.rows || [], rows = all.filter(function (r) { return !q || r.join(" ").toLowerCase().indexOf(q) >= 0; });
  var shown = rows.slice(0, (M.idmore || {})[i] ? 2000 : 25);
  return '<div class="card" style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>' + esc(t.title) + "</b>" + (t.note ? ' <span class="ks">' + esc(t.note) + "</span>" : "") + '</div><div style="display:flex;gap:6px"><input class="in idq" data-i="' + i + '" placeholder="Filter" value="' + esc((M.idq || {})[i] || "") + '" style="width:170px;height:30px"><button class="b s" data-a="id-csv" data-i="' + i + '">CSV</button></div></div>' +
    '<div style="overflow:auto;margin-top:8px"><table class="tb"><tr>' + cols.map(function (c) { return "<th" + (/num|pct|usd/.test(c.type) ? ' style="text-align:right"' : "") + ">" + esc(c.label) + "</th>"; }).join("") + "</tr>" +
    (shown.length ? shown.map(function (r) { return "<tr>" + r.map(function (v, j) { return cellFmt(v, (cols[j] || {}).type); }).join("") + "</tr>"; }).join("") : '<tr><td colspan="' + cols.length + '" class="sub">Nothing here yet.</td></tr>') + "</table></div>" +
    '<div class="ks" style="margin-top:6px">' + n(rows.length) + (rows.length !== all.length ? " of " + n(all.length) : "") + " rows" + (rows.length > shown.length ? ' · <a href="#" data-a="id-more" data-i="' + i + '">show all</a>' : "") + "</div></div>";
}
function vInsDetail(key) {
  var d = M.ins, dt = M.idet, days = M.insDays || 30;
  var head = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><div><button class="b s" data-p="insights">← All insights</button><h1 class="h" style="margin-top:10px">' + esc(insTitle(key)) + '</h1><div class="sub">' + esc(proj().name) + " · last " + days + " days" + (INS_SUB[key] ? " · " + esc(INS_SUB[key]) : "") + "</div></div>" + insDaysSeg([7, 30, 90, 365]) + "</div>";
  var top = key === "ai" ? (has("ai_usage") ? vAiUsage(true) : "") : d ? insSummary(d, key) : '<p class="sub">Loading…</p>';
  var body = "";
  if (!dt || dt.section !== key || dt.days !== days) body = '<p class="sub" style="margin-top:14px">Loading the detail…</p>';
  else {
    body = (dt.series || []).map(function (sr) { return '<div style="margin-top:14px">' + lineChart(sr) + "</div>"; }).join("") +
      ((dt.bars || []).length ? '<div class="' + ((dt.bars || []).length >= 3 ? "g3" : "g2") + '" style="margin-top:14px">' + dt.bars.map(function (b) { return '<div class="card"><b>' + esc(b.title) + '</b><div style="margin-top:10px">' + hbars(b.items) + "</div></div>"; }).join("") + "</div>" : "") +
      (dt.tables || []).map(detTable).join("");
  }
  return head + '<div style="margin-top:6px">' + top + "</div>" + body;
}
function loadInsDetail(key) {
  var days = M.insDays || 30;
  return api("insight-detail", { section: key, days: days }).then(function (j) { if (M.page === "ins:" + key && (M.insDays || 30) === days) { M.idet = j; M.idq = {}; M.idmore = {}; render(); } }).catch(failed("Couldn’t load the detail.", function () { loadInsDetail(key); }, "ins:" + key));
}

function openInsBox(sec, pick, title) {
  var days = M.insDays || 30, key = sec + ":" + days;
  M.idq = M.idq || {}; M.idmore = M.idmore || {};
  Object.keys(M.idq).forEach(function (k) { if (k[0] === "p") delete M.idq[k]; }); Object.keys(M.idmore).forEach(function (k) { if (k[0] === "p") delete M.idmore[k]; });
  M.idc = M.idc || {};
  M.detail = { kind: "ins", sec: sec, pick: pick, title: title, data: M.idc[key] || null, loading: !M.idc[key] }; render();
  if (M.idc[key]) return;
  api("insight-detail", { section: sec, days: days }).then(function (j) { M.idc[key] = j; if (M.detail && M.detail.kind === "ins" && M.detail.sec === sec) { M.detail.data = j; M.detail.loading = false; render(); } })
    .catch(function (e) { if (M.detail) { M.detail.loading = false; M.detail.error = (e && e.error) || "error"; render(); } });
}
function insBoxBody(d) {
  var dt = d.data || {}, want = d.pick, has_ = function (t) { return want.indexOf(t.title) >= 0; };
  var ser = (dt.series || []).filter(has_), bars = (dt.bars || []).filter(has_), out = "";
  out += ser.map(function (sr) { return '<div style="margin-top:14px">' + lineChart(sr) + "</div>"; }).join("");
  if (bars.length) out += '<div class="' + (bars.length >= 2 ? "g2" : "") + '" style="margin-top:14px">' + bars.map(function (b) { return '<div class="card"><b>' + esc(b.title) + '</b><div style="margin-top:10px">' + hbars(b.items) + "</div></div>"; }).join("") + "</div>";
  (dt.tables || []).forEach(function (t, i) { if (has_(t)) out += detTable(t, "p" + i); });
  return (out || '<p class="sub" style="margin-top:14px">Nothing to show for this yet.</p>') +
    '<div style="margin-top:16px"><button class="b s" data-p="ins:' + esc(d.sec) + '">Open the full ' + esc(insTitle(d.sec)) + " page →</button></div>";
}
function detCsv(i) {
  var t = String(i)[0] === "p" ? M.detail && M.detail.data && (M.detail.data.tables || [])[Number(String(i).slice(1))] : M.idet && (M.idet.tables || [])[i]; if (!t) return;
  var sec = String(i)[0] === "p" ? M.detail.sec : M.idet.section;
  saveCsv(proj().name + "-" + sec + "-" + t.title + "-" + new Date().toISOString().slice(0, 10), [(t.columns || []).map(function (c) { return String(c).split(":")[0]; })].concat(t.rows || []));
}
function loadInsights() { M.idc = {}; if (has("ai_usage")) loadAi(); return api("insights", { days: M.insDays || 30 }).then(function (j) { M.ins = j; render(); }).catch(failed("Couldn’t load insights.", loadInsights)); }

/* ---------- AI usage & cost ---------- */
var AIKIND = { "quick:decide": "Quick check · fix / resell / keep", "quick:price": "Quick price check", deep: "Deep check (agents + live listings)", watch: "Wishlist price watch", price_alert: "Plus weekly price alert", econ: "Monthly economy refresh" };
function usd(x, d) { x = Number(x || 0); return "$" + (x !== 0 && Math.abs(x) < 0.01 ? x.toFixed(4) : x.toFixed(d == null ? 2 : d)); }
function meter(label, used, cap, sub, go) {
  var p = cap > 0 ? Math.min(100, used / cap * 100) : 0, col = p >= 100 ? "#B3261E" : p >= 80 ? "#FF8A00" : "#5B2EFF";
  return (go ? '<button class="card click" data-a="ins-box" data-s="' + go.s + '" data-pick="' + esc(go.pick.join("|")) + '" data-t="' + esc(label) + '">' : '<div class="card">') + '<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="kl">' + esc(label.toUpperCase()) + '</span><span class="ks">' + (cap > 0 ? Math.round(used / cap * 100) + "% of " + usd(cap, 0) : "no budget set") + '</span></div><div class="kv">' + usd(used) + '</div><div class="mtr" role="meter" aria-valuemin="0" aria-valuemax="' + cap + '" aria-valuenow="' + Number(used).toFixed(2) + '" aria-label="' + esc(label) + '"><span style="width:' + p + "%;background:" + col + '"></span></div><div class="ks" style="margin-top:6px">' + esc(sub) + "</div>" + (go ? '<div class="more">See the detail →</div></button>' : "</div>");
}
function costChart(pd) {
  if (!pd || !pd.length) return "";
  var mx = Math.max.apply(null, pd.map(function (d) { return Number(d.app) + Number(d.assistant); }).concat([0.01])), W = 40, H = 110;
  var bars = pd.map(function (d, i) {
    var a = Number(d.app), s = Number(d.assistant), ha = a / mx * H, hs = s / mx * H, y = H + 14;
    return '<rect x="' + (i * W) + '" y="' + (y - ha) + '" width="26" height="' + Math.max(ha, a ? 2 : 0) + '" rx="4" fill="#5B2EFF"><title>' + d.day + " app " + usd(a) + '</title></rect>' +
      (s ? '<rect x="' + (i * W) + '" y="' + (y - ha - hs) + '" width="26" height="' + hs + '" rx="4" fill="#E0457B"><title>' + d.day + " assistant " + usd(s) + "</title></rect>" : "") +
      '<text x="' + (i * W + 13) + '" y="' + (H + 30) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + String(d.day).slice(8) + "</text>" +
      (a + s ? '<text x="' + (i * W + 13) + '" y="' + (y - ha - hs - 4) + '" font-size="9" font-weight="700" fill="#1A0B5C" text-anchor="middle">' + (a + s < 1 ? (a + s).toFixed(2).slice(1) : (a + s).toFixed(1)) + "</text>" : "");
  }).join("");
  return '<div class="card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><b>AI cost per day (USD)</b><span class="ks"><span class="pdot" style="background:#5B2EFF"></span> App &nbsp; <span class="pdot" style="background:#E0457B"></span> Assistant &nbsp; last 14 days</span></div><svg width="100%" height="150" viewBox="0 0 ' + (pd.length * W) + ' 150" preserveAspectRatio="xMinYMid meet" role="img" aria-label="AI cost per day">' + bars + "</svg></div>";
}

/* ---------- Claude Console (billed usage & cost, via the Anthropic Admin API on the server) ---------- */
var CTYPE = { tokens: "Tokens", web_search: "Web search", code_execution: "Code execution", session_usage: "Managed agent sessions", other: "Other" };
function conOk() { return has("console") && role() !== "support"; }
function conLive() { var c = M.con; return !!(c && c.connected && !c.error && c.per_day); }
function loadConsole(refresh, days) {
  if (!conOk()) return Promise.resolve();
  days = days || M.insDays || 30; M.conBusy = true; if (refresh) render();
  return api("console", { days: days, refresh: !!refresh }).then(function (j) { M.conBusy = false; M.con = j; if (j && j.error === "rate_limited") toast("Claude Console is busy. Try again in a minute."); render(); })
    .catch(function () { M.conBusy = false; M.con = { connected: true, error: "console_error" }; render(); });
}
function tok(x) { x = Number(x || 0); return x >= 1e6 ? (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + "M" : x >= 1e3 ? (x / 1e3).toFixed(x >= 1e4 ? 0 : 1) + "k" : String(x); }
function vConsole() {
  if (!conOk()) return "";
  var c = M.con, head = function (pill, right) { return '<div class="conh"><div><b>Billed by Claude Console</b> ' + pill + '<div class="ks">What Anthropic actually charges, straight from your Claude Console. The rest of this page is Cuidella’s own estimate from token counts.</div></div>' + (right || "") + "</div>"; };
  if (!c) return '<div class="card con">' + head('<span class="pill">Checking…</span>') + '<div class="mload" style="margin:14px 0 4px"><span></span><span></span><span></span><span></span></div></div>';
  if (!c.connected) return '<div class="card con">' + head('<span class="pill off">Not connected</span>') +
    '<ol class="consteps"><li><b>Create an Admin API key</b> in the Claude Console: Settings → Admin keys. Only organization admins can do this; an individual account first needs an organization (Settings → Organization).</li>' +
    '<li><b>Add it to Supabase</b>: your Cuidella project → Edge Functions → Secrets → add <code>ANTHROPIC_ADMIN_KEY</code>. Don’t paste the key into Moreeh or a chat. It’s a read-only reporting key, but it can see your whole organization’s usage.</li>' +
    '<li><b>Come back and press Check again.</b> Data shows up within about 5 minutes of each AI call.</li></ol>' +
    '<button class="b s" data-a="con-refresh">Check again</button></div>';
  var right = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
    (c.workspaces && c.workspaces.length > 1 || c.workspace_id ? '<select class="in" data-a="con-ws" style="height:34px;width:auto;font-size:12px"' + (canManage() ? "" : " disabled") + '><option value="">All workspaces</option>' + (c.workspaces || []).map(function (w) { return '<option value="' + esc(w) + '"' + (w === c.workspace_id ? " selected" : "") + ">" + esc(w === "default" ? "Default workspace" : w) + "</option>"; }).join("") + "</select>" : "") +
    '<button class="b s" data-a="con-refresh"' + (M.conBusy ? " disabled" : "") + ">" + (M.conBusy ? "Syncing…" : "↻ Refresh") + "</button></div>";
  if (c.error) return '<div class="card con">' + head('<span class="pill bad">' + (c.error === "bad_key" ? "Key rejected" : c.error === "rate_limited" ? "Busy" : "Can’t reach Console") + "</span>", right) +
    '<p class="ks" style="margin-top:10px">' + (c.error === "bad_key" ? "Anthropic didn’t accept <code>ANTHROPIC_ADMIN_KEY</code>. It must be an Admin API key (starts with sk-ant-admin), not the normal API key the app uses. Replace it in Supabase → Edge Functions → Secrets." : c.error === "rate_limited" ? "Anthropic asks for at most one sync a minute. Try again shortly." : "The Console didn’t answer just now (" + esc(c.detail || "") + "). Try Refresh in a minute.") + "</p></div>";
  var ai = M.ai || {}, per = ai.period || {}, est = Number(per.app || 0) + Number(per.assistant || 0), billed = Number(c.total_usd || 0);
  var diff = est > 0 ? (billed - est) / est * 100 : null;
  var T = (c.models || []).reduce(function (a, m) { a.i += m.input + m.cache_read + m.cache_write; a.o += m.output; a.s += m.searches; return a; }, { i: 0, o: 0, s: 0 });
  var estDay = {}; (ai.per_day || []).forEach(function (d) { estDay[String(d.day).slice(0, 10)] = Number(d.app) + Number(d.assistant); });
  var pts = (c.per_day || []).slice(-14).map(function (d) { return { label: d.d.slice(5).replace("-", "/"), billed: d.usd, est: estDay[d.d] || 0 }; });
  var models = (c.models || []).map(function (m) { return "<tr><td>" + esc(m.model) + '</td><td style="text-align:right;font-weight:700">' + usd(m.usd) + '</td><td style="text-align:right">' + tok(m.input) + '</td><td style="text-align:right">' + tok(m.cache_read) + " / " + tok(m.cache_write) + '</td><td style="text-align:right">' + tok(m.output) + '</td><td style="text-align:right">' + n(m.searches) + "</td></tr>"; }).join("");
  return '<div class="card con">' + head('<span class="pill on">Connected · synced ' + esc(ago(c.fetched_at)) + "</span>", right) +
    '<div class="kpis" style="margin-top:12px">' +
      kcard("Billed this period", usd(billed), "last " + (c.days || 30) + " days" + (c.workspace_id ? " · " + (c.workspace_id === "default" ? "default workspace" : c.workspace_id) : " · whole organization")) +
      kcard("Cuidella’s estimate", est ? usd(est) : "—", "from logged token counts, same period", "", IB("ai", ["AI cost per day (USD)", "Cost by step", "Latest AI calls"])) +
      kcard("Difference", diff == null ? "—" : (diff > 0 ? "+" : "") + diff.toFixed(1) + "%", diff == null ? "no estimate yet" : Math.abs(diff) <= 10 ? "estimate is close to the bill" : diff > 0 ? "billed more than estimated: check prices or other usage" : "billed less than estimated", diff != null && Math.abs(diff) > 10 ? "bad" : diff != null ? "good" : "") +
      kcard("Tokens in / out", tok(T.i) + " / " + tok(T.o), "input incl. cache · " + n(T.s) + " web searches") + "</div>" +
    '<div class="g2" style="margin-top:14px;align-items:start"><div><div class="kl">BILLED VS ESTIMATE PER DAY (USD, LAST 14 DAYS)</div>' + fBars(pts, [["billed", "Billed (Console)", "#5B2EFF"], ["est", "Cuidella estimate", "#C9BEFF"]]) + "</div>" +
      "<div><div class=\"kl\">BY COST TYPE</div>" + fH((c.types || []).map(function (t) { return [CTYPE[t.type] || t.type, t.usd]; }), function (v) { return usd(v); }) + "</div></div>" +
    '<div style="overflow:auto;margin-top:12px"><table class="tb"><tr><th>Model</th><th style="text-align:right">Billed</th><th style="text-align:right">Input</th><th style="text-align:right">Cache read / write</th><th style="text-align:right">Output</th><th style="text-align:right">Searches</th></tr>' + (models || '<tr><td colspan="6" class="sub">No usage in this period.</td></tr>') + "</table></div>" +
    (!c.workspace_id && (c.workspaces || []).length > 1 ? '<p class="ks" style="margin:10px 0 0">This includes every workspace in your organization. Pick Cuidella’s workspace above so other projects don’t count as Cuidella’s cost.</p>' : "") + "</div>";
}
function vAiUsage(noHead) {
  var d = M.ai;
  if (!d) return (noHead ? "" : sec("AI usage & cost")) + '<p class="sub">Loading…</p>';
  var m = d.month || {}, b = d.budget || {}, per = d.period || {}, tp = d.ticket_price || {}, cur = tp.currency || "MYR";
  var fx = cur === "USD" ? 1 : Number((d.fx || {})[cur] || 0);
  var cpt = d.tickets_used > 0 ? Number(d.checks_cost) / d.tickets_used : null;
  var cptLocal = cpt != null && fx ? cpt * fx : null;
  var margin = cptLocal != null && tp.amount ? Math.round((1 - cptLocal / tp.amount) * 100) : null;
  var mg = canManage(), edit = M.aiEdit;
  var settings = edit ? '<form class="card" id="f-ai" style="margin-top:14px"><b>Budgets and ticket price</b><div class="row2" style="margin-top:4px">' +
      '<div><label class="lab" for="ai-ba">APP AI BUDGET (USD / MONTH)</label><input class="in" id="ai-ba" type="number" min="0" step="1" value="' + esc(b.app == null ? "" : b.app) + '"></div>' +
      '<div><label class="lab" for="ai-bs">ASSISTANT BUDGET (USD / MONTH)</label><input class="in" id="ai-bs" type="number" min="0" step="1" value="' + esc(b.assistant == null ? "" : b.assistant) + '"></div>' +
      '<div><label class="lab" for="ai-tp">PLANNED PRICE PER TICKET</label><div style="display:flex;gap:6px"><select class="in" id="ai-tc" style="width:90px">' + ["MYR", "USD", "SGD", "IDR", "THB", "PHP"].map(function (c) { return "<option" + (c === cur ? " selected" : "") + ">" + c + "</option>"; }).join("") + '</select><input class="in" id="ai-tp" type="number" min="0" step="0.01" placeholder="not set" value="' + esc(tp.amount == null ? "" : tp.amount) + '"></div></div></div>' +
      '<p class="ks" style="margin:10px 0 0">Budgets drive the meters and the Overview alert at 80%. To hard-stop spend, also set a spending limit for the API key’s workspace in the Anthropic Console.</p>' +
      '<div style="display:flex;gap:8px;margin-top:12px"><button class="b p">Save</button><button type="button" class="b" data-a="ai-edit">Cancel</button></div></form>' : "";
  var kinds = (d.by_kind || []).map(function (k) {
    return "<tr><td>" + esc(k.side === "assistant" ? "Assistant · " + k.kind : AIKIND[k.kind] || k.kind) + '</td><td style="text-align:right">' + n(k.runs) + '</td><td style="text-align:right">' + usd(k.runs ? k.cost / k.runs : 0, 3) + '</td><td style="text-align:right;font-weight:700">' + usd(k.cost) + '</td><td style="text-align:right">' + n(k.tin) + " / " + n(k.tout) + '</td><td style="text-align:right">' + n(k.searches) + "</td></tr>";
  }).join("");
  var top = (d.top_users || []).map(function (u) { return '<div class="kvl"><a href="#" data-a="open-user" data-id="' + esc(u.user_id) + '">' + esc(u.email || String(u.user_id).slice(0, 8)) + "</a><b>" + usd(u.cost) + ' <span class="ks" style="font-weight:600">· ' + n(u.runs) + " checks</span></b></div>"; }).join("");
  return (noHead ? "" : sec("AI usage & cost", d.since ? "tracked since " + day(d.since) : "tracking starts with the next AI call")) +
    vConsole() + (mg && !edit ? '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;margin-top:14px"><span class="ks">' + (d.since ? "Tracked since " + day(d.since) : "Tracking starts with the next AI call") + '</span><button class="b s" data-a="ai-edit">Budgets &amp; ticket price</button></div>' : "") +
    '<div class="kpis" style="margin-top:0">' +
      meter("App AI this month", m.app, Number(b.app || 0), n(m.app_calls) + " AI calls from user checks, watches and alerts", IB("ai", ["AI cost per day (USD)", "AI calls per day", "Cost by step"])) +
      meter("Assistant this month", m.assistant, Number(b.assistant || 0), m.assistant_calls ? n(m.assistant_calls) + " assistant calls" : "The Moreeh assistant isn’t built yet") +
      kcard("AI cost per ticket", cpt == null ? "—" : usd(cpt, 3), cpt == null ? "no tickets used since tracking began" : (cptLocal != null && cur !== "USD" ? "≈ " + cur + " " + cptLocal.toFixed(3) + " · " : "") + n(d.tickets_used) + " tickets used", "", IB("ai", ["AI cost by user", "Cost by step"])) +
      kcard("Margin per ticket", margin == null ? "—" : margin + "%", tp.amount ? "at " + cur + " " + Number(tp.amount).toFixed(2) + " per ticket, AI cost only" : "set a planned ticket price to see this", margin != null && margin < 50 ? "bad" : margin != null ? "good" : "", IB("ai", ["Cost by model", "Cost by step"])) + "</div>" +
    settings +
    '<div style="margin-top:14px">' + costChart(d.per_day) + "</div>" +
    '<div class="g2" style="margin-top:14px;align-items:start"><div class="card" style="overflow:auto"><b>Where it went</b> <span class="ks">last ' + (d.days || 30) + ' days · ' + usd(Number(per.app) + Number(per.assistant)) + ' total</span><table class="tb" style="margin-top:6px"><tr><th>What</th><th style="text-align:right">Runs</th><th style="text-align:right">Avg / run</th><th style="text-align:right">Total</th><th style="text-align:right">Tokens in / out</th><th style="text-align:right">Searches</th></tr>' +
      (kinds || '<tr><td colspan="6" class="sub">No AI calls logged yet.</td></tr>') + "</table>" + (per.unpriced ? '<p class="err">' + n(per.unpriced) + " calls used a model with no price set. Add it to the ai_prices table in Supabase.</p>" : "") + "</div>" +
      '<div class="card"><b>Heaviest users</b> <span class="ks">AI cost, last ' + (d.days || 30) + " days</span>" + (top || '<p class="ks">No data yet.</p>') +
      '<div class="kl" style="margin-top:14px">PRICES USED (USD PER MILLION TOKENS)</div>' + (d.prices || []).map(function (p) { return '<div class="kvl"><span>' + esc(p.model) + "</span><b>" + usd(p.input_per_mtok) + " in · " + usd(p.output_per_mtok) + " out</b></div>"; }).join("") +
      '<div class="ks" style="margin-top:6px">Web search ' + usd(((d.prices || [])[0] || {}).search_per_k || 10, 0) + " per 1,000. Estimates: your Anthropic invoice is the final word.</div></div></div>";
}
function loadAi() { if (conOk()) loadConsole(); return api("ai-usage", { days: M.insDays || 30 }).then(function (j) { M.ai = j; render(); }).catch(function () {}); }
function saveAi() {
  var v = function (id) { var e = $(id); return e ? e.value : ""; };
  api("ai-settings", { budget_app: v("ai-ba"), budget_assistant: v("ai-bs"), ticket_price: { amount: v("ai-tp"), currency: v("ai-tc") } })
    .then(function () { M.aiEdit = false; toast("Saved."); loadAi(); }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Your role can’t change this." : "Couldn’t save."); });
}

/* ---------- users ---------- */
var UFILTERS = [["all", "All"], ["new", "New this week"], ["plus", "Plus"], ["hold", "On hold"], ["suspended", "Suspended"]];
function ustatus(u) {
  if (u.hold === "suspend" || (u.banned_until && Date.parse(u.banned_until) > Date.now())) return '<span class="tag off">Suspended</span>';
  if (u.hold === "hold") return '<span class="tag" style="background:#FFE3B0;color:#7A4400">On hold</span>';
  return '<span class="tag live">Active</span>';
}
function uidCell(id) { return '<span style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap"><code style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;color:#4A3F7A">' + esc(id) + '</code><button type="button" class="b s" data-a="copy-id" data-id="' + esc(id) + '" title="Copy user ID" aria-label="Copy user ID" style="height:24px;padding:0 8px">Copy</button></span>'; }
// Totals across every account, shown above the search bar.
function usersSummary(m) {
  if (!m) return '<div class="kpis" style="margin-top:14px"><div class="card"><div class="ks">Loading totals…</div></div></div>';
  var money = m.revenue != null, rev = Number(m.revenue || 0), ai = Number(m.ai_cost || 0), tax = rev * Number(m.tax_pct || 0) / (100 + Number(m.tax_pct || 0)), fees = (rev - tax) * Number(m.store_pct || 0) / 100, cost = ai + fees + tax, profit = rev - cost;
  function iss(label, val, sub, tone) { return '<button class="card click' + (tone ? " " + tone : "") + '" data-a="u-issues" aria-label="' + esc(label) + '. Open reports"><div class="kl">' + esc(label.toUpperCase()) + '</div><div class="kv">' + val + '</div><div class="ks">' + esc(sub) + '</div><div class="more">Open reports →</div></button>'; }
  return '<div class="kpis" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">' +
    kcard("Total users", n(m.users), "+" + n(m.new_7d) + " this week") +
    kcard("Total active users", n(m.active_30d), m.users ? Math.round(m.active_30d / m.users * 100) + "% · last 30 days" : "last 30 days") +
    (money ? kcard("Total revenue", usd(rev), m.revenue_test ? (m.revenue_test >= rev ? "all test purchases" : usd(m.revenue_test) + " from tests") : "list prices") +
      kcard("Total costs", usd(cost), "AI " + usd(ai) + " · fees " + usd(fees) + " · tax " + usd(tax)) +
      kcard("Total nett profit", '<span style="color:' + (profit >= 0 ? "#137A3D" : "#B3261E") + '">' + (profit < 0 ? "−" : "") + usd(Math.abs(profit)) + "</span>", rev ? Math.round(profit / rev * 100) + "% margin" : "no revenue yet", profit < 0 ? "warn" : "") : "") +
    iss("Total issues", n(m.issues), "all reports") +
    iss("Pending issues", n(m.issues_pending), m.issues_new ? n(m.issues_new) + " new, not looked at" : "new or being looked into", m.issues_pending ? "warn" : "") + "</div>";
}
function vUsers() {
  if (M.usel) return vUser();
  var list = M.users;
  return '<h1 class="h">Users</h1><div class="sub">Search by email or user ID. Click a row to open the account.</div>' + usersSummary(M.usum) +
    '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><form id="f-uq" style="display:flex;gap:8px;flex:1;min-width:280px"><input class="in" id="u-q" placeholder="Email or user ID" value="' + esc(M.uq || "") + '"><button class="b p">Search</button></form><div class="seg">' +
    UFILTERS.map(function (f) { return '<button class="b' + ((M.uf || "all") === f[0] ? " on" : "") + '" data-a="uf" data-v="' + f[0] + '">' + f[1] + "</button>"; }).join("") + "</div></div>" +
    '<div class="card" style="margin-top:14px;overflow:auto"><table class="tb"><tr><th>Email</th><th>User ID</th><th>Plan</th><th style="text-align:right">Tickets</th><th style="text-align:right">Checks</th><th>Last seen</th><th>Joined</th><th>Status</th></tr>' +
    (!list ? '<tr><td colspan="8" class="sub">Loading…</td></tr>' : !list.length ? '<tr><td colspan="8" class="sub">No users match.</td></tr>' : list.map(function (u) {
      return '<tr class="rowl" data-a="open-user" data-id="' + esc(u.id) + '" tabindex="0"><td><b>' + esc(u.email || "(no email)") + "</b></td><td>" + uidCell(u.id) + "</td><td>" + (u.plan === "Plus" ? '<span class="tag" style="background:#EEE9FF;color:#5B2EFF">Plus</span>' : '<span class="ks">Free</span>') + '</td><td style="text-align:right">' + n(u.tickets) + '</td><td style="text-align:right">' + n(u.checks) + "</td><td>" + ago(u.last_seen || u.last_sign_in_at) + "</td><td>" + day(u.created_at) + "</td><td>" + ustatus(u) + "</td></tr>";
    }).join("")) + "</table></div>" + (list && list.length >= 300 ? '<p class="ks">Showing the newest 300. Search to narrow it down.</p>' : "");
}
var REASON = { signup: "Welcome tickets", purchase: "Bought", subscription: "Plus tickets", check: "Check", refund: "Refund", demo: "Test top-up", adjust: "Admin change", watch: "Price watch", coupon: "Coupon" };
function vUser() {
  var d = M.udata;
  var back = '<button class="b" data-a="close-user">← All users</button>';
  if (d && d.user && d.user.id && has("notify") && canManage()) back = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px">' + back + '<button class="b p" data-a="u-notify" data-id="' + esc(d.user.id) + '" data-em="' + esc(d.user.email || "") + '">✦ Create notification</button></div>';
  if (!d) return back + '<p class="sub" style="margin-top:14px">Loading…</p>';
  var u = d.user || {}, c = d.counts || {}, ls = d.last_session;
  var openHold = (d.holds || []).filter(function (h) { return !h.lifted_at; });
  var held = openHold.some(function (h) { return h.kind === "hold"; }), susp = openHold.some(function (h) { return h.kind === "suspend"; }) || (u.banned_until && Date.parse(u.banned_until) > Date.now());
  var plus = u.plan === "plus" && u.plan_until && Date.parse(u.plan_until) > Date.now();
  var a = M.uact || {};
  var mg = canManage();
  var actions = '<div class="card"><b>Actions</b>' +
    (mg ? '<div class="act"><span>Tickets</span><input class="in" id="ua-n" type="number" min="-1000" max="1000" placeholder="e.g. 5 or -2" style="width:120px"><button class="b s p" data-a="ua" data-op="add_tickets">Apply</button></div>' +
      '<div class="act"><span>Cuidella Plus</span><input class="in" id="ua-days" type="number" min="1" max="365" value="30" style="width:80px"><span class="ks">days</span><button class="b s p" data-a="ua" data-op="give_plus">' + (plus ? "Extend" : "Give") + "</button>" + (plus ? '<button class="b s r" data-a="ua" data-op="end_plus">End Plus</button>' : "") + "</div>" +
      '<label class="act" style="cursor:pointer"><input type="checkbox" id="ua-tell" checked> <span class="ks">Tell the user in the app when I add tickets or Plus</span></label>' +
      '<div class="act"><span>Checks</span>' + (held ? '<button class="b s" data-a="ua" data-op="unhold">Lift hold</button>' : '<button class="b s" data-a="ua" data-op="hold">Pause checks (hold)</button>') +
      (susp ? '<button class="b s" data-a="ua" data-op="unsuspend">Unsuspend</button>' : '<button class="b s r" data-a="ua" data-op="suspend">Suspend account</button>') + "</div>" : "") +
    '<div class="act"><span>Sign-in</span><button class="b s" data-a="ua" data-op="reset_login">Send password reset email</button></div>' +
    '<label class="lab" for="ua-reason">REASON (saved in the audit log; shown to the user only as the message when you tell them)</label><input class="in" id="ua-reason" maxlength="300" placeholder="e.g. Refund for a failed deep check">' +
    (isOwner() && u.id !== (M.uid && M.uid[M.cur]) ? '<details style="margin-top:14px"><summary class="ks" style="cursor:pointer;color:#B3261E;font-weight:700">Delete this account</summary><p class="ks">Deletes the account, inventory, wishlist and photo backups for good. Type the email to confirm.</p><div style="display:flex;gap:8px"><input class="in" id="ua-del" placeholder="' + esc(u.email || "") + '"><button class="b r" data-a="ua" data-op="delete">Delete</button></div></details>' : "") +
    (a.busy ? '<p class="ks">Working…</p>' : "") + "</div>";
  var notes = '<div class="card"><b>Notes</b> <span class="ks">only admins see these</span><form id="f-note" style="display:flex;gap:8px;margin-top:10px"><input class="in" id="ua-note" maxlength="2000" placeholder="Add a note"><button class="b p">Add</button></form>' +
    ((d.notes || []).length ? (d.notes || []).map(function (x) { return '<div class="note"><div>' + esc(x.note) + '</div><div class="ks">' + esc(x.by || "admin") + " · " + when(x.at) + "</div></div>"; }).join("") : '<p class="ks">No notes yet.</p>') + "</div>";
  var ledger = '<div class="card"><b>Ticket history</b><table class="tb" style="margin-top:6px"><tr><th>When</th><th>What</th><th style="text-align:right">Change</th></tr>' +
    ((d.ledger || []).length ? d.ledger.map(function (l) { return "<tr><td>" + when(l.at) + "</td><td>" + esc(REASON[l.reason] || l.reason) + (String(l.ref || "").indexOf("deep-") === 0 ? ' <span class="ks">deep</span>' : "") + '</td><td style="text-align:right;font-weight:700;color:' + (l.delta > 0 ? "#1A7F3C" : "#1A0B5C") + '">' + (l.delta > 0 ? "+" : "") + l.delta + "</td></tr>"; }).join("") : '<tr><td colspan="3" class="sub">None.</td></tr>') + "</table></div>";
  var hist = '<div class="card"><b>Safety & holds</b>' +
    ((d.safety || []).length || (d.holds || []).length ? '<table class="tb" style="margin-top:6px">' + (d.holds || []).map(function (h) { return "<tr><td>" + when(h.at) + "</td><td>" + (h.kind === "suspend" ? "Suspended" : "Hold") + '</td><td class="ks" style="white-space:normal">' + esc(h.reason || "") + "</td><td>" + (h.lifted_at ? '<span class="tag done">lifted ' + day(h.lifted_at) + "</span>" : '<span class="tag off">active</span>') + "</td></tr>"; }).join("") +
      (d.safety || []).map(function (s) { return "<tr><td>" + when(s.at) + "</td><td>Refused photo</td><td>" + esc(s.reason) + '</td><td class="ks" style="white-space:normal">' + (s.reason === "minor" ? (s.reviewed_at ? "reviewed" : '<b style="color:#B3261E">needs review</b>') : "") + (s.note ? " · " + esc(s.note) : "") + "</td></tr>"; }).join("") + "</table>" : '<p class="ks">Nothing on record.</p>') + "</div>";
  var threads = (d.threads || []).length ? '<div class="card"><b>Support requests</b>' + d.threads.map(function (t) { return '<div class="act"><button class="b s" data-a="open-thread" data-id="' + esc(t.id) + '">Open</button><span style="flex:1">' + esc(t.subject) + "</span>" + supTag(t.status) + '<span class="ks">' + ago(t.updated_at) + "</span></div>"; }).join("") + "</div>" : "";
  if (a.busy) actions = actions.replace(/ data-a="ua"/g, ' data-a="ua" disabled');
  return back + '<div style="display:flex;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap"><h1 class="h">' + esc(u.email || "User") + "</h1>" + ustatus({ hold: susp ? "suspend" : held ? "hold" : null }) + (plus ? '<span class="tag" style="background:#EEE9FF;color:#5B2EFF">Plus until ' + day(u.plan_until) + "</span>" : "") + "</div>" +
    '<div class="sub">' + esc([u.name, u.currency, u.lang, "joined " + day(u.created_at)].filter(Boolean).join(" · ")) + ' · User ID ' + (u.id ? uidCell(u.id) : "—") + '</div>' +
    '<div class="kpis">' + kcard("Tickets", n(d.tickets) + " ◆", "current balance") + kcard("Checks", n(c.checks), n(c.deep) + " deep") + kcard("Items", n(c.items), n(c.watches) + " on wishlist") + kcard("Sessions", n(c.sessions_30d), "last 30 days") +
    kcard("Last seen", ls ? ago(ls.at) : ago(u.last_sign_in_at), ls ? [ls.device, ls.os, ls.app_version && "v" + ls.app_version].filter(Boolean).join(" · ") : "no app session yet") + storeCard(d.store) + "</div>" + userEcon(d.econ) + userReports(d) +
    '<div class="g2" style="margin-top:14px;align-items:start"><div style="display:flex;flex-direction:column;gap:14px">' + actions + notes + threads + '</div><div style="display:flex;flex-direction:column;gap:14px">' + ledger + userNotifs(d) + hist + "</div></div>";
}
// One user's money and usage: revenue, cost, profit, AI cost per ticket, check types, promotions, time in the app.
function hm(sec) { sec = Math.round(Number(sec || 0)); if (sec < 60) return sec + "s"; var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? h + "h " + m + "m" : m + "m"; }
// Where the user's app came from (set in each build) and how they paid.
var STORES = { google_play: "Google Play", huawei: "Huawei AppGallery", apple: "Apple App Store", direct: "Direct install (test APK)", web: "Web browser", unknown: "Not recorded" };
var CHANNELS = { google_play: "Google Play", huawei: "Huawei", apple: "Apple", fpx: "FPX", card: "Card", tng: "Touch ’n Go", grab: "GrabPay", unknown: "Other" };
function storeCard(st) {
  if (!st) return "";
  var l = st.latest || {}, cur = l.store || (l.platform === "ios" ? "apple" : l.platform === "web" ? "web" : l.platform ? "unknown" : "");
  var others = (st.stores || []).filter(function (x) { return x !== cur && x !== "unknown"; });
  var ch = st.channels || {}, paid = Object.keys(ch).map(function (k) { return (CHANNELS[k] || k) + " ×" + ch[k].n; });
  var sub = [l.store ? "" : l.platform ? "updates once they use the new app" : "", others.length ? "also " + others.map(function (x) { return STORES[x] || x; }).join(", ") : "", paid.length ? "paid via " + paid.join(", ") : "no purchases"].filter(Boolean).join(" · ");
  return kcard("App store", '<span style="line-height:1.15;display:inline-block;font-size:' + (cur && (STORES[cur] || "").length > 14 ? "17px" : "22px") + '">' + esc(cur ? STORES[cur] || cur : "—") + "</span>", sub);
}
function userEcon(e) {
  if (!e) return "";
  var f = e.fees || {}, rev = Number(e.revenue || 0), tax = rev * Number(f.tax_pct || 0) / (100 + Number(f.tax_pct || 0)), store = (rev - tax) * (Number(f.store_pct || 0) + Number(f.payment_pct || 0)) / 100, ai = Number(e.ai_cost || 0);
  var cost = ai + store + tax, profit = rev - cost, perT = e.check_tickets > 0 ? Number(e.check_ai_cost || 0) / e.check_tickets : 0;
  var since = e.ai_since ? " since " + day(e.ai_since) : "";
  var kp = '<div class="kpis" style="margin-top:14px">' +
    kcard("Revenue", usd(rev), rev ? n(e.purchases.length) + " purchase" + (e.purchases.length === 1 ? "" : "s") + (e.revenue_test ? (e.revenue_test >= rev ? " · all test purchases" : " · " + usd(e.revenue_test) + " from test purchases") : "") : "hasn’t paid yet") +
    kcard("Total cost", usd(cost), "AI " + usd(ai) + " · store fees " + usd(store) + " · tax " + usd(tax)) +
    kcard("Nett profit", '<span style="color:' + (profit >= 0 ? "#137A3D" : "#B3261E") + '">' + (profit < 0 ? "−" : "") + usd(Math.abs(profit)) + "</span>", rev ? Math.round(profit / rev * 100) + "% margin" : "no revenue yet", profit < 0 ? "warn" : "") +
    kcard("AI cost per ticket", e.check_tickets > 0 ? usd(perT, perT < 0.1 ? 3 : 2) : "—", e.check_tickets > 0 ? n(e.check_tickets) + " tickets on checks" + since : "no checks logged yet") +
    kcard("Engagement time", hm((e.engagement || {}).total_s), n((e.engagement || {}).sessions) + " sessions · avg " + hm((e.engagement || {}).avg_s)) + "</div>";
  var t = e.types || {}, rows = [["Quick check", t.quick], ["Quick price", t.quick_price], ["Quick (type not recorded)", t.quick_unknown], ["Deep Check", t.deep], ["Deep price check", t.deep_price], ["Deep Check Ultra", t.ultra], ["Price alerts & wishlist", t.alerts], ["Failed (refunded)", t.failed]].filter(function (r) { return r[1] > 0; });
  var tot = rows.reduce(function (s2, r) { return r[0].indexOf("Failed") === 0 || r[0].indexOf("Price alerts") === 0 ? s2 : s2 + r[1]; }, 0);
  var types = '<div class="card"><b>Type of checks</b><div class="ks" style="margin-top:2px">' + n(tot) + " checks done</div>" + (rows.length ? rows.map(function (r) {
    var pct = tot && r[0].indexOf("Failed") !== 0 && r[0].indexOf("Price alerts") !== 0 ? Math.round(r[1] / tot * 100) : null;
    return '<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>' + esc(r[0]) + '</span><b>' + n(r[1]) + (pct != null ? ' <span class="ks">· ' + pct + "%</span>" : "") + "</b></div>" +
      (pct != null ? '<div style="height:6px;border-radius:3px;background:#EEE9FF;margin-top:4px"><div style="height:6px;border-radius:3px;background:#5B2EFF;width:' + pct + '%"></div></div>' : "") + "</div>";
  }).join("") : '<div class="sub" style="margin-top:8px">No checks yet.</div>') + "</div>";
  var p = e.promos || {}, ft = p.free_tickets || {}, FL = { signup: "Welcome tickets", bonus: "Tutorial bonus", coupon: "Coupon tickets", referral: "Referral tickets", adjust: "Added by an admin", reward: "Rewards" };
  var pr = (p.coupons || []).map(function (c) { return [day(c.at), "Coupon" + (c.campaign ? " · " + c.campaign : ""), [c.tickets && "+" + c.tickets + " tickets", c.plus_days && c.plus_days + " days Plus", c.storage_gb && c.storage_gb + " GB"].filter(Boolean).join(", ")]; });
  if (p.trial_at) pr.push([day(p.trial_at), "Plus free trial", "7 days"]);
  if (p.referred_by) pr.push(["", "Joined through a referral", "from " + p.referred_by]);
  if (p.referred) pr.push(["", "Referred friends", n(p.referred)]);
  Object.keys(ft).forEach(function (k) { if (k !== "coupon") pr.push(["", FL[k] || k, "+" + n(ft[k]) + " tickets"]); });
  var promos = '<div class="card"><b>Promotion use</b>' + (pr.length ? '<table class="tb" style="margin-top:6px">' + pr.map(function (r) { return '<tr><td class="ks" style="width:90px">' + esc(r[0]) + "</td><td>" + esc(r[1]) + '</td><td style="text-align:right"><b>' + esc(r[2]) + "</b></td></tr>"; }).join("") + "</table>" : '<div class="sub" style="margin-top:8px">No promotions used.</div>') + "</div>";
  var g = e.engagement || {};
  var eng = '<div class="card"><b>Engagement time</b><table class="tb" style="margin-top:6px">' + [["Total time in the app", hm(g.total_s)], ["Last 30 days", hm(g.last30_s) + " · " + n(g.sessions_30d) + " sessions"], ["Average session", hm(g.avg_s)], ["Days active", n(g.active_days)], ["First and last visit", g.first ? day(g.first) + " → " + day(g.last) : "—"]].map(function (r) { return "<tr><td>" + r[0] + '</td><td style="text-align:right"><b>' + esc(r[1]) + "</b></td></tr>"; }).join("") + '</table><div class="ks" style="margin-top:6px">Sessions are counted while the app is open; a single session counts at most 3 hours.</div></div>';
  var note = '<div class="ks" style="margin-top:8px">Revenue uses list prices (USD). Total cost = AI cost + store fees (' + (Number(f.store_pct || 0) + Number(f.payment_pct || 0)) + "%) + tax (" + Number(f.tax_pct || 0) + "%, included in the price) from Finance settings. AI costs are logged" + since + "; server and storage costs aren’t split per user." + (e.ai_unpriced ? " " + n(e.ai_unpriced) + " AI calls have no price yet." : "") + "</div>";
  return kp + note + '<div class="g3" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:14px;align-items:start">' + types + promos + eng + "</div>";
}
// Everything this user has been sent (app alerts, support replies and admin notifications), newest first.
var NKIND = { update: "Announcement", support: "Support", tickets: "Tickets", price: "Price alert", dip: "Sell before the dip", watch: "Wishlist", followup: "Did you sell it?", welcome: "Welcome", system: "Account" };
function userNotifs(d) {
  var list = d.notifications || [], u = d.user || {};
  var head = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>Notification history</b>' + (has("notify") && canManage() && u.id ? '<button class="b s" data-a="u-notify" data-id="' + esc(u.id) + '" data-em="' + esc(u.email || "") + '">＋ Create</button>' : "") + "</div>";
  if (!list.length) return '<div class="card">' + head + '<div class="sub" style="margin-top:8px">Nothing sent yet.</div></div>';
  var unread = list.filter(function (x) { return !x.read_at; }).length;
  return '<div class="card">' + head + '<div class="ks" style="margin-top:2px">' + n(list.length) + (list.length >= 60 ? "+ (latest 60)" : "") + " sent · " + n(unread) + " unread</div>" +
    '<div style="max-height:420px;overflow:auto;margin-top:8px">' + list.map(function (x) {
      var tag = x.broadcast_id ? '<span class="tag" style="background:#EEE9FF;color:#5B2EFF">From Moreeh</span>' : '<span class="tag" style="background:#F1EFF8;color:#6B6290">' + esc(NKIND[x.kind] || x.kind || "App") + "</span>";
      return '<div style="display:flex;gap:10px;padding:10px 0;border-top:1px solid #F1EEFA">' + (x.image_url ? '<img src="' + esc(x.image_url) + '" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none">' : "") +
        '<div style="flex:1;min-width:0"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b style="font-size:13px">' + esc(x.title) + "</b>" + tag + "</div>" +
        (x.body ? '<div class="ks" style="margin-top:2px;white-space:pre-line;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">' + esc(x.body) + "</div>" : "") +
        '<div class="ks" style="margin-top:3px">' + when(x.created_at) + " · " + (x.read_at ? "opened " + ago(x.read_at) : '<b style="color:#5B2EFF">unread</b>') + (x.link && x.link !== "notifications" ? " · opens " + esc(/^https:/.test(x.link) ? x.link.replace(/^https:\/\//, "").slice(0, 40) : x.link) : "") + "</div></div></div>";
    }).join("") + "</div></div>";
}
function loadUsers() { M.fail = null; M.users = null; render(); return api("users", { q: M.uq || "", filter: M.uf || "all" }).then(function (j) { M.users = j.users || []; M.usum = j.summary || M.usum || null; render(); }).catch(failed("Couldn’t load users.", loadUsers, "users")); }
function openUser(id) { if (gen()) return gOpenUser(id); M.page = "users"; M.fail = null; if (M.usel !== id) M.udata = null; M.usel = id; M.uact = {}; render(); return api("user", { id: id }).then(function (j) { if (M.usel === id) { M.udata = j; render(); } }).catch(failed("Couldn’t load that user.", function () { openUser(id); }, "users")); }
var UERR = { not_allowed: "Your role can’t do that.", bad_amount: "Enter a number of tickets (use a minus sign to remove).", confirm_email: "The email you typed doesn’t match.", not_yourself: "You can’t delete your own account here.", reset_failed: "The reset email couldn’t be sent.", bad_note: "Write a note first." };
var UOK = { add_tickets: "Tickets updated.", give_plus: "Plus updated.", end_plus: "Plus ended.", hold: "Checks paused for this user.", unhold: "Hold lifted.", suspend: "Account suspended. They’re signed out and can’t sign in.", unsuspend: "Account unsuspended.", reset_login: "Password reset email sent.", note: "Note added.", delete: "Account deleted." };
function userAction(op) {
  var u = (M.udata || {}).user; if (!u) return;
  var v = function (id) { var e = $(id); return e ? e.value.trim() : ""; };
  var body = { id: u.id, op: op, reason: v("ua-reason"), tell: !!($("ua-tell") && $("ua-tell").checked) };
  if (op === "add_tickets") {
    body.n = Number(v("ua-n")); if (!body.n || body.n !== Math.round(body.n)) { toast(UERR.bad_amount); return; }
    if (body.n < 0 && -body.n > Number(M.udata.tickets || 0)) { toast("They only have " + n(M.udata.tickets) + " tickets."); return; }
  }
  if (op === "add_tickets" && !confirm((body.n > 0 ? "Add " + n(body.n) + " tickets to " : "Remove " + n(-body.n) + " tickets from ") + u.email + "?")) return;
  if (op === "give_plus") { body.days = Number(v("ua-days")); if (!(body.days >= 1 && body.days <= 365)) { toast("Enter 1 to 365 days."); return; } if (!confirm("Give " + u.email + " " + n(body.days) + " days of Plus?")) return; }
  if (op === "end_plus" && !confirm("End Plus for " + u.email + " now?")) return;
  if (op === "note") body.note = v("ua-note");
  if (op === "delete") { body.confirm = v("ua-del"); if (!confirm("Delete " + u.email + " for good? This can’t be undone.")) return; }
  if (op === "suspend" && !confirm("Suspend " + u.email + "? They’ll be signed out and can’t sign in until you unsuspend them.")) return;
  M.uact = { busy: true }; render();
  api("user-action", body).then(function () {
    toast(UOK[op] || "Done."); M.wipe = true;
    if (op === "delete") { M.usel = null; M.udata = null; loadUsers(); return; }
    openUser(u.id);
  }).catch(function (e) { M.uact = {}; render(); toast(UERR[e && e.error] || "Couldn’t do that (" + ((e && e.error) || "error") + ")."); });
}

/* ---------- safety review ---------- */
var SREASON = { minor: "Possible child safety", sexual: "Sexual content", person: "Person", animal: "Live animal", document: "ID / document", restricted: "Restricted item" };
function vSafety() {
  var d = M.saf;
  var head = '<h1 class="h">Safety review</h1><div class="sub">Accounts paused after a photo was refused as possible child-safety content. Cuidella never keeps refused photos, so decide from the account history.</div>';
  if (!d) return head + '<p class="sub">Loading…</p>';
  var mg = canManage(), counts = d.counts || {};
  var holds = (d.holds || []).length ? d.holds.map(function (h) {
    return '<div class="card" style="border-left:4px solid #B3261E"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:15px">' + esc(h.email || h.user_id) + '</b><span class="tag off">Checks paused</span><span class="ks">' + ago(h.at) + "</span>" +
      '<button class="b s" style="margin-left:auto" data-a="open-user" data-id="' + esc(h.user_id) + '">Open account</button></div>' +
      '<div class="ks" style="margin-top:6px">Joined ' + day(h.joined) + " · " + n(h.checks) + " checks · " + n(h.refusals) + " refused photos in total · " + (h.feedback ? '<b style="color:#1A7F3C">' + n(h.feedback) + " “wrong call” report" + (h.feedback > 1 ? "s" : "") + "</b> from the user" : "no wrong-call report from the user") + "</div>" +
      (mg ? '<input class="in" id="sn-' + h.id + '" maxlength="500" placeholder="Note (optional, kept in the audit log)" style="margin-top:10px">' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="b s l" data-a="sa" data-op="clear" data-id="' + h.id + '">Clear: AI mistake</button><button class="b s" data-a="sa" data-op="ask" data-id="' + h.id + '">Ask the user what it was</button><button class="b s r" data-a="sa" data-op="suspend_report" data-id="' + h.id + '">Suspend account</button></div>' : '<p class="ks">Only owners and admins can decide.</p>') + "</div>";
  }).join("") : '<div class="card good"><b style="color:#1A7F3C">Nothing waiting.</b><div class="ks">No accounts are paused for review.</div></div>';
  var chips = Object.keys(SREASON).map(function (k) { return '<span class="tag" style="background:#F4F2FB;color:#1A0B5C">' + esc(SREASON[k]) + " · " + n(counts[k] || 0) + "</span>"; }).join(" ");
  var recent = '<table class="tb"><tr><th>When</th><th>User</th><th>Reason</th><th>User said wrong call</th><th>Review</th></tr>' + ((d.recent || []).length ? d.recent.map(function (r) {
    return "<tr><td>" + when(r.at) + '</td><td><a href="#" data-a="open-user" data-id="' + esc(r.user_id) + '">' + esc(r.email || String(r.user_id).slice(0, 8)) + "</a></td><td>" + esc(SREASON[r.reason] || r.reason) + "</td><td>" + (r.wrong_call ? '<span class="tag live">yes</span>' : '<span class="ks">—</span>') + '</td><td class="ks" style="white-space:normal">' + (r.reviewed_at ? "Reviewed " + day(r.reviewed_at) : r.reason === "minor" ? '<b style="color:#B3261E">Waiting</b>' : "Not needed") + (r.note ? " · " + esc(r.note) : "") + "</td></tr>";
  }).join("") : '<tr><td colspan="5" class="sub">No refused photos yet.</td></tr>') + "</table>";
  return head + sec("Waiting for a decision", (d.holds || []).length ? (d.holds.length + " account" + (d.holds.length > 1 ? "s" : "")) : "") + '<div style="display:flex;flex-direction:column;gap:12px">' + holds + "</div>" +
    '<div class="callout warn" style="margin-top:14px">Suspending signs the person out and blocks sign-in. It doesn’t report anything to anyone. If you believe a child is at risk, report it yourself to the police or your country’s child-protection hotline.</div>' +
    sec("Refused photos, last 7 days", n(d.feedback_7d) + " wrong-call reports") + '<div style="display:flex;gap:6px;flex-wrap:wrap">' + chips + "</div>" +
    '<div class="card" style="margin-top:12px;overflow:auto"><b>Latest 100</b>' + recent + "</div>";
}
function loadSafety() { return api("safety").then(function (j) { M.saf = j; render(); }).catch(failed("Couldn’t load safety review.", loadSafety, "safety")); }
function safetyAction(id, op) {
  var note = ($("sn-" + id) || {}).value || "";
  if (op === "suspend_report" && !confirm("Suspend this account? They’ll be signed out and can’t sign in.")) return;
  api("safety-action", { id: Number(id), op: op, note: note }).then(function (j) {
    toast(op === "clear" ? "Cleared. Their checks work again." : op === "ask" ? "Message sent. You’ll find it in Support." : "Account suspended.");
    loadSafety(); loadOverview();
  }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Your role can’t do that." : "Couldn’t do that."); });
}

/* ---------- support ---------- */
var STOPIC = { payments: "Payments & refunds", tickets: "Tickets", wrong_check: "Check got it wrong", wrong_result: "AI result report", account: "Account & sign-in", privacy: "Privacy & data", other: "Something else" };
function supTag(st) { return st === "open" ? '<span class="tag" style="background:#FFE3B0;color:#7A4400">Needs reply</span>' : st === "waiting" ? '<span class="tag" style="background:#EEE9FF;color:#5B2EFF">Waiting for user</span>' : '<span class="tag done">Solved</span>'; }
function vSupport() {
  var s = M.sup || {}, d = s.data, st = s.status || "open", cnt = (d && d.counts) || {};
  var tabs = [["reports", "Reports"], ["open", "Needs reply"], ["waiting", "Waiting for user"], ["solved", "Solved"], ["all", "All"]].filter(function (t) { return t[0] !== "reports" || !gen() || cnt.reports != null; }).map(function (t) {
    var c = t[0] === "all" ? "" : " " + n(cnt[t[0]] || 0);
    return '<button class="b' + (st === t[0] ? " on" : "") + '" data-a="sup-tab" data-v="' + t[0] + '">' + t[1] + c + "</button>";
  }).join("");
  var list = !d ? '<p class="sub">Loading…</p>' : !(d.threads || []).length ? '<p class="ks" style="padding:8px">Nothing here.</p>' : d.threads.map(function (t) {
    var on = M.thr && M.thr.id === t.id;
    return '<button class="th' + (on ? " on" : "") + '" data-a="open-thread" data-id="' + esc(t.id) + '"><div style="display:flex;gap:6px;align-items:center">' + (t.admin_unread ? '<span class="pdot" style="background:#5B2EFF"></span>' : "") + '<b style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(t.email || "user") + '</b><span class="ks">' + ago(t.updated_at) + "</span></div>" +
      '<div style="font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (t.kind === "report" ? '<span class="tag" style="background:#FFE9E5;color:#8A1C0A;margin-right:6px">R-' + esc(t.report_no) + "</span>" : "") + esc(t.subject || STOPIC[t.topic]) + '</div><div class="ks" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(STOPIC[t.topic] || t.topic) + " · " + esc(t.last || "") + "</div></button>";
  }).join("");
  return '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><div><h1 class="h">Support</h1><div class="sub">' + esc((d && d.subtitle) || "Messages from Help & support in the app. Replies show up in the user’s app with a notification.") + '</div></div><div class="seg">' + tabs + "</div></div>" +
    '<div class="sup"><div class="card thl">' + list + "</div>" + vThread() + "</div>";
}
function vThread() {
  var t = M.thr;
  if (!t) return '<div class="card" style="flex:1"><p class="sub">Pick a conversation on the left.</p></div>';
  if (!t.data) return '<div class="card" style="flex:1"><p class="sub">Loading…</p></div>';
  var th = t.data.thread || {}, u = t.data.user || {}, meta = th.meta || {};
  var msgs = (t.data.messages || []).map(function (m) {
    var me2 = m.sender === "admin";
    return '<div class="msg ' + (m.internal ? "int" : me2 ? "adm" : "usr") + '"><div class="ks" style="font-weight:700;margin-bottom:3px">' + (m.internal ? "Internal note · " + esc(m.admin_name || "") : me2 ? esc(m.admin_name || proj().name) + " · " + esc(proj().name) + " support" : esc(u.email || "User")) + " · " + when(m.at) + '</div><div style="white-space:pre-wrap;word-wrap:break-word;line-height:1.5">' + esc(m.body) + "</div></div>";
  }).join("");
  var metaLine = [meta.label, meta.device, meta.os, meta.app_version && "v" + meta.app_version, meta.lang].filter(Boolean).join(" · ");
  var conv = '<div class="card" style="flex:1;min-width:0;display:flex;flex-direction:column"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:15px;flex:1">' + esc(th.subject || "Conversation") + "</b>" + supTag(th.status) +
    (th.status === "solved" ? '<button class="b s" data-a="sup-status" data-v="open">Reopen</button>' : '<button class="b s" data-a="sup-status" data-v="solved">Mark solved</button>') + "</div>" +
    '<div class="ks">' + esc(STOPIC[th.topic] || th.topic) + " · started " + when(th.created_at) + (metaLine ? " · " + esc(metaLine) : "") + "</div>" +
    (t.data.report ? '<div style="margin-top:10px">' + reportBox(t.data.report, true) + "</div>" : "") +
    '<div class="msgs">' + msgs + "</div>" +
    '<form id="f-reply"><textarea class="in" id="r-body" rows="4" maxlength="' + (Number(t.data.reply_max) || 4000) + '" aria-label="Your reply" placeholder="Write a reply" style="height:auto;padding:10px 12px;resize:vertical">' + esc(t.draft || "") + "</textarea>" +
    '<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><label class="ks" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="r-int"> Internal note (the user won’t see it)</label><span style="flex:1"></span>' +
    '<button type="submit" class="b p" data-v="waiting"' + (t.busy ? " disabled" : "") + '>Send</button><button type="submit" class="b" data-v="solved"' + (t.busy ? " disabled" : "") + ">Send &amp; mark solved</button></div></form></div>";
  var side = '<div class="card" style="width:260px;flex-shrink:0;align-self:flex-start"><b>' + esc(u.name || "User") + '</b><div class="ks" style="word-break:break-all">' + esc(u.email || "") + "</div>" +
    '<div class="kvl"><span>Plan</span><b>' + esc(u.plan || "Free") + (u.plan === "Plus" ? " until " + day(u.plan_until) : "") + '</b></div><div class="kvl"><span>Tickets</span><b>' + n(u.tickets) + ' ◆</b></div>' + (u.checks == null ? "" : '<div class="kvl"><span>Checks</span><b>' + n(u.checks) + "</b></div>") + '<div class="kvl"><span>Joined</span><b>' + day(u.created_at) + "</b></div>" +
    '<div class="kl" style="margin-top:12px">RECENT TOP-UPS & GIFTS</div>' + ((u.purchases || []).length ? u.purchases.map(function (p) { return '<div class="kvl"><span>' + esc(REASON[p.reason] || p.reason) + " · " + day(p.at) + "</span><b>" + (p.delta > 0 ? "+" : "") + p.delta + "</b></div>"; }).join("") : '<div class="ks">None.</div>') +
    (u.id ? '<button class="b s" style="margin-top:12px;width:100%" data-a="open-user" data-id="' + esc(u.id) + '">Open account</button>' : "") + "</div>";
  return conv + side;
}
/* ---------- issue reports (Report a problem in the app) ---------- */
var RCAT = { bug: "App bug or crash", wrong_check: "A check got it wrong", payments: "Payment or tickets", other: "Something else" };
var RST = [["new", "New", "#FFE3B0", "#7A4400"], ["investigating", "Looking into it", "#CFE3FF", "#0B3A7A"], ["fixed", "Fixed", "#DDF7C8", "#1F5C08"], ["wont_fix", "Won’t fix", "#F1EFF8", "#6B6290"]];
function rstTag(st) { var r = RST.filter(function (x) { return x[0] === st; })[0] || RST[0]; return '<span class="tag" style="background:' + r[2] + ";color:" + r[3] + '">' + r[1] + "</span>"; }
function reportBox(r, inThread) {
  var c = r.context || {}, ck = c.check, dv = c.device || {}, cm = canManage();
  var ckLine = ck ? '<div class="kvl"><span>Check</span><b style="text-align:right">' + esc(ck.name || "Item") + " · " + esc(ck.kind === "price" ? "Price check" : ck.level === "ultra" ? "Ultra" : ck.level === "deep" ? "Deep" : "Quick") + (ck.verdict ? " · " + esc(ck.verdict) : "") +
    (ck.resale ? " · " + esc((ck.currency || "") + " " + ck.resale.join("–")) : ck.range ? " · " + esc((ck.currency || "") + " " + ck.range.join("–")) : "") + (ck.at ? " · " + day(typeof ck.at === "number" ? new Date(ck.at).toISOString() : ck.at) : "") + "</b></div>" +
    (c.refunded ? '<div class="ks" style="color:#1F5C08">Refunded ' + n(c.refunded.tickets) + " ticket(s) " + when(c.refunded.at) + (c.refunded.by ? " by " + esc(c.refunded.by) : "") + "</div>" : ck.ref && cm ? '<button class="b s" data-a="rep-refund" data-id="' + esc(r.id) + '" style="margin-top:6px">Refund this check</button>' : !ck.ref ? '<div class="ks">No ticket reference (made in an older app version), so refund by hand with Tickets.</div>' : "") : "";
  var shots = (r.shot_urls || []).length ? '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' + r.shot_urls.map(function (u, i) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener" title="Open screenshot ' + (i + 1) + '"><img src="' + esc(u) + '" alt="Screenshot ' + (i + 1) + '" style="width:92px;height:150px;object-fit:cover;border-radius:10px;border:1px solid #DDD6F5"></a>'; }).join("") + "</div>" : "";
  var dev = [dv.device, dv.os, dv.app_version && "v" + dv.app_version, c.screen, c.lang, c.currency].filter(Boolean).join(" · ");
  var errs = (c.errors || []).length ? '<details style="margin-top:6px"><summary class="ks" style="cursor:pointer">' + c.errors.length + " recent app error(s)</summary>" + c.errors.map(function (e) { return '<div class="ks" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;margin-top:4px">' + when(e.at) + " · " + esc(e.page || "") + " · " + esc(e.msg || "") + "</div>"; }).join("") + "</details>" : "";
  var sel = '<select class="in rep-st" aria-label="Report status" data-id="' + esc(r.id) + '" style="height:30px;width:auto;padding:0 8px"' + (cm ? "" : " disabled") + ">" + RST.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === (r.report_status || "new") ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>";
  return '<div style="border:1px solid #EEE9FA;border-radius:14px;padding:12px 14px;background:#FCFBFF"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>Report R-' + esc(r.report_no) + "</b>" + rstTag(r.report_status) + '<span class="tag" style="background:#F1EFF8;color:#3D3566">' + esc(RCAT[r.report_category] || "Report") + "</span>" + '<span style="flex:1"></span>' + sel + "</div>" +
    (!inThread ? '<div style="margin-top:6px;white-space:pre-wrap;font-size:13px">' + esc(r.body || r.subject || "") + '</div><div class="ks" style="margin-top:4px">' + when(r.created_at) + ' · <button type="button" data-a="open-thread" data-id="' + esc(r.id) + '" style="border:0;background:none;padding:0;color:#5B2EFF;font:inherit;font-weight:700;cursor:pointer">Open conversation &amp; reply →</button></div>' : "") +
    ckLine + shots + (dev ? '<div class="ks" style="margin-top:6px">' + esc(dev) + (c.page ? " · from " + esc(c.page) : "") + "</div>" : c.page ? '<div class="ks" style="margin-top:6px">From ' + esc(c.page) + "</div>" : "") + errs + "</div>";
}
function userReports(d) {
  var list = d.reports || [];
  if (!list.length) return "";
  var open = list.filter(function (r) { return r.report_status === "new" || r.report_status === "investigating"; }).length;
  return '<div class="card" style="margin-top:14px"><b>Reports</b> <span class="ks">' + n(list.length) + " sent · " + n(open) + ' open · from “Report a problem” in the app</span><div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">' + list.map(function (r) { return reportBox(r, false); }).join("") + "</div></div>";
}
function repReload() { if (M.page === "support" && M.thr && M.thr.id) { openThread(M.thr.id); loadSupport(); } else if (M.gu && M.gu.id) gOpenUser(M.gu.id); else if (M.usel) openUser(M.usel); }
function loadSupport() { var st = (M.sup && M.sup.status) || "open"; return api("support", { status: st }).then(function (j) { M.sup = { status: st, data: j }; M.supUnread = (j.counts || {}).unread || 0; render(); }).catch(failed("Couldn’t load support.", loadSupport, "support")); }
function openThread(id) {
  if (M.page !== "support") { M.page = "support"; M.usel = null; if (!M.sup) loadSupport(); }
  M.fail = null; if (!M.thr || M.thr.id !== id) M.thr = { id: id }; render();
  return api("thread", { id: id }).then(function (j) { if (M.thr && M.thr.id === id) { M.thr.data = j; render(); var b = document.querySelector(".msgs"); if (b) b.scrollTop = b.scrollHeight; loadSupport(); } }).catch(failed("Couldn’t open that conversation.", function () { openThread(id); }, "support"));
}
function sendReply(status, only) {
  var t = M.thr; if (!t) return;
  var body = only ? "" : (($("r-body") || {}).value || "").trim(), internal = !only && !!($("r-int") && $("r-int").checked);
  if (!body && !status) return;
  if (!body && status !== "solved" && status !== "open") { toast("Write a reply first."); return; }
  var keep = (($("r-body") || {}).value || ""); t.busy = true; t.draft = keep; render();
  api("support-reply", { id: t.id, body: body, internal: internal, status: internal ? null : status }).then(function () {
    t.busy = false; t.draft = only ? keep : ""; if (!only) M.wipe = true; toast(!body ? (status === "solved" ? "Marked solved." : "Reopened.") : internal ? "Note saved." : "Reply sent."); openThread(t.id);
  }).catch(function (e) { t.busy = false; render(); toast(e && e.error === "bad_body" ? "Write a reply first." : e && e.error === "too_long" ? "That reply is too long. Keep it under " + n((t.data || {}).reply_max || 4000) + " characters." : e && (e.error === "timeout" || e.error === "unreachable") ? "No answer from the server. Open the conversation again to see whether it was sent." : "Couldn’t send. Your text is still here."); });
}

/* ---------- finance ---------- */
var FIN = [["fin", "Overview"], ["fin:revcost", "Revenue vs. Cost Over Time"], ["fin:bridge", "Net Profit Bridge"], ["fin:volume", "Ticket Volume: Sold vs. Used"], ["fin:tiers", "Revenue & Margin by Ticket Tier"], ["fin:channels", "Sales Channel Performance"], ["fin:budget", "Budget vs. Actual"], ["fin:costs", "Cost Breakdown"], ["fin:prices", "Prices by Country"], ["fin:settings", "Finance settings"]];
var FIN_TITLES = ["Ticket Revenue & Profitability Dashboard", "Event Ticketing & Financial Performance Overview", "Box Office Financial Summary", "Ticketing Operations & Margin Tracker", "Event P&L (Profit & Loss) Dashboard"];
// The server stores the old names, so only the wording shown changes.
var FIN_LABEL = { "Ticket Revenue & Profitability Dashboard": "Ticket revenue and profit", "Event Ticketing & Financial Performance Overview": "Financial performance", "Box Office Financial Summary": "Financial summary", "Ticketing Operations & Margin Tracker": "Tickets and margin", "Event P&L (Profit & Loss) Dashboard": "Profit and loss" };
var FIN_NAV = { "fin:revcost": "Revenue vs. Cost", "fin:bridge": "Profit bridge", "fin:volume": "Sold vs. used", "fin:tiers": "By ticket tier", "fin:channels": "Sales channels", "fin:budget": "Budget vs. actual", "fin:costs": "Cost breakdown", "fin:prices": "Prices by country", "fin:settings": "Settings", fin: "Overview" };
var TIER = { starter: "10 tickets", popular: "30 tickets", power: "80 tickets", plus: "Cuidella Plus · monthly", plusyear: "Cuidella Plus · yearly", st5: "+5 GB storage", st25: "+25 GB storage", st100: "+100 GB storage" };
var CHAN = { fpx: "FPX online banking", card: "Card", tng: "Touch ’n Go", grab: "GrabPay", google_play: "Google Play", demo: "Demo top-up", unknown: "Not recorded" };
var AIK = { quick: "Quick checks", deep: "Deep checks", watch: "Wishlist watches", price_alert: "Plus price alerts", econ: "Economy refresh" };
function rm(x, d) { x = Number(x || 0); var neg = x < 0; x = Math.abs(x); return (neg ? "−" : "") + "RM " + x.toLocaleString(undefined, { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
function finSet() { var s = (M.fin && M.fin.settings) || {}; return { fx: Number(s.fx_usd) || 4.1, sf: Number(s.store_fee_pct == null ? 15 : s.store_fee_pct), tax: Number(s.tax_pct == null ? 8 : s.tax_pct), pf: Number(s.payment_fee_pct || 0), fixed: Array.isArray(s.fixed) ? s.fixed : [], mkt: Number(s.marketing_monthly || 0), bRev: Number(s.budget_revenue_monthly || 0), bCost: Number(s.budget_cost_monthly || 0), title: s.title || FIN_TITLES[0] }; }
function finAiSrc() { var c = M.finCon; return c && c.connected && !c.error && c.per_day && M.finAiSrc !== "app" ? "console" : "app"; }
function finCalc(d) {
  var s = finSet(), days = d.days || [], N = days.length || 1, fixedM = s.fixed.reduce(function (a, f) { return a + Number(f.amount || 0); }, 0);
  var src = finAiSrc(), bill = {}; if (src === "console") (M.finCon.per_day || []).forEach(function (b) { bill[b.d] = Number(b.usd); });
  var rows = days.map(function (x) {
    var rev = Number(x.revenue), tax = rev * s.tax / (100 + s.tax), net = rev - tax, store = net * s.sf / 100, pay = net * s.pf / 100, ai = (src === "console" ? (bill[String(x.d).slice(0, 10)] || 0) : Number(x.ai_usd)) * s.fx, fixed = fixedM / 30.4, mkt = s.mkt / 30.4;
    var cost = tax + store + pay + ai + fixed + mkt;
    return { d: x.d, rev: rev, tax: tax, store: store, pay: pay, ai: ai, fixed: fixed, mkt: mkt, cost: cost, profit: rev - cost, sold: Number(x.sold), free: Number(x.free), used: Number(x.used), orders: Number(x.orders) };
  });
  var T = rows.reduce(function (a, r) { Object.keys(r).forEach(function (k) { if (k !== "d") a[k] = (a[k] || 0) + r[k]; }); return a; }, {});
  ["rev", "tax", "store", "pay", "ai", "fixed", "mkt", "cost", "profit", "sold", "free", "used", "orders"].forEach(function (k) { T[k] = T[k] || 0; });
  var tierTickets = (d.tiers || []).filter(function (t) { return t.kind !== "storage"; });
  var ticketRev = tierTickets.reduce(function (a, t) { return a + Number(t.revenue); }, 0), ticketSold = tierTickets.reduce(function (a, t) { return a + Number(t.tickets); }, 0);
  var tiers = (d.tiers || []).map(function (t) {
    var rev = Number(t.revenue), tax = rev * s.tax / (100 + s.tax), fees = (rev - tax) * (s.sf + s.pf) / 100, ai = t.kind === "storage" ? 0 : T.ai * (ticketSold ? Number(t.tickets) / ticketSold : 0);
    var margin = rev - tax - fees - ai;
    return { pack: t.pack, name: TIER[t.pack] || t.pack, kind: t.kind, orders: Number(t.orders), tickets: Number(t.tickets), rev: rev, margin: margin, mpct: rev ? margin / rev * 100 : 0, per: t.tickets ? rev / t.tickets : 0 };
  });
  var budRev = s.bRev * N / 30.4, budCost = s.bCost * N / 30.4;
  var chk = d.checks || {}, kinds = {}; (d.ai_kinds || []).forEach(function (k) { kinds[k.kind] = (kinds[k.kind] || 0) + Number(k.usd) * s.fx; });
  return { s: s, rows: rows, T: T, N: N, fixedM: fixedM, tiers: tiers, ticketRev: ticketRev, ticketSold: ticketSold,
    avgPrice: ticketSold ? ticketRev / ticketSold : 0, margin: T.rev ? T.profit / T.rev * 100 : 0, cpt: T.used ? T.cost / T.used : 0, aipt: T.used ? T.ai / T.used : 0,
    redeem: (T.sold + T.free) ? T.used / (T.sold + T.free) * 100 : 0, cac: d.new_payers ? T.mkt / d.new_payers : 0,
    budRev: budRev, budCost: budCost, kinds: kinds, chk: chk,
    channels: (d.channels || []).map(function (c) { return { name: CHAN[c.channel] || c.channel, orders: Number(c.orders), rev: Number(c.revenue), buyers: Number(c.buyers), aov: c.orders ? Number(c.revenue) / c.orders : 0 }; }) };
}
function bucket(rows, keys) {
  if (rows.length <= 62) return rows.map(function (r) { var o = { label: String(r.d).slice(5).replace("-", "/") }; keys.forEach(function (k) { o[k] = r[k]; }); return o; });
  var out = []; for (var i = 0; i < rows.length; i += 7) { var ch = rows.slice(i, i + 7), o = { label: "wk " + String(ch[0].d).slice(5).replace("-", "/") }; keys.forEach(function (k) { o[k] = ch.reduce(function (a, r) { return a + r[k]; }, 0); }); out.push(o); }
  return out;
}
function fLegend(items) { return '<div class="flg">' + items.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + esc(x[0]) + "</span>"; }).join("") + "</div>"; }
function fLine(pts, series, big) {
  if (!pts.length) return '<p class="ks">No data yet.</p>';
  var W = 640, H = big ? 220 : 150, P = 6, vals = []; series.forEach(function (s) { pts.forEach(function (p) { vals.push(p[s[0]]); }); });
  var mx = Math.max.apply(null, vals.concat([1])), mn = Math.min.apply(null, vals.concat([0])), rg = mx - mn || 1, step = pts.length > 1 ? (W - 2 * P) / (pts.length - 1) : 0;
  var y = function (v) { return P + (mx - v) / rg * (H - 2 * P); }, x = function (i) { return P + i * step; };
  var zero = mn < 0 ? '<line x1="0" x2="' + W + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#C9BEFF" stroke-dasharray="4 4"/>' : "";
  var lines = series.map(function (s) { var dd = pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p[s[0]]).toFixed(1); }).join(" ");
    return (s[3] ? '<path d="' + dd + " L" + x(pts.length - 1).toFixed(1) + " " + H + " L" + P + " " + H + 'Z" fill="' + s[2] + '" opacity=".12"/>' : "") + '<path d="' + dd + '" fill="none" stroke="' + s[2] + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      pts.map(function (p, i) { return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p[s[0]]).toFixed(1) + '" r="' + (pts.length > 40 ? 0 : 3) + '" fill="' + s[2] + '"><title>' + esc(p.label) + " · " + esc(s[1]) + ": " + rm(p[s[0]]) + "</title></circle>"; }).join(""); }).join("");
  var every = Math.ceil(pts.length / 8), lab = pts.map(function (p, i) { return i % every === 0 || i === pts.length - 1 ? '<text x="' + x(i).toFixed(1) + '" y="' + (H + 16) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + esc(p.label) + "</text>" : ""; }).join("");
  return fLegend(series.map(function (s) { return [s[1], s[2]]; })) + '<svg width="100%" viewBox="0 0 ' + W + " " + (H + 22) + '" role="img" aria-label="' + esc(series.map(function (s) { return s[1]; }).join(" and ")) + ' over time">' + zero + lines + lab + "</svg>";
}
function fBars(pts, series, big) {
  if (!pts.length) return '<p class="ks">No data yet.</p>';
  var W = 640, H = big ? 220 : 150, mx = 1; pts.forEach(function (p) { series.forEach(function (s) { mx = Math.max(mx, p[s[0]]); }); });
  var gw = W / pts.length, bw = Math.max(2, Math.min(18, gw * 0.8 / series.length)), every = Math.ceil(pts.length / 8);
  var bars = pts.map(function (p, i) { return series.map(function (s, j) { var h = p[s[0]] / mx * H, bx = i * gw + (gw - bw * series.length) / 2 + j * bw; return '<rect x="' + bx.toFixed(1) + '" y="' + (H - h).toFixed(1) + '" width="' + (bw - 1) + '" height="' + Math.max(p[s[0]] ? 1.5 : 0, h).toFixed(1) + '" rx="2" fill="' + s[2] + '"><title>' + esc(p.label) + " · " + esc(s[1]) + ": " + n(p[s[0]]) + "</title></rect>"; }).join("") +
    (i % every === 0 || i === pts.length - 1 ? '<text x="' + (i * gw + gw / 2).toFixed(1) + '" y="' + (H + 16) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + esc(p.label) + "</text>" : ""); }).join("");
  return fLegend(series.map(function (s) { return [s[1], s[2]]; })) + '<svg width="100%" viewBox="0 0 ' + W + " " + (H + 22) + '" role="img" aria-label="' + esc(series.map(function (s) { return s[1]; }).join(", ")) + ' per period">' + bars + "</svg>";
}
function fWaterfall(c, big) {
  var T = c.T, steps = [["Revenue", T.rev, "start"], ["Taxes", -T.tax], ["Store fees", -T.store], ["Payment fees", -T.pay], ["AI (API)", -T.ai], ["Fixed & ops", -T.fixed], ["Marketing", -T.mkt], ["Net profit", T.profit, "end"]];
  var W = 640, H = big ? 220 : 160, run = 0, lo = 0, hi = Math.max(T.rev, 1);
  steps.forEach(function (s) { if (s[2] === "start") run = s[1]; else if (!s[2]) { run += s[1]; lo = Math.min(lo, run); } }); lo = Math.min(lo, T.profit);
  var rg = hi - lo || 1, y = function (v) { return 18 + (hi - v) / rg * (H - 26); }, gw = W / steps.length, bw = gw * 0.62; run = 0;
  var g = steps.map(function (s, i) {
    var top, bot, col;
    if (s[2] === "start") { top = s[1]; bot = 0; col = "#5B2EFF"; run = s[1]; }
    else if (s[2] === "end") { top = Math.max(s[1], 0); bot = Math.min(s[1], 0); col = s[1] >= 0 ? "#1A7F3C" : "#B3261E"; }
    else { top = run; run += s[1]; bot = run; col = "#E0457B"; }
    var y1 = y(Math.max(top, bot)), y2 = y(Math.min(top, bot)), x0 = i * gw + (gw - bw) / 2;
    return '<rect x="' + x0.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1.5, y2 - y1).toFixed(1) + '" rx="4" fill="' + col + '"><title>' + s[0] + ": " + rm(s[1]) + "</title></rect>" +
      '<text x="' + (x0 + bw / 2).toFixed(1) + '" y="' + (y1 - 4).toFixed(1) + '" font-size="10" font-weight="700" fill="#1A0B5C" text-anchor="middle">' + (s[1] < 0 ? "−" : "") + Math.abs(Math.round(s[1])).toLocaleString() + "</text>" +
      '<text x="' + (x0 + bw / 2).toFixed(1) + '" y="' + (H + 14) + '" font-size="10" fill="#6B6290" text-anchor="middle">' + s[0] + "</text>";
  }).join("");
  return '<svg width="100%" viewBox="0 0 ' + W + " " + (H + 20) + '" role="img" aria-label="Revenue to net profit bridge"><line x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" stroke="#DDD6F5"/>' + g + "</svg>";
}
function fH(rows, fmt, col) {
  if (!rows.length) return '<p class="ks">No data yet.</p>';
  var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r[1]); }).concat([1e-9]));
  return rows.map(function (r) { return '<div class="hb"><span class="hbl" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="hbt"><span style="width:' + Math.max(1.5, Math.abs(r[1]) / mx * 100) + "%;background:" + (r[2] || col || "#5B2EFF") + '"></span></span><b>' + (fmt ? fmt(r[1]) : n(r[1])) + "</b></div>"; }).join("");
}
function finAiChip() {
  var c = M.finCon; if (!c || !c.connected || c.error || !c.per_day) return "";
  var src = finAiSrc();
  return '<div class="seg" title="Where the AI cost in this P&amp;L comes from"><button class="b' + (src === "console" ? " on" : "") + '" data-a="fin-ai" data-v="console">AI: Console billed</button><button class="b' + (src === "app" ? " on" : "") + '" data-a="fin-ai" data-v="app">AI: Cuidella estimate</button></div>';
}
function finHead(title, sub, back) {
  var days = M.finDays || 30;
  return '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px"><div>' + (back ? '<button class="b s" data-p="fin">← Finance overview</button>' : "") + '<h1 class="h"' + (back ? ' style="margin-top:10px"' : "") + ">" + esc(title) + '</h1><div class="sub">' + esc(proj().name) + " · " + esc(sub || "last " + (days === 365 ? "12 months" : days + " days")) + ' · all amounts in RM</div></div>' +
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="seg">' + [7, 30, 90, 365].map(function (x) { return '<button class="b' + (x === days ? " on" : "") + '" data-a="fin-days" data-v="' + x + '">' + (x === 365 ? "12 months" : x + " days") + "</button>"; }).join("") + '</div>' + finAiChip() + "</div></div>" +
    (M.fin && !M.fin.has_real ? '<div class="card" style="margin-top:14px;background:#F4F1FE;box-shadow:none;border:1px solid #DDD3FF"><b>No real sales yet.</b> <span class="ks">Revenue, orders and payers show here as soon as Google Play billing is live. Test top-ups from the app are left out. Costs, tickets used and AI spend below are live.</span></div>' : "");
}
function finCard(title, page, body, sub) { return '<div class="card fc fcl" data-p="' + page + '" role="link" tabindex="0" aria-label="' + esc(title) + '. Open"><div class="fch"><b>' + esc(title) + "</b>" + (sub ? '<span class="ks">' + esc(sub) + "</span>" : "") + '<span class="b s">Open →</span></div>' + body + "</div>"; }
function costCats(c) {
  var T = c.T;
  return [["AI (Anthropic API)", T.ai, "#5B2EFF"], ["Store fees (Google Play)", T.store, "#E0457B"], ["Taxes on sales", T.tax, "#FF8A00"], ["Payment processing", T.pay, "#1E5FA8"], ["Fixed & operational", T.fixed, "#0F9D9A"], ["Marketing", T.mkt, "#1A7F3C"]];
}
function vFinance() {
  var d = M.fin, page = M.page;
  if (page === "fin:settings") return vFinSettings();
  if (page === "fin:prices") return vPrices();
  if (!d) return finHead(page === "fin" ? FIN_LABEL[finSet().title] || finSet().title : FIN.filter(function (x) { return x[0] === page; })[0][1], "", page !== "fin") + '<div class="mload"><span></span><span></span><span></span></div>';
  var c = finCalc(d), T = c.T, pts;
  if (page === "fin") {
    var k = [
      ["Total Revenue", rm(T.rev), n(T.orders) + " orders", "", { p: "fin:revcost" }], ["Total Tickets Used", n(T.used), n(T.sold) + " sold · " + n(T.free) + " free given", "", { p: "fin:volume" }],
      ["Average Price per Ticket", rm(c.avgPrice), "ticket packs and Plus", "", { p: "fin:tiers" }], ["Total Cost", rm(T.cost), "AI, fees, taxes, fixed, marketing", "", { p: "fin:costs", sec: "c0" }],
      ["Net Profit", rm(T.profit), T.profit >= 0 ? "after every cost" : "loss after every cost", T.profit >= 0 ? "good" : "bad", { p: "fin:bridge" }], ["Net Profit Margin (%)", (T.rev ? c.margin.toFixed(1) : "0.0") + "%", "net profit ÷ revenue", T.rev && c.margin < 0 ? "bad" : "", { p: "fin:revcost" }],
      ["Cost per Ticket", rm(c.cpt), "AI alone: " + rm(c.aipt) + " per ticket used", "", { p: "fin:costs", sec: "c1" }], ["Ticket Redemption Rate (%)", c.redeem.toFixed(1) + "%", "used ÷ (sold + free) in this period", "", { p: "fin:volume" }]
    ];
    pts = bucket(c.rows, ["rev", "cost", "profit", "sold", "used", "free"]);
    var cats = costCats(c);
    return finHead(FIN_LABEL[c.s.title] || c.s.title) +
      '<div class="g4" style="margin-top:16px">' + k.map(function (x) { return kcard(x[0], x[1], x[2], x[3], x[4]); }).join("") + "</div>" +
      '<div class="g2" style="margin-top:14px">' +
        finCard("Revenue vs. Cost Over Time", "fin:revcost", fLine(pts, [["rev", "Revenue", "#5B2EFF", 1], ["cost", "Cost", "#E0457B"]])) +
        finCard("Net Profit Bridge (Revenue to Profit Waterfall)", "fin:bridge", fWaterfall(c)) +
        finCard("Ticket Volume: Sold vs. Used", "fin:volume", fBars(pts, [["sold", "Sold", "#5B2EFF"], ["used", "Used", "#6E8F00"]])) +
        finCard("Revenue & Margin by Ticket Tier", "fin:tiers", fH(c.tiers.map(function (t) { return [t.name, t.rev]; }), function (v) { return rm(v, 0); })) +
        finCard("Sales Channel Performance", "fin:channels", fH(c.channels.map(function (x) { return [x.name, x.rev]; }), function (v) { return rm(v, 0); }, "#1E5FA8")) +
        finCard("Budget vs. Actual Financial Variance", "fin:budget", budgetBody(c, false)) +
      "</div>" + sec("Detailed cost breakdown", "where the money goes") +
      '<div class="g3">' + [["Total Cost Details", rm(T.cost), "every cost line"], ["Direct & Variable Costs (Per-Ticket Expenses)", rm(c.aipt), "AI cost per ticket used"], ["Fixed & Operational Costs", rm(T.fixed), rm(c.fixedM, 0) + " a month"], ["Ticketing & Payment Processing Fees", rm(T.store + T.pay + T.tax), "store fees, payment fees, taxes"], ["Marketing Spend & Customer Acquisition Cost (CAC)", rm(T.mkt), "CAC " + rm(c.cac) + " · " + n(d.new_payers) + " new payers"], ["Expense Breakdown by Category", cats.filter(function (x) { return x[1] > 0; }).length + " categories", "share of total cost"]].map(function (x, i) {
        return '<button class="card click" data-p="fin:costs" data-sec="c' + i + '"><div class="kl">' + esc(x[0].toUpperCase()) + '</div><div class="kv" style="font-size:22px">' + x[1] + '</div><div class="ks">' + esc(x[2]) + '</div><div class="more">See detail →</div></button>'; }).join("") + "</div>";
  }
  var title = FIN.filter(function (x) { return x[0] === page; })[0][1], body = "";
  pts = bucket(c.rows, ["rev", "cost", "profit", "sold", "used", "free", "orders", "ai", "store", "tax", "pay"]);
  if (page === "fin:revcost") {
    body = '<div class="card" style="margin-top:14px">' + fLine(pts, [["rev", "Revenue", "#5B2EFF", 1], ["cost", "Cost", "#E0457B"], ["profit", "Net profit", "#1A7F3C"]], true) + "</div>" +
      tbl("By period", ["Period", "Revenue:r", "Cost:r", "Net profit:r", "Margin:r"], pts.slice().reverse().map(function (p) { return [p.label, rm(p.rev), rm(p.cost), rm(p.profit), p.rev ? (p.profit / p.rev * 100).toFixed(1) + "%" : "—"]; }));
  } else if (page === "fin:bridge") {
    body = '<div class="card" style="margin-top:14px">' + fWaterfall(c, true) + "</div>" +
      tbl("Revenue to profit", ["Step", "Amount:r", "% of revenue:r"], [["Revenue", T.rev], ["− Taxes on sales (" + c.s.tax + "%)", -T.tax], ["− Store fees (" + c.s.sf + "%)", -T.store], ["− Payment fees (" + c.s.pf + "%)", -T.pay], ["− AI (Anthropic API)", -T.ai], ["− Fixed & operational", -T.fixed], ["− Marketing", -T.mkt], ["= Net profit", T.profit]].map(function (r) { return [r[0], rm(r[1]), T.rev ? (r[1] / T.rev * 100).toFixed(1) + "%" : "—"]; }));
  } else if (page === "fin:volume") {
    body = '<div class="g4" style="margin-top:14px">' + kcard("Tickets sold", n(T.sold), "paid packs and Plus") + kcard("Free tickets given", n(T.free), "sign-up and coupons") + kcard("Tickets used", n(T.used), "checks and watches, after refunds") + kcard("Redemption rate", c.redeem.toFixed(1) + "%", "used ÷ (sold + free)") + "</div>" +
      '<div class="card" style="margin-top:14px">' + fBars(pts, [["sold", "Sold", "#5B2EFF"], ["free", "Free", "#C9BEFF"], ["used", "Used", "#6E8F00"]], true) + "</div>" +
      tbl("Tickets used by type", ["Type", "Tickets:r"], (d.used_by || []).map(function (u) { return [({ check: "Checks", watch: "Wishlist watches" })[u.reason] || u.reason, n(u.tickets)]; }));
  } else if (page === "fin:tiers") {
    body = '<div class="card" style="margin-top:14px"><b>Revenue by tier</b><div style="margin-top:10px">' + fH(c.tiers.map(function (t) { return [t.name, t.rev]; }), function (v) { return rm(v, 0); }) + '</div></div>' +
      tbl("Revenue & margin by ticket tier", ["Tier", "Orders:r", "Tickets:r", "Revenue:r", "Price per ticket:r", "Est. margin:r", "Margin %:r"], c.tiers.map(function (t) { return [t.name, n(t.orders), t.kind === "storage" ? "—" : n(t.tickets), rm(t.rev), t.tickets ? rm(t.per) : "—", rm(t.margin), t.mpct.toFixed(1) + "%"]; })) +
      '<p class="ks" style="margin-top:8px">Margin = revenue − taxes − store and payment fees − AI cost shared out by tickets sold. Fixed costs and marketing aren’t split by tier.</p>';
  } else if (page === "fin:channels") {
    body = '<div class="card" style="margin-top:14px"><b>Revenue by channel</b><div style="margin-top:10px">' + fH(c.channels.map(function (x) { return [x.name, x.rev]; }), function (v) { return rm(v, 0); }, "#1E5FA8") + '</div></div>' +
      tbl("Sales channel performance", ["Channel", "Orders:r", "Buyers:r", "Revenue:r", "Avg order:r", "Share:r"], c.channels.map(function (x) { return [x.name, n(x.orders), n(x.buyers), rm(x.rev), rm(x.aov), T.rev ? (x.rev / T.rev * 100).toFixed(1) + "%" : "—"]; }));
  } else if (page === "fin:budget") {
    body = '<div class="card" style="margin-top:14px">' + budgetBody(c, true) + "</div>";
  } else if (page === "fin:costs") {
    var cats = costCats(c), kinds = Object.keys(c.kinds).map(function (k) { return [AIK[k] || k, c.kinds[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var chk = c.chk, perCheck = [["Quick check (1 ticket)", c.kinds.quick, chk.quick, 1], ["Deep check (3 tickets)", c.kinds.deep, chk.deep, 3], ["Wishlist watch (1 ticket or free with Plus)", c.kinds.watch, chk.watch, 1]];
    body = '<div id="h-c0">' + sec("Total Cost Details") + tbl("", ["Cost line", "Amount:r", "Share:r"], cats.map(function (x) { return [x[0], rm(x[1]), T.cost ? (x[1] / T.cost * 100).toFixed(1) + "%" : "—"]; }).concat([["Total cost", rm(T.cost), "100%"]]), true) + "</div>" +
      '<div id="h-c1">' + sec("Direct & Variable Costs (Per-Ticket Expenses)", "AI cost per check and per ticket") + tbl("", ["Check type", "Checks:r", "AI cost:r", "Per check:r", "Per ticket:r"], perCheck.map(function (r) { var cost = r[1] || 0, cnt = Number(r[2] || 0); return [r[0], n(cnt), rm(cost), cnt ? rm(cost / cnt) : "—", cnt ? rm(cost / cnt / r[3]) : "—"]; }).concat([["All tickets used", n(T.used), rm(T.ai), "—", rm(c.aipt)]]), true) + "</div>" +
      '<div id="h-c2">' + sec("Fixed & Operational Costs", "monthly amounts from Finance settings, spread over the period") + tbl("", ["Item", "Per month:r", "This period:r"], c.s.fixed.map(function (f) { return [f.name, rm(f.amount), rm(Number(f.amount) * c.N / 30.4)]; }).concat([["Total", rm(c.fixedM), rm(T.fixed)]]), true) + '<button class="b s" data-p="fin:settings" style="margin-top:8px">Edit fixed costs</button></div>' +
      '<div id="h-c3">' + sec("Ticketing & Payment Processing Fees") + tbl("", ["Fee", "Rate:r", "Amount:r"], [["Google Play service and billing fee", c.s.sf + "% of sales after tax", rm(T.store)], ["Payment processing", c.s.pf + "%", rm(T.pay)], ["Taxes included in prices (SST / digital tax)", c.s.tax + "%", rm(T.tax)], ["Total", "", rm(T.store + T.pay + T.tax)]], true) + "</div>" +
      '<div id="h-c4">' + sec("Marketing Spend & Customer Acquisition Cost (CAC)") + '<div class="g4">' + kcard("Marketing spend", rm(T.mkt), rm(c.s.mkt, 0) + " a month") + kcard("New paying customers", n(d.new_payers), "first purchase in this period") + kcard("CAC", rm(c.cac), "marketing ÷ new paying customers") + kcard("Revenue per payer", rm(d.payers ? T.rev / d.payers : 0), n(d.payers) + " paying customers") + "</div></div>" +
      '<div id="h-c5">' + sec("Expense Breakdown by Category") + '<div class="g2"><div class="card"><b>By category</b><div style="margin-top:10px">' + fH(cats.map(function (x) { return [x[0], x[1], x[2]]; }), function (v) { return rm(v); }) + '</div></div><div class="card"><b>AI cost by job</b><div style="margin-top:10px">' + fH(kinds, function (v) { return rm(v); }) + "</div></div></div></div>";
  }
  return finHead(title, "", true) + body;
}
function budgetBody(c, big) {
  var T = c.T, s = c.s;
  if (!s.bRev && !s.bCost) return '<p class="ks">No budget set yet. Add a monthly revenue and cost budget in <a href="#" data-p="fin:settings">Finance settings</a>.</p>';
  var rows = [["Revenue", c.budRev, T.rev, 1], ["Cost", c.budCost, T.cost, -1], ["Net profit", c.budRev - c.budCost, T.profit, 1]];
  var mx = Math.max.apply(null, rows.map(function (r) { return Math.max(Math.abs(r[1]), Math.abs(r[2])); }).concat([1]));
  var vis = rows.map(function (r) { var v = r[2] - r[1], good = v * r[3] >= 0; return '<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:12px"><b>' + r[0] + '</b><span style="color:' + (good ? "#1A7F3C" : "#B3261E") + ';font-weight:700">' + (v >= 0 ? "+" : "") + rm(v) + (r[1] ? " (" + (v / Math.abs(r[1]) * 100).toFixed(1) + "%)" : "") + "</span></div>" +
    '<div class="bva"><span style="width:' + (Math.abs(r[1]) / mx * 100) + '%;background:#C9BEFF"></span></div><div class="bva"><span style="width:' + (Math.abs(r[2]) / mx * 100) + "%;background:" + (good ? "#5B2EFF" : "#E0457B") + '"></span></div></div>'; }).join("");
  return fLegend([["Budget", "#C9BEFF"], ["Actual", "#5B2EFF"]]) + vis + (big ? tbl("Variance", ["Line", "Budget:r", "Actual:r", "Variance:r", "Variance %:r"], rows.map(function (r) { var v = r[2] - r[1]; return [r[0], rm(r[1]), rm(r[2]), (v >= 0 ? "+" : "") + rm(v), r[1] ? (v / Math.abs(r[1]) * 100).toFixed(1) + "%" : "—"]; })) + '<p class="ks" style="margin-top:8px">Monthly budgets are spread evenly over the ' + c.N + "-day period.</p>" : "");
}
function tbl(title, cols, rows, flat) {
  var cc = cols.map(function (x) { var p = x.split(":"); return { l: p[0], r: p[1] === "r" }; });
  return '<div class="card" style="margin-top:' + (flat ? 0 : 14) + 'px">' + (title ? "<b>" + esc(title) + "</b>" : "") + '<div style="overflow:auto;margin-top:' + (title ? 8 : 0) + 'px"><table class="tb"><tr>' + cc.map(function (c) { return "<th" + (c.r ? ' style="text-align:right"' : "") + ">" + esc(c.l) + "</th>"; }).join("") + "</tr>" +
    (rows.length ? rows.map(function (r, i) { var last = /^(Total|= )/.test(String(r[0])); return "<tr" + (last ? ' style="font-weight:800"' : "") + ">" + r.map(function (v, j) { return "<td" + (cc[j] && cc[j].r ? ' style="text-align:right;font-variant-numeric:tabular-nums"' : "") + ">" + esc(v) + "</td>"; }).join("") + "</tr>"; }).join("") : '<tr><td colspan="' + cc.length + '" class="sub">Nothing here yet.</td></tr>') + "</table></div></div>";
}
function vFinSettings() {
  var s = finSet(), f = M.finForm || (M.finForm = { fixed: s.fixed.map(function (x) { return { name: x.name, amount: x.amount }; }) });
  var ro = !canManage();
  var num = function (id, label, v, hint) { return '<div><label class="lab" for="' + id + '">' + label + '</label><input class="in" id="' + id + '" inputmode="decimal" value="' + esc(v) + '"' + (ro ? " disabled" : "") + ">" + (hint ? '<div class="ks">' + hint + "</div>" : "") + "</div>"; };
  return '<div><button class="b s" data-p="fin">← Finance overview</button><h1 class="h" style="margin-top:10px">Finance settings</h1><div class="sub">These turn raw sales and AI usage into a P&amp;L. Changes are saved for every admin and logged in the audit log.</div></div>' +
    '<form id="f-fin" class="card" style="margin-top:16px;max-width:760px">' +
    '<label class="lab" for="fs-title">DASHBOARD TITLE</label><select class="in" id="fs-title"' + (ro ? " disabled" : "") + ">" + FIN_TITLES.map(function (t) { return '<option value="' + esc(t) + '"' + (t === s.title ? " selected" : "") + ">" + esc(FIN_LABEL[t] || t) + "</option>"; }).join("") + "</select>" +
    '<div class="row2">' + num("fs-fx", "RM PER US$1 (AI COSTS ARE BILLED IN US$)", s.fx) + num("fs-sf", "STORE FEE %", s.sf, "Google Play: 15% for subscriptions") + "</div>" +
    '<div class="row2">' + num("fs-tax", "TAX INCLUDED IN PRICES %", s.tax, "SST / digital services tax") + num("fs-pf", "PAYMENT PROCESSING %", s.pf, "0 when Google Play handles billing") + "</div>" +
    '<span class="lab">FIXED &amp; OPERATIONAL COSTS (RM A MONTH)</span>' + f.fixed.map(function (x, i) { return '<div class="row2" style="margin-bottom:6px"><input class="in fx-n" aria-label="Cost name" data-i="' + i + '" value="' + esc(x.name) + '" placeholder="e.g. Supabase Pro"' + (ro ? " disabled" : "") + '><div style="display:flex;gap:6px"><input class="in fx-a" aria-label="Amount in RM a month" data-i="' + i + '" inputmode="decimal" value="' + esc(x.amount) + '"' + (ro ? " disabled" : "") + ">" + (ro ? "" : '<button type="button" class="b r" data-a="fx-del" data-i="' + i + '" aria-label="Remove ' + esc(x.name) + '">✕</button>') + "</div></div>"; }).join("") +
    (ro ? "" : '<button type="button" class="b s" data-a="fx-add">+ Add a cost</button>') +
    '<div class="row2">' + num("fs-mkt", "MARKETING SPEND (RM A MONTH)", s.mkt) + "<div></div></div>" +
    '<div class="row2">' + num("fs-brev", "REVENUE BUDGET (RM A MONTH)", s.bRev) + num("fs-bcost", "COST BUDGET (RM A MONTH)", s.bCost) + "</div>" +
    (ro ? '<p class="ks" style="margin-top:12px">Only owners and admins can change these.</p>' : '<button class="b p" type="submit" style="margin-top:16px">Save settings</button>') + "</form>";
}
function readFinForm() { var f = M.finForm; if (!f) return; document.querySelectorAll(".fx-n").forEach(function (el) { f.fixed[el.dataset.i].name = el.value; }); document.querySelectorAll(".fx-a").forEach(function (el) { f.fixed[el.dataset.i].amount = el.value; }); }
function saveFin() {
  readFinForm();
  var v = function (id) { return ($(id) || {}).value; };
  var body = { title: v("fs-title"), fx_usd: v("fs-fx"), store_fee_pct: v("fs-sf"), tax_pct: v("fs-tax"), payment_fee_pct: v("fs-pf"), marketing_monthly: v("fs-mkt"), budget_revenue_monthly: v("fs-brev"), budget_cost_monthly: v("fs-bcost"), fixed: M.finForm.fixed.filter(function (x) { return String(x.name).trim(); }) };
  api("finance-settings", body).then(function (j) { if (M.fin) M.fin.settings = j.settings; M.finForm = null; toast("Finance settings saved."); goPage("fin"); }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Your role can’t change finance settings." : "Couldn’t save the settings."); });
}
/* ---------- prices by country (tables markets + market_prices; the app reads these) ---------- */
var PPROD = [["starter", "10 tickets", 10], ["popular", "30 tickets", 30], ["power", "80 tickets", 80], ["plus", "Plus /mo", 15], ["plusyear", "Plus /yr", 180], ["st5", "+5 GB /mo", 0], ["st25", "+25 GB /mo", 0], ["st100", "+100 GB /mo", 0]];
function loadPrices() { return api("prices").then(function (j) { M.prices = j; render(); }).catch(failed("Couldn’t load prices.", loadPrices, "fin:prices")); }
function pmap() { var o = {}; ((M.prices || {}).prices || []).forEach(function (r) { (o[r.country] = o[r.country] || {})[r.product] = Number(r.price); }); return o; }
function lp(v, cur) { if (v == null) return '<span class="ks">—</span>'; var d = cur === "KWD" ? 3 : /^(IDR|JPY|KRW)$/.test(cur) ? 0 : 2; return esc(cur) + " " + Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }); }
function vPrices() {
  var d = M.prices, title = "Prices by Country";
  if (!d) return finHead(title, "", true) + '<div class="mload"><span></span><span></span><span></span></div>';
  var P = pmap(), mk = d.markets || [], s = finSet(), c = M.fin ? finCalc(M.fin) : null, aipt = c ? c.aipt : null;
  function margin(v, m, t) { if (v == null || !t) return null; var per = v * Number(m.fx_to_myr) / t, net = per / (1 + s.tax / 100) * (1 - (s.sf + s.pf) / 100); return { per: per, net: net, m: aipt == null ? null : net - aipt }; }
  var rows = mk.map(function (m) {
    var pr = P[m.country] || {};
    return '<tr><td><b>' + esc(m.name) + '</b> <span class="ks">' + esc(m.country) + " · " + esc(m.currency) + "</span></td><td>" + (m.enabled ? '<span class="tag" style="background:#E4F7EA;color:#1A7F3C">Live</span>' : '<span class="tag" style="background:#F1EEF8;color:#6B6290">Off</span>') + "</td>" +
      PPROD.map(function (x) { return '<td style="text-align:right;white-space:nowrap">' + lp(pr[x[0]], m.currency) + "</td>"; }).join("") +
      '<td><button class="b s" data-a="price-edit" data-c="' + esc(m.country) + '">Edit</button></td></tr>';
  }).join("");
  var mrows = mk.filter(function (m) { return P[m.country]; }).map(function (m) {
    var pr = P[m.country];
    return "<tr><td><b>" + esc(m.name) + "</b></td>" + PPROD.filter(function (x) { return x[2]; }).map(function (x) {
      var r = margin(pr[x[0]], m, x[2]); if (!r) return '<td class="ks" style="text-align:right">—</td>';
      var col = r.m == null ? "" : r.m >= 0 ? "#1A7F3C" : "#B3261E";
      return '<td style="text-align:right;white-space:nowrap">' + rm(r.per) + '<div class="ks">' + (r.m == null ? "after fees " + rm(r.net) : '<span style="color:' + col + ';font-weight:700">' + (r.m >= 0 ? "+" : "") + rm(r.m) + "</span> margin") + "</div></td>";
    }).join("") + "</tr>";
  }).join("");
  var ctry = ((M.fin || {}).countries || []), tot = ctry.reduce(function (a, x) { return a + Number(x.revenue); }, 0);
  var names = {}; mk.forEach(function (m) { names[m.country] = m.name; });
  return finHead(title, "", true) +
    '<div class="card" style="margin-top:14px;border-left:4px solid #5B2EFF"><b>How these prices are used</b><p class="ks" style="margin:6px 0 0;line-height:1.55">The Cuidella app shows each user the prices for their market and records sales at that price. Only countries marked <b>Live</b> appear in the app. When Google Play billing goes live, set the same prices in Play Console (Monetize → Products), because Google Play charges whatever is set there.</p></div>' +
    '<div class="card" style="margin-top:14px;overflow:auto"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b>Prices</b><button class="b l" data-a="price-new">+ Add country</button></div><table class="tb" style="margin-top:8px"><tr><th>Country</th><th>Status</th>' + PPROD.map(function (x) { return '<th style="text-align:right">' + esc(x[1]) + "</th>"; }).join("") + '<th><span class="vh">Actions</span></th></tr>' + (rows || '<tr><td colspan="11" class="ks">No countries yet.</td></tr>') + "</table></div>" +
    (M.pedit ? vPriceForm() : "") +
    '<div class="card" style="margin-top:14px;overflow:auto"><b>Price per ticket and margin (RM)</b><p class="ks" style="margin:4px 0 8px">Price per ticket in RM, then what’s left per ticket after ' + s.tax + "% tax, " + s.sf + "% store fee and " + s.pf + "% payment fee" + (aipt == null ? ". Open Finance once to include AI cost." : ", minus AI cost of " + rm(aipt) + " per ticket used (last " + (M.finDays || 30) + " days).") + "</p>" +
    '<table class="tb"><tr><th>Country</th>' + PPROD.filter(function (x) { return x[2]; }).map(function (x) { return '<th style="text-align:right">' + esc(x[1]) + "</th>"; }).join("") + "</tr>" + (mrows || '<tr><td colspan="6" class="ks">Add prices to see margins.</td></tr>') + "</table></div>" +
    (M.fin ? tbl("Revenue by country (last " + (M.finDays || 30) + " days)", ["Country", "Orders:r", "Buyers:r", "Revenue (local):r", "Revenue (RM):r", "Share:r"], ctry.map(function (x) { return [names[x.country] || x.country, n(x.orders), n(x.buyers), lp(x.revenue_local, x.currency), rm(x.revenue), tot ? (Number(x.revenue) / tot * 100).toFixed(1) + "%" : "—"]; })) : "") +
    '<p class="ks" style="margin-top:10px">RM per unit is your own conversion rate, used to add markets together in Finance. Check it now and then.</p>';
}
function vPriceForm() {
  var e = M.pedit, isNew = !!e.isNew;
  function f(id, lab, val, attrs) { return '<label class="lab" for="' + id + '">' + lab + '</label><input class="in" id="' + id + '" value="' + esc(val == null ? "" : val) + '" ' + (attrs || "") + ">"; }
  return '<form id="f-price" class="card" style="margin-top:14px;max-width:860px"><b style="font-size:16px">' + (isNew ? "Add a country" : "Edit " + esc(e.name)) + "</b>" +
    '<div class="g4" style="margin-top:6px">' +
      "<div>" + f("pr-cc", "COUNTRY CODE", e.country, 'maxlength="2" style="text-transform:uppercase" placeholder="e.g. SG"' + (isNew ? "" : " readonly")) + "</div>" +
      "<div>" + f("pr-name", "NAME", e.name, 'maxlength="60" placeholder="e.g. Singapore"') + "</div>" +
      "<div>" + f("pr-cur", "CURRENCY", e.currency, 'maxlength="3" style="text-transform:uppercase" placeholder="e.g. SGD"') + "</div>" +
      "<div>" + f("pr-fx", "RM PER 1 UNIT", e.fx_to_myr, 'type="number" step="any" min="0" placeholder="e.g. 3.3"') + "</div>" +
    "</div>" +
    '<span class="lab">PRICES (in this country’s currency · leave empty if not sold)</span><div class="g4">' + PPROD.map(function (x) { return "<div>" + f("pr-" + x[0], x[1].toUpperCase(), e.prices[x[0]], 'type="number" step="any" min="0"') + "</div>"; }).join("") + "</div>" +
    '<label class="chk" style="margin-top:12px"><input type="checkbox" id="pr-on"' + (e.enabled ? " checked" : "") + '>Live: show these prices to users in this country</label>' +
    '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="b p" type="submit"' + (M.busy ? " disabled" : "") + ">Save</button>" + '<button class="b" type="button" data-a="price-cancel">Cancel</button>' + (!isNew && e.country !== "MY" ? '<button class="b r" type="button" data-a="price-del" data-c="' + esc(e.country) + '" style="margin-left:auto">Remove country</button>' : "") + "</div></form>";
}
function savePrice() {
  var v = function (id) { return (($(id) || {}).value || "").trim(); }, pr = {};
  PPROD.forEach(function (x) { pr[x[0]] = v("pr-" + x[0]); });
  var body = { country: v("pr-cc").toUpperCase(), name: v("pr-name"), currency: v("pr-cur").toUpperCase(), fx_to_myr: v("pr-fx"), enabled: !!($("pr-on") || {}).checked, prices: pr, sort: (M.pedit && M.pedit.sort) || 100 };
  if (!/^[A-Z]{2}$/.test(body.country)) return toast("Use a 2-letter country code, like SG.");
  if (!/^[A-Z]{3}$/.test(body.currency)) return toast("Use a 3-letter currency code, like SGD.");
  if (!(Number(body.fx_to_myr) > 0)) return toast("Enter how many RM one unit of this currency is worth.");
  M.busy = true; render();
  api("prices-save", body).then(function () { M.busy = false; M.pedit = null; toast("Prices saved for " + body.name + "."); loadPrices(); }).catch(function (e) { M.busy = false; render(); toast(e && e.error === "plus_below_min" ? "Plus can’t be cheaper than " + e.currency + " " + Number(e.min).toFixed(2) + " (USD 4.99, or MYR 9.99 in Malaysia)." : e && e.error === "not_allowed" ? "Your role can’t change prices." : "Couldn’t save (" + ((e && e.error) || "error") + ")."); });
}
function loadFinance() {
  var days = M.finDays || 30;
  if (conOk()) api("console", { days: days }).then(function (j) { if ((M.finDays || 30) === days) { M.finCon = j; render(); } }).catch(function () {});
  return api("finance", { days: days, demo: false }).then(function (j) { if ((M.finDays || 30) === days) { M.fin = j; render(); } }).catch(failed("Couldn’t load finance.", loadFinance));
}

/* ---------- render & loading ---------- */
function bootScreen() { return '<div class="boot" role="status" aria-label="Loading Moreeh"><div class="glow"></div><div class="logo">M</div><div class="chart" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div><div class="wm">More<b>eh</b></div><div class="st">Loading your dashboard…</div></div>'; }
function render() {
  var keep = snap(); draw(); restore(keep);
  var home = M.conn.home, on = home && home.state === "ok"; if (on) syncHash();
  document.title = (on ? pageName() + (M.cur !== "home" || M.projects.length > 1 ? " · " + proj().name : "") + " · " : "") + "Moreeh";
}
function draw() {
  var r = $("root"), p = proj(), home = M.conn.home;
  if (M.login && M.login !== "home") M.login = null;
  if (M.login) { r.innerHTML = vLogin(HOME); return; }
  if (home && home.state === "error") { r.innerHTML = vDown(home.code); return; }
  if (home && home.state === "step") { r.innerHTML = vStep(); return; }
  if (!home || home.state !== "ok") { r.innerHTML = home && home.state === "checking" ? bootScreen() : vLogin(HOME); return; }
  var c = M.conn[p.id], body;
  if (M.page === "projects") body = vProjects();
  else if (M.page === "help") body = vHelp();
  else if (!c || c.state === "checking") body = '<div class="connl"><div class="mload"><span></span><span></span><span></span></div><p class="sub" style="margin:0">Connecting to ' + esc(p.name) + "…</p></div>";
  else if (c.state === "signin") body = '<h1 class="h">' + esc(p.name) + '</h1><div class="card" style="margin-top:16px;max-width:620px;border-left:4px solid #B3261E"><b>' + esc(CONN_TXT.needs_sso) + '</b><p class="ks">See <a href="#" data-p="help" data-sec="connect">How to connect an app</a>.</p><div style="display:flex;gap:8px"><button class="b" data-a="test" data-id="' + esc(p.id) + '">Try again</button></div></div>';
  else if (c.state === "error") body = '<h1 class="h">' + esc(p.name) + '</h1><div class="card" style="margin-top:16px;max-width:620px;border-left:4px solid #B3261E"><b>' + esc(CONN_TXT[c.code] || c.code) + '</b><p class="ks">See <a href="#" data-p="help" data-sec="' + (c.code === "needs_sso" ? "connect" : "trouble") + '">' + (c.code === "needs_sso" ? "How to connect an app" : "Troubleshooting") + '</a>.</p><div style="display:flex;gap:8px"><button class="b" data-a="test" data-id="' + esc(p.id) + '">Try again</button></div></div>';
  else if (gen(M.page) && GEN_PAGES.indexOf(M.page) >= 0 && has(M.page)) body = vGen(M.page);
  else body = M.page === "coupons" && has("coupons") ? vCoupons() : M.page === "notify" && has("notify") ? vNotify() : M.page === "keys" && has("keys") ? vKeys() : M.page === "audit" ? vAudit() : M.page === "insights" && has("insights") ? vInsights() : /^ins:/.test(M.page) && has("insights") ? vInsDetail(M.page.slice(4)) : /^fin/.test(M.page) && has("finance") ? vFinance() : M.page === "users" && has("users") ? vUsers() : M.page === "safety" && has("safety") ? vSafety() : M.page === "support" && has("support") ? vSupport() : vOverview();
  if (M.fail && M.fail.page === M.page) {
    var card = '<div class="card" role="alert" style="margin:16px 0;max-width:620px;border-left:4px solid #B3261E"><b>' + esc(M.fail.msg) + "</b>" + (M.fail.retry ? '<div style="margin-top:10px"><button class="b p" data-a="retry">Try again</button></div>' : "") + "</div>";
    // Nothing loaded yet: the card takes the place of "Loading…". Otherwise it sits above what was there.
    body = /Loading|class="mload"/.test(body) ? (body.match(/<h1[^]*?<\/h1>/) || ['<h1 class="h">' + esc(pageName()) + "</h1>"])[0] + card : card + body;
  }
  r.innerHTML = shell(body);
}
function pageName() {
  var x = NAV.filter(function (v) { return v[0] === M.page; })[0]; if (x) return x[2];
  if (/^ins:/.test(M.page)) return insTitle(M.page.slice(4)); if (M.page === "fin") return "Finance";
  return FIN_NAV[M.page] || (M.page === "projects" ? "Projects" : M.page === "help" ? "Help" : "Moreeh");
}
function vDown(code) {
  return '<div class="login"><div class="card" role="alert"><div class="brand" style="padding:0"><span>M</span><b style="font-size:18px">Moreeh</b></div><h1 style="font-size:16px;margin:16px 0 4px">Can’t reach Moreeh’s server</h1><p class="sub" style="margin:0">' + (code === "timeout" ? "It took too long to answer." : code === "unreachable" ? "Check your internet connection. If that’s fine, the server may be down." : "The server had a problem.") + ' You’re still signed in.</p><button class="b p" data-a="start-again" style="width:100%;margin-top:16px;height:42px">Try again</button><button class="b" data-a="logout" style="width:100%;margin-top:8px;height:42px">Sign out</button></div></div>';
}

/* The page is redrawn as a whole. These two keep what you were typing, where the cursor was, and how far
   lists were scrolled. Text is only put back when the field still belongs to the same page, person or form. */
var CTX = "";
function ctx() { return [M.conn.home && M.conn.home.state === "step" ? "step" : "", M.cur, M.page, M.usel, M.gu && M.gu.id, M.thr && M.thr.id, M.kedit && (M.kedit.id || "new"), M.pform && (M.pform.id || "new"), M.pedit && (M.pedit.country || "new"), M.detail && M.detail.title, !!M.created].join("|"); }
function near(el) { var o = el.closest("form,[data-id]"); return o && o !== el ? (o.id || "") + (o.dataset.id || "") : ""; }
function mark(el) { var d = el.dataset; return [el.tagName, el.id, el.name || "", d.a || "", d.p || "", d.v || "", d.id || "", d.op || "", d.k || "", d.i || "", d.s || "", d.sec || "", d.c || "", near(el)].join("~"); }
function oldVal(el) { return el.type === "checkbox" ? el.defaultChecked : el.tagName === "SELECT" ? Array.prototype.map.call(el.options, function (o) { return o.defaultSelected ? o.value : ""; }).join("|") : el.defaultValue; }
function fields() { return Array.prototype.filter.call(document.querySelectorAll("#root input,#root textarea,#root select"), function (el) { return el.type !== "file" && el.type !== "password" && !el.classList.contains("g-st") && !el.classList.contains("rep-st") && el.dataset.a !== "nf-pick" && el.dataset.a !== "con-ws"; }); }
function snap() {
  var s = { ctx: CTX, vals: {}, open: {}, scroll: {} }, a = document.activeElement;
  if (!M.wipe) fields().forEach(function (el) { var v = el.type === "checkbox" ? el.checked : el.value; if (v !== (el.type === "checkbox" ? el.defaultChecked : el.defaultValue)) s.vals[mark(el)] = [oldVal(el), v]; });
  M.wipe = false;
  document.querySelectorAll("#root details[open]").forEach(function (d) { s.open[d.firstElementChild.textContent] = 1; });
  [".side", ".panel", ".thl", ".msgs"].forEach(function (q) { var e = document.querySelector(q); if (e) s.scroll[q] = e.scrollTop; });
  if (a && a !== document.body && $("root").contains(a)) { s.mark = mark(a); s.inMain = !!a.closest(".main,.panel"); try { s.sel = [a.selectionStart, a.selectionEnd]; } catch (e) {} }
  s.panel = !!document.querySelector(".panel"); s.menu = !!document.querySelector(".side.open");
  return s;
}
function restore(s) {
  CTX = ctx(); var same = s.ctx === CTX;
  if (same) fields().forEach(function (el) { var o = s.vals[mark(el)]; if (!o || o[0] !== oldVal(el)) return; if (el.type === "checkbox") el.checked = o[1]; else el.value = o[1]; });
  if (same) document.querySelectorAll("#root details").forEach(function (d) { if (s.open[d.firstElementChild.textContent]) d.open = true; });
  Object.keys(s.scroll).forEach(function (q) { var e = document.querySelector(q); if (e && (same || q === ".side" || q === ".thl")) e.scrollTop = s.scroll[q]; });
  var panel = document.querySelector(".panel"), menu = document.querySelector(".side.open"), to = null;
  if (panel && !s.panel) { M.opener = s.mark; to = panel.querySelector("button"); }
  else if (menu && !s.menu) to = menu.querySelector("[aria-current],.appsw");
  else if (!panel && s.panel && M.opener) { to = byMark(M.opener); M.opener = null; }
  else if (!menu && s.menu) to = document.querySelector(".mtop button");
  else if (s.mark) { to = byMark(s.mark); if (!to && (s.inMain || panel)) { to = panel ? panel.querySelector("button") : document.querySelector(".main h1"); if (to && to.tagName === "H1") to.tabIndex = -1; } }
  if (to) { to.focus({ preventScroll: s.mark === mark(to) }); if (s.sel && s.sel[0] != null && s.mark === mark(to)) try { to.setSelectionRange(s.sel[0], s.sel[1]); } catch (e) {} }
  else if (M.focus) { var f = $(M.focus); if (f) f.focus(); }
  M.focus = null;
}
function byMark(m) { return Array.prototype.filter.call(document.querySelectorAll("#root button,#root a,#root input,#root textarea,#root select,#root [tabindex]"), function (e) { return mark(e) === m; })[0] || null; }
function loadOverview() { if (has("support")) api("support", { status: "open" }).then(function (j) { M.supUnread = (j.counts || {}).unread || 0; render(); }).catch(function () {}); return api("overview").then(function (j) { M.ov = j; render(); }).catch(failed("Couldn’t load the overview.", loadOverview, "overview")); }
function loadCoupons() { return api("coupons").then(function (j) { M.coupons = j.coupons; render(); }).catch(failed("Couldn’t load coupons.", loadCoupons, "coupons")); }
function loadAudit() { return api("audit").then(function (j) { M.audit = j.audit; render(); }).catch(failed("Couldn’t load the audit log.", loadAudit, "audit")); }
function authFail(e, homeOnly) {
  if (e && (e.error === "code_needed" || e.error === "setup_needed")) { startStep(e.error); return true; }
  if (e && e.home && (e.error === "unauthorized" || e.error === "signed_out")) { M.conn.home = null; M.err = "Your sign-in ended. Sign in again."; render(); return true; }
  if (homeOnly) return false;
  if (e && (e.error === "unauthorized" || e.error === "signed_out")) { if (M.cur === "home") { M.conn.home = { state: "signin" }; M.err = "Your sign-in ended. Sign in again."; } else M.conn[M.cur] = { state: "error", code: "needs_sso" }; render(); return true; } return false; }
function goPage(p, sec, item) {
  M.fail = null; M.menu = false; M.hold = false;
  if (item && has(p)) {
    if (p === "users") { M.page = p; M.err = ""; if (gen()) gOpenUser(item); else openUser(item); return; }
    if (p === "support" && !gen("support")) { M.page = p; M.thr = null; M.sup = M.sup || { status: "open" }; openThread(item); return; }
  }
  if (p === "support") M.thr = null;
  if (p === "users") { M.gu = null; M.usel = null; }
  if (p === "fin:settings") M.finForm = null;
  if (p === "fin:prices") { M.pedit = null; loadPrices(); }
  M.page = p; M.err = ""; M.dd = false; render();
  var c = M.conn[M.cur];
  if (c && c.state === "ok" && gen(p) && GEN_PAGES.indexOf(p) >= 0) { loadGen(p, true); return; }
  if (c && c.state === "ok") { if (p === "overview") loadOverview(); if (p === "coupons") loadCoupons(); if (p === "keys") { M.kedit = null; loadKeys(); } if (p === "notify") { loadBroadcasts(); nfCount(); } if (p === "audit") loadAudit(); if (p === "insights") loadInsights(); if (/^ins:/.test(p)) { if (!M.ins) loadInsights(); else if (p === "ins:ai" && has("ai_usage")) loadAi(); M.idet = null; loadInsDetail(p.slice(4)); } if (/^fin/.test(p)) { if (!M.fin) loadFinance(); M.navOpen = M.navOpen || {}; M.navOpen.finance = true; } if (/^ins/.test(p)) { M.navOpen = M.navOpen || {}; M.navOpen.insights = true; } if (p === "users") { M.usel = null; loadUsers(); } if (p === "safety") loadSafety(); if (p === "support") loadSupport(); }
  if (p === "projects" && M.projFail) loadProjects();   // other apps are only contacted when you open or test them
  if (sec) setTimeout(function () { var el = $("h-" + sec); if (el) el.scrollIntoView({ behavior: "smooth" }); }, p === "help" ? 30 : 120);
}
function rememberUid(p) { return client(p).auth.getUser().then(function (u) { M.uid = M.uid || {}; M.uid[p.id] = u.data.user && u.data.user.id; }).catch(function () {}); }
function startHome() {
  var r = readHash(); M.hold = true;   // remember the address before anything is drawn
  M.conn.home = { state: "checking" }; render();
  connect(HOME).then(function (ok) {
    M.busy = false;
    if (!ok) {
      var c = M.conn.home; if (!c || c.state === "step") return;
      if (c.code === "not_admin") { M.err = "This account isn’t a Moreeh admin."; client(HOME).auth.signOut({ scope: "local" }); }
      else if (c.code !== "signed_out" && c.code !== "unauthorized") { render(); return; }   // the "can't reach" page, with Try again
      else M.err = "Your sign-in ended. Sign in again.";
      M.conn.home = null; render(); return;
    }
    M.err = ""; rememberUid(HOME);
    if (r) M.cur = r.app;
    loadProjects().then(function () {
      var page = r && r.app === M.cur ? r.page : "overview", item = r && r.app === M.cur ? r.item : null;
      if (M.cur === "home") goPage(page, null, item);
      else { M.page = "overview"; connect(proj()).then(function () { goPage(page, null, item); }); }
    });
  });
}

/* ---------- addresses: #/app/page/item, so Back, Refresh and bookmarks work ---------- */
function readHash() { var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } }); return p[0] && p[1] ? { app: p[0], page: p[1], item: p[2] || null } : null; }
function hashNow() {
  var item = M.page === "users" ? (gen() ? M.gu && M.gu.id : M.usel) : M.page === "support" ? M.thr && M.thr.id : null;
  return "#/" + [M.cur, M.page].concat(item ? [item] : []).map(encodeURIComponent).join("/");
}
function syncHash() {
  if (M.hold) return;   // an app is still being opened
  var c = M.conn[M.cur]; if (["projects", "help"].indexOf(M.page) < 0 && !(c && c.state === "ok")) return;
  var want = hashNow(); if (location.hash === want) { M.routed = true; return; }
  history[M.routed ? "pushState" : "replaceState"](null, "", want); M.routed = true;
}
window.addEventListener("popstate", function () {
  var r = readHash(), home = M.conn.home; if (!r || !home || home.state !== "ok") return;
  M.detail = null; M.menu = false;
  if (r.app !== M.cur && M.projects.some(function (p) { return p.id === r.app; })) switchTo(r.app, r.page, r.item); else goPage(r.page, null, r.item);
});

/* ---------- events ---------- */
document.addEventListener("submit", function (e) {
  e.preventDefault();
  var f = e.target;
  if (f.id === "f-login") {
    var p = proj(f.getAttribute("data-proj"));
    M.busy = true; M.err = ""; render();
    var em = f.querySelector("#em"), pw = f.querySelector("#pw");
    client(p).auth.signInWithPassword({ email: em ? em.value.trim() : "", password: pw ? pw.value : "" }).then(function (r) {
      if (r.error) { M.busy = false; M.err = r.error.status === 400 || r.error.status === 401 || r.error.status === 422 ? "Wrong email or password." : r.error.status === 429 ? "Too many tries. Wait a few minutes, then try again." : "Can’t reach the sign-in server. Check your internet connection and try again."; render(); return; }
      if (p.home) { M.login = null; startHome(); return; }
      M.login = null; M.busy = false; M.cur = p.id;
      connect(p).then(function (ok) { if (ok) { rememberUid(p); goPage(M.page === "projects" ? "projects" : "overview"); } else if (M.conn[p.id].code === "not_admin") { client(p).auth.signOut({ scope: "local" }); toast("That account isn’t an admin in " + p.name + "."); } });
    });
  }
  if (f.id === "f-step") { sendStep(); return; }
  if (f.id === "f-coupon") createCoupon();
  if (f.id === "f-key") { keySave(); return; }
  if (f.id === "f-gq") { M.gq = M.gq || {}; M.gq.q = ($("gq") || {}).value || ""; M.gu = null; loadGen("users", true); return; }
  if (f.id === "f-gnote") { var gn = (($("gnote") || {}).value || "").trim(); if (!gn || !M.gu) return; api("user-action", { id: M.gu.id, op: "note", note: gn }).then(function () { toast("Note added."); M.wipe = true; gOpenUser(M.gu.id); }).catch(function () { toast("Couldn’t add the note."); }); return; }
  if (f.classList.contains("gform")) { var vals = {}; Array.prototype.forEach.call(f.querySelectorAll("input[name]"), function (i) { vals[i.name] = i.value; }); api(f.dataset.action, { values: vals }).then(function () { toast("Saved."); loadGen(M.page, true); }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Only owners and admins can change this." : "Couldn’t save."); }); return; }
  if (f.classList.contains("g-note")) { var nt = f.querySelector("input[name=note]").value; api("report-status", { id: f.dataset.id, note: nt }).then(function () { toast("Note saved."); }).catch(function () { toast("Couldn’t save the note."); }); return; }
  if (f.id === "f-notify") { if (document.activeElement && document.activeElement.id === "nf-uq") return; nfRead(); nfAsk(); }
  if (f.id === "f-ai") saveAi();
  if (f.id === "f-fin") saveFin();
  if (f.id === "f-price") savePrice();
  if (f.id === "f-uq") { M.uq = ($("u-q") || {}).value || ""; loadUsers(); }
  if (f.id === "f-note") userAction("note");
  if (f.id === "f-reply") sendReply((e.submitter && e.submitter.dataset.v) || "waiting");
  if (f.id === "f-proj") saveProject();
});
document.addEventListener("change", function (e) {
  if (e.target.classList && e.target.classList.contains("g-st")) { var gid = e.target.dataset.id, gv = e.target.value; api("report-status", { id: gid, status: gv }).then(function () { toast("Status updated."); loadGen(M.page, true); }).catch(function () { render(); toast("Couldn’t update the report."); }); return; }
  if (e.target.classList && e.target.classList.contains("rep-st")) { var rid = e.target.dataset.id, rv = e.target.value; api("report-status", { id: rid, status: rv }).then(function () { toast(rv === "fixed" ? "Marked fixed. The user was told." : rv === "investigating" ? "Marked “looking into it”. The user was told." : rv === "wont_fix" ? "Closed. The user was told." : "Status updated."); repReload(); }).catch(function () { render(); toast("Couldn’t update the report."); }); return; }
  if (e.target.id === "nf-file") { nfImage(e.target.files && e.target.files[0]); e.target.value = ""; return; }
  if (e.target.id === "nf-link") { nfRead(); render(); return; }
  if (e.target.id === "nf-push") { nfRead(); nfPrevShow(); return; }
  var t = e.target; if (!t || !t.dataset || t.dataset.a !== "con-ws") return;
  api("console-settings", { workspace_id: t.value }).then(function () { M.con = null; M.finCon = null; render(); loadConsole(true); if (M.fin) loadFinance(); toast("Workspace saved."); }).catch(function () { toast("Couldn’t save the workspace."); });
});
document.addEventListener("input", function (e) {
  if (e.target.id === "nf-uq") { M.nfUq = e.target.value; clearTimeout(M.nfUqT); M.nfUqT = setTimeout(function () { nfRead(); nfLoadUsers(); }, 300); return; }
  if (/^nf-(title|body|url|audv)$/.test(e.target.id)) { nfRead(); M.nfAsk = false; nfPrevShow(); var ln = $("nf-len"); if (ln) ln.textContent = nf().body.length; if (e.target.id === "nf-audv") nfCount(); return; }
  if (e.target.classList && e.target.classList.contains("idq")) { M.idq = M.idq || {}; M.idq[e.target.dataset.i] = e.target.value; var i0 = e.target.dataset.i; render(); var el = document.querySelector('.idq[data-i="' + i0 + '"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } return; }
  if (e.target.id === "d-q" && M.detail) { M.detail.q = e.target.value; M.focus = "d-q"; render(); }
  if (e.target.id === "p-url" && M.pform) { var u = e.target.value.trim().replace(/\/+$/, ""); var api$ = $("p-api"); if (api$ && (!api$.value || /\/functions\/v1\/moreeh$/.test(api$.value))) api$.value = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u) ? u + "/functions/v1/moreeh" : api$.value; }
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") document.querySelectorAll(".tip.open").forEach(function (x) { x.classList.remove("open"); }); if (e.key === "Enter" && e.target.classList && e.target.classList.contains("rowl")) { openUser(e.target.dataset.id); return; } if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("fcl")) { e.preventDefault(); goPage(e.target.dataset.p); return; } if (e.key === "Escape" && M.menu) { M.menu = false; render(); } if (e.key === "Escape" && M.detail) { M.detail = null; render(); } if (e.key === "Escape" && M.dd) { M.dd = false; render(); } });
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-stop]") && !e.target.closest("[data-a],[data-p]")) return;
  if (!e.target.closest(".tip")) document.querySelectorAll(".tip.open").forEach(function (x) { x.classList.remove("open"); });
  var t = e.target.closest("[data-p],[data-a]"); if (!t) { if (M.dd) { M.dd = false; render(); } return; }
  if (t.dataset.p) { e.preventDefault(); M.detail = null; goPage(t.dataset.p, t.dataset.sec); return; }
  var a = t.dataset.a;
  if (a === "menu") { M.menu = !M.menu; render(); return; }
  if (a === "retry") { var rf = M.fail && M.fail.retry; M.fail = null; render(); if (rf) rf(); return; }
  if (a === "reload-proj") { loadProjects(); return; }
  if (a === "start-again") { startHome(); return; }
  if (a === "step-again") { var again = M.step && M.step.setup ? "setup_needed" : "code_needed"; M.conn.home = null; startStep(again); return; }
  if (a === "copy-id") { e.stopPropagation(); var cid = t.dataset.id; (navigator.clipboard ? navigator.clipboard.writeText(cid) : Promise.reject()).then(function () { toast("User ID copied."); }, function () { prompt("User ID", cid); }); return; }
  if (a === "rep-refund") { if (!confirm("Refund the tickets this check used? The user gets a notification.")) return; api("report-refund", { id: t.dataset.id }).then(function (j) { toast("Refunded " + j.tickets + " ticket" + (j.tickets === 1 ? "" : "s") + "."); repReload(); }).catch(function (e) { toast(e && e.error === "already_refunded" ? "That check was already refunded." : e && e.error === "no_check" ? "No ticket to refund for this check." : "Couldn’t refund."); }); return; }
  if (a === "g-days") { M.gq = M.gq || {}; M.gq.days = Number(t.dataset.v); loadGen(M.page); return; }
  if (a === "g-filter") { M.gq = M.gq || {}; M.gq.filter = t.dataset.v; loadGen("users", true); return; }
  if (a === "g-status") { M.gq = M.gq || {}; M.gq.st = M.gq.st || {}; M.gq.st[M.page] = t.dataset.v; loadGen(M.page, true); return; }
  if (a === "g-item-act") {
    var gp = M.gen && M.gen[M.page], gi = gp && (gp.items || []).filter(function (x) { return String(x.id) === t.dataset.id; })[0], gx = gi && (gi.actions || []).filter(function (x) { return x.op === t.dataset.op; })[0];
    if (!gx) return; if (gx.confirm && !confirm(gx.confirm)) return;
    var gr = gx.reason ? prompt("Reason (shown in the Audit log):", "") : ""; if (gr === null) return;
    api(gp.item_action, { id: gi.id, op: gx.op, reason: gr || "" }).then(function (j) { toast(j.message || "Done."); loadGen(M.page, true); }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Your role can’t do that." : "Couldn’t do that."); });
    return;
  }
  if (a === "g-open") { gOpenUser(t.dataset.id); return; }
  if (a === "g-open-user") { M.page = "users"; gOpenUser(t.dataset.id); if (!M.gen || !M.gen.users) loadGen("users", true); return; }
  if (a === "g-back") { M.gu = null; M.fail = null; render(); if (!M.gen || !M.gen.users) loadGen("users", true); return; }
  if (a === "g-act") {
    var ga = ((M.gu && M.gu.actions) || []).filter(function (x) { return x.op === t.dataset.op; })[0]; if (!ga) return;
    if (ga.confirm && !confirm(ga.confirm)) return;
    var why = ga.reason ? prompt("Reason (shown in the Audit log):", "") : ""; if (why === null) return;
    api("user-action", { id: M.gu.id, op: ga.op, reason: why || "" }).then(function (j) { toast(j.message || "Done."); gOpenUser(M.gu.id); }).catch(function (e) { toast(e && e.error === "not_allowed" ? "Your role can’t do that." : "Couldn’t do that."); });
    return;
  }
  if (a === "keys-check") { loadKeys(true); return; }
  if (a === "key-add") { M.err = ""; M.kedit = { name: "", rotate_months: 12 }; render(); var kn = $("kf-name"); if (kn) kn.focus(); return; }
  if (a === "key-cancel") { M.kedit = null; M.err = ""; render(); return; }
  if (a === "key-edit") { M.err = ""; M.kedit = Object.assign({}, (M.keys || []).filter(function (x) { return x.id === t.dataset.id; })[0] || {}); render(); window.scrollTo(0, ($("f-key") || { offsetTop: 0 }).offsetTop - 20); return; }
  if (a === "key-del") { var kd = (M.keys || []).filter(function (x) { return x.id === t.dataset.id; })[0]; if (!kd || !confirm("Delete “" + kd.name + "” from the schedule? This only removes the details here; the key itself keeps working.")) return; api("key-delete", { id: kd.id }).then(function () { toast("Deleted."); loadKeys(); }).catch(function () { toast("Couldn’t delete."); }); return; }
  if (a === "key-rotated") { var kr = (M.keys || []).filter(function (x) { return x.id === t.dataset.id; })[0]; if (!kr) return; var ex = prompt("Marking “" + kr.name + "” as replaced today.\n\nIf the new key has an expiry date, enter it as YYYY-MM-DD. Leave empty if it never expires.", ""); if (ex === null) return; ex = ex.trim(); if (ex && !/^\d{4}-\d{2}-\d{2}$/.test(ex)) { toast("Use the format YYYY-MM-DD."); return; } api("key-rotated", { id: kr.id, expires_on: ex }).then(function () { toast("Marked as replaced today. Key health re-checked."); loadKeys(); }).catch(function () { toast("Couldn’t update."); }); return; }
  if (a === "u-issues") { M.page = "support"; M.usel = null; M.thr = null; M.sup = { status: "reports" }; render(); loadSupport(); window.scrollTo(0, 0); return; }
  if (a === "u-notify") { M.nf = null; var nn = nf(); nn.aud = "users"; nn.picked = {}; nn.picked[t.dataset.id] = t.dataset.em || t.dataset.id.slice(0, 8); M.nfAsk = false; M.err = ""; M.page = "notify"; M.usel = null; render(); loadBroadcasts(); nfCount(); if (!M.nfUsers) nfLoadUsers(); window.scrollTo(0, 0); return; }
  if (a === "nf-aud") { nfRead(); nf().aud = t.dataset.v; nf().audv = ""; M.nfAsk = false; M.err = ""; render(); nfCount(); if (t.dataset.v === "users" && !M.nfUsers) nfLoadUsers(); return; }
  if (a === "nf-pick") { nfRead(); var pk = nf().picked; if (t.checked) pk[t.dataset.id] = t.dataset.em || t.dataset.id.slice(0, 8); else delete pk[t.dataset.id]; M.nfAsk = false; var sy = (t.closest("[style*='max-height:280px']") || {}).scrollTop; render(); var box = document.querySelector("[style*='max-height:280px']"); if (box && sy) box.scrollTop = sy; nfCount(); return; }
  if (a === "nf-unpick") { nfRead(); delete nf().picked[t.dataset.id]; M.nfAsk = false; render(); nfCount(); return; }
  if (a === "nf-pick-clear") { nfRead(); nf().picked = {}; M.nfAsk = false; render(); nfCount(); return; }
  if (a === "nf-pick-all") { nfRead(); var pk2 = nf().picked, on2 = t.dataset.on === "1"; (M.nfUsers || []).forEach(function (u) { if (on2) pk2[u.id] = u.email || u.id.slice(0, 8); else delete pk2[u.id]; }); M.nfAsk = false; render(); nfCount(); return; }
  if (a === "nf-uf") { nfRead(); M.nfUf = t.dataset.v; nfLoadUsers(); return; }
  if (a === "nf-img-del") { nfRead(); nf().image = null; render(); return; }
  if (a === "nf-cancel") { M.nfAsk = false; render(); return; }
  if (a === "nf-send") { nfSend(); return; }
  if (a === "nf-recall") { if (!confirm("Recall this notification? It disappears from everyone’s Notifications page. Phone alerts already shown stay on their phones.")) return; api("broadcast-recall", { id: t.dataset.id }).then(function () { toast("Recalled."); loadBroadcasts(); }).catch(function () { toast("Couldn’t recall it."); }); return; }
  if (a === "nf-copy") { var bb = (M.bc || []).filter(function (x) { return x.id === t.dataset.id; })[0]; if (bb) { var lk = bb.link || "notifications", isP = nfLinks().some(function (x) { return x[0] === lk; }); M.nf = { title: bb.title, body: bb.body || "", link: isP ? lk : "url", url: isP ? "" : lk, aud: (bb.audience || {}).type || "all", audv: (bb.audience || {}).type === "users" ? "" : (bb.audience || {}).value || "", push: bb.push, image: bb.image_url, imgBusy: false, picked: {} };
      if (M.nf.aud === "users") { String(bb.audience.value || "").split(",").filter(Boolean).forEach(function (id) { var u = (M.nfUsers || []).filter(function (x) { return x.id === id; })[0]; M.nf.picked[id] = u ? u.email : "User " + id.slice(0, 8); }); if (!M.nfUsers) nfLoadUsers(); } M.nfAsk = false; render(); nfCount(); window.scrollTo(0, 0); } return; }
  if (a === "price-new") { M.pedit = { isNew: true, country: "", name: "", currency: "", fx_to_myr: "", enabled: false, prices: {}, sort: 100 }; render(); return; }
  if (a === "price-edit") { var mm = ((M.prices || {}).markets || []).filter(function (x) { return x.country === t.dataset.c; })[0]; if (mm) { M.pedit = Object.assign({}, mm, { prices: pmap()[mm.country] || {} }); render(); setTimeout(function () { var el = $("f-price"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); } return; }
  if (a === "price-cancel") { M.pedit = null; render(); return; }
  if (a === "price-del") { if (!confirm("Remove " + t.dataset.c + " and its prices? Users there will see Malaysia’s prices.")) return; api("market-delete", { country: t.dataset.c }).then(function () { M.pedit = null; toast("Country removed."); loadPrices(); }).catch(function () { toast("Couldn’t remove it."); }); return; }
  if (a === "close-detail") { if (e.target.closest("[data-stop]") && t.classList.contains("panel-bg")) return; M.detail = null; render(); }
  if (a === "kpi") openDetail(t.dataset.k, t.getAttribute("aria-label"));
  if (a === "ins-box") openInsBox(t.dataset.s, String(t.dataset.pick || "").split("|"), t.dataset.t || "");
  if (a === "d-csv") detailCsv();
  if (a === "dd") { M.dd = !M.dd; render(); }
  if (a === "switch") switchTo(t.dataset.id);
  if (a === "test") connect(proj(t.dataset.id)).then(function (ok) { toast(ok ? "Connected to " + proj(t.dataset.id).name + "." : CONN_TXT[(M.conn[t.dataset.id] || {}).code] || "Sign in needed."); });
  if (a === "signin") { M.login = "home"; M.err = ""; render(); }
  if (a === "cancel-login") { M.login = null; M.err = ""; if (M.cur !== "home") switchTo("home"); else render(); }
  if (a === "new-proj") { M.pform = { color: COLORS[(M.projects.length) % COLORS.length], env: "production" }; M.err = ""; render(); }
  if (a === "edit-proj") { M.pform = Object.assign({}, proj(t.dataset.id)); M.err = ""; render(); }
  if (a === "cancel-proj") { M.pform = null; M.err = ""; render(); }
  if (a === "tip") { e.preventDefault(); var tp = t.parentNode, was = tp.classList.contains("open"); document.querySelectorAll(".tip.open").forEach(function (x) { x.classList.remove("open"); }); if (!was) tp.classList.add("open"); return; }
  if (a === "pcolor") { readProj(); M.pform.color = t.dataset.c; render(); }
  if (a === "penv") { readProj(); M.pform.env = t.dataset.v; render(); }
  if (a === "del-proj") {
    var p = proj(t.dataset.id);
    if (!confirm("Remove " + p.name + " from Moreeh? The app and its data are not touched.")) return;
    api("project-delete", { id: p.id }, HOME).then(function () { toast("Removed " + p.name + "."); if (M.cur === p.id) M.cur = "home"; return loadProjects(); }).catch(function () { toast("Couldn’t remove it."); });
  }
  if (a === "jump") { var el = $("h-" + t.dataset.sec); if (el) el.scrollIntoView({ behavior: "smooth" }); }
  if (a === "copy-pre") { var txt = t.parentNode.textContent.replace(/^Copy/, ""); if (navigator.clipboard) navigator.clipboard.writeText(txt); toast("Copied."); }
  if (a === "logout") { e.preventDefault(); client(HOME).auth.signOut({ scope: "local" }).then(function () { try { localStorage.removeItem("moreeh-home"); } catch (x) {} location.replace(location.pathname); }); }
  if (a === "kind") { readForm(); M.form.kind = t.dataset.k; render(); }
  if (a === "ins-days") { M.insDays = Number(t.dataset.v); M.ins = null; M.ai = null; render(); loadInsights(); if (/^ins:/.test(M.page)) loadInsDetail(M.page.slice(4)); }
  if (a === "nav-tog") { M.navOpen = M.navOpen || {}; M.navOpen[t.dataset.v] = !M.navOpen[t.dataset.v]; render(); }
  if (a === "fin-days") { M.finDays = Number(t.dataset.v); M.fin = null; render(); loadFinance(); }
  if (a === "fx-add") { readFinForm(); M.finForm.fixed.push({ name: "", amount: "" }); render(); }
  if (a === "fx-del") { readFinForm(); M.finForm.fixed.splice(Number(t.dataset.i), 1); render(); }
  if (a === "id-csv") detCsv(t.dataset.i);
  if (a === "id-more") { e.preventDefault(); M.idmore = M.idmore || {}; M.idmore[t.dataset.i] = 1; render(); }
  if (a === "ai-edit") { M.aiEdit = !M.aiEdit; render(); }
  if (a === "con-refresh") loadConsole(true);
  if (a === "fin-ai") { M.finAiSrc = t.dataset.v; render(); }
  if (a === "uf") { M.uf = t.dataset.v; M.uq = ($("u-q") || {}).value || M.uq || ""; loadUsers(); }
  if (a === "open-user") { e.preventDefault(); M.detail = null; openUser(t.dataset.id); }
  if (a === "close-user") { M.fail = null; M.usel = null; M.udata = null; if (!M.users) loadUsers(); else render(); }
  if (a === "ua") userAction(t.dataset.op);
  if (a === "sa") safetyAction(t.dataset.id, t.dataset.op);
  if (a === "sup-tab") { M.sup = { status: t.dataset.v }; render(); loadSupport(); }
  if (a === "open-thread") openThread(t.dataset.id);
  if (a === "sup-status") { if (M.thr) { var dr = $("r-body"); M.thr.draft = dr ? dr.value : ""; } sendReply(t.dataset.v, true); }
  if (a === "new") { M.created = null; render(); }
  if (a === "csv") csv();
  if (a === "copy") { navigator.clipboard && navigator.clipboard.writeText(M.created.codes[0]); toast("Copied " + M.created.codes[0]); }
  if (a === "toggle") {
    t.disabled = true;
    api("coupon-toggle", { id: t.dataset.id, active: t.dataset.on === "1" }).then(function () { toast(t.dataset.on === "1" ? "Coupon switched on." : "Coupon switched off. The code stops working now."); loadCoupons(); }).catch(function () { t.disabled = false; toast("Couldn’t change it."); });
  }
});
M.conn.home = { state: "checking" }; render();
client(HOME).auth.getSession().then(function (r) { if (r.data && r.data.session) startHome(); else { M.conn.home = null; render(); } }).catch(function () { M.conn.home = null; render(); });
