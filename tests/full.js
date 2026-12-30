const L=require('./lib.js');(async()=>{for(const [w,h] of [[1680,1000],[1440,900],[1280,720],[1024,680],[900,700],[600,760],[390,760]]){
await L.run('full '+w,async(p,t)=>{const ev=(f,a)=>p.evaluate(f,a);await ev(()=>{Views.pianoRack=false;Views.show('piano');addSoundTest=0;selectChannel(P.channels.find(c=>c.kind!=='drum').id)});await p.waitForTimeout(250);
const run=async tag=>{t(tag+' all keys above velocity',await ev(()=>piano.rows===88&&piano.Y(0)>=piano.HY&&piano.Y(88)<=piano.h-piano.foot+.01&&piano.root.scrollHeight<=piano.root.clientHeight+1&&piano.cv.getBoundingClientRect().bottom<=innerHeight+1),await ev(()=>[piano.rowH,piano.h,piano.foot]));
for(const k of [21,22,45,60,61,107,108]){await ev(()=>{piano.items().length=0;piano.sel.clear();piano.lastL=48});const q=await ev(k=>{const c=piano.cv.getBoundingClientRect();return{x:c.left+piano.X(200),y:c.top+piano.Y(108-k)+piano.rowH/2,kx:c.left+15}},k);
await p.mouse.click(q.x,q.y);t(tag+' draw '+k,await ev(k=>piano.items().length===1&&piano.items()[0].k===k,k),await ev(()=>piano.items()));
await p.mouse.move(q.kx,q.y);await p.mouse.down();t(tag+' key '+k,await ev(k=>piano.hk===k,k));await p.mouse.up();}
};console.log(w+'x'+h,'row height',await ev(()=>piano.rowH.toFixed(2)));await run('vel');await p.locator('#pr-tools button:text("Velocity")').click();t('lane hidden',await ev(()=>piano.foot===0));await run('novel');
// a tiny wobble must not change pitch
const q=await ev(()=>{const n=piano.items()[0];n.k=60;piano.dirty=true;const c=piano.cv.getBoundingClientRect();return{x:c.left+piano.X(n.t+15),y:c.top+piano.Y(49)-.6}});await p.mouse.move(q.x,q.y);await p.mouse.down();await p.mouse.move(q.x,q.y+2);await p.mouse.up();t('wobble',await ev(()=>piano.items()[0].k===60));
},{viewport:{width:w,height:h}})}})()
