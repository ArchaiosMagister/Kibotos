import {test,expect} from '@playwright/test';

const cases=[
 {name:'iPhone',ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',platform:'iPhone',touch:5,width:390,height:844,guard:25},
 {name:'iPadOS desktop UA',ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15',platform:'MacIntel',touch:5,width:834,height:1194,guard:25},
 {name:'Mac',ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15',platform:'MacIntel',touch:0,width:1440,height:900,guard:0}
];
for(const c of cases)test('safe header and separated empty/new bank · '+c.name,async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width:c.width,height:c.height},userAgent:c.ua,hasTouch:!!c.touch});
 try{
  const page=await context.newPage();
  await page.addInitScript(({platform,touch})=>{
   Object.defineProperty(navigator,'platform',{configurable:true,get:()=>platform});
   Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,get:()=>touch});
  },c);
  await page.goto('/');await expect(page.getByText('Corpus griego · 43 pasajes',{exact:true})).toBeVisible();
  const geometry=()=>page.evaluate(()=>{
   const root=document.documentElement,bar=document.querySelector('.topbar'),style=getComputedStyle(bar),guard=parseFloat(getComputedStyle(root).getPropertyValue('--ios-top-guard'));
   const measure=document.createElement('div');measure.style.cssText='position:absolute;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';document.body.append(measure);const safe=parseFloat(getComputedStyle(measure).paddingTop);measure.remove();
   const px=parseFloat(getComputedStyle(root).fontSize),base=parseFloat(getComputedStyle(root).getPropertyValue('--topbar-base-pad'))*px;
   const content=[...bar.children].filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect().top);
   const main=document.querySelector('main'),first=main.children[0].getBoundingClientRect(),second=main.children[1].getBoundingClientRect();
   const visible=n=>n.getClientRects().length>0;
   const tools=[...bar.querySelectorAll('.tools button')].filter(visible).map(n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom};});
   return {guard,safe,pad:parseFloat(style.paddingTop),base,clearance:Math.min(...content)-bar.getBoundingClientRect().top,gap:second.top-first.bottom,width:root.clientWidth,scroll:root.scrollWidth,apple:root.dataset.appleTouch||'',tools};
  });
  for(let i=0;i<2;i++){
   const g=await geometry();
   expect(g.guard).toBe(c.guard);expect(g.apple).toBe(c.guard?'true':'');
   expect(g.pad).toBeCloseTo(g.base+Math.max(g.guard,g.safe),1);
   expect(g.clearance).toBeGreaterThanOrEqual(Math.max(g.guard,g.safe));
   expect(g.gap).toBeGreaterThanOrEqual(8);expect(g.scroll).toBeLessThanOrEqual(g.width+3);
   if(c.width<=480&&g.tools.length>1){expect(Math.max(...g.tools.map(t=>t.top))-Math.min(...g.tools.map(t=>t.top))).toBeLessThanOrEqual(2);expect(Math.max(...g.tools.map(t=>t.bottom))-Math.min(...g.tools.map(t=>t.bottom))).toBeLessThanOrEqual(2);}
   if(i===0){await page.getByRole('button',{name:'Nuevo texto',exact:true}).click();await expect(page.getByLabel('Texto griego',{exact:true})).toBeVisible();}
  }
 }finally{await context.close();}
});
