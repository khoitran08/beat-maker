const fs=require('fs'),L=require('./lib.js');
const old=process.argv[2];
(async()=>{let link,mid;
await L.run('more',async(p,t,c)=>{const ev=(f,a)=>p.evaluate(f,a);
// generator: 60 of each style, all in key, inside patterns, survives sanitising
const g=await ev(()=>{const bad=[];for(const s of Object.keys(Surprise.STYLES))for(let i=0;i<60;i++){const {p,tonic}=Surprise.make(s),M=[0,2,3,5,7,8,10];const drum=new Set(p.channels.filter(c=>c.kind==='drum').map(c=>c.id));
if(JSON.stringify(sanitize(JSON.parse(JSON.stringify(p))).clips.length)!=p.clips.length)bad.push('clips');
for(const q of p.patterns)for(const k in q.notes){if(!q.notes[k].length)bad.push(s+' empty '+q.name);for(const n of q.notes[k]){if(!(n.t>=0&&n.t<patLen(q)&&n.l>=1&&n.t+n.l<=patLen(q)+1))bad.push([s,q.name,n]);if(!drum.has(+k)){if(!M.includes((n.k-tonic+120)%12))bad.push([s,'key',q.name,n.k-tonic]);if(n.k<30||n.k>100)bad.push([s,'range',q.name,n.k])}}}}return bad.slice(0,6)});t('generator',!g.length,g);
// loudness for each style
for(const s of ['Trap','Drill','Lo-fi','House']){const r=await ev(async s=>{const {p}=Surprise.make(s);const b=await renderAudio(p,'song',0,null);let m=0,q=0;const d=b.getChannelData(0);for(const v of d){m=Math.max(m,Math.abs(v));q+=v*v}return[m,20*Math.log10(Math.sqrt(q/d.length))]},s);t('level '+s,r[0]<=1&&r[0]>.3&&r[1]>-28,r);console.log(s,r.map(x=>x.toFixed(2)).join(' '))}
await p.click('#menu');await p.locator('#pop button',{hasText:'Surprise me'}).click();await p.locator('#pop button',{hasText:'Lo-fi'}).click();await p.waitForTimeout(400);await p.waitForTimeout(2500);t('surprise ui',await ev(()=>P.bpm<=88&&P.clips.length>5&&Player.playing));await p.click('#play');
await p.click('#play');await p.waitForTimeout(1500);t('plays',await ev(()=>Player.playing&&Player.pos()>0));await p.click('#play');
// shelf
await p.click('#menu');await p.locator('#pop button',{hasText:'My beats'}).click();await p.click('#keep');await p.waitForTimeout(200);t('kept',await p.locator('.shelf li').count()===1);const nm=await ev(()=>P.name);
await ev(()=>{P.bpm=77;commit()});await p.click('#keep');await p.waitForTimeout(200);t('update not dup',await p.locator('.shelf li').count()===1);await p.screenshot({path:'shelf.png'});
await p.locator('#dlg .act button',{hasText:'Close'}).click();await ev(()=>openProject(TEMPLATES[5].make()));await ev(n=>{P.name=n;commit();return Shelf.keep()},nm);t('same name kept apart',await ev(async n=>{const a=await Shelf.list();return a.length===2&&P.name===n+' 2'},nm));
await p.reload();await p.waitForTimeout(800);await ev(()=>Shelf.show());await p.waitForTimeout(150);await p.locator('.shelf li',{hasText:nm}).last().getByText('Open',{exact:true}).click();await p.waitForTimeout(400);t('open kept',await ev(()=>P.bpm)===77);
await ev(()=>Shelf.show());await p.waitForTimeout(150);const d=p.locator('.shelf li').first().locator('button').last();await d.click();t('delete asks',await p.locator('.shelf li').count()===2);await d.click();await p.waitForTimeout(150);t('deleted',await p.locator('.shelf li').count()===1);await p.locator('#dlg .act button',{hasText:'Close'}).click();
// piano tools
const T=async(notes,f,arg)=>ev(([n,f,arg])=>{const c=P.channels.find(c=>c.kind!=='drum'&&c.kind!=='sample');selectChannel(c.id);const a=piano.items();a.splice(0,a.length,...n.map(([t,l,k])=>({t,l,k,v:.8})));commit();NoteTools[f](arg);return piano.items().map(x=>[x.t,x.l,x.k]).sort((a,b)=>a[0]-b[0]||a[2]-b[2])},[notes,f,arg]);
const eq=(n,a,b)=>t(n,JSON.stringify(a)===JSON.stringify(b),a);
eq('chop',await T([[0,60,60]],'chop'),[[0,24,60],[24,24,60],[48,12,60]]);eq('strum',await T([[0,96,60],[0,96,64]],'strum'),[[0,96,60],[4,92,64]]);
eq('arp',await T([[0,96,60],[0,96,64],[0,96,67]],'arp'),[[0,24,60],[24,24,64],[48,24,67],[72,24,60]]);eq('legato',await T([[0,10,60],[48,10,64]],'legato').then(a=>a.slice(0,1)),[[0,48,60]]);
eq('reverse',await T([[0,24,60],[48,48,64]],'reverse'),[[0,48,64],[72,24,60]]);eq('fast',await T([[0,24,60],[48,48,64]],'speed',.5),[[0,12,60],[24,24,64]]);
await ev(()=>{piano.scale='Minor';piano.key=9});eq('scale',await T([[0,24,61],[24,24,57]],'scale'),[[0,24,60],[24,24,57]]);const hu=await T([[0,24,60],[96,24,62]],'humanize');t('humanize',hu.length===2&&Math.abs(hu[1][0]-96)<=3);
await ev(()=>travel('undo'));t('tools undo',await ev(()=>piano.items().every(n=>n.t%24===0)));
await ev(()=>Views.show('piano'));await p.click('#pr-tool');await p.waitForTimeout(100);await p.screenshot({path:'tool.png'});await p.locator('#pop button',{hasText:'Chop'}).click();
// midi file round trip
await ev(()=>openProject(TEMPLATES[4].make()));const rt=await ev(()=>{const A=notesBetween(P,'song',0,0,songEnd(P)),m=Midi.write(P,'song',0),q=Midi.read(m.buffer,'rt'),B=notesBetween(q,'song',0,0,songEnd(q));const pit=(l)=>l.filter(x=>x.c.kind!=='drum').map(x=>Math.round(x.t)+':'+(x.n.k+(x.c.p.oct||0)*12)).sort().join();return{a:A.length,b:B.length,bpm:q.bpm,same:pit(A)===pit(B),ch:q.channels.map(c=>c.name),e:[songEnd(P),songEnd(q)]}});t('midi round trip',rt.same&&rt.bpm===125&&rt.a-rt.b<12,rt);
await p.click('#menu');let [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#pop button',{hasText:'Export MIDI'}).click()]);await dl.saveAs('out.mid');t('midi name',dl.suggestedFilename()==='Night creature.mid',dl.suggestedFilename());
await p.setInputFiles('#f-project','out.mid');await p.waitForTimeout(700);t('midi opens',await ev(()=>P.name)==='out');await p.setInputFiles('#f-project',{name:'x.mid',mimeType:'audio/midi',buffer:Buffer.from('MThd nonsense....')});await p.waitForTimeout(200);t('bad midi',/MIDI file/.test(await p.textContent('#toast')));
const fz=await ev(()=>{let n=0;const m=Midi.write(P,'song',0);for(let i=0;i<400;i++){const b=m.slice();for(let j=0;j<8;j++)b[14+Math.floor(Math.random()*(b.length-14))]=Math.random()*256;const s=performance.now();try{Midi.read(b.buffer,'f')}catch(e){if(!/MIDI/.test(e.message)&&!(e instanceof Error))n++;if(e instanceof TypeError||e instanceof RangeError)n++}if(performance.now()-s>1500)n++}return n});t('damaged midi safe',fz===0,fz);
// keyboard velocity
t('midi keys',await ev(()=>{Midi.message([144,64,40]);const a=Player.held.size===1&&piano.live.has(64);Midi.message([128,64,0]);return a&&Player.held.size===0}));
// share
await ev(()=>openProject(TEMPLATES[4].make()));await p.click('#menu');await p.waitForTimeout(80);await p.screenshot({path:'menu.png'});await p.locator('#pop button',{hasText:'Share link'}).click();await p.waitForSelector('#sharelink');link=await p.inputValue('#sharelink');console.log('link length',link.length);await p.screenshot({path:'share.png'});await p.locator('#dlg .act button',{hasText:'Close'}).click();
await ev(()=>openProject(TEMPLATES[0].make()));await p.waitForTimeout(600);await p.goto(link);await p.waitForTimeout(700);t('link same page',await ev(()=>P.name==='Night creature'&&!location.hash));
await ev(()=>{P.bpm=99;commit()});await p.waitForTimeout(600);await p.reload();await p.waitForTimeout(700);t('edits survive reload',await ev(()=>P.bpm)===99);
await p.goto('http://localhost:8123/#beat=zAAAA');await p.waitForTimeout(500);t('bad link harmless',await ev(()=>P.bpm)===99);
if(old){await p.setInputFiles('#f-project',old);await p.waitForTimeout(600);t('older project file opens',await ev(()=>P.name==='Night creature'&&P.clips.length>10))}
});
await L.run('fresh',async(p,t)=>{await p.goto('about:blank');await p.goto(link);await p.waitForTimeout(900);t('new visitor',await p.evaluate(()=>P.name==='Night creature'))});
await L.run('offline',async(p,t,c)=>{await p.goto('http://localhost:8123/?offline');await p.waitForTimeout(2500);await p.reload();await p.waitForTimeout(800);await p.evaluate(()=>Banks.load('guitar-nylon'));await c.setOffline(true);await p.reload();await p.waitForTimeout(1200);t('opens offline',await p.evaluate(()=>typeof P==='object'&&P.channels.length>0));t('guitar offline',await p.evaluate(()=>Banks.load('guitar-nylon').then(()=>true,()=>false)));await c.setOffline(false)});
})()
