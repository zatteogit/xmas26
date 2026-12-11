import xml.etree.ElementTree as ET, pickle, sys
nodes={}; ways={}; rels=[]; pois=[]
for ev,el in ET.iterparse('map.osm'):
    if el.tag=='node':
        nodes[el.get('id')]=(float(el.get('lon')),float(el.get('lat')))
        t={x.get('k'):x.get('v') for x in el.findall('tag')}
        if 'name' in t or t.get('highway') == 'crossing': pois.append((t,nodes[el.get('id')]))
        el.clear()
    elif el.tag=='way':
        t={x.get('k'):x.get('v') for x in el.findall('tag')}
        ways[el.get('id')]=(t,[n.get('ref') for n in el.findall('nd')]); el.clear()
    elif el.tag=='relation':
        t={x.get('k'):x.get('v') for x in el.findall('tag')}
        rels.append((t,[(m.get('type'),m.get('ref'),m.get('role')) for m in el.findall('member')])); el.clear()
pickle.dump((nodes,ways,rels,pois),open('osm.pkl','wb'))
print(len(nodes),len(ways),len(rels),len(pois))
