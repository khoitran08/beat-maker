const {chromium}=require('/opt/node-tools/node_modules/playwright');
exports.run=async(name,fn,opts={})=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});let ok=0,bad=0;
const c=await b.newContext({viewport:{width:1440,height:900},acceptDownloads:true,...opts});const p=await c.newPage();const errs=[];
p.on('pageerror',e=>errs.push(e.stack));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
const t=(n,v,x)=>{if(v)ok++;else{bad++;console.log(name,'FAIL',n,x===undefined?'':JSON.stringify(x))}};
if(opts.init)await p.addInitScript(opts.init);
await p.goto('http://localhost:8123/');await p.waitForFunction(()=>typeof piano!=='undefined'&&piano&&piano.w!==undefined||piano);await p.waitForTimeout(400);
try{await fn(p,t,c)}catch(e){bad++;console.log(name,'THROW',e.stack.slice(0,900))}
t('no page errors',!errs.filter(e=>!/ERR_FAILED/.test(e)).length,errs);console.log(name,ok,'passed',bad,'failed');await b.close()};
