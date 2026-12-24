import json, time, re
from playwright.sync_api import sync_playwright
import base64, os, pathlib
# Runs the real page in a browser with a pretend server, so no real account or app is touched.
ROOT=pathlib.Path(__file__).resolve().parent.parent
def jwt():
    b=lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    return b({"alg":"HS256"})+'.'+b({"sub":"11111111-1111-4111-8111-111111111111","exp":int(time.time())+36000,"role":"authenticated"})+'.sig'
TOK=jwt()
SESSION={"access_token":TOK,"refresh_token":"r","token_type":"bearer","expires_in":36000,"expires_at":int(time.time())+36000,"user":{"id":"11111111-1111-4111-8111-111111111111","email":"owner@example.com","aud":"authenticated","app_metadata":{},"user_metadata":{},"created_at":"2026-01-01"}}
UID="22222222-2222-4222-8222-222222222222"
ISO="2026-12-20T03:00:00Z"
P=''
def resp(action, body, host):
    app='B' if 'bbbb' in host else 'G' if 'gggg' in host else 'home'
    x=P
    days=[{"day":"2026-12-%02d"%d,"value":d} for d in range(8,22)]
    fdays=[{"d":"2026-12-%02d"%d,"revenue":108 if d==10 else 0,"ai_usd":0.5,"sold":10 if d==10 else 0,"free":5,"used":3,"orders":1 if d==10 else 0} for d in range(1,22)]
    user={"id":UID,"email":"u1@example.com"+x,"name":"User One"+x,"plan":"plus","plan_until":"2027-02-01T00:00:00Z","created_at":ISO,"last_sign_in_at":ISO,"currency":"MYR"+x,"lang":"en"+x}
    R={
    "me":{"role":"owner","email":"owner@example.com","app":app,"features":["overview","insights","finance","users","support","safety","coupons","notify","keys","audit","ai_usage"] if app=='home' else ["overview","insights","finance","users","support","safety","coupons","notify","keys","audit"] if app=='G' else ["overview","notify","audit"],**({"ui":"generic","native":["support"],"coupons":{"prefix":"HOME"+x,"max_tickets":300}} if app=='G' else {})},
    "projects":{"home":{"name":"Cuidella","color":"#5B2EFF"},"projects":[{"id":"b","name":"App B"+x,"color":"#1A7F3C","env":"production","supabase_url":"https://bbbb.supabase.co","publishable_key":"sb_publishable_x","api_url":"https://bbbb.supabase.co/functions/v1/moreeh"},{"id":"g","name":"App G","color":"#1A7F3C","env":"production","supabase_url":"https://gggg.supabase.co","publishable_key":"sb_publishable_x","api_url":"https://gggg.supabase.co/functions/v1/moreeh"}]},
    "pass":{"pass":"mp1."+str(body.get("project_id"))},
    "overview":{"kpis":[{"label":"Users"+x,"value":"1,234" if app=='home' else "7","sub":"+3 new"+x,"detail":"users"},{"label":"Safety","value":"2","sub":"x","tone":"bad"}],"chart":{"title":"Checks per day"+x,"note":"last 14 days"+x,"points":days},"alerts":[{"tone":"bad","text":"2 accounts waiting"+x,"sub":"Open"+x,"page":"safety"}]},
    "detail":{"title":"All users"+x,"columns":["Email","Joined:date"],"rows":[["=HYPERLINK(1)"+x,ISO]]},
    "audit":{"audit":[{"created_at":ISO,"admin_id":None,"action":"notify.send","detail":{"by":"owner@example.com","title":"Hello"+x,"recipients":3}},{"created_at":ISO,"admin_id":UID,"action":"user.suspend"+x,"detail":{"email":"u1"+x,"reason":"r"+x}}]},
    "coupons":{"coupons":[{"id":"c1","kind":"shared","label":"LAUNCH"+x,"campaign":"wk"+x,"tickets":5,"per_user":1,"uses":2,"active":True}]},
    "users":{"summary":{"users":1234,"new_7d":3,"active_30d":100,"revenue":108,"ai_cost":2,"store_pct":15,"tax_pct":8,"issues":2,"issues_pending":1,"issues_new":1},"users":[dict(user,plan="Plus",tickets=5,checks=3,last_seen=ISO)]*3},
    "user":{"user":user,"tickets":5,"counts":{"checks":3},"ledger":[{"at":ISO,"reason":"zz"+x,"ref":"a","delta":5}],"notes":[{"note":"n"+x,"by":"a"+x,"at":ISO}],"holds":[],"safety":[{"at":ISO,"reason":"person"+x}],"threads":[{"id":"t1","subject":"Sub"+x,"status":"open","updated_at":ISO}],"notifications":[{"title":"T"+x,"body":"B"+x,"kind":"update","created_at":ISO,"link":"home"+x}],"reports":[{"id":"r1","report_no":1,"report_status":"new","body":"bug"+x,"created_at":ISO,"context":{"check":{"name":"shoe"+x,"kind":"quick","ref":"q1"},"device":{"device":"Pixel"+x,"os":"A"+x},"errors":[{"at":ISO,"page":"p"+x,"msg":"m"+x}],"page":"home"+x}}]},
    "support":{"counts":{"open":1,"unread":1,"reports":1},"threads":[{"id":"t1","subject":"Sub"+x,"email":"u1@example.com"+x,"name":"N"+x,"status":"open","updated_at":ISO,"topic":"other","preview":"hey"+x,"last":"hey"+x}]},
    "thread":{"thread":{"id":"t1","subject":"Sub"+x,"status":"open","topic":"other"},"messages":[{"id":1,"from":"user","body":"Hello"+x,"at":ISO,"created_at":ISO,"sender":"user"}],"user":dict(user,tickets=5,checks=3,purchases=[])},
    "safety":{"holds":[{"id":1,"email":"u1@example.com"+x,"user_id":UID,"at":ISO,"joined":ISO,"checks":2,"refusals":1,"feedback":0}],"counts":{"person":1},"recent":[{"at":ISO,"user_id":UID,"email":"u1"+x,"reason":"person"+x,"note":"n"+x}]},
    "broadcasts":{"broadcasts":[{"id":"b1","title":"Hi"+x,"body":"B"+x,"audience":{"type":"all"},"recipients":3,"opened":1,"push":True,"pushed":1,"status":"sent","created_at":ISO}],"push_ready":True},
    "broadcast-count":{"count":1234,"phones":900},
    "broadcast-send":{"ok":True,"recipients":1234,"pushed":900},
    "keys":{"keys":[{"id":"k1","app":"Cuidella"+x,"name":"Anthropic"+x,"service":"A"+x,"purpose":"p"+x,"stored_in":"s"+x,"created_on":"2026-01-31","rotate_months":1,"notes":"n"+x,"console_url":"https://x.com"}],"health":{"at":ISO,"checks":[{"id":"fcm","label":"FCM"+x,"what":"w"+x,"detail":"d"+x,"status":"ok"}]},"due":[]},
    "insights":{"sales":{"tickets_sold":10,"orders":1},"funnel":{"signed_up":10,"first_check":5},"engagement":{"dau":1,"mau":5},"inventory":{"categories":[{"name":"Shoes"+x,"n":3}],"value_by_currency":{"MYR"+x:3}},"wishlist":{},"quality":{"checks":3},"devices":{"app_version":[{"name":"1.0"+x,"n":3}],"os":[{"name":"A"+x,"n":3}],"lang":[]}},
    "insight-detail":{"section":body.get("section"),"days":body.get("days"),"series":[{"title":"Tickets sold per day","points":days}],"bars":[{"title":"Orders by pack size","items":[{"name":"10"+x,"n":2}]}],"tables":[{"title":"Orders","columns":["Email"],"rows":[["u1"+x]]}]},
    "ai-usage":{"settings":{},"per_day":[],"by_kind":[],"totals":{}},
    "finance":{"days":fdays,"settings":{"fx_usd":4.1,"store_fee_pct":15,"tax_pct":8,"fixed":[{"name":"Supabase"+x,"amount":100}]},"tiers":[{"pack":"starter","kind":"tickets","orders":1,"tickets":10,"revenue":108}],"channels":[{"channel":"card","orders":1,"revenue":108,"buyers":1}],"has_real":True,"new_payers":1,"payers":1,"used_by":[],"checks":{},"ai_kinds":[],"countries":[]},
    "prices":{"markets":[{"country":"MY","name":"Malaysia"+x,"currency":"MYR","enabled":True,"fx_to_myr":1}],"prices":[{"country":"MY","product":"starter","price":10}]},
    }
    if app=='G':
        k=[{"label":"Total"+x,"value":"5"+x,"sub":"s"+x}]
        R["coupons"]["coupons"].append({"id":"c2","kind":"batch","label":"","codes":100,"campaign":"Launch week","tickets":300,"per_user":1,"uses":40,"tickets_given":9000,"active":True})
        R["coupon-create"]={"coupon":{},"codes":["HOME-AAAA-BBBB","HOME-CCCC-DDDD"]}
        R["keys"]["schedule"]=False; R["keys"]["keys"]=[]
        R["insights"]=R["finance"]={"title":"T"+x,"kpis":k,"sections":[{"type":"chart","title":"C"+x,"points":days},{"type":"table","title":"Tb"+x,"columns":["A"+x],"rows":[["v"+x]]},{"type":"bars","title":"B"+x,"items":[{"label":"l"+x,"value":2}]}]}
        R["users"]={"title":"Users","kpis":k,"filters":[["all","All"],["new","New"]],"columns":["Email","User ID"],"rows":[{"id":UID,"cells":["u1@example.com"+x,{"id":UID}]}]}
        R["user"]={"id":UID,"title":"u1@example.com"+x,"kpis":k,"tags":[{"tag":"Active"+x,"tone":"good"}],"notes":[],"actions":[{"op":"add_tickets","label":"Add","confirm":"Sure?"}],"sections":[]}
        R["safety"]={"title":"Safety","item_action":"safety-action","tabs":[["open","To review",1]],"items":[{"id":"1","title":"t"+x,"email":"e"+x,"at":ISO,"user_id":UID,"actions":[{"op":"clear","label":"Clear"}]}]}
    return R.get(action,{"ok":True})
class App:
    def __init__(s,pw,w=1280,h=900,session=True,delay=None,fail=None,hang=None,storage=None,payload='',reduced=False):
        global P; P=payload
        s.calls=[];s.role=None;s.coupons=None;s.me={};s.step=None;s.factors=[];s.delay=delay or {};s.fail=fail or {};s.hang=hang or set();s.errs=[]
        s.b=pw.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
        s.c=s.b.new_context(viewport={'width':w,'height':h},timezone_id='Asia/Kuala_Lumpur',accept_downloads=True)
        s.p=s.c.new_page(); s.dialogs=[]; s.p.on('dialog',lambda d:(s.dialogs.append(d.message),d.accept())); s.p.on('pageerror',lambda e:s.errs.append(str(e)))
        s.p.route('**/*',s.route)
        st={}
        if session: st['moreeh-home']=json.dumps(SESSION)
        st.update(storage or {})
        s.p.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;var o=%s;for(var k in o)localStorage.setItem(k,o[k]);}"%json.dumps(st))
    def route(s,r):
        u=r.request.url
        if u.startswith('https://moreeh.aurocene.com'):
            f=u.split('moreeh.aurocene.com/')[1].split('?')[0].split('#')[0] or 'index.html'
            return r.fulfill(body=(ROOT/f).read_text(),content_type='text/javascript' if f.endswith('.js') else 'text/html')
        cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"*"}
        if r.request.method=='OPTIONS': return r.fulfill(status=204,headers=cors)
        if '/functions/v1/moreeh' in u:
            b=json.loads(r.request.post_data or '{}');a=b.get('action');s.calls.append((a,b,u,r.request.headers.get('authorization')))
            if s.step and 'joiqrk' in u: return r.fulfill(status=403,headers=cors,json={"error":s.step})
            if a in s.hang: return
            fast=None
            if a in s.fail:
                f=s.fail[a]
                if f=='net': return r.abort()
                return r.fulfill(status=f[0],headers=cors,json=f[1])
            d=s.delay.get((a,'B' if 'bbbb' in u else 'home'),s.delay.get(a,0))
            j=resp(a,b,u)
            if a=='me' and s.role: j['role']=s.role
            if a=='me' and 'gggg' in u: j.update(s.me)
            if a=='me' and s.coupons and 'gggg' in u: j['coupons']=s.coupons
            if d:
                import threading
                s.pend=getattr(s,'pend',[]);s.pend.append((time.time()+d,r,j,cors));return
            return r.fulfill(headers=cors,json=j)
        if '/auth/v1/' in u:
            s.calls.append(('auth:'+u.split('/auth/v1/')[1],{},u,None))
            if 'auth' in s.fail: return r.abort()
            if '/factors' in u:
                if r.request.method=='DELETE': s.factors=[]; return r.fulfill(headers=cors,json={"id":"f0"})
                if '/challenge' in u: return r.fulfill(headers=cors,json={"id":"ch","type":"totp","expires_at":int(time.time())+300})
                if '/verify' in u:
                    if json.loads(r.request.post_data)['code']!='123456': return r.fulfill(status=422,headers=cors,json={"code":422,"error_code":"mfa_verification_failed","msg":"Invalid TOTP code entered"})
                    s.step=None; return r.fulfill(headers=cors,json=SESSION)
                return r.fulfill(headers=cors,json={"id":"f1","type":"totp","totp":{"qr_code":"<svg xmlns='http://www.w3.org/2000/svg' width='50' height='50'><rect width='50' height='50' fill='black'/></svg>","secret":"SECRETKEY","uri":"otpauth://x"}})
            if 'user' in u and s.factors: return r.fulfill(headers=cors,json=dict(SESSION['user'],factors=s.factors))
            if 'user' in u: return r.fulfill(headers=cors,json=SESSION['user'])
            if 'logout' in u: return r.fulfill(status=204,headers=cors)
            return r.fulfill(headers=cors,json=SESSION)
        return r.abort()
    def wait(s,sec):
        end=time.time()+sec
        while time.time()<end:
            for x in list(getattr(s,'pend',[])):
                if time.time()>=x[0]:
                    s.pend.remove(x); x[1].fulfill(headers=x[3],json=x[2])
            s.p.wait_for_timeout(40)
    def open(s): s.p.goto('https://moreeh.aurocene.com/'); s.wait(1.2); return s
    def go(s,page): s.p.evaluate("p=>goPage(p)",page); s.wait(.5)
    def txt(s): return s.p.inner_text('#root')
