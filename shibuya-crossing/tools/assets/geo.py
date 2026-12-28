import xml.etree.ElementTree as T,math
LAT0,LON0=35.65950,139.70055
KX=111320*math.cos(math.radians(LAT0))*1.0;KZ=110950
def xz(lat,lon):return ((lon-LON0)*KX,-(lat-LAT0)*KZ)
r=T.parse('../osm/map.osm').getroot()
N={n.get('id'):xz(float(n.get('lat')),float(n.get('lon'))) for n in r.iter('node')}
NT={n.get('id'):{t.get('k'):t.get('v') for t in n.findall('tag')} for n in r.iter('node')}
W={}
for w in r.iter('way'):
  W[w.get('id')]=dict(id=w.get('id'),t={t.get('k'):t.get('v') for t in w.findall('tag')},nd=[x.get('ref') for x in w.findall('nd')],p=[N[x.get('ref')] for x in w.findall('nd') if x.get('ref') in N])
REL=[dict(t={t.get('k'):t.get('v') for t in x.findall('tag')},m=[(m.get('type'),m.get('ref'),m.get('role')) for m in x.findall('member')]) for x in r.iter('relation')]
