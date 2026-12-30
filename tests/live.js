const fs=require('fs');require('./lib').run('live',async(p,t)=>{
const ev=(f,a)=>p.evaluate(f,a);
await ev(()=>{window.trig=[];Player.init();const o=Player.g.trigger.bind(Player.g);Player.g.trigger=(P,c,k,v,tm,d)=>{trig.push([c.name,tm,k,Player.ctx.currentTime]);return o(P,c,k,v,tm,d)}});
await p.click('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.click('#pop button:has-text("Corner club")');await p.waitForTimeout(150);await p.click('#play');await p.waitForTimeout(4200);
let r=await ev(()=>{const a=[...new Set(trig.filter(x=>x[0]==='House kick').map(x=>x[1]))];return{d:a.slice(1).map((x,i)=>x-a[i]),late:trig.filter(x=>x[1]<x[3]).length,pos:$('pos').textContent,n:trig.length}});
t('live kick spacing',r.d.length>5&&r.d.every(x=>Math.abs(x-60/124)<1e-6),r);t('nothing late',r.late===0,r);t('pos moves',r.pos!=='1:1:1');
t('meter',await ev(()=>{const b=new Float32Array(1024);Player.g.strips[0].an.getFloatTimeDomainData(b);return b.some(x=>Math.abs(x)>.001)}));
await p.keyboard.press('Space');await p.waitForTimeout(150);t('stopped',await ev(()=>!Player.playing&&[...Player.g.voices].every(v=>v.end<=Player.ctx.currentTime+.1)));
// song loops with loop region
await ev(()=>{P.loop=[0,384];P.bpm=240;commit();trig.length=0});await p.keyboard.press('Space');await p.waitForTimeout(2300);r=await ev(()=>[...new Set(trig.filter(x=>x[0]==='House kick').map(x=>x[1]))]);t('loops',r.length>=8&&r.slice(1).every((x,i)=>Math.abs(x-r[i]-.25)<1e-6),r);
t('playhead visible',await p.locator('#pl .head').isVisible());
await ev(()=>{P.loop=null;P.bpm=120;commit()});await p.click('#m-pattern');await p.waitForTimeout(400);t('mode switch keeps playing',await ev(()=>Player.playing&&S.mode==='pattern'));t('lamp',await p.locator('.lamp.now').count()===1);await p.keyboard.press('Space');
// record
await p.click('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.click('#pop button:has-text("Empty rack")');await p.waitForTimeout(150);await p.fill('#find','Square lead');await p.locator('#lib .snd',{hasText:'Square lead'}).getByText('Add').click();
await ev(()=>{P.bpm=120;commit()});await p.click('#rec');await p.waitForTimeout(300);t('count in',(await p.locator('#pos').textContent())==='Count in');await p.waitForFunction(()=>Player.pos()>=92);await p.keyboard.down('q');await p.waitForTimeout(260);await p.keyboard.up('q');await p.waitForTimeout(200);await p.keyboard.down('e');await p.waitForTimeout(100);await p.keyboard.up('e');await p.waitForTimeout(100);
r=await ev(()=>curPat().notes[S.ch]);t('recorded',r.length===2&&r[0].k===60&&r[0].t===96&&r[1].k===64&&r.every(n=>n.t%24===0&&n.l%24===0),r);
await p.keyboard.press('Space');t('rec off',await ev(()=>!Player.recording&&!Player.playing));
// metronome toggles
await p.click('#metro');await p.click('#play');await p.waitForTimeout(300);await p.click('#play');t('metro',await ev(()=>Player.metro));
// tap
for(let i=0;i<5;i++){await p.click('#tap');await p.waitForTimeout(430)}const b=await ev(()=>P.bpm);t('tap',b>95&&b<145,b);
// samples
const sr=22050,n=sr/2,w=Buffer.alloc(44+n*2);w.write('RIFF',0);w.writeUInt32LE(36+n*2,4);w.write('WAVEfmt ',8);w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);w.writeUInt32LE(sr,24);w.writeUInt32LE(sr*2,28);w.writeUInt16LE(2,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)w.writeInt16LE(Math.sin(i*.12)*20000*(1-i/n),44+i*2);
fs.writeFileSync('my hit.wav',w);fs.writeFileSync('bad.wav','nope');await p.setInputFiles('#f-sample',['my hit.wav','bad.wav']);await p.waitForTimeout(500);
t('sample added',await ev(()=>curCh().kind==='sample'&&curCh().name==='my hit'));t('bad file msg',(await p.locator('#toast').textContent()).includes('could not be read'));
await p.locator('#insp input[type=checkbox]').first().click();t('reverse',await ev(()=>curCh().p.rev===1&&Buffers.get(curCh()).length>1000));
await p.locator('#rack .row[data-row]').last().locator('.st').nth(3).click();
// save
let [d]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);await d.saveAs('proj.json');const j=JSON.parse(fs.readFileSync('proj.json'));t('save embeds sample',d.suggestedFilename()==='Untitled beat.json'&&Object.keys(j.samples).length===1);
// reload restores
await p.waitForTimeout(500);const before=await ev(()=>JSON.stringify(P));await p.reload();await p.waitForTimeout(700);t('autosave',await ev(()=>{const c=P.channels.at(-1);return c.kind==='sample'&&Buffers.raw.has(c.src)&&curPat().notes[c.id].length===1}));
// wipe, reopen from file
await ev(async()=>{await Store.run('readwrite',s=>s.clear())});await ev(()=>{clearTimeout(saveTimer);P=null});
await p.evaluate(()=>{window.saveNow=()=>{}});
await p.goto('about:blank');await p.goto('http://localhost:8123/');await p.waitForTimeout(700);await p.setInputFiles('#f-project','proj.json');await p.waitForTimeout(500);t('reopen',await ev(()=>{const c=P.channels.at(-1);return c.name==='my hit'&&c.p.rev===1&&Buffers.raw.has(c.src)}),await p.locator('#toast').textContent());
await p.setInputFiles('#f-project','bad.wav');await p.waitForTimeout(200);t('bad project',(await p.locator('#toast').textContent()).includes('not a Beat Maker project'));
// exports
const exp=async(fmt,what)=>{await p.click('#menu');await p.click('#pop button:has-text("Export audio")');if(what)await p.check(`input[value=${what}]`);await p.check(`input[value=${fmt}]`);await p.click('#doexport');await p.waitForSelector('#savefile',{timeout:60000});const [d]=await Promise.all([p.waitForEvent('download'),p.click('#savefile')]);await d.saveAs('out_'+d.suggestedFilename());return d.suggestedFilename()};
t('wav',(await exp('wav'))==='Untitled beat Pattern 1.wav');t('stems',(await exp('stems')).endsWith('stems.zip'));
await p.click('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.click('#pop button:has-text("Night bus")');await p.waitForTimeout(200);t('song wav',(await exp('wav','song'))==='Night bus.wav');
t('mp3',(await exp('mp3','pattern'))==='Night bus Drums.mp3');
// sanitize round trip and hostile
r=await ev(()=>{const norm=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:1)):v);const a=TEMPLATES.map(T=>{const x=sanitize(T.make()),y=sanitize(JSON.parse(JSON.stringify(x)));return norm(x)===norm(y)});let h;try{h=sanitize({channels:[null,{kind:'drum',src:'hat',id:1,p:{pit:'x',cut:99},vol:1e9,name:{}}],patterns:[null,{id:5,bars:1e9,notes:{1:[{t:-1},{t:0,l:1e9,k:9999,v:NaN},null]}}],clips:[{p:5,t:0,l:NaN},{p:5,t:7,l:500,tr:99}],mixer:[null,{vol:'a'}],loop:[5,'x']})}catch(e){h=e.message}return[a,h]});t('roundtrip',r[0].every(Boolean),r[0]);t('hostile',r[1].channels.length===1&&r[1].channels[0].vol===1.25&&r[1].patterns[0].bars===8&&r[1].clips.length===1,r[1]);
});
