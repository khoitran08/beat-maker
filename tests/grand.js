require('./lib').run('grand',async(p,t)=>{const ev=(f,a)=>p.evaluate(f,a);
await p.fill('#find','grand');await p.locator('#lib .snd',{hasText:'Mellow grand'}).getByText('Add').click();await p.waitForFunction(()=>Banks.ready.piano,{timeout:20000});t('added',await ev(()=>curCh().kind==='grand'));
t('offsets',await ev(()=>Object.values(Banks.ready.piano).every(l=>Object.keys(l).length===29&&Object.values(l).every(z=>z.off<.12))),await ev(()=>Object.values(Banks.ready.piano).map(l=>Object.values(l).map(z=>z.off.toFixed(3)).join())));
await p.keyboard.down('q');await p.waitForTimeout(400);t('key sounds',await ev(()=>Player.held.get('KeyQ')&&Player.g.voices.size===1));await p.keyboard.up('q');await p.waitForTimeout(1500);t('released',await ev(()=>Player.g.voices.size===0));
await ev(()=>{commit()});await p.waitForTimeout(600);await p.reload();await p.waitForFunction(()=>typeof Banks!=='undefined'&&Banks.ready.piano,{timeout:20000});t('reload',await ev(()=>P.channels.some(c=>c.kind==='grand')));
const r=await ev(async()=>{const o={};const go=async(src,k,v,ov)=>{const q=blankProject();const c=newChannel(q,'grand',src,{ins:1,p:ov||{}});const pt=newPattern(q,'x',2);pt.notes[c.id]=[{t:0,l:96,k,v}];return(await renderAudio(q,'pattern',pt.id,null)).getChannelData(0)};
const E=(d,a,b)=>{let e=0;for(let i=a;i<b;i++)e+=d[i]*d[i];return 10*Math.log10(e/(b-a)+1e-12)};
o.pitch=[];for(const k of[45,58,61,69,83]){const d=(await go('grand',k,.8)).slice(4410,4410+32768),f0=440*2**((k-69)/12);let best=0,bc=0;for(let c=-60;c<=60;c+=3){const f=f0*2**(c/1200);let re=0,im=0;for(let i=0;i<d.length;i++){const w=.5-.5*Math.cos(6.283185*i/d.length),a=6.283185307*f*i/44100;re+=w*d[i]*Math.cos(a);im+=w*d[i]*Math.sin(a)}const m=re*re+im*im;if(m>best){best=m;bc=c}}o.pitch.push(bc)}
o.lv=[];for(const g of GRANDS){const d=await go(g.id,60,.8);let pk=0;for(const x of d)pk=Math.max(pk,Math.abs(x));o.lv.push([g.name,pk.toFixed(2),E(d,0,22050).toFixed(0)])}
const a=await go('grand',60,.8),b=await go('grandhall',60,.8);o.damp=E(a,66150,70000)-E(b,66150,70000);let on=0;while(Math.abs(a[on])<.01)on++;o.onset=on/44.1;
o.reg=[];for(let k=30;k<=102;k+=12)o.reg.push(E(await go('grand',k,.8),0,22050).toFixed(0));o.soft=E(await go('grand',60,.4),0,22050).toFixed(0);
const s=await renderAudio(TEMPLATES[3].make(),'song',0,null);let pk=0;const d=s.getChannelData(0);for(const x of d)pk=Math.max(pk,Math.abs(x));o.song=[pk.toFixed(2),E(d,0,d.length).toFixed(0)];return o});
console.log(JSON.stringify(r));t('tuning',r.pitch.every(c=>Math.abs(c)<=12),r.pitch);t('pedal vs damper',r.damp<-20,r.damp);t('onset',r.onset<15,r.onset);t('level',r.lv.every(x=>+x[1]>.1));
});
