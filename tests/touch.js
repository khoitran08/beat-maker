require('./lib').run('touch',async(p,t)=>{const ev=(f,a)=>p.evaluate(f,a);
t('compact',await ev(()=>Views.compact));t('no h scroll',await ev(()=>document.documentElement.scrollWidth<=innerWidth));
await p.tap('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.locator('#pop button',{hasText:'Empty rack'}).tap();await p.waitForTimeout(200);await p.screenshot({path:'t1.png'});
const s=p.locator('#rack .row[data-row]').nth(0).locator('.st');await s.nth(0).tap();await s.nth(1).tap();await s.nth(1).tap();t('tap steps',await ev(()=>P.patterns[0].notes[P.channels[0].id].length===1),await ev(()=>P.patterns[0].notes));
await p.locator('#mobnav button',{hasText:'Sounds'}).tap();await p.fill('#find','Organ');await p.locator('#lib .snd',{hasText:'Organ'}).getByText('Add').tap();await p.waitForTimeout(100);await p.screenshot({path:'t2.png'});t('added',await ev(()=>P.channels.length===5));
await p.locator('#mobnav button',{hasText:'Piano roll'}).tap();await p.waitForTimeout(300);const c=await p.locator('#pr canvas').boundingBox();await p.touchscreen.tap(c.x+120,c.y+100);t('tap note',await ev(()=>piano.items().length===1),await ev(()=>piano.items()));
await p.locator('#mobnav button',{hasText:'Playlist'}).tap();await p.waitForTimeout(200);const d=await p.locator('#pl canvas').boundingBox();await p.touchscreen.tap(d.x+200,d.y+100);t('tap clip',await ev(()=>P.clips.length===1));await p.screenshot({path:'t3.png'});
await p.tap('#play');await p.waitForTimeout(500);t('plays',await ev(()=>Player.playing&&Player.ctx.currentTime>.1));await p.tap('#play');
for(const v of['Sounds','Rack','Mixer','Piano roll','Playlist']){await p.locator('#mobnav button',{hasText:v}).tap();t('fits '+v,await ev(()=>document.documentElement.scrollWidth<=innerWidth&&document.body.scrollHeight<=innerHeight))}
t('small text',await ev(()=>[...document.querySelectorAll('body *')].filter(e=>e.offsetParent&&e.children.length===0&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.outerHTML.slice(0,60))).then(x=>x.length===0||x));
},{viewport:{width:375,height:740},hasTouch:true,isMobile:true,deviceScaleFactor:2});
