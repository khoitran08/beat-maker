// Times the main actions with the processor slowed down, while a big song plays.
const X=+process.argv[2]||4;
require('./lib.js').run('smooth',async(p,t,c)=>{const ev=(f,a)=>p.evaluate(f,a);const cdp=await c.newCDPSession(p);
await ev(async()=>{const q=TEMPLATES[4].make();for(const pt of q.patterns)for(const ch of q.channels)if(ch.kind!=='drum'&&!(pt.notes[ch.id]||[]).length&&q.patterns.indexOf(pt)<4)pt.notes[ch.id]=Array.from({length:120},(_,i)=>({t:i*12,l:12,k:40+i%40,v:.6}));for(let i=0;i<30;i++)q.clips.push({p:q.patterns[8].id,tr:11,t:(16+i*2)*BAR,l:2*BAR,o:0});await openProject(q);for(const n of Banks.used(P))await Banks.load(n)});
await cdp.send('Emulation.setCPUThrottlingRate',{rate:X});
await ev(()=>{Player.init();window.late=0;window.trigs=0;const o=Player.g.trigger.bind(Player.g);Player.g.trigger=(P,c,k,v,tm,d)=>{trigs++;if(tm<Player.ctx.currentTime)late++;return o(P,c,k,v,tm,d)};
window.fr=[];let l=performance.now();(function f(){const n=performance.now();fr.push(n-l);l=n;requestAnimationFrame(f)})();togglePlay()});
await p.waitForTimeout(2500);const out={};const take=async(name,fn)=>{await ev(()=>{fr.length=0});await fn();await p.waitForTimeout(150);const r=await ev(()=>{const a=[...fr].sort((x,y)=>x-y);return[a[a.length>>1],a[a.length-1]].map(x=>+x.toFixed(0))});out[name]=r};
await take('play',()=>p.waitForTimeout(2500));
const time=async(n,src)=>{out[n+' ms']=await ev(async s=>{const f=eval(s),r=[];for(let i=0;i<5;i++){const a=performance.now();f(i);r.push(performance.now()-a);await new Promise(q=>setTimeout(q,60))}return+Math.max(...r).toFixed(1)},src)};
await time('select channel','i=>selectChannel(P.channels[i].id)');await time('select pattern','i=>selectPattern(P.patterns[i].id)');await time('commit','i=>{P.bpm=120+i;commit()}');await time('sync','()=>Player.sync()');await time('undo','()=>travel("undo")');await time('rack render','()=>Rack.render()');await time('piano draw','()=>{piano.dirty=true;piano.render()}');await time('playlist draw','()=>{playlist.dirty=true;playlist.render()}');
await ev(()=>{selectPattern(P.patterns[0].id);selectChannel(P.channels[0].id);Views.show('piano')});await p.waitForTimeout(300);await time('piano draw open','()=>{piano.dirty=true;piano.render()}');
const b=await p.locator('#pr canvas').boundingBox();await take('drag note',async()=>{await p.mouse.move(b.x+200,b.y+300);await p.mouse.down();for(let i=0;i<40;i++)await p.mouse.move(b.x+200+i*8,b.y+300+i*4);await p.mouse.up()});
await take('hover',async()=>{for(let i=0;i<40;i++)await p.mouse.move(b.x+200+i*8,b.y+100+i*8)});
await ev(()=>Views.show('mixer'));await p.waitForTimeout(200);const f=await p.locator('.fader').nth(1).boundingBox();await take('fader',async()=>{await p.mouse.move(f.x+5,f.y+30);await p.mouse.down();for(let i=0;i<40;i++)await p.mouse.move(f.x+5,f.y+30+i);await p.mouse.up()});
await time('surprise','i=>{openProject(Surprise.make("Trap").p)}');
await ev(()=>{if(!Player.playing)togglePlay()});await p.waitForTimeout(1500);
const r=await ev(()=>({late,trigs}));console.log(JSON.stringify(out),r);t('no late notes',r.late===0,r)});
