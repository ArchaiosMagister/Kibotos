#!/usr/bin/env python3
"""Acquire pinned public TEI files for a reproducible browser audit, not for publication."""
import concurrent.futures, hashlib, json, pathlib, urllib.request, xml.etree.ElementTree as ET
root=pathlib.Path('.')
out=root/'audit-library';out.mkdir(exist_ok=True)
catalog=json.loads((root/'data/catalog.json').read_text())
ns={'t':'http://www.tei-c.org/ns/1.0'}
def acquire(w):
    row={'urn':w['urn'],'work':w['work'],'url':w['url']}
    try:
        req=urllib.request.Request(w['url'],headers={'User-Agent':'Kibotos TEI audit'})
        with urllib.request.urlopen(req,timeout=60) as response:
            data=response.read(12000001)
        if len(data)>12000000:raise ValueError('size limit')
        tree=ET.fromstring(data)
        licenses=[x.get('target','') for x in tree.findall('.//t:licence',ns)]
        if not any('creativecommons.org/licenses/by-sa/4.0' in x for x in licenses):raise ValueError('license')
        if not any(x.get('n')==w['urn'] and x.get('type')=='edition' for x in tree.findall('.//t:div',ns)):raise ValueError('URN')
        filename=w['urn'].split(':')[-1]+'.xml'
        (out/filename).write_bytes(data)
        row.update(status='downloaded',file='audit-library/'+filename,sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),licenses=licenses)
        if w.get('local'):
            row['localMatches']= (root/w['local']).read_bytes()==data
    except Exception as e:row.update(status='error',error=str(e))
    return row
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    rows=list(pool.map(acquire,catalog))
(out/'manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
print(json.dumps(rows,ensure_ascii=False,indent=2))
