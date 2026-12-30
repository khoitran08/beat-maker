require('./lib').run('perf',async(p,t)=>{const ev=(f,a)=>p.evaluate(f,a);
await ev(()=>{P=TEMPLATES[1].make();P.start;History.reset();S.pat=P.patterns[0].id;refresh();Player.start=384*16;});await p.click('#play');
const r=await ev(()=>new Promise(ok=>{const f=[];let l=performance.now(),e=l+4000;const g=n=>{f.push(n-l);l=n;n<e?requestAnimationFrame(g):ok({n:f.length,max:Math.max(...f)})};requestAnimationFrame(g)}));console.log(r);t('still playing',await ev(()=>Player.playing));
const v0=await ev(()=>P.mixer[0].vol);
await p.click('#insp button:text("Channel")');const V=p.locator('#insp [aria-label=Volume]');await V.focus();await p.keyboard.press('ArrowDown');t('inspector volume',await ev(()=>curCh().vol<.88));await p.screenshot({path:'z.png'});
// extreme settings stay finite
await ev(()=>{P.mixer.forEach(m=>Object.assign(m,{vol:1.25,drive:1,comp:1,lo:18,mid:18,hi:18,dly:1,rev:1,duck:1}));P.dlyFb=.85;P.channels.forEach(c=>c.vol=1.25);commit()});await p.waitForTimeout(1500);
t('no clip/NaN',await ev(async()=>{const b=await renderAudio(P,'pattern',P.patterns[0].id,null);const d=b.getChannelData(0);return d.every(x=>Math.abs(x)<=1)}));
});
