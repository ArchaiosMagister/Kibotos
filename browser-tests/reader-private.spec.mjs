import {test,expect} from '@playwright/test';
const {CV_FILE,EULEXIS_FILE}=process.env;
test('private CV reader: contextual Eulexis, syntax navigation and real offline reopen',async({page,request})=>{
 test.skip(!CV_FILE||!EULEXIS_FILE,'Local private packages only');
 test.setTimeout(90000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/Kibotos/#lexicon');
 await page.getByText('Eulexis · Lexicon Classicum',{exact:true}).click();
 await page.getByLabel('Paquete local Eulexis').setInputFiles(EULEXIS_FILE);
 await expect(page.getByText('Instalado ·')).toBeVisible();
 await page.goto('/Kibotos/#bank');
 const chooser=page.waitForEvent('filechooser');
 await page.getByText('Más opciones del banco').click();
 await page.getByText('Importar lecturas docentes').click();
 await (await chooser).setFiles(CV_FILE);
 await page.getByText('Instalar corpus',{exact:true}).click();
 const reader=page.locator('.word-reader');
 async function check(){
  await page.getByText('Sólo traducción',{exact:true}).click();
  await page.locator('.bank-layout .list .item button').first().click();
  await page.locator('.bank-greek .word').first().click();
  await reader.getByText('Eulexis · Análisis posibles').click();
  await expect(reader.getByText(/Rasgos compatibles/).first()).toBeVisible();
  const first=await reader.locator('.reader-head .chip').innerText();
  await reader.getByRole('button',{name:/^Ir al núcleo/}).first().click();
  await expect(reader.locator('.reader-head .chip')).not.toHaveText(first);
  await reader.getByText('Volver',{exact:true}).click();
  await expect(reader.locator('.reader-head .chip')).toHaveText(first);
  await reader.locator('.word-context button').first().click();
  await expect(reader.locator('.reader-head .chip')).not.toHaveText(first);
  for(const [width,height] of [[390,844],[820,1180],[1180,820],[1440,900]]){
   await page.setViewportSize({width,height});
   expect(await reader.evaluate(d=>[d,...d.querySelectorAll('.stack')].every(x=>x.scrollWidth<=x.clientWidth+2))).toBe(true);
  }
  await reader.getByRole('button',{name:'Cerrar'}).click();
 }
 await check();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const control='/__kibotos_test_network__';
 try{
  expect(await(await request.post(control,{data:'offline'})).text()).toBe('offline');
  await page.reload();await check();
 }finally{await request.post(control,{data:'online'});}
 expect(errors).toEqual([]);
});
