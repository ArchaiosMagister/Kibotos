#!/usr/bin/env python3
"""Download fixed XML for comparison only. Never include third-party XML in artifacts."""
import concurrent.futures, hashlib, json, pathlib, urllib.request, re
out=pathlib.Path('audit-annotations');out.mkdir(exist_ok=True)
inventory=json.loads(pathlib.Path('data/annotated-source-inventory.json').read_text())
def acquire(s):
    url='https://raw.githubusercontent.com/'+s['repo']+'/'+s['ref']+'/'+s['path']
    req=urllib.request.Request(url,headers={'User-Agent':'Kibotos corpus alignment audit'})
    with urllib.request.urlopen(req,timeout=120) as r:
        data=r.read(48000001)
    if len(data)>48000000:raise ValueError('File exceeds audit limit')
    blob=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
    if blob!=s['blob']:raise ValueError('Unexpected Git blob: '+s['id']+' '+blob)
    filename=s['id']+'.xml'
    (out/filename).write_bytes(data)
    return {**s,'file':'audit-annotations/'+filename,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)}
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    rows=list(pool.map(acquire,inventory['files']))
(out/'manifest.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
for r in rows:print(r['id'],r['bytes'],r['sha256'])
