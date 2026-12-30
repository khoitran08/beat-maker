require('./lib').run('nav',async(p,t)=>{const ev=f=>p.evaluate(f);const H=()=>ev(()=>$('rack').clientHeight);
await p.click('#mobnav button:text("Rack")');const a=await H();await p.click('#navclose');t('hidden',!await p.locator('#mobnav').isVisible()&&(await p.locator('#navopen').textContent()).trim()==='Rack');const b=await H();t('more room',b>a,[a,b]);await p.waitForTimeout(150);await p.screenshot({path:'n1.png'});
await p.reload();await p.waitForTimeout(700);t('remembered',!await p.locator('#mobnav').isVisible());
await p.setViewportSize({width:1280,height:720});await p.waitForTimeout(150);t('wide has neither',!await p.locator('#navopen').isVisible()&&!await p.locator('#mobnav').isVisible()&&await p.locator('.tabs').first().isVisible());
await p.setViewportSize({width:720,height:800});await p.waitForTimeout(150);await p.keyboard.press('Tab');await p.locator('#navopen').press('Enter');t('back',await p.locator('#mobnav').isVisible()&&!await p.locator('#navopen').isVisible());await p.click('#mobnav button:text("Mixer")');t('works',await p.locator('#strips').isVisible());await p.screenshot({path:'n2.png'});
},{viewport:{width:720,height:800}})
