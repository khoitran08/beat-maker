require('./lib').run('audio',async(p,t)=>{
const ev=(f,a)=>p.evaluate(f,a);
const lv=await ev(async()=>{const o=[];for(const[k,L]of[['drum',DRUMS],['synth',SYNTHS]])for(const s of L){const q=blankProject();const c=newChannel(q,k,s.id,{ins:1});const pt=newPattern(q);pt.notes[c.id]=[{t:0,l:96,k:60,v:.8}];const b=await renderAudio(q,'pattern',pt.id,null);const d=b.getChannelData(0);let pk=0,e=0;for(let i=0;i<88200;i++){pk=Math.max(pk,Math.abs(d[i]));e+=d[i]*d[i]}o.push([s.name,pk.toFixed(2),(10*Math.log10(e/44100)).toFixed(0)])}return o});
console.log(lv.map(x=>x.join(' ')).join(' | '));t('all sounds audible',lv.every(x=>+x[1]>0.035),lv.filter(x=>+x[1]<=0.035));
// timing
const on=await ev(async()=>{const q=blankProject();q.bpm=125;const c=newChannel(q,'drum','clave',{ins:1});const pt=newPattern(q);const f=async sw=>{q.swing=sw;pt.notes[c.id]=seq('xxxxx...x...x...');const d=(await renderAudio(q,'pattern',pt.id,null)).getChannelData(0);const r=[];let last=-1e9;for(let i=0;i<d.length;i++)if(Math.abs(d[i])>.15){if(i-last>500)r.push(i/44100);last=i}return r};return[await f(0),await f(1)]});
const g=on[0].map(x=>((x-on[0][0])/0.12));t('grid exact',on[0].length===7&&g.every((x,i)=>Math.abs(x-[0,1,2,3,4,8,12][i])<0.02),g);
const s=on[1].map(x=>((x-on[1][0])/0.12));t('swing 75/25',Math.abs(s[1]-1.5)<.03&&Math.abs(s[2]-2)<.03&&Math.abs(s[3]-3.5)<.03,s);
// pitch
const fr=await ev(async()=>{const o={};for(const[src,k]of[['bsub',69],['chip',69],['b808',57],['musicbox',60]]){const q=blankProject();const c=newChannel(q,'synth',src,{ins:1});const pt=newPattern(q,'x',2);pt.notes[c.id]=[{t:0,l:384,k,v:.8}];const d=(await renderAudio(q,'pattern',pt.id,null)).getChannelData(0).slice(8820,8820+16384);let best=0,bf=0;for(let f=30;f<1300;f+=.5){let re=0,im=0;for(let i=0;i<d.length;i+=2){const w=.5-.5*Math.cos(6.283185*i/d.length),a=6.283185307*f*i/44100;re+=w*d[i]*Math.cos(a);im+=w*d[i]*Math.sin(a)}const m=re*re+im*im;if(m>best){best=m;bf=f}}o[src]=bf}return o});
t('pitch',Math.abs(fr.bsub-110)<1.5&&Math.abs(fr.chip-440)<1.5&&Math.abs(fr.b808-55)<1.5&&Math.abs(fr.musicbox-523.25)<2,fr);
// effects change the output
const fx=await ev(async()=>{const r={};const base=()=>{const q=blankProject();const c=newChannel(q,'synth','supersaw',{ins:1});const k=newChannel(q,'drum','khouse',{ins:2});const pt=newPattern(q);pt.notes[c.id]=[{t:0,l:384,k:60,v:.8}];pt.notes[k.id]=seq('X...X...X...X...');q.pt=pt.id;q.sy=c.id;return q};const go=async f=>{const q=base();f(q);const d=(await renderAudio(q,'pattern',q.pt,q.sy)).getChannelData(0);return d};const b=await go(()=>{});const E=(d,a,z)=>{let e=0;for(let i=a;i<z;i++)e+=d[i]*d[i];return e/(z-a)};const diff=(x,y)=>{let e=0;for(let i=0;i<88200;i++)e+=(x[i]-y[i])**2;return e/88200};
for(const[k,v]of[['drive',.6],['filt',-.5],['filt',.5],['lo',12],['mid',-12],['hi',12],['comp',.7],['dly',.6],['rev',.6],['pan',1],['mute',1]]){const d=await go(q=>{q.mixer[1][k]=v});r[k+v]=diff(b,d)/E(b,0,88200)}const d=await go(q=>{q.mixer[1].duck=.9});r.duckAtKick=E(d,22500,23500)/E(b,22500,23500);r.duckAfter=E(d,40000,42000)/E(b,40000,42000);return r});
console.log(JSON.stringify(fx));for(const k in fx)if(!k.startsWith('duck'))t('fx '+k,fx[k]>0.01,fx[k]);t('duck',fx.duckAtKick<.3&&fx.duckAfter>.5,fx);
// stem sum ~= mix without master dynamics; loop clip offset
const nb=await ev(()=>{const q=TEMPLATES[0].make();const all=notesBetween(q,'song',0,0,songEnd(q));let k=0;for(let i=0;i<songEnd(q);i+=6)k+=notesBetween(q,'song',0,i,i+6).length;return[all.length,k]});t('chunked=whole',nb[0]===nb[1]&&nb[0]>300,nb);
});
