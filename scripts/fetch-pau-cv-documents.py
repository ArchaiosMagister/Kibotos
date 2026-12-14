#!/usr/bin/env python3
"""Archive the exact public GVA documents, and emit the metadata and text for audit."""
import hashlib, json, pathlib, subprocess, urllib.request
URLS={
  "model": "https://universitats.gva.es/documents/389338055/389339991/GRIE+Modelo+de+Examen+PAU+2026.pdf/1293ec2e-d0cb-61cb-9c42-c82eb9e4012c?t=1781007396706",
  "minutes": "https://universitats.gva.es/documents/389338055/389340468/GRIE+Acta+octubre+2026+PAU+2027.pdf/cb8950c9-f6ba-3a6f-848f-dbe76996db89?t=1793971313814"
}
out=pathlib.Path("pau-official");out.mkdir(exist_ok=True)
manifest={}
for key,url in URLS.items():
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; Kibotos bibliography audit)"})
    with urllib.request.urlopen(req,timeout=45) as response:
        data=response.read(12_000_000); final=response.geturl()
    if not data.startswith(b"%PDF-"):raise ValueError("Not a PDF: "+key)
    file=out/(key+".pdf");file.write_bytes(data)
    subprocess.run(["pdftotext","-layout",str(file),str(out/(key+".txt"))],check=True)
    subprocess.run(["pdftoppm","-r","110","-png",str(file),str(out/key)],check=True)
    info=subprocess.check_output(["pdfinfo",str(file)],text=True)
    manifest[key]={"url":url,"final":final,"sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"pdfinfo":info}
    print("SOURCE",json.dumps(manifest[key],ensure_ascii=False))
    print("BEGIN TEXT",key)
    print((out/(key+".txt")).read_text(encoding="utf-8"))
    print("END TEXT",key)
(out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
