import {test,expect} from '@playwright/test';

test('RC3 local typography, contrast and unchanged offline identity',async({page,request,baseURL})=>{
 const foreign=[];page.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(baseURL).origin)foreign.push(u.href);});
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const inspect=()=>page.evaluate(async()=>{
  const texts=['Banco de textos','Κιβωτός','ἄνθρωπος ἦν'];
  const fonts=await Promise.all(texts.map(async s=>(await document.fonts.load('400 22px Gentium',s)).some(f=>f.status==='loaded')));
  const style=s=>getComputedStyle(document.querySelector(s)),rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number);
  const luminance=v=>rgb(v).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  const root=style('body'),panel=style('main .panel'),heading=style('main h1'),muted=style('main .muted'),primary=style('main button.primary'),brand=style('.brand span'),bar=style('.topbar'),nav=style('nav button[data-page=bank]');
  const icon=document.querySelector('.brand img');await icon.decode();
  return {fonts,heading:heading.fontFamily,control:style('#update').fontFamily,greekNav:style('nav button[data-page=exam]').fontFamily,background:root.backgroundColor,icon:[icon.naturalWidth,icon.naturalHeight],frieze:bar.backgroundImage.includes('data:image/svg+xml'),contrast:[contrast(root.color,root.backgroundColor),contrast(heading.color,root.backgroundColor),contrast(muted.color,panel.backgroundColor),contrast(primary.color,primary.backgroundColor),contrast(brand.color,bar.backgroundColor),contrast(nav.color,nav.backgroundColor)]};
 });
 for(const [i,theme] of ['light','dark','oled'].entries()){
  if(i)await page.getByRole('button',{name:'Tema',exact:true}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
  const result=await inspect();expect(result.fonts).toEqual([true,true,true]);expect(result.heading).toContain('Gentium');expect(result.greekNav).toContain('Gentium');expect(result.control).toContain('system-ui');expect(result.icon).toEqual([192,192]);expect(result.frieze).toBe(true);
  expect(result.background).toBe(['rgb(243, 238, 227)','rgb(17, 26, 38)','rgb(0, 0, 0)'][i]);
  for(const ratio of result.contrast)expect(ratio,JSON.stringify({theme,result})).toBeGreaterThanOrEqual(4.5);
 }
 const network='/__kibotos_test_network__';
 try{
  expect(await(await request.post(network,{data:'offline'})).text()).toBe('offline');
  await page.reload();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  expect((await inspect()).fonts).toEqual([true,true,true]);
  await expect(page.locator('html')).toHaveAttribute('data-theme','oled');
  expect(foreign).toEqual([]);
 }finally{await request.post(network,{data:'online'});}
});
