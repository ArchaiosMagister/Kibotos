import {test,expect} from '@playwright/test';
test('project-path deployment opens library, saves exam and exports offline',async({page,request})=>{
 test.setTimeout(90000);const root='/Kibotos/',control='/__kibotos_test_network__';
 try{
  await page.goto(root);await expect(page.getByText('0 de 0 fichas',{exact:true})).toBeVisible();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  const scope=await page.evaluate(async()=>new URL((await navigator.serviceWorker.getRegistration()).scope).pathname);expect(scope).toBe(root);
  await page.locator('nav').getByRole('button',{name:'Biblioteca',exact:true}).click();
  await page.getByLabel('Edición',{exact:true}).selectOption({label:'Platón · Critón'});
  await page.getByRole('button',{name:'Abrir / descargar obra',exact:true}).click();
  await expect(page.getByText('43a',{exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Seleccionar 43a',exact:true}).click();
  await expect(page.getByRole('button',{name:'Guardar en el banco',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('kibotos:v1:workspace')).texts)).toHaveLength(0);
  await page.getByRole('button',{name:'Guardar en el banco',exact:true}).click();
  await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Usar como A',exact:true}).click();
  await page.locator('.word').first().click();await expect(page.locator('.preview u')).toHaveCount(1);
  await page.getByRole('button',{name:'Guardar versión',exact:true}).click();
  const raw=await page.evaluate(()=>localStorage.getItem('kibotos:v1:workspace'));
  await request.post(control,{data:'offline'});await page.reload();
  await expect(page.getByRole('heading',{name:'Δοκιμαστής · Creador de exámenes'})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('kibotos:v1:workspace'))).toBe(raw);
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();expect((await pending).suggestedFilename()).toMatch(/\.docx$/);
  for(const path of ['vendor/THIRD-PARTY-NOTICES.txt','fonts/OFL.txt','docs/FUENTES-Y-PRIVACIDAD.md']){
   expect(await page.evaluate(async path=>{const r=await fetch(path);return r.ok&&(await r.text()).length>100;},path)).toBe(true);
  }
  await page.locator('nav').getByRole('button',{name:'Historial',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ver versión',exact:true})).toHaveCount(1);
 }finally{await request.post(control,{data:'online'});}
});
