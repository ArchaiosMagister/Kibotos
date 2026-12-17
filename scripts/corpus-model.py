"""Generate offline predictions. Usage: python3 scripts/corpus-model.py words.json grc_perseus-ud-train.conllu"""
import sys,json,re,math,unicodedata as U
from collections import Counter,defaultdict
from itertools import product
from pathlib import Path
C=Counter
def key(s):
    return U.normalize('NFC',U.normalize('NFD',s.lower()).replace('\u0300','\u0301')).rstrip("ʼ’᾽'")
def plain(s):
    return ''.join(x for x in U.normalize('NFD',key(s)) if x.isalpha())
def short(tag):
    return tag[0]+(tag[4] if tag[4] in 'np' else 'f') if tag[0]=='v' else tag[0]+tag[7]
def arc(a,b,i,j):
    d=j-i
    return (short(a),short(b),0 if j<0 else (1 if d>0 else -1)*min(5,abs(d)),a[2]==b[2] and a[2]!='-',a[6]==b[6] and a[6]!='-')
def levels(x):
    a,b,d,n,g=x
    return [(a[0],b[0]),(a,b),(a,b,d),(a,b,d,n,g)]
# A binary arc classifier learns from public UD sentences only.
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from array import array
from random import Random
rng=Random(43)
features=array('b');target=array('b')
def context(tags,forms):
    pos=[ord(t[0]) for t in tags]
    verb=[0];noun=[0];prep=[0];coord=[0]
    for t,w in zip(tags,forms):
        verb.append(verb[-1]+(t[0]=='v'))
        noun.append(noun[-1]+(t[0] in 'np'))
        prep.append(prep[-1]+(t[0]=='r'))
        coord.append(coord[-1]+(w in ('και','δε','τε','η','αλλα')))
    def feat(i,j):
        a,b=tags[i],tags[j] if j>=0 else ROOT
        lo,hi=sorted((i,j))
        return [ord(a[0]),ord(b[0]),ord(a[4]),ord(b[4]),ord(a[7]),ord(b[7]),
                ord(a[1]),ord(b[1]),ord(a[2]),ord(b[2]),ord(a[5]),ord(b[5]),
                a[6]==b[6] and a[6]!='-',a[7]==b[7] and a[7]!='-',a[2]==b[2] and a[2]!='-',
                j-i if j>=0 else 0,abs(j-i) if j>=0 else 0,i,len(tags)-i,j,len(tags)-j,
                verb[hi]-verb[lo+1],noun[hi]-noun[lo+1],prep[hi]-prep[lo+1],coord[hi]-coord[lo+1],
                pos[i-1] if i else 0,pos[i+1] if i+1<len(pos) else 0,pos[j-1] if j>0 else 0,pos[j+1] if j+1<len(pos) else 0,
                forms[i] in ('και','δε','τε','ου','ουκ','γαρ','μεν','αλλα'),forms[i] in ('εστι','εστιν','ην','εισι','εισιν')]
    return feat

counts=defaultdict(C);freq=defaultdict(C);pos=defaultdict(C);pair=C();total=C()
ROOT='R--------'
for block in Path(sys.argv[2]).read_text().split('\n\n'):
    rows=[r.split('\t') for r in block.splitlines() if re.match(r'^\d+\t',r) and '\tPUNCT\t' not in r]
    if not rows or len(rows)>70:continue
    if any(len(r[4])!=9 for r in rows):continue
    feat=context([r[4] for r in rows],[plain(r[1]) for r in rows])
    for i,r in enumerate(rows):
        a=r[4]
        if len(a)!=9:continue
        pos[plain(r[2])][a[0]]+=1
        for k in (key(r[1]),plain(r[1]),'*'+plain(r[1])[-2:]):freq[k][a]+=1
        total[short(a)]+=1
        if i:pair[short(rows[i-1][4]),short(a)]+=1
        for j,s in enumerate(rows+[None]):
            if j==i:continue
            correct=(s[0] if s else '0')==r[6]
            if correct or rng.random()<.19:
                features.extend(feat(i,j if s else -1));target.append(correct)
            for k in levels(arc(a,s[4] if s else ROOT,i,j if s else -1)):
                counts[k][r[7] if correct else '_']+=1
X=np.frombuffer(features,dtype=np.int8).reshape(len(target),-1)
model=HistGradientBoostingClassifier(max_iter=125,max_leaf_nodes=40,random_state=43,early_stopping=False)
model.fit(X,np.frombuffer(target,dtype=np.int8))
def likelihood(x):
    p=.03;label='dep'
    for k in levels(x):
        c=counts[k];n=c.total();hits=n-c['_']
        p=(hits+18*p)/(n+18)
        if hits>=3:label=max((z for z in c if z!='_'),key=c.get)
    return p/(1.001-p),label
maps=['1st 2nd 3rd','sg pl dual','pres imperf fut aor perf plup futperf','ind subj opt imperat inf part','act mid pass mp','masc fem neut','nom gen dat acc voc','comparative superlative']
codes=['123','spd','pifarlf','isomnp','ampe','mfn','ngdav','cs']
extra={'κατασχεθεὶς':('κατέχω','participio de aoristo pasivo, nominativo masculino singular','aor pass part masc nom sg'),'ἀπώξυνε':('ἀποξύνω','aoristo de indicativo activo, 3.ª singular','aor ind act 3rd sg'),'ἐκπεφεύγοι':('ἐκφεύγω','perfecto de optativo activo, 3.ª singular','perf opt act 3rd sg'),'ἐβίβρωσκον':('βιβρώσκω','imperfecto de indicativo activo, 3.ª plural','imperf ind act 3rd pl')}
data=json.load(open(sys.argv[1]));corpus=data['corpus']
def readings(w):
    result={}
    for lemma,desc,raw,exact in data['forms'][w] or [(*extra[w],True)]:
        tokens=set(re.findall('[a-z0-9_]+',raw))
        slots=[''.join(c for k,c in zip(m.split(),code) if k in tokens) or '-' for m,code in zip(maps,codes)]
        if slots[3]!='-':cat='v'
        elif lemma=='ὁ':cat='l'
        elif lemma in ('οὗτος','αὐτός','ἐκεῖνος','ἐγώ','σύ','ὅς','ὅδε','τις','τίς','ἑαυτοῦ','ὅστις'):cat='p'
        elif lemma in ('καί','ἀλλά','ἤ','οὐδέ','μηδέ'):cat='c'
        else:
            cat=next((v for k,v in zip('prep conj particle adverb exclam numeral'.split(),'rcgdim') if k in tokens),None)
            if not cat:
                options='napm' if slots[6]!='-' else 'dgcri'
                cat=max(options,key=lambda c:pos[plain(lemma)][c])
        for tail in product(*slots):
            tag=cat+''.join(tail)
            weight=(1 if exact else .045)*(.18 if tokens & {'epic','doric','aeolic','ionic','homeric'} else 1)
            weight*=1+math.log1p(pos[plain(lemma)][cat])
            for k,boost in [(key(w),10),(plain(w),4),('*'+plain(w)[-2:],2)]:
                f=freq[k]
                weight*=1+boost*f[tag]/(f.total()+5 if k.startswith("*") else f.total()+1)
            if cat=='v' and tag[4]=='i':weight*=4 if tag[1]=='3' else 1.4
            if cat=='v' and tag[4]=='s':weight*=.42
            if tag[7]=='v':weight*=.1
            if tag[2]=='d':weight*=.12
            result[lemma,tag]=max(result.get((lemma,tag),0),weight)
    return sorted(result.items(),key=lambda x:-x[1])[:24]
def trans(a,b):
    x,y=short(a),short(b)
    score=((pair[x,y]+2)*sumtotal/((total[x]+70)*(total[y]+70)))**.55
    if a[0]=='l' and b[0] in 'anpv' and b[7]!='-':
        score*=8 if a[2]==b[2] and a[7]==b[7] and a[6]==b[6] else .1
    if a[0]=='r' and b[7] in 'nv':score*=.03
    return score
sumtotal=total.total()
def norm(xs):
    z=sum(xs)
    return [x/z for x in xs]
def forward(rows,reverse=False):
    prev=None;out=[]
    for row in rows:
        prob=norm([p*(sum(q*(trans(b,a) if reverse else trans(a,b)) for ((_,a),_),q in zip(prev,out[-1])) if prev else 1) for (_,b),p in row])
        out.append(prob);prev=row
    return out
def analyse(words,base):
    rows=[readings(w) for w in words]
    for i,row in enumerate(rows):
        if i and key(words[i-1])=='ὦ':
            rows[i]=[(k,p*500 if k[1][7]=='v' else p) for k,p in row]
    left=forward(rows);right=forward(rows[::-1],True)[::-1];tags=[];out=[]
    for w,row,l,r in zip(words,rows,left,right):
        probs=norm([a*b/p for a,b,(_,p) in zip(l,r,row)])
        ranked=sorted(zip(probs,[k for k,p in row]),reverse=True)
        tags.append(ranked[0][1][1])
        out.append(dict(m=[[lemma,tag,round(p,5)] for p,(lemma,tag) in ranked],editorial=w in extra))
    # One root per segment. Attach highest scoring available edges, rejecting cycles.
    feat=context(tags,[plain(w) for w in words])
    pairs=[(i,j) for i in range(len(tags)) for j in range(-1,len(tags)) if i!=j]
    scores=dict(zip(pairs,model.decision_function([feat(i,j) for i,j in pairs])))
    edges=[]
    for i,a in enumerate(tags):
        links=[]
        for j in range(-1,len(tags)):
            if j==i:continue
            b=ROOT if j<0 else tags[j]
            score,label=likelihood(arc(a,b,i,j))
            if j>=0:score/=max(1,abs(j-i)/5)**.8
            if a[0]=='l' and j>=0 and a[7]==b[7] and a[2]==b[2] and a[6]==b[6] and b[0] in 'anpv':
                score*=3;label='det'
            if j>=0 and a[0]=='r':
                # Prefer the noun governed by the preposition over intervening genitives.
                if i+1<len(tags) and tags[i+1][0]=='l' and j>i:
                    score*=6 if b[7]==tags[i+1][7] and b[0] in 'napv' else .05
            if j>=0 and key(words[i]) in ('καί','δέ','τε','ἀλλά','οὐδέ','μηδέ'):label='cc'
            if j>=0 and i>0 and any(tags[k][0]=='r' and tags[k+1][0]=='l' and tags[k+1][7]==a[7] for k in range(max(0,i-4),i-1)) and a[0] in 'nap' and b[0]=='v' and label=='obj':label='obl'
            score=math.exp(scores[i,j])*(score**.12)
            if a[0]=='r' and j>=0 and i+1<len(tags) and tags[i+1][0]=='l' and j>i:
                score*=10 if b[7]==tags[i+1][7] and b[0] in 'napv' else .03
            if a[7]=='v' and j>=0:label='vocative'
            links.append((score,j,'root' if j<0 else label))
        z=sum(v for v,_,_ in links)
        edges.extend((v/z,i,j,k) for v,j,k in links)
    edges.sort(reverse=True);heads={}
    for p,i,j,k in edges:
        if i in heads or (j==-1 and -1 in heads.values()):continue
        h=j
        while h in heads:h=heads[h]
        if h==i:continue
        heads[i]=j;out[i]['h']=base+j if j>=0 else -1;out[i]['r']=k;out[i]['p']=round(p,5)
    assert len(heads)==len(words) and list(heads.values()).count(-1)==1
    for i,row in enumerate(out):
        row['other']=[[base+j if j>=0 else -1,k,round(p,5)] for p,q,j,k in edges
                      if q==i and (base+j if j>=0 else -1)!=row['h'] and p>=.04][:2]
    return out
for t in corpus:
    tokens=t.pop('tokens');t['analysis']=[];sentence=[]
    for i,x in enumerate(tokens):
        sentence.append(x['word'])
        if i+1==len(tokens) or re.search('[.;··;]',t['text'][x['end']:tokens[i+1]['start']]):
            t['analysis']+=analyse(sentence,len(t['analysis']));sentence=[]
    assert len(tokens)==len(t['analysis'])
# Explicit contextual readings are applied after inference, never by global lemma.
# Fail closed on changes to the edition or token boundaries.
def apply_cyclops_readings(corpus):
    corrections={
        '7.4':[
            (42,'ἄντρον','ἄντρον','n-s---nn-',38,'nsubj'),
            (44,'ἦν','εἰμί','v3siia---',40,'acl'),
            (45,'Ποσειδῶνος','Ποσειδῶν','n-s---mg-',44,'nmod'),
            (46,'καὶ','καί','c--------',47,'cc'),
            (47,'Θοώσης','Θόωσα','n-s---fg-',45,'conj'),
            (48,'νύμφης','νύμφη','n-s---fg-',47,'appos'),
            (49,'ἀνὴρ','ἀνήρ','n-s---mn-',44,'attr'),
            (50,'ὑπερμεγέθης','ὑπερμεγέθης','a-s---mn-',49,'amod'),
            (51,'ἄγριος','ἄγριος','a-s---mn-',49,'amod'),
            (52,'ἀνδροφάγος','ἀνδροφάγος','a-s---mn-',49,'amod')],
        '7.5':[
            (11,'Κύκλωψ','Κύκλωψ','n-s---mn-',19,'nsubj'),
            (12,'καὶ','καί','c--------',13,'cc'),
            (13,'εἰσελάσας','εἰσελαύνω','v-sapamn-',8,'conj'),
            (16,'τῇ','ὁ','l-s---fd-',18,'det'),
            (18,'θύρᾳ','θύρα','n-s---fd-',19,'obl'),
            (20,'πέτρον','πέτρος','n-s---ma-',19,'obj'),
            (21,'ὑπερμεγέθη','ὑπερμεγέθης','a-s---ma-',20,'amod'),
            (22,'καὶ','καί','c--------',26,'cc'),
            (23,'θεασάμενος','θεάομαι','v-sapmmn-',26,'advcl'),
            (24,'αὐτοὺς','αὐτός','p-p---ma-',23,'obj'),
            (26,'κατήσθιεν','κατεσθίω','v3siia---',19,'conj')]}
    for ref,edits in corrections.items():
        t,=[t for t in corpus if t['reference']==ref and t['work']=='Epítome']
        words=re.findall(r'[\u0370-\u037d\u0386-\u03ff\u1f00-\u1fff\u0300-\u036f]+',t['text'])
        for i,word,lemma,tag,h,r in edits:
            if words[i]!=word:raise ValueError((ref,i,word,words[i]))
            t['analysis'][i]=dict(m=[[lemma,tag,1]],h=h,r=r,p=1,other=[],editorial=True,contextual=True)
apply_cyclops_readings(corpus)
Path('data/greek-corpus.json').write_text(json.dumps(corpus,ensure_ascii=False,separators=(',',':'))+'\n')
