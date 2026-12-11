"""Esporta la geometria OSM per Phaser, nella stessa proiezione della mappa storica."""
import json, math, pickle, random, sys
from collections import defaultdict
from pathlib import Path

nodes,ways,rels,pois=pickle.load(open('osm.pkl','rb'))
W_,S_,E_,N_=12.4540,41.8215,12.4810,41.8405
MPP=1.6                      # metri per pixel di mappa
KX=math.cos(math.radians((S_+N_)/2))*111320; KY=110574
MW=round((E_-W_)*KX/MPP); MH=round((N_-S_)*KY/MPP)
def xy(p): return ((p[0]-W_)*KX/MPP, (N_-p[1])*KY/MPP)
def pts(nd): return [xy(nodes[i]) for i in nd if i in nodes]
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
        if len(cur)>3 and cur[0]==cur[-1]: out.append(pts(cur))
    return out
def area_of(pred):
    res=[]
    for t,nd in ways.values():
        if pred(t) and len(nd)>3 and nd[0]==nd[-1]: res.append((t,[pts(nd)],[]))
    for t,m in rels:
        if t.get('type')=='multipolygon' and pred(t): res.append((t,rings(m,'outer'),rings(m,'inner')))
    return res
green=lambda t: t.get('landuse') in('grass','meadow','flowerbed','village_green','recreation_ground') or t.get('leisure') in('park','garden','playground') or t.get('natural') in('grassland','scrub')
wood=lambda t: t.get('landuse')=='forest' or t.get('natural')=='wood'
parks=area_of(green); woods=area_of(wood)
WID={'motorway':16,'trunk':15,'primary':15,'secondary':13,'tertiary':11,'residential':9,'unclassified':9,'living_street':8,'service':6,'trunk_link':8,'primary_link':8,'secondary_link':8,'tertiary_link':8,'motorway_link':8,'pedestrian':7}
roads=[]; foot=[]
connections = defaultdict(set)
zebras = {}
marked_crossings = {point for tags, point in pois if tags.get('crossing') == 'zebra'
                    or tags.get('crossing:markings') in ('zebra', 'zebra:paired', 'zebra:double')}
def lane_count(tags, key, fallback):
    try:
        return max(0, min(8, int(tags.get(key, fallback))))
    except ValueError:
        return fallback
for t,nd in ways.values():
    h=t.get('highway')
    if not h or t.get('area')=='yes' or t.get('tunnel') in('yes','building_passage') or t.get('layer','0').startswith('-'): continue
    if h in('footway','path','steps','cycleway','track') : foot.append(pts(nd)); continue
    if h=='pedestrian': foot.append(pts(nd)); continue
    if h in WID and t.get('service') not in('parking_aisle','driveway') and t.get('access') not in('private','no'):
        ids = [node for node in nd if node in nodes]
        for a,b in zip(ids, ids[1:]):
            connections[a].add(b)
            connections[b].add(a)
            if nodes[a] in marked_crossings:
                width = WID[h] * 1.25 / MPP
                if a not in zebras or width > zebras[a][3]:
                    x,y = xy(nodes[a]); bx,by = xy(nodes[b])
                    zebras[a] = (round(x,2), round(y,2), round(math.atan2(by-y,bx-x),3), round(width,2))
        flag = t.get('oneway')
        direction = -1 if flag == '-1' else 1 if flag in ('yes','1','true') or (
            flag not in ('no','0','false') and (t.get('junction') in ('roundabout','circular') or h == 'motorway')) else 0
        count = lane_count(t, 'lanes', 1 if direction or h in ('service','living_street') else 2)
        shared = not direction and (count == 1 or t.get('lanes:both_ways') == '1')
        if direction:
            forward, backward = (max(1,count),0) if direction == 1 else (0,max(1,count))
        elif count == 1:
            forward, backward = 1,1
        else:
            use = max(2, count - int(shared))
            forward = max(1, lane_count(t, 'lanes:forward', use // 2))
            backward = max(1, lane_count(t, 'lanes:backward', use - forward))
        # La corsia centrale condivisa è distinta dalla carreggiata stretta senza mezzeria.
        middle = int(bool(shared and count > 1))
        marked = t.get('lane_markings') != 'no' and (('lanes' in t and count >= 2) or h in ('primary','secondary','trunk','motorway'))
        roads.append((WID[h]*1.25/MPP,ids,h,forward,backward,middle,not direction and count == 1,marked))

blds=area_of(lambda t:'building' in t and t.get('building') not in('roof','no') and t.get('location')!='underground')
def inside(r,x,y):
    h=False
    for i in range(len(r)):
        a,b=r[i],r[i-1]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: h=not h
    return h

def coords(line):
    return [round(v, 2) for p in line for v in p]

def shapes(areas):
    for tags, outer, inner in areas:
        for ring in outer:
            if len(ring) > 3:
                yield tags, [coords(ring[:-1] if ring[0] == ring[-1] else ring),
                    *(coords(hole[:-1] if hole[0] == hole[-1] else hole) for hole in inner
                      if len(hole) > 3 and inside(ring, *hole[0]))]

def building_height(tags):
    try:
        metres = float(tags['height'].split(' ')[0]) if 'height' in tags else 3.2 * float(tags.get('building:levels', '3'))
    except ValueError:
        metres = 9.6
    return round(max(2, min(22, metres * .34)), 2)

water = area_of(lambda t: t.get('natural') == 'water' or t.get('leisure') == 'swimming_pool')
plazas = area_of(lambda t: t.get('place') == 'square' or (t.get('highway') == 'pedestrian' and t.get('area') == 'yes'))
rng = random.Random(26)
trees = []
for _, outer, inner in parks + woods:
    for ring in outer:
        if len(ring) < 3: continue
        xs, ys = zip(*ring)
        left, right, top, bottom = min(xs), max(xs), min(ys), max(ys)
        for _ in range(min(140, int((right-left)*(bottom-top)/200))):
            x, y = rng.uniform(left, right), rng.uniform(top, bottom)
            if inside(ring, x, y) and not any(inside(hole, x, y) for hole in inner):
                trees.append([round(x, 2), round(y, 2), round(rng.uniform(1.7, 3.1), 2)])

roof_records = [(building_height(tags), rings) for tags, rings in shapes(blds)]
monuments = {}
for name, point in {
    'civilta': (12.465309, 41.836684), 'congressi': (12.474444, 41.833889),
}.items():
    x,y = xy(point)
    for i, (_, rings) in enumerate(roof_records):
        if inside(list(zip(rings[0][::2], rings[0][1::2])), x, y):
            monuments[name] = i
            break
    if name not in monuments:
        raise ValueError(f'Impronta mancante: {name}')

data = dict(size=[MW, MH], attribution='© OpenStreetMap contributors',
    land=[[kind, rings] for kind, areas in enumerate([parks, woods, water, plazas]) for _, rings in shapes(areas)],
    roads=[[round(w, 2), coords(pts(ids)), kind in ('primary', 'secondary', 'tertiary', 'trunk'),
            forward + backward + middle if marked else 1,
            [i for i, node in enumerate(ids) if len(connections[node]) >= 3 or node in zebras],
            forward, backward, middle, shared]
           for w, ids, kind, forward, backward, middle, shared, marked in roads if len(ids)>1],
    crossings=list(zebras.values()), monuments=monuments,
    paths=[coords(line) for line in foot if len(line)>1],
    roofs=roof_records, trees=trees)
Path(sys.argv[1]).write_text(json.dumps(data, separators=(',', ':'))+'\n', encoding='utf-8')
print(MW, MH, {k: len(v) for k, v in data.items() if isinstance(v, list)})
