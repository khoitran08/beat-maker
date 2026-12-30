const {chromium}=require('/opt/node-tools/node_modules/playwright');
const U=process.argv[2];(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const c=await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true});const p=await c.newPage();const e=[],bad=[];p.on('pageerror',x=>e.push(x.message));p.on('response',r=>r.status()>=400&&bad.push(r.status()+' '+r.url()));
await p.goto(U);await p.waitForTimeout(1500);
await p.evaluate(()=>openProject(TEMPLATES[4].make()));await p.waitForTimeout(500);
const rows=[];for(const bank of await p.evaluate(()=>Object.keys(BANKS))){rows.push([bank,await p.evaluate(async n=>{await Banks.load(n);return Object.values(Banks.ready[n]).map(l=>Object.keys(l).length)},bank)])}
await p.click('#play');let pk=0;for(let i=0;i<20;i++){await p.waitForTimeout(150);pk=Math.max(pk,await p.evaluate(()=>{const a=Player.g.strips[0].an,f=new Float32Array(a.fftSize);a.getFloatTimeDomainData(f);return Math.max(...f.map(Math.abs))}))}
console.log('title',await p.title(),'banks',JSON.stringify(rows),'playing',await p.evaluate(()=>Player.playing),'peak',pk.toFixed(2),'errors',e,'bad',bad);await b.close()})()
