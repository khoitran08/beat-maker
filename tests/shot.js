const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage({viewport:{width:1440,height:900}});p.on('console',m=>m.type()=='error'&&console.log('ERR',m.text()));p.on('pageerror',e=>console.log('PAGEERR',e.stack));
await p.goto('http://localhost:8123/');await p.waitForTimeout(800);
await p.screenshot({path:'a.png'});
await p.keyboard.press('Space');await p.waitForTimeout(9000);
await p.click('.tabs button:text("Mixer")');await p.click('.tabs button:text("Piano roll")');await p.waitForTimeout(400);await p.screenshot({path:'b.png'});
console.log(await p.evaluate(()=>[Player.ctx.state,$('pos').textContent,Player.g.voices.size]));
await p.setViewportSize({width:390,height:800});await p.waitForTimeout(300);await p.screenshot({path:'c.png'});
await p.click('#mobnav button:text("Rack")');await p.waitForTimeout(300);await p.screenshot({path:'d.png'});
await p.setViewportSize({width:720,height:850});await p.click('#mobnav button:text("Mixer")');await p.waitForTimeout(300);await p.screenshot({path:'e.png'});
await b.close()})()
