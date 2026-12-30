require('./lib').run('ui',async(p,t)=>{
const ev=(f,a)=>p.evaluate(f,a);
// open empty rack
await p.click('#menu');await p.locator('#pop button',{hasText:'New beat'}).click();await p.click('#pop button:has-text("Empty rack")');await p.waitForTimeout(200);
t('empty',await ev(()=>P.channels.length===4&&S.mode==='pattern'&&P.clips.length===0));
const st=(r,i)=>p.locator('#rack .row[data-row]').nth(r).locator('.st').nth(i);
await st(0,0).click();await st(0,4).click();t('steps on',await ev(()=>P.patterns[0].notes[P.channels[0].id].length===2));
await st(0,4).click();t('step off',await ev(()=>P.patterns[0].notes[P.channels[0].id].length===1));
const a=await st(2,0).boundingBox(),b=await st(2,7).boundingBox();await p.mouse.move(a.x+5,a.y+5);await p.mouse.down();await p.mouse.move(b.x+5,b.y+5,{steps:30});await p.mouse.up();
t('paint',await ev(()=>P.patterns[0].notes[P.channels[2].id].length===8),await ev(()=>P.patterns[0].notes));
await st(2,3).click({button:'right'});t('right clears',await ev(()=>P.patterns[0].notes[P.channels[2].id].length===7));
await p.keyboard.press('Control+z');t('undo',await ev(()=>P.patterns[0].notes[P.channels[2].id].length===8));
await p.keyboard.press('Control+Shift+Z');t('redo',await ev(()=>P.patterns[0].notes[P.channels[2].id].length===7));
await st(1,2).focus();await p.keyboard.press('Enter');t('kbd step',await ev(()=>P.patterns[0].notes[P.channels[1].id].length===1&&document.activeElement.dataset.i==='2'));
// velocity
await p.locator('.nm').nth(2).click();await p.click('#rk-tools button:text("Velocity")');const v=await p.locator('.vel').nth(1).boundingBox();await p.mouse.move(v.x+8,v.y+v.height*0.7);await p.mouse.down();await p.mouse.move(v.x+8,v.y+v.height*0.75);await p.mouse.up();
t('velocity',await ev(()=>Math.abs(P.patterns[0].notes[P.channels[2].id].find(n=>n.t===24).v-0.25)<0.04),await ev(()=>P.patterns[0].notes[P.channels[2].id]));
await p.click('#rk-tools button:text("Velocity")');
// channel menu
await p.locator('.more').nth(3).click();await p.click('#pop button:has-text("Fill every 4 steps")');t('fill',await ev(()=>P.patterns[0].notes[P.channels[3].id].map(n=>n.t/24).join()==='0,4,8,12'));
await p.locator('.more').nth(3).click();await p.click('#pop button:has-text("Shift right")');t('shift',await ev(()=>P.patterns[0].notes[P.channels[3].id].map(n=>n.t/24).join()==='1,5,9,13'));
await p.locator('.more').nth(3).click();await p.click('#pop button:has-text("Duplicate")');t('dup ch',await ev(()=>P.channels.length===5&&P.patterns[0].notes[P.channels[4].id].length===4));
await p.locator('.more').nth(4).click();await p.click('#pop button:has-text("Move up")');await p.locator('.more').nth(3).click();await p.click('#pop button:has-text("Delete channel")');t('del ch',await ev(()=>P.channels.length===4));
await p.locator('.nm').nth(0).dblclick();await p.fill('#dlg input','Boom <b>');await p.keyboard.press('Enter');await p.waitForTimeout(100);t('rename',await ev(()=>P.channels[0].name==='Boom <b>'&&document.querySelector('.nm').textContent==='Boom <b>'));
await p.locator('.led').nth(0).click();t('mute',await ev(()=>P.channels[0].mute===1&&Player.g.ch.get(P.channels[0].id).on===false));await p.locator('.led').nth(0).click();
await p.locator('.solo').nth(1).click();t('solo',await ev(()=>!Player.g.ch.get(P.channels[0].id).on&&Player.g.ch.get(P.channels[1].id).on));await p.locator('.solo').nth(1).click();
// add synth
await p.fill('#find','pluck');await p.click('#lib .snd button:text("Pluck")');await p.fill('#find','Pluck');await p.locator('#lib .snd',{hasText:'Pluck'}).getByText('Add').click();t('add',await ev(()=>P.channels[4].src==='pluck'&&S.ch===P.channels[4].id&&P.channels[4].ins===5));
await p.fill('#find','');
// piano roll
await p.click('.tabs button:text("Piano roll")');await p.waitForTimeout(200);t('full height',!await p.locator('#bot').isVisible());await p.click('#pr-rack');await p.waitForTimeout(150);t('rack back',await p.locator('#rack').isVisible());const r=await p.locator('#pr canvas').boundingBox();
const at=(tick,k)=>ev(([tick,k])=>{const c=piano.cv.getBoundingClientRect();return{x:c.left+piano.X(tick),y:c.top+piano.Y(piano.hi-k)+piano.rowH/2}},[tick,k]);
const notes=()=>ev(()=>piano.items().map(n=>({...n})));
let q=await at(5,62);await p.mouse.click(q.x,q.y);let n=await notes();t('draw',n.length===1&&n[0].t===0&&n[0].k===62&&n[0].l===48,n);
let x=await at(46,62);await p.mouse.move(x.x,x.y);await p.mouse.down();let y=await at(97,62);await p.mouse.move(y.x,y.y,{steps:5});await p.mouse.up();n=await notes();t('resize',n[0].l===96,n);
q=await at(20,62);await p.mouse.move(q.x,q.y);await p.mouse.down();y=await at(68,65);await p.mouse.move(y.x,y.y,{steps:5});await p.mouse.up();n=await notes();t('move',n.length===1&&n[0].t===48&&n[0].k===65&&n[0].l===96,n);
q=await at(60,65);await p.keyboard.down('Shift');await p.mouse.move(q.x,q.y);await p.mouse.down();y=await at(204,65);await p.mouse.move(y.x,y.y,{steps:5});await p.mouse.up();await p.keyboard.up('Shift');n=await notes();t('shift copy',n.length===2,n);
await p.keyboard.press('Control+a');await p.keyboard.press('ArrowUp');n=await notes();t('nudge',n.every(m=>m.k===66),n);
await p.keyboard.press('Shift+ArrowDown');n=await notes();t('octave',n.every(m=>m.k===54),n);await p.keyboard.press('Shift+ArrowUp');
await p.keyboard.press('Control+c');await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');n=await notes();t('undo notes',n.every(m=>m.k===65)&&n.length===2,n);
q=await at(250,65);await p.mouse.click(q.x,q.y,{button:'right'});n=await notes();t('rclick delete',n.length===1,n);
await p.keyboard.press('Control+a');await p.keyboard.press('Delete');t('delete',(await notes()).length===0);
await p.locator('#pr-tools select').nth(2).selectOption('Minor 7');q=await at(100,60);await p.mouse.click(q.x,q.y);n=await notes();t('chord',n.map(m=>m.k).join()==='60,63,67,70',n);await p.locator('#pr-tools select').nth(2).selectOption('Single note');
// view follows notes
t('88 keys',await ev(()=>piano.rows===88&&piano.hi===108));
t('extremes fit',await ev(()=>{const a=piano.items(),n=a.length;a.push({t:0,l:24,k:21,v:.8},{t:0,l:24,k:108,v:.8});piano.edited();const ok=a.every(m=>piano.rowOf(m)>=0&&piano.rowOf(m)<piano.rows)&&piano.root.scrollHeight<=piano.root.clientHeight;a.length=n;piano.centre();return ok}));
// box select w ctrl
q=await at(30,69);y=await at(220,62);await p.keyboard.down('Control');await p.mouse.move(q.x,q.y);await p.mouse.down();await p.mouse.move(y.x,y.y,{steps:4});await p.mouse.up();await p.keyboard.up('Control');t('box',await ev(()=>piano.selected().length)===2);
// dup
await p.keyboard.press('Control+b');n=await notes();t('dup',n.length===6,n);
// velocity lane
const vb=await ev(()=>{const c=piano.cv.getBoundingClientRect();return{x:c.left+piano.X(96)+2,y:c.bottom-6-(piano.foot-14)*.4}});await ev(()=>piano.sel.clear());await p.mouse.click(vb.x,vb.y);n=await notes();t('vel lane',n.filter(m=>m.t===96).every(m=>m.v<0.6),n);
t('mini preview',await p.locator('#rack canvas.mini').count()===1);
// offgrid + quantize
await ev(()=>{piano.sel.clear();piano.items()[0].t=101;commit()});await p.keyboard.press('Control+q');t('quantize',(await notes())[0].t===96);
// keys strip
const kb=await ev(()=>{const c=piano.cv.getBoundingClientRect();return{x:c.left+20,y:c.top+piano.Y(piano.hi-60)+piano.rowH/2}});await p.mouse.move(kb.x,kb.y);await p.mouse.down();t('key plays',await ev(()=>Player.held.size===1));await p.mouse.up();t('key released',await ev(()=>Player.held.size===0));
// patterns
await p.click('#patadd');t('new pat',await ev(()=>P.patterns.length===2&&S.pat===P.patterns[1].id));
await p.locator('#patlen').selectOption('4');t('len',await ev(()=>curPat().bars===4)&&await p.locator('.lamp').count()===32);
await p.click('#rk-tools .seg button:text-is("33")');await st(0,2).click();t('page 2 step',await ev(()=>curPat().notes[P.channels[0].id].map(n=>n.t/24).join()==='34'),await ev(()=>curPat().notes));await st(0,2).click();await ev(()=>{notesOf(curPat(),P.channels[0].id).push({t:1000,l:24,k:60,v:.8});commit()});await p.locator('#patlen').selectOption('1');t('shrink removes',await ev(()=>notesOf(curPat(),P.channels[0].id).length===0));
// playlist
await p.click('.tabs button:text("Playlist")');await p.waitForTimeout(150);const pl=(tick,tr)=>ev(([tick,tr])=>{const c=playlist.cv.getBoundingClientRect();return{x:c.left+playlist.X(tick),y:c.top+playlist.Y(tr)+26}},[tick,tr]);
const clips=()=>ev(()=>P.clips.map(c=>({...c})));
q=await pl(400,0);await p.mouse.click(q.x,q.y);let c=await clips();t('place',c.length===1&&c[0].t===384&&c[0].l===384&&c[0].tr===0,c);
q=await pl(764,0);y=await pl(1540,0);await p.mouse.move(q.x,q.y);await p.mouse.down();await p.mouse.move(y.x,y.y,{steps:5});await p.mouse.up();c=await clips();t('stretch',c[0].l===1152,c);
q=await pl(500,0);y=await pl(120,2);await p.mouse.move(q.x,q.y);await p.mouse.down();await p.mouse.move(y.x,y.y,{steps:5});await p.mouse.up();c=await clips();t('move clip',c[0].t===0&&c[0].tr===2,c);
await p.click('#pl-tools button:text("Slice")');q=await pl(390,2);await p.mouse.click(q.x,q.y);c=await clips();t('slice',c.length===2&&c[0].l===384&&c[1].t===384&&c[1].l===768,c);await p.click('#pl-tools button:text("Draw")');
q=await pl(500,2);await p.mouse.click(q.x,q.y);await p.keyboard.press('Control+b');c=await clips();t('dup clip',c.length===3&&c[2].t===1152,c);
const ru=async(a,b)=>{const c=await p.locator('#pl canvas').boundingBox();const u=await pl(a,0),w=await pl(b,0);await p.mouse.move(u.x,c.y+12);await p.mouse.down();if(b!==a)await p.mouse.move(w.x,c.y+12,{steps:4});await p.mouse.up()};
await ru(400,1100);t('loop',await ev(()=>P.loop&&P.loop.join()==='384,1152'),await ev(()=>P.loop));t('loop btn',await p.locator('#noloop').isVisible());await p.click('#noloop');t('loop clear',await ev(()=>P.loop===null));
await ru(800,800);t('seek',await ev(()=>S.mode==='song'&&Math.abs(Player.start-800)<=12),await ev(()=>[S.mode,Player.start]));
const hd=await p.locator('#pl canvas').boundingBox();q=await pl(0,2);await p.mouse.click(hd.x+15,q.y-3);t('track mute',await ev(()=>P.tracks[2].mute===1));await p.mouse.click(hd.x+15,q.y-3);
await p.mouse.dblclick(hd.x+60,q.y-3);await p.fill('#dlg input','Loops');await p.keyboard.press('Enter');await p.waitForTimeout(100);t('track rename',await ev(()=>P.tracks[2].name==='Loops')&&!await p.locator('#dlg').isVisible());
// mixer
await p.click('.tabs button:text("Mixer")');const f=await p.locator('.fader').nth(1).boundingBox();await p.mouse.move(f.x+15,f.y+f.height*.4);await p.mouse.down();await p.mouse.move(f.x+15,f.y+f.height*.4+80,{steps:4});await p.mouse.up();t('fader',await ev(()=>P.mixer[1].vol<0.55&&P.mixer[1].vol>0.1),await ev(()=>P.mixer[1].vol));
await p.locator('.fader').nth(1).dblclick();t('reset',await ev(()=>P.mixer[1].vol===0.8));
const kn=p.locator('#fx .dial').first();await kn.focus();for(let i=0;i<5;i++)await p.keyboard.press('ArrowUp');t('knob kb',await ev(()=>P.mixer[1].lo>3),await ev(()=>P.mixer[1].lo));
await p.locator('.ms .s').first().click();t('mix solo',await ev(()=>P.mixer[1].solo===1));await p.keyboard.press('Control+z');
// inspector
await p.click('.tabs button:text("Channel rack")');await p.locator('.nm').nth(4).click();await p.click('#insp button:text("Filter")');const cut=p.locator('#insp [aria-label=Cutoff]');const o0=await ev(()=>curCh().p.cutoff);const cb=await cut.boundingBox();await p.mouse.move(cb.x+15,cb.y+15);await p.mouse.down();await p.mouse.move(cb.x+15,cb.y-30,{steps:5});await p.mouse.up();t('cutoff',await ev(()=>curCh().p.cutoff)>o0*1.5);
await cut.dblclick();t('cutoff reset',await ev(()=>curCh().p.cutoff)===700);
await p.click('#insp button:text("Wave")');const vo=p.locator('#insp [aria-label=Voices]');await vo.focus();await p.keyboard.press('ArrowUp');t('int knob',await ev(()=>curCh().p.uni)===3);
await p.locator('#insp select').first().selectOption('square');t('wave',await ev(()=>curCh().p.w1)==='square');
// swap
await p.locator('.more').nth(4).click();await p.click('#pop button:has-text("Swap sound")');await p.fill('#find','Supersaw');await p.locator('#lib .snd',{hasText:'Supersaw'}).getByText('Use').click();t('swap',await ev(()=>P.channels[4].src==='supersaw'&&P.channels.length===5&&P.patterns[0].notes[P.channels[4].id].length>0));
// bpm
await p.fill('#bpm','999');await p.keyboard.press('Enter');t('bpm clamp',await ev(()=>P.bpm)===240);await p.fill('#bpm','');await p.keyboard.press('Enter');t('bpm blank',await ev(()=>P.bpm)===240);await p.fill('#bpm','92.5');await p.keyboard.press('Enter');t('bpm dec',await ev(()=>P.bpm)===92.5);
await p.click('.tabs button:text("Playlist")');await p.locator('#pl-tools').getByLabel('Zoom in').click();t('zoom',await ev(()=>!playlist.fit&&playlist.root.scrollWidth>playlist.w));await p.click('#pl-tools button:text("Fit")');t('fit',await ev(()=>playlist.fit&&playlist.root.scrollWidth<=playlist.w));
// pattern delete
await p.click('#patbtn');await p.click('#pop span:text-is("Delete")');t('del pat',await ev(()=>P.patterns.length===1&&P.clips.length===0));
await p.click('#patbtn');await p.click('#pop span:text-is("Delete")');t('del last pat',await ev(()=>P.patterns.length===1&&S.pat===P.patterns[0].id));
// undo everything back, and redo
await ev(()=>{while(History.past.length)travel('undo')});t('undo all',await ev(()=>P.name==='Night bus'&&P.clips.length===7));await ev(()=>{while(History.future.length)travel('redo')});t('redo all',await ev(()=>P.bpm===92.5));
// delete all channels
await ev(()=>{P.channels=[];commit();refresh()});await p.keyboard.press('z');await p.keyboard.press('Space');await p.waitForTimeout(300);await p.click('.tabs button:text("Piano roll")');await p.keyboard.press('Space');t('no channels ok',true);
});
