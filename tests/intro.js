require('./lib').run('intro',async(p,t)=>{const ev=(f,a)=>p.evaluate(f,a);
await ev(()=>{P.name='My beat';P.bpm=101;commit()});
await p.click('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.locator('#pop button',{hasText:'Night creature'}).click();await p.waitForFunction(()=>Banks.ready.piano&&Banks.ready['guitar-nylon'],{timeout:20000});await p.waitForTimeout(200);await p.screenshot({path:'i.png'});
t('open',await ev(()=>P.name==='Night creature'&&P.bpm===125&&songEnd(P)===16*BAR));
const r=await ev(async()=>{const ok=new Set([3,5,6,8,10,11,1,2]);const off=[];for(const q of P.patterns)for(const id in q.notes){const c=getCh(+id);if(c.kind==='drum')continue;for(const n of q.notes[id])if(!ok.has(n.k%12))off.push([q.name,n.k])}
const b=await renderAudio(P,'song',0,null),d=b.getChannelData(0),e=b.getChannelData(1),bar=60/125*4*44100;let pk=0;const w=[];for(let i=0;i<d.length;i++){pk=Math.max(pk,Math.abs(d[i]),Math.abs(e[i]));const k=Math.floor(i/bar);w[k]=(w[k]||0)+d[i]*d[i]/bar}
const s=[];for(const c of P.channels){const x=(await renderAudio(P,'song',0,c.id,null)).getChannelData(0);let m=0,en=0;for(const v of x){m=Math.max(m,Math.abs(v));en+=v*v}s.push(c.name+' '+m.toFixed(2)+' '+(10*Math.log10(en/x.length)).toFixed(0))}
return{off,pk,w:w.map(x=>+(10*Math.log10(x)).toFixed(0)),s}});console.log(JSON.stringify(r));
t('in key',!r.off.length,r.off);t('level',r.pk<=1&&r.pk>.4);t('drop louder',r.w[9]-r.w[3]>=4,r.w);
await p.waitForTimeout(500);await p.reload();await p.waitForTimeout(900);await p.click('#menu');await p.locator('#pop button',{hasText:'Back to My beat'}).click();await p.waitForTimeout(300);t('back',await ev(()=>P.name==='My beat'&&P.bpm===101));
});
