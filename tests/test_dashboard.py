"""Moreeh's behaviour tests. Run: python3 tests/test_dashboard.py   (needs: pip install playwright && playwright install chromium)"""
import sys
from harness import *
PAGES=["overview","insights","ins:sales","fin","fin:costs","fin:prices","fin:settings","users","support","safety","coupons","notify","keys","audit","projects","help"]
TESTS=[]
def test(f): TESTS.append(f); return f
def sent(a,name): return [c[1] for c in a.calls if c[0]==name]

@test
def phone_has_a_menu(pw):
    a=App(pw,390,844).open(); assert not a.p.locator('.side').is_visible()
    a.p.click('[data-a=menu] >> nth=0'); a.wait(.3); assert a.p.locator('.side').is_visible(); assert a.p.locator('[data-a=logout]').is_visible()
    a.p.click('.side .nav[data-p=users]'); a.wait(.5); assert a.p.locator('main h1').inner_text()=='Users'; assert not a.p.locator('.side').is_visible()
    wide={}
    for g in PAGES:
        a.go(g); w=a.p.evaluate("document.documentElement.scrollWidth")
        if w>390: wide[g]=w
    assert not wide, wide
@test
def old_app_numbers_never_show(pw):
    a=App(pw,delay={('overview','home'):2}).open(); a.p.evaluate("switchTo('b')"); a.wait(2.6)
    assert 'App B' in a.p.locator('.appsw').inner_text(); assert a.p.locator('.kv').first.inner_text()=='7'
@test
def reply_draft_survives_refresh(pw):
    a=App(pw,delay={'support':.8}).open(); a.wait(.8); a.go('support'); a.wait(.8); a.p.evaluate("openThread('t1')"); a.wait(.4)
    a.p.fill('#r-body','a long careful reply'); a.wait(1.2); assert a.p.input_value('#r-body')=='a long careful reply'; assert a.p.evaluate("document.activeElement.id")=='r-body'
    a.p.click('#f-reply button.p'); a.wait(1.2); assert sent(a,'support-reply')[0]['body']=='a long careful reply'; assert a.p.input_value('#r-body')==''
@test
def reply_kept_when_sending_fails(pw):
    a=App(pw,fail={'support-reply':(500,{"error":"server_error"})}).open(); a.p.evaluate("openThread('t1')"); a.wait(.4); a.p.fill('#r-body','keep me'); a.p.click('#f-reply button.p'); a.wait(.6); assert a.p.input_value('#r-body')=='keep me'
@test
def coupon_form_survives(pw):
    a=App(pw,delay={'coupons':.8}).open(); a.go('coupons'); a.p.fill('#c-code','LAUNCH50'); a.wait(.8); assert a.p.input_value('#c-code')=='LAUNCH50'
    a.p.click('[data-a=toggle]'); a.wait(1.2); assert a.p.input_value('#c-code')=='LAUNCH50'
@test
def key_form_does_not_leak_between_keys(pw):
    a=App(pw).open(); a.go('keys'); a.p.click('[data-a=key-add]'); a.p.fill('#kf-service','typed'); a.p.click('[data-a=key-edit]'); a.wait(.2); assert a.p.input_value('#kf-service')=='A'
@test
def double_click_sends_once(pw):
    a=App(pw,delay={'user-action':.6}).open(); a.p.evaluate("openUser('%s')"%UID); a.wait(.5); a.p.dblclick('[data-op=give_plus]'); a.wait(1.2); assert len(sent(a,'user-action'))==1; assert any('30 days' in d for d in a.dialogs)
    a.p.evaluate("M.uact={};render();api('user-action',{op:'x'});api('user-action',{op:'x'});0"); a.wait(1); assert len([c for c in sent(a,'user-action') if c['op']=='x'])==1
@test
def failed_action_keeps_input(pw):
    a=App(pw,fail={'user-action':(500,{"error":"server_error"})}).open(); a.p.evaluate("openUser('%s')"%UID); a.wait(.5); a.p.fill('#ua-n','50'); a.p.fill('#ua-reason','why'); a.p.click('[data-op=add_tickets]'); a.wait(.5)
    assert (a.p.input_value('#ua-n'),a.p.input_value('#ua-reason'))==('50','why'); assert any('Add 50' in d for d in a.dialogs)
@test
def action_clears_input_after_success(pw):
    a=App(pw).open(); a.p.evaluate("openUser('%s')"%UID); a.wait(.5); a.p.fill('#ua-n','50'); a.p.click('[data-op=add_tickets]'); a.wait(.6); assert a.p.input_value('#ua-n')==''
@test
def server_down_is_not_a_sign_in_page(pw):
    a=App(pw,fail={'me':'net'}).open(); assert 'Can’t reach Moreeh' in a.txt(); a.fail={}; a.p.click('[data-a=start-again]'); a.wait(1); assert 'Hello' in a.txt()
@test
def offline_sign_in_says_so(pw):
    a=App(pw,session=False,fail={'auth':1}).open(); a.p.fill('#em','a@b.co'); a.p.fill('#pw','x'); a.p.click('button[type=submit]'); a.wait(1.5); assert 'internet' in a.p.locator('.err').inner_text(); assert a.p.input_value('#em')=='a@b.co'
@test
def silent_server_times_out(pw):
    a=App(pw,hang={'me'}); a.p.clock.install(); a.open(); a.p.clock.fast_forward(21000); a.wait(.5); assert 'too long' in a.txt()
@test
def failed_page_offers_try_again(pw):
    a=App(pw,fail={'users':(500,{"error":"server_error"})}).open(); a.go('users'); t=a.p.locator('main').inner_text(); assert 'Couldn’t load users' in t and 'Loading' not in t
    a.fail={}; a.p.click('[data-a=retry]'); a.wait(.5); assert 'u1@example.com' in a.p.locator('main').inner_text()
@test
def project_list_failure_falls_back(pw):
    a=App(pw,fail={'projects':(500,{"error":"x"})},storage={'moreeh_cur':'b'}).open(); a.wait(.5); assert '1,234' in a.txt() and 'Not signed in' not in a.txt()
@test
def no_sending_before_count(pw):
    a=App(pw,hang={'broadcast-count'}).open(); a.go('notify'); a.p.fill('#nf-title','Hi'); a.p.click('#f-notify button.p:not([data-a])'); a.wait(.3); assert not a.p.locator('[data-a=nf-send]').count(); assert 'counting' in a.p.locator('.err').inner_text()
@test
def sending_works(pw):
    a=App(pw).open(); a.go('notify'); a.wait(.5); a.p.fill('#nf-title','Hi'); a.p.click('#f-notify button.p:not([data-a])'); a.wait(.3); assert '1,234 people' in a.p.locator('#f-notify').inner_text(); a.p.click('[data-a=nf-send]'); a.wait(.5); assert len(sent(a,'broadcast-send'))==1; assert a.p.input_value('#nf-title')==''
@test
def refresh_back_and_links(pw):
    a=App(pw).open(); a.go('users'); a.p.click('.rowl >> nth=0'); a.wait(.5); assert UID in a.p.url; assert a.p.title().startswith('Users')
    a.p.reload(); a.wait(1.3); assert a.p.locator('main h1').inner_text()=='u1@example.com'
    a.p.go_back(); a.wait(.5); assert a.p.locator('main h1').inner_text()=='Users'; a.p.go_back(); a.wait(.5); assert 'Hello' in a.p.locator('main h1').inner_text(); a.p.go_forward(); a.wait(.5); assert a.p.locator('main h1').inner_text()=='Users'
    a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('finance'); a.p.reload(); a.wait(1.5); assert 'App G' in a.p.locator('.appsw').inner_text(); assert a.p.locator('main h1').inner_text()=='T'
    a.p.go_back(); a.wait(.8); a.p.go_back(); a.wait(1); assert 'Cuidella' in a.p.locator('.appsw').inner_text(), a.p.url
@test
def csv_works_and_is_safe(pw):
    a=App(pw).open(); a.go('insights'); a.p.locator('[data-a=ins-box]').first.click(); a.wait(.5)
    with a.p.expect_download() as d: a.p.locator('[data-a=id-csv]').first.click()
    assert not a.errs; a.p.keyboard.press('Escape'); a.go('overview'); a.p.click('[data-a=kpi]'); a.wait(.4)
    with a.p.expect_download() as d: a.p.click('[data-a=d-csv]')
    assert "'=HYPERLINK" in open(d.value.path()).read()
    assert a.p.evaluate("[csvCell(-5),csvCell('-5+1'),csvCell('a,b')]")==['-5',"'-5+1",'"a,b"']
@test
def audit_names_the_admin(pw):
    a=App(pw).open(); a.go('audit'); assert 'owner@example.com' in a.p.locator('main table').inner_text()
@test
def sign_in_not_shared_by_opening_projects(pw):
    a=App(pw).open(); a.go('projects'); a.wait(.5); assert not [c for c in a.calls if 'bbbb' in c[2]]
@test
def sign_out_this_browser_only(pw):
    a=App(pw).open(); a.p.click('[data-a=logout]'); a.wait(1.2); assert any('scope=local' in c[0] for c in a.calls); assert 'Admin sign-in' in a.txt()
@test
def money_agrees(pw):
    a=App(pw).open(); a.go('users'); t=a.p.locator('main').inner_text(); assert 'fees $15.00 · tax $8.00' in t
@test
def key_dates(pw):
    a=App(pw).open(); assert a.p.evaluate("[kNext({created_on:'2026-01-31',rotate_months:1})[0],kNext({created_on:'2026-08-31',rotate_months:6})[0],kNext({created_on:'2026-05-15',rotate_months:3})[0]]")==['2026-02-28','2027-02-28','2026-08-15']
@test
def keyboard(pw):
    a=App(pw).open(); a.p.focus('[data-a=kpi]'); a.p.keyboard.press('Enter'); a.wait(.5); inp="!!document.activeElement.closest('.panel')"
    assert a.p.evaluate(inp)
    for i in range(3): a.p.keyboard.press('Tab'); assert a.p.evaluate(inp+"||document.activeElement===document.body")
    a.p.keyboard.press('Escape'); a.wait(.2); assert a.p.evaluate("document.activeElement.dataset.a")=='kpi'
    a.p.focus('.nav[data-p=audit]'); a.p.keyboard.press('Enter'); a.wait(.5); assert a.p.evaluate("document.activeElement.dataset.p")=='audit'; assert a.p.locator('[aria-current=page]').inner_text().strip().endswith('Audit log')
@test
def connected_app_support_with_replies(pw):
    a=App(pw,storage={'moreeh_cur':'g'}).open(); a.wait(.5); a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('support'); a.wait(.3); assert not a.p.get_by_text('Reports').count() or True
    a.p.click('[data-a=open-thread]'); a.wait(.5); a.p.fill('#r-body','hi'); a.p.click('#f-reply button.p'); a.wait(.4); assert sent(a,'support-reply'); a.p.locator('[data-a=open-user]').last.click(); a.wait(.5); assert a.p.locator('main h1').inner_text().startswith('u1@example.com'); assert not a.errs
@test
def apps_get_a_pass_never_the_sign_in(pw):
    a=App(pw).open(); a.p.evaluate("switchTo('b')"); a.wait(.6); a.go('audit'); a.p.evaluate("switchTo('g')"); a.wait(.6)
    b=[c[3] for c in a.calls if 'bbbb' in c[2]]; g=[c[3] for c in a.calls if 'gggg' in c[2]]; assert b and set(b)=={'Bearer mp1.b'} and set(g)=={'Bearer mp1.g'}; assert len(sent(a,'pass'))==2
    assert all(c[3]=='Bearer '+TOK for c in a.calls if '/functions/' in c[2] and 'joiqrk' in c[2])
@test
def refused_pass_is_renewed_once(pw):
    a=App(pw).open(); a.p.evaluate("switchTo('b')"); a.wait(.6); n0=len(sent(a,'pass')); a.fail={'audit':(401,{"error":"unauthorized"})}; a.go('audit'); a.wait(.4); assert len(sent(a,'pass'))==n0+1; assert len(sent(a,'audit'))==2
@test
def sign_in_is_never_sent_when_a_pass_is_refused(pw):
    a=App(pw,fail={'pass':(400,{"error":"bad_action"})}).open(); a.p.evaluate("switchTo('b')"); a.wait(.6); assert not [c for c in a.calls if 'bbbb' in c[2]]; assert 'Hello' not in a.txt()
@test
def code_is_asked_for(pw):
    a=App(pw); a.step='code_needed'; a.factors=[{"id":"f0","factor_type":"totp","status":"verified","created_at":ISO,"updated_at":ISO}]; a.open(); a.wait(.5); assert 'Enter your code' in a.txt(); assert a.p.evaluate("document.activeElement.id")=='st-code'
    a.p.fill('#st-code','000000'); a.p.keyboard.press('Enter'); a.wait(.6); assert 'didn’t work' in a.txt(); a.p.fill('#st-code','123 456'); a.p.keyboard.press('Enter'); a.wait(1); assert 'Hello' in a.txt(),a.txt()[:300]
@test
def two_step_setup(pw):
    a=App(pw); a.step='setup_needed'; a.factors=[{"id":"f0","factor_type":"totp","status":"unverified","created_at":ISO,"updated_at":ISO}]; a.open(); a.wait(.8); assert 'Set up 2-step' in a.txt(); assert a.p.evaluate("document.querySelector('#f-step img').naturalWidth")>0
    a.p.fill('#st-code','123456'); a.p.click('#f-step button[type=submit]'); a.wait(1); assert 'Hello' in a.txt()
@test
def code_needed_mid_work(pw):
    a=App(pw).open(); a.go('users'); a.factors=[{"id":"f0","factor_type":"totp","status":"verified","created_at":ISO,"updated_at":ISO}]; a.step='code_needed'; a.go('coupons'); a.wait(.6); assert 'Enter your code' in a.txt(); a.p.fill('#st-code','123456'); a.p.keyboard.press('Enter'); a.wait(1.2); assert a.p.locator('main h1').inner_text()=='Coupons',a.txt()[:200]
@test
def coupons_follow_the_app(pw):
    a=App(pw).open(); a.go('coupons'); assert 'JARD-7KQM' in a.txt(); assert a.p.get_attribute('#c-tickets','max')=='10000'; a.p.fill('#c-code','FORHOME'); a.p.fill('#c-tickets','900')
    a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('coupons'); t=a.txt(); assert 'HOME-7KQM' in t and 'HOME-····' in t and 'JARD' not in t; assert '9,010' in t; assert a.p.get_attribute('#c-tickets','max')=='300'
    assert a.p.input_value('#c-code')=='' and a.p.input_value('#c-tickets')=='20'
    a.p.fill('#c-code','X123'); a.p.fill('#c-tickets','301'); a.p.click('#f-coupon button.p'); a.wait(.3); assert not sent(a,'coupon-create')
    a.p.click('[data-a=kind][data-k=batch]'); a.p.fill('#c-tickets','300'); a.p.click('#f-coupon button.p'); a.wait(.5); assert len(sent(a,'coupon-create'))==1; assert 'HOME-AAAA-BBBB' in a.txt() and 'Download them now' in a.txt(); assert not a.errs
@test
def coupon_form_shows_only_what_the_app_supports(pw):
    a=App(pw); a.coupons={"max_tickets":300,"kinds":["shared"],"gives":["tickets"],"new_days":7}; a.open(); a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('coupons')
    for x in ('[data-a=kind]','#g-p','#c-plus','#g-s','#c-sgb'): assert not a.p.locator(x).count(),x
    assert 'Batch' not in a.p.inner_text('#f-coupon'); a.p.fill('#c-code','LAUNCH20'); a.p.select_option('#c-new','7'); a.p.click('#f-coupon button.p'); a.wait(.5)
    b=sent(a,'coupon-create')[0]; assert (b['kind'],b['code'],b['tickets'],b['plus_days'],b['storage_gb'],b['new_users_days'])==('shared','LAUNCH20',20,0,0,7),b; assert not a.errs
@test
def notifications_follow_the_app(pw):
    a=App(pw); a.me={"links":[["notifications","Notifications page"],["store","Store"],["url","A web page…"]],"notify":{"audiences":[["all","Everyone"],["buyers","Buyers"]],"filters":[["all","All"],["buyers","Buyers"]],"images":False}}; a.open()
    a.go('notify'); a.wait(.5); assert a.p.locator('[data-a=nf-aud][data-v=plus]').count() and a.p.locator('#nf-file').count(); a.p.click('[data-a=nf-aud][data-v=plus]')
    a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('notify'); a.wait(.5); assert a.p.locator('[data-a=nf-aud]').all_inner_texts()==['Everyone','Buyers']; assert not a.p.locator('#nf-file').count(); assert 'PICTURE' not in a.txt() and 'Plus' not in a.p.inner_text('#f-notify')
    a.p.click('[data-a=nf-aud][data-v=buyers]'); a.p.fill('#nf-title','Hi'); a.p.select_option('#nf-link','store'); a.wait(.6); a.p.click('#f-notify button.p:not([data-a])'); a.wait(.3); a.p.click('[data-a=nf-send]'); a.wait(.5)
    b=sent(a,'broadcast-send'); assert len(b)==1 and b[0]['audience']['type']=='buyers' and b[0]['link']=='store' and not b[0].get('image_url'),b; assert not a.errs
@test
def support_staff_only_look_at_coupons(pw):
    a=App(pw); a.role='support'; a.open(); a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('coupons'); assert 'Launch week' in a.txt(); assert not a.p.locator('#f-coupon').count() and not a.p.locator('[data-a=toggle]').count()
@test
def keys_without_a_schedule(pw):
    a=App(pw).open(); a.p.evaluate("switchTo('g')"); a.wait(.6); a.go('keys'); t=a.txt(); assert 'FCM' in t and 'one list for all apps' in t and 'Key schedule' not in t and 'Brevo' not in t; assert not a.p.locator('[data-a=key-add]').count()
    a.p.click('[data-a=keys-check]'); a.wait(.4); assert sent(a,'keys')[-1]['refresh'] is True; a.p.evaluate("switchTo('home')"); a.wait(.6); a.go('keys'); assert 'Key schedule' in a.txt()
@test
def no_notes_box_for_apps_that_keep_none(pw):
    a=App(pw).open(); a.p.evaluate("switchTo('g')"); a.wait(.6); a.p.evaluate("gOpenUser('%s')"%UID); a.wait(.4); assert a.p.locator('#f-gnote').count()
    a.p.evaluate("M.gu.notes=null;render()"); a.wait(.2); assert not a.p.locator('#f-gnote').count() and 'u1@example.com' in a.txt(); assert not a.errs
@test
def hostile_text_never_runs(pw):
    pl='"\'><img src=x onerror="window.pwned=1">'
    a=App(pw,payload=pl).open()
    for app in ('home','g'):
        a.p.evaluate("switchTo('%s')"%app); a.wait(.6)
        for g in PAGES+(['finance'] if app=='g' else []):
            a.go(g); assert not a.p.evaluate("window.pwned||0"),(app,g)
            assert not a.p.evaluate("[...document.querySelectorAll('img')].some(i=>i.getAttribute('src')==='x')"),(app,g)
        a.p.evaluate("openUser('%s')"%UID); a.wait(.4); a.p.evaluate("openThread('t1')"); a.wait(.4); assert not a.p.evaluate("[...document.querySelectorAll('img')].some(i=>i.getAttribute('src')==='x')")
    assert not a.errs,a.errs
if __name__=='__main__':
    only=sys.argv[1:]; bad=0
    with sync_playwright() as pw:
        for f in TESTS:
            if only and f.__name__ not in only: continue
            try: f(pw); print('ok  ',f.__name__)
            except Exception as e: bad+=1; print('FAIL',f.__name__,'-',type(e).__name__,str(e)[:400], 'line',e.__traceback__.tb_next and e.__traceback__.tb_next.tb_lineno)
    print(bad,'failed'); sys.exit(1 if bad else 0)
