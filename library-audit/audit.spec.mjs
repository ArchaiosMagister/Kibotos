import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
test('auditar todas las ediciones fijadas',async({page},info)=>{
 test.setTimeout(180000);
 const catalog=JSON.parse(await readFile('data/catalog.json','utf8'));
 const manifest=JSON.parse(await readFile('audit-library/manifest.json','utf8'));
 await page.goto('/');
 const rows=await page.evaluate(async({catalog,manifest})=>{
  const {parseTEI}=await import('/src/library.mjs');
  const {verifySourceBytes}=await import('/src/library-source.mjs');
  const results=[];
  for(const w of catalog){
   const source=manifest.find(x=>x.urn===w.urn);
   if(source?.status!=='downloaded'){results.push({...source,status:'acquisition-error'});continue;}
   try{
    const response=await fetch('/'+source.file);if(!response.ok)throw Error('HTTP '+response.status);
    const bytes=await response.arrayBuffer();await verifySourceBytes(w,bytes);
    const parsed=parseTEI(new TextDecoder('utf-8',{fatal:true}).decode(bytes),w);
    const contentDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parsed.parts.map(p=>[p.ref,p.text]))))),b=>b.toString(16).padStart(2,'0')).join('');
    const refs=parsed.parts.map(p=>p.ref);
    const counts=new Map();for(const ref of refs)counts.set(ref,(counts.get(ref)||0)+1);
    const canonical=parsed.canonical?{counts:parsed.canonical.counts,units:parsed.canonical.units.length,editorialOnly:parsed.canonical.units.filter(u=>u.status==='editorial-only').map(u=>u.ref),digest:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(parsed.canonical)))),b=>b.toString(16).padStart(2,'0')).join('')}:null;
    results.push({...source,status:'parsed',contentDigest,...(canonical?{canonical}:{}),parts:refs.length,first:refs[0],last:refs.at(-1),duplicateRefs:[...counts].filter(x=>x[1]>1),uncited:refs.filter(x=>x==='sin referencia CTS').length});
   }catch(e){results.push({...source,status:'parse-error',error:String(e)});}
  }
  return results;
 },{catalog,manifest});
 await writeFile('audit-library/results-'+info.project.name+'.json',JSON.stringify(rows,null,2));
 console.log(JSON.stringify(rows));
 expect(rows).toHaveLength(catalog.length);
 expect(rows.filter(x=>x.status!=='parsed'||x.localMatches===false)).toEqual([]);
});

// The two projects must report exactly the same reference/text digests.
// Compare in the workflow once both projects have written their files.
