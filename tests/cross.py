import sys,time,os,json
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.action_chains import ActionChains as AC
from selenium.webdriver.common.keys import Keys
w=sys.argv[1];U=sys.argv[2] if len(sys.argv)>2 else 'http://localhost:8123/'
if w=='firefox':
    o=webdriver.FirefoxOptions();o.add_argument('-headless');o.binary_location='/opt/ff/m/envs/ff/bin/firefox';o.set_preference('media.autoplay.default',0);o.set_preference('media.autoplay.blocking_policy',0)
    d=webdriver.Firefox(options=o,service=webdriver.FirefoxService('/opt/ff/m/envs/ff/bin/geckodriver'))
else:
    o=webdriver.WebKitGTKOptions();o.binary_location='/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';o.add_argument('--automation')
    d=webdriver.WebKitGTK(options=o,service=webdriver.WebKitGTKService('/usr/bin/WebKitWebDriver'))
ok=bad=0
def t(n,v,x=''):
    global ok,bad
    if v: ok+=1
    else: bad+=1;print('FAIL',n,x)
def js(s,*a):
    r=d.execute_script("return window.eval(arguments[0])","JSON.stringify((function(){%s}).apply(null,%s))"%(s,json.dumps(a)));return None if r is None else json.loads(r)
def aj(s):
    js("window._r=null;(async()=>{%s})().then(r=>{_r={r}},e=>{_r={e:String(e&&e.stack||e)}})"%s)
    for _ in range(600):
        r=js("return _r")
        if r: return r
        time.sleep(.2)
    return {'e':'timeout'}
def shot(n): d.save_screenshot(f'/home/user/btest/x-{w}-{n}.png')
try:
    d.set_window_size(1440,900);d.set_script_timeout(180);d.get(U);time.sleep(2)
    js("window.errs=[];addEventListener('error',e=>errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push('rej '+(e.reason&&e.reason.stack||e.reason)))")
    print(js("return navigator.userAgent"),js("return [innerWidth,innerHeight]"))
    t('loaded',js("return P.channels.length>3&&piano.rows===88"))
    shot('start')
    for n in ['piano','guitar-nylon','guitar-electric','guitar-acoustic']:
        r=aj(f"await Banks.load('{n}');return 1");t('bank '+n,r.get('r')==1,r)
    aj("await openProject(TEMPLATES[4].make());return 1")
    d.find_element(By.ID,'play').click();time.sleep(3)
    r=js("const a=Player.g.strips[0].an,f=new Float32Array(a.fftSize);a.getFloatTimeDomainData(f);return [Player.playing,Player.pos(),Math.max(...f.map(Math.abs)),Player.ctx.state]");print('play',r);t('plays',r[0] and r[1]>100 and r[2]>.005,r)
    d.find_element(By.ID,'play').click()
    for i,n in enumerate(['song','pattern']):
        r=aj("const t=performance.now(),b=await renderAudio(P,'%s',P.patterns[0].id,null),x=b.getChannelData(0);let m=0,q=0;for(const v of x){m=Math.max(m,Math.abs(v));q+=v*v}const m1=performance.now(),k=await mp3Blob(b,()=>{});return [Math.round(m1-t),m,Math.sqrt(q/x.length),b.duration,k.size,Math.round(performance.now()-m1)]"%n);print(n,r);t('render '+n,'r' in r and .1<r['r'][1]<=1,r)
    r=aj("const s=await Share.pack(P),p=await Share.unpack(s);return [s[0],p.name,s.length]");t('share',r.get('r',['',''])[1]=='Night creature',r)
    r=aj("await Shelf.keep();return (await Shelf.list()).length");t('shelf',r.get('r')==1,r)
    r=js("const q=Midi.read(Midi.write(P,'song',0).buffer,'x');return q.channels.length");t('midi',r>5,r)
    # piano roll by hand
    aj("await openProject(TEMPLATES[5].make());return 1")
    js("Views.show('piano')");time.sleep(.5);cv=d.find_element(By.CSS_SELECTOR,'#pr canvas');g=js("return [piano.X(100),piano.Y(48)+piano.rowH/2,piano.w,piano.h]")
    AC(d).move_to_element_with_offset(cv,int(g[0]-g[2]/2),int(g[1]-g[3]/2)).click().perform();time.sleep(.3);r=js("return piano.items().map(n=>[n.t,n.k])");t('draw',r==[[96,60]],r)
    js('piano.items().length=0;commit()')
    d.find_element(By.ID,'pr-rack').click();time.sleep(.4);s=d.find_elements(By.CSS_SELECTOR,'#rack .row .st:not(.lamp)');shot('pre');print(js("return [...document.querySelectorAll('#rack .row .st:not(.lamp)')].slice(0,9).map(e=>{const r=e.getBoundingClientRect(),q=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return [r.left|0,r.top|0,r.width|0,r.height|0,q&&(q.id||q.className)]})")[2:8:5]);js('window.rn=[];const o=Rack.render;Rack.render=function(){rn.push(new Error().stack.slice(0,300));return o.call(this)}');[(AC(d).move_to_element(d.find_elements(By.CSS_SELECTOR,'#rack .row .st:not(.lamp)')[i]).click().perform(),time.sleep(.2)) for i in (3,7)];print('renders',js('return rn'));time.sleep(.2);t('steps',js("return P.channels.map(c=>notesOf(curPat(),c.id).length).join()")=='2,0,0,0',js("return P.channels.map(c=>notesOf(curPat(),c.id).length).join()"))
    shot('rack')
    k=d.find_elements(By.CSS_SELECTOR,'#rack .dial')[1];v=js("return P.channels[0].vol");AC(d).click_and_hold(k).move_by_offset(0,-20).move_by_offset(0,-20).release().perform();t('knob',js("return P.channels[0].vol")>v,[v,js("return P.channels[0].vol")])
    js("document.activeElement.blur()");AC(d).send_keys(' ').perform();time.sleep(.6);t('space plays',js("return Player.playing"));AC(d).send_keys(' ').perform();time.sleep(.2);t('space stops',not js("return Player.playing"))
    AC(d).key_down('q').perform();time.sleep(.1);a=js("return Player.held.size");AC(d).key_up('q').perform();t('typing keys',a==1 and js("return Player.held.size")==0,a)
    d.find_element(By.ID,'menu').click();time.sleep(.2);shot('menu');AC(d).send_keys(Keys.ESCAPE).perform()
    js("Views.show('mixer')");time.sleep(.4);shot('mixer')
    sz=[(1280,720),(1000,650),(700,760)]
    for W,H in sz:
        d.set_window_size(W,H);time.sleep(.5)
        for v in ['rack','mixer','piano','playlist','browser']:
            js("Views.pianoRack=false;Views.show(arguments[0])",v);time.sleep(.2)
            r=js("""const o=[];for(const e of document.querySelectorAll('body,body *')){if(e!==document.body&&!e.offsetParent)continue;const s=getComputedStyle(e),q=e.getBoundingClientRect();if(/auto|scroll/.test(s.overflowX+s.overflowY)||e===document.body){const y=e.scrollHeight-e.clientHeight,x=e.scrollWidth-e.clientWidth;if(y>1||x>1)o.push((e.id||e.className)+' '+x+' '+y)}else if(e.matches('button,select,input,.dial,canvas,h2')&&(q.right>innerWidth+1||q.bottom>innerHeight+1))o.push('off '+(e.id||e.className||e.textContent))}return[...new Set(o)].slice(0,4)""");t(f'fit {W}x{H} {v}',not r,r)
    aj("await saveNow();return 1");n=js("return JSON.stringify(P)");er=js("return errs");d.refresh();time.sleep(1.5);t('reload keeps',js("return JSON.stringify(P).length")==len(n));t('no errors',not er,er)
except Exception as e:
    bad+=1;import traceback;print('THROW',traceback.format_exc()[-1500:])
print(w,ok,'passed',bad,'failed')
try: d.quit()
except Exception: pass
