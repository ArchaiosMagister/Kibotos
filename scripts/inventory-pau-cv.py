#!/usr/bin/env python3
"""Read public PAU index links; only network inputs are public URLs."""
import html, json, re, urllib.request, urllib.parse
from html.parser import HTMLParser
START = ["https://universitats.gva.es/va/prova-acces-universitat-pau", "https://universitats.gva.es/es/prova-acces-universitat-pau"]
class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.href=None; self.text=[]; self.rows=[]
    def handle_starttag(self, tag, attrs):
        if tag=="a":
            self.href=dict(attrs).get("href"); self.text=[]
    def handle_data(self,data):
        if self.href: self.text.append(data)
    def handle_endtag(self,tag):
        if tag=="a" and self.href:
            self.rows.append((self.href," ".join("".join(self.text).split()))); self.href=None
def load(url):
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; Kibotos bibliography audit)","Accept":"text/html,application/pdf,*/*"})
    with urllib.request.urlopen(req,timeout=22) as r:
        return r.read(8_000_000),r.geturl()
def main():
    seen=set(); queue=[(u,0) for u in START]; rows=[]
    while queue and len(seen)<10:
        url,depth=queue.pop(0)
        if url in seen:continue
        seen.add(url)
        try:
            data,final=load(url); p=Links();p.feed(data.decode("utf-8","replace"))
            print("INDEX",final,"bytes",len(data),"links",len(p.rows))
            for href,label in p.rows:
                dest=urllib.parse.urljoin(final,html.unescape(href));key=urllib.parse.unquote_plus(dest+" "+label)
                if re.search(r"grec|griego|\bGRIE\b|act[ae]s?.*(reuni|coordin)|model.*examen|2026.2027|2027.2028|cursos anteriors|cursos anteriores",key,re.I):
                    rows.append({"index":final,"label":label,"url":dest});print("MATCH",json.dumps(rows[-1],ensure_ascii=False))
                    if depth<1 and urllib.parse.urlparse(dest).hostname=="universitats.gva.es" and "/documents/" not in dest and not re.search(r"\.pdf\b",dest,re.I):
                        if re.search(r"pau|prova|act[ae]|model|2026|2027",key,re.I):queue.append((dest,depth+1))
        except Exception as e: print("ERROR",url,type(e).__name__,str(e))
    with open("pau-public-index.json","w",encoding="utf-8") as out:json.dump(rows,out,ensure_ascii=False,indent=2)
if __name__=="__main__":main()
