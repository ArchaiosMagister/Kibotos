// Adaptado de Scrinium, vendor/examinator/js/pdf-export.js y scripts/lazy-pdf-loader.js.
export function isIOS(n=navigator){
 return /iPad|iPhone|iPod/i.test(n.userAgent)||(n.platform==='MacIntel'&&n.maxTouchPoints>1);
}
let loading;
function loadPdf(){
 if(window.html2pdf)return Promise.resolve();
 return loading??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=new URL('../vendor/html2pdf.bundle.min.js',import.meta.url).href;
  script.onerror=()=>{script.remove();loading=null;reject(Error('No se pudo cargar el generador de PDF. Pulsa Actualizar.'));};
  script.onload=()=>window.html2pdf?resolve():script.onerror();
  document.head.append(script);
 });
}
export async function generatePdf(sheet){
 await loadPdf();
 const host=document.createElement('div');
 host.style.cssText='position:absolute;left:-12000px;top:0;width:150mm;pointer-events:none';
 sheet.classList.add('pdf-copy');
 host.append(sheet);
 document.body.append(host);
 try{
  await document.fonts.ready;
  const pdf=await window.html2pdf().set({
   margin:[25,30,25,30],
   image:{type:'jpeg',quality:0.97},
   html2canvas:{scale:2,useCORS:true,allowTaint:false,backgroundColor:'#ffffff',windowWidth:1050},
   jsPDF:{unit:'mm',format:'a4',orientation:'portrait',compress:true},
   pagebreak:{mode:['css'],avoid:['.exam-header','.question','p','h3']}
  }).from(sheet).toPdf().get('pdf');
  const blob=pdf.output('blob');
  if(!blob?.size||blob.size<1000)throw Error('El PDF generado está vacío.');
  return blob;
 }finally{host.remove();}
}
export function deliverPdf(blob,title){
 const name=(title.replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,120)||'Examen')+'.pdf';
 const dialog=document.createElement('dialog'),url=URL.createObjectURL(blob);
 dialog.className='panel';
 const heading=document.createElement('h2'),link=document.createElement('a');
 heading.textContent='PDF preparado';
 link.className='button primary';
 link.href=url;link.download=name;link.textContent='Descargar PDF';
 dialog.append(heading,link);
 if(navigator.share&&typeof File==='function'){
  const files=[new File([blob],name,{type:'application/pdf'})];
  let supported=false;
  try{supported=!navigator.canShare||navigator.canShare({files});}catch{}
  if(supported){
   const share=document.createElement('button'),message=document.createElement('p');
   message.textContent='Comparte el PDF para imprimirlo o guardarlo en Archivos.';
   share.textContent='Compartir PDF';
   // Safari requiere un gesto nuevo tras la generación asíncrona.
   share.onclick=async()=>{
    try{await navigator.share({files,title:name});}
    catch(e){if(e.name!=='AbortError')message.textContent='No se pudo compartir. Puedes descargar el PDF.';}
   };
   dialog.append(share,message);
  }
 }
 const close=document.createElement('button');
 close.textContent='Cerrar';close.onclick=()=>dialog.close();dialog.append(close);
 dialog.onclose=()=>{dialog.remove();setTimeout(()=>URL.revokeObjectURL(url),15*60*1000);};
 document.body.append(dialog);dialog.showModal();
}
