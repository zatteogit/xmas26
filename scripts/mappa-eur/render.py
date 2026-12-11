import pickle, math, random, json, sys
from PIL import Image, ImageDraw, ImageFilter
nodes,ways,rels,pois=pickle.load(open('osm.pkl','rb'))
W_,S_,E_,N_=12.4540,41.8215,12.4810,41.8405
MPP=1.6                      # metri per pixel di mappa
KX=math.cos(math.radians((S_+N_)/2))*111320; KY=110574
MW=round((E_-W_)*KX/MPP); MH=round((N_-S_)*KY/MPP)
Z=4; SS=2; F=Z*SS            # immagine a 4x, disegnata a 8x per l'antialias: nel gioco l'auto è piccola e la camera vicina
def xy(p): return ((p[0]-W_)*KX/MPP, (N_-p[1])*KY/MPP)
def pts(nd): return [xy(nodes[i]) for i in nd if i in nodes]
def sc(l): return [(x*F,y*F) for x,y in l]
def rings(members, role):
    segs=[list(ways[r][1]) for t,r,ro in members if t=='way' and r in ways and (ro or 'outer')==role]
    out=[]
    while segs:
        cur=segs.pop()
        while cur[0]!=cur[-1]:
            for i,s in enumerate(segs):
                if s[0]==cur[-1]: cur+=s[1:]; segs.pop(i); break
                if s[-1]==cur[-1]: cur+=s[-2::-1]; segs.pop(i); break
            else: break
        if len(cur)>3: out.append(pts(cur))
    return out
def area_of(pred):
    res=[]
    for t,nd in ways.values():
        if pred(t) and len(nd)>3 and nd[0]==nd[-1]: res.append((t,[pts(nd)],[]))
    for t,m in rels:
        if t.get('type')=='multipolygon' and pred(t): res.append((t,rings(m,'outer'),rings(m,'inner')))
    return res
C=dict(ground='#dfe8c6',grass='#a6d68c',wood='#8cc878',water='#45b8dc',shore='#8fd6ea',plaza='#efe6cc',foot='#e6dcb8',casing='#a9a294',road='#f3f1ec',
       building='#e9bf8e',bline='#b08552',landmark='#ffc9a3',lline='#c9805a',poste='#ffd23f',pline='#8a6a00',tree='#4f9e52',tree2='#6fba68',mark='#d2cdc0',pitch='#7fc7a0',rail='#8d8aa0')
im=Image.new('RGB',(MW*F,MH*F),C['ground']); d=ImageDraw.Draw(im)
def poly(a,fill,hole,outline=None,width=0):
    t,outs,ins=a
    for r in outs:
        if len(r)>2: d.polygon(sc(r),fill=fill)
    for r in ins:
        if len(r)>2: d.polygon(sc(r),fill=hole)
    if outline:
        for r in outs+ins: d.line(sc(r)+sc(r[:2]),fill=outline,width=width,joint='curve')
green=lambda t: t.get('landuse') in('grass','meadow','flowerbed','village_green','recreation_ground') or t.get('leisure') in('park','garden','playground') or t.get('natural') in('grassland','scrub')
wood=lambda t: t.get('landuse')=='forest' or t.get('natural')=='wood'
parks=area_of(green); woods=area_of(wood)
for a in parks: poly(a,C['grass'],C['ground'])
for a in woods: poly(a,C['wood'],C['grass'])
for a in area_of(lambda t:t.get('leisure')=='pitch'): poly(a,C['pitch'],C['grass'],'#ffffff',F//2)
for a in area_of(lambda t:t.get('natural')=='water' or t.get('leisure')=='swimming_pool'): poly(a,C['water'],C['grass'],C['shore'],F)
for a in area_of(lambda t:t.get('highway')=='pedestrian' and (t.get('area')=='yes' or t.get('type')=='multipolygon') or t.get('place')=='square'): poly(a,C['plaza'],C['ground'])
# alberi nei parchi: disegnati, non dati
rnd=random.Random(26)
def inside(r,x,y):
    h=False
    for i in range(len(r)):
        a,b=r[i],r[i-1]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: h=not h
    return h
trees=[]
for t,outs,ins in parks+woods:
    for r in outs:
        if len(r)<3: continue
        xs=[p[0] for p in r]; ys=[p[1] for p in r]; ar=(max(xs)-min(xs))*(max(ys)-min(ys))
        for _ in range(min(260,int(ar/ (55 if t in [w[0] for w in woods] else 110)))):
            x=rnd.uniform(min(xs),max(xs)); y=rnd.uniform(min(ys),max(ys))
            if inside(r,x,y) and not any(inside(h,x,y) for h in ins): trees.append((x,y,rnd.uniform(2.2,4.2)))
WID={'motorway':16,'trunk':15,'primary':15,'secondary':13,'tertiary':11,'residential':9,'unclassified':9,'living_street':8,'service':6,'trunk_link':8,'primary_link':8,'secondary_link':8,'tertiary_link':8,'motorway_link':8,'pedestrian':7}
roads=[]; foot=[]
for t,nd in ways.values():
    h=t.get('highway')
    if not h or t.get('area')=='yes' or t.get('tunnel') in('yes','building_passage') or t.get('layer','0').startswith('-'): continue
    if h in('footway','path','steps','cycleway','track') : foot.append(pts(nd)); continue
    if h=='pedestrian': foot.append(pts(nd)); continue
    if h in WID and t.get('service') not in('parking_aisle','driveway') and t.get('access') not in('private','no'):
        roads.append((WID[h]*1.25/MPP,pts(nd),h))
for l in foot:
    if len(l)>1: d.line(sc(l),fill=C['foot'],width=round(2.6/MPP*F),joint='curve')
def stroke(l,w,col):
    if len(l)<2: return
    d.line(sc(l),fill=col,width=round(w*F),joint='curve'); r=w*F/2
    for x,y in (sc(l)[0],sc(l)[-1]): d.ellipse((x-r,y-r,x+r,y+r),fill=col)
roads.sort(key=lambda r:r[0])
for w,l,h in roads: stroke(l,w+1.6,C['casing'])
for w,l,h in roads: stroke(l,w,C['road'])
# Segnaletica: mezzeria tratteggiata sulle strade principali (3 m di tratto, 4,5 m di vuoto), in metri veri.
# Il colore resta chiaro e poco saturo: per il gioco è ancora strada.
def dashes(l,on=3/MPP,off=4.5/MPP,w=0.55/MPP):
    acc=0.0
    for (x1,y1),(x2,y2) in zip(l,l[1:]):
        seg=math.hypot(x2-x1,y2-y1)
        if seg<1e-6: continue
        ux,uy=(x2-x1)/seg,(y2-y1)/seg; t=-acc if acc<on else on+off-acc
        while t<seg:
            a=max(0,t); b=min(seg,t+on)
            if b>a: d.line([((x1+ux*a)*F,(y1+uy*a)*F),((x1+ux*b)*F,(y1+uy*b)*F)],fill=C['mark'],width=max(1,round(w*F)))
            t+=on+off
        acc=(acc+seg)%(on+off)
for w,l,h in roads:
    if h in('primary','secondary','tertiary','trunk') and len(l)>1: dashes(l)
# solo strade, alla scala della mappa: serve a calcolare i percorsi
rm=Image.new('L',(MW*2,MH*2),0); rd=ImageDraw.Draw(rm)
for w,l,h in roads:
    if len(l)>1 and h!='service':
        rd.line([(x*2,y*2) for x,y in l],fill=255,width=max(2,round(w*2)),joint='curve')
rm.resize((MW,MH),Image.LANCZOS).point(lambda v:255 if v>110 else 0).save('roads.png')
# alberi sopra i prati ma sotto i palazzi; mai sulle strade
px=im.load(); okrgb=[tuple(int(C[k][i:i+2],16) for i in(1,3,5)) for k in('grass','wood','tree','tree2')]+[(0x5d,0x8f,0x58)]; roadrgb=tuple(int(C['road'][i:i+2],16) for i in(1,3,5)); casrgb=tuple(int(C['casing'][i:i+2],16) for i in(1,3,5))
for x,y,r in trees:
    if not(0<x<MW and 0<y<MH): continue
    if any(px[min(MW*F-1,max(0,int((x+dx)*F))),min(MH*F-1,max(0,int((y+dy)*F)))] not in okrgb for dx,dy in((0,0),(r,0),(-r,0),(0,r),(0,-r))): continue
    d.ellipse(((x-r+.8)*F,(y-r+1)*F,(x+r+.8)*F,(y+r+1)*F),fill='#5d8f58'); d.ellipse(((x-r)*F,(y-r)*F,(x+r)*F,(y+r)*F),fill=C['tree']); d.ellipse(((x-r*.7)*F,(y-r*.7)*F,(x+r*.2)*F,(y+r*.2)*F),fill=C['tree2'])
blds=area_of(lambda t:'building' in t and t.get('building') not in('roof','no') and t.get('location')!='underground')
sh=Image.new('L',im.size,0); sd=ImageDraw.Draw(sh); off=3.2*F
for t,outs,ins in blds:
    for r in outs:
        if len(r)>2: sd.polygon([(x+off,y+off) for x,y in sc(r)],fill=70)
im.paste(Image.new('RGB',im.size,'#3a3350'),mask=sh); d=ImageDraw.Draw(im)
import re
LM=re.compile(r"Civilt|Congressi|Palazzo dello Sport|Nuvola|Basilica|Archivio Centrale|Piezometrica|Palazzo degli Uffici|Palazzo Uffici|Palazzo dell'ENI|INPS|Ristorante Ufficiale|Museo",re.I); PO=re.compile(r'Poste',re.I)
for a in blds:
    n=a[0].get('name','')
    if PO.search(n): poly(a,C['poste'],C['ground'],C['pline'],F)
    elif LM.search(n): poly(a,C['landmark'],C['ground'],C['lline'],F)
    else: poly(a,C['building'],C['ground'],C['bline'],max(1,F//2))
im=im.resize((MW*Z,MH*Z),Image.LANCZOS)
im.save('eur-osm.png'); im.save('eur-osm.webp',quality=90,method=6)
im.resize((MW,MH),Image.LANCZOS).save('eur-osm-small.png')
# luoghi: baricentro degli edifici con nome
def cen(a):
    r=max(a[1],key=len); return (round(sum(p[0] for p in r)/len(r)),round(sum(p[1] for p in r)/len(r)))
named={}
for a in blds+area_of(lambda t:t.get('natural')=='water' or t.get('leisure')in('park','stadium') or t.get('amenity')=='conference_centre'):
    n=a[0].get('name')
    if n and a[1]: named.setdefault(n,[]).append(cen(a)+(a[0].get('addr:street','')+' '+a[0].get('addr:housenumber',''),))
for t,p in pois:
    if t.get('railway')=='station' or t.get('station')=='subway': named.setdefault('M '+t['name'],[]).append(tuple(round(v) for v in xy(p))+('',))
json.dump({'size':[MW,MH],'named':named},open('named.json','w'),ensure_ascii=False,indent=1)
print(MW,MH,len(roads),len(blds),len(trees),len(named))
