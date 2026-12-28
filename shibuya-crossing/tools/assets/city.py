from geo import *;import json
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box
from shapely.ops import unary_union
from shapely.validation import make_valid
P=lambda L:[((x-700)*220/1400,(y-700)*220/1400) for x,y in L]
def polys(g):
  if g.is_empty:return []
  if g.geom_type=='Polygon':return [g]
  return [x for x in getattr(g,'geoms',[]) if x.geom_type=='Polygon']
def fl(s):
  try:return float(str(s).replace('m','').strip())
  except:return None
ways=[]
def ring(ids):
  segs=[list(W[i]['nd']) for i in ids if i in W];out=[]
  while segs:
    a=segs.pop(0);ch=True
    while a[0]!=a[-1] and ch:
      ch=False
      for s in segs:
        if s[0]==a[-1]:a+=s[1:]
        elif s[-1]==a[-1]:a+=s[::-1][1:]
        else:continue
        segs.remove(s);ch=True;break
    if a[0]==a[-1] and len(a)>3 and all(x in N for x in a):out.append([N[x] for x in a])
  return out
items=[]
for w in W.values():
  t=w['t']
  if ('building' in t or 'building:part' in t or 'disused:building' in t) and len(w['p'])>3 and w['nd'][0]==w['nd'][-1]:items.append((t,Polygon(w['p']),'building:part' in t and 'building' not in t))
for r_ in REL:
  t=r_['t']
  if t.get('type')=='multipolygon' and ('building' in t or 'building:part' in t):
    o=ring([m[1] for m in r_['m'] if m[2]=='outer']);inn=ring([m[1] for m in r_['m'] if m[2]=='inner'])
    for q in o:items.append((t,Polygon(q,[i for i in inn if Polygon(q).contains(Point(i[0]))]),'building:part' in t and 'building' not in t))
B=[]
for t,g,part in items:
  g=make_valid(g);h=fl(t.get('height'));l=fl(t.get('building:levels'));mh=fl(t.get('min_height')) or (fl(t.get('building:min_level')) or 0)*3.6
  if not h:h=l*3.6 if l else None
  for q in polys(g):
    if q.area<6:continue
    c=q.centroid;d=math.hypot(c.x,c.y)
    if d>520:continue
    B.append(dict(t=t,g=q,part=part,h=h,mh=mh,d=d,n=t.get('name','')))
parts=[b for b in B if b['part'] and b['h']]
out=[];used=[]
import random;random.seed(4)
for b in B:
  if b['part']:
    if b['h'] and b['h']>b['mh']+1:out.append(b)
    continue
  cov=[p['g'] for p in parts if p['g'].intersects(b['g'])]
  if cov and unary_union(cov).intersection(b['g']).area>.6*b['g'].area:continue
  if not b['h']:b['h']=random.uniform(7,13) if b['g'].area<120 else random.uniform(14,30)
  out.append(b)
# 道路
roadc=[P([(800,130),(775,300),(750,420),(735,540),(697,592),(650,618),(618,634),(560,622),(545,628),(495,628),(400,625),(250,602),(130,612),(60,640),(60,745),(130,752),(250,745),(390,745),(485,742),(540,765),(578,790),(588,850),(530,960),(495,1060),(480,1120),(490,1200),(520,1400),(660,1400),(645,1250),(640,1200),(645,1120),(672,1040),(705,950),(733,870),(742,812),(790,782),(860,778),(1000,790),(1240,772),(1400,762),(1400,672),(1240,690),(1000,694),(858,680),(803,664),(795,622),(812,540),(842,420),(872,300),(912,130)])]
road=[Polygon(roadc[0])]
wd={'primary':20,'secondary':16,'tertiary':14,'residential':5.5,'unclassified':6.5,'service':4,'tertiary_link':5}
ped=[]
lines=[]
for w in W.values():
  t=w['t'];hw=t.get('highway')
  if hw in wd and len(w['p'])>1 and t.get('tunnel')!='yes' and t.get('indoor')!='yes' and (fl(t.get('layer')) or 0)>=0 and (fl(t.get('layer')) or 0)<1:
    la=fl(t.get('lanes'));W_=wd[hw] if not la else max(4.5,la*3.3+1)
    L=LineString(w['p'])
    if L.distance(Point(0,0))>480:continue
    if hw in('tertiary','secondary','primary','tertiary_link','service','unclassified') and Polygon(roadc[0]).buffer(3).contains(L):continue
    if t.get('name')=='渋谷センター街':ped.append(L.buffer(4));continue
    road.append(L.buffer(W_/2,cap_style=2,join_style=1))
    lines.append(dict(p=[[round(a,1) for a in q] for q in w['p']],w=round(W_,1)))
bu=unary_union([b['g'] for b in out if b['mh']<3 and b['n'] not in('しぶにしデッキ',)])
road=unary_union(road).buffer(.8).buffer(-1.6).buffer(.8)
mainr=Polygon(roadc[0])
road=unary_union([road.difference(bu.buffer(1.2)),mainr]).intersection(Point(0,0).buffer(500))
island=Polygon(P([(612,935),(655,925),(640,985),(600,985)])).buffer(1)
road=road.difference(island)
road=[p for p in polys(road.simplify(.12)) if p.area>25]
cw={'N':[(705,555),(800,565),(793,622),(695,605)],'W':[(500,630),(545,630),(530,745),(483,738)],'S':[(575,785),(742,812),(730,848),(585,820)],'E':[(803,668),(855,680),(850,778),(793,775)],'D':[(625,640),(685,618),(788,770),(735,792)]}
CW=[]
# 歩く方向(長手)と幅方向
import itertools
def walk(k):
  q=[P([a])[0] for a in cw[k]]
  if k in 'NS':a,b,c,d=q[0],q[1],q[2],q[3];return [a,b,d,c]     # a->b 長手, a->d 幅
  if k=='D':return [q[0],q[3],q[1],q[2]]
  return [q[0],q[3],q[1],q[2]]
CW=[[[round(v,2) for v in p] for p in walk(k)] for k in cw]
# 109前と北側交差点の横断歩道は OSM の線から
for w in W.values():
  if w['t'].get('footway')=='crossing' and len(w['p'])>1:
    L=LineString(w['p']);c=L.centroid
    if math.hypot(c.x,c.y)<38 or math.hypot(c.x,c.y)>330 or L.length<7:continue
    (x0,y0),(x1,y1)=w['p'][0],w['p'][-1];l=math.hypot(x1-x0,y1-y0);nx,ny=-(y1-y0)/l*2,(x1-x0)/l*2
    if (fl(w['t'].get('layer')) or 0)!=0:continue
    CW.append([[round(v,2) for v in p] for p in ((x0+nx,y0+ny),(x1+nx,y1+ny),(x0-nx,y0-ny),(x1-nx,y1-ny))])
# 鉄道高架
rl=[LineString(w['p']) for w in W.values() if w['t'].get('railway')=='rail' and w['t'].get('tunnel')!='yes' and len(w['p'])>1 and (fl(w['t'].get('layer')) or 0)>=0]
box_=box(20,-480,170,480)
R_=[l.intersection(box_) for l in rl];deck=unary_union([l.buffer(2.6) for l in R_ if l.length>10]).buffer(3).buffer(-3).simplify(.3)
tr=[]
for w in W.values():
  if w['t'].get('railway')=='rail' and w['t'].get('tunnel')!='yes' and any(x in w['t'].get('name','')+w['t'].get('name:ja','') for x in('山手線','埼京','山手貨物')):tr.append((w['t'].get('name'),[[round(a,1) for a in p] for p in w['p']]))
def R(q):return [[round(x,2),round(y,2)] for x,y in list(q.coords)[:-1]]
def poly(q):return [R(q.exterior)]+[R(i) for i in q.interiors if Polygon(i).area>2]
BB=[]
for b in out:
  g=b['g'].simplify(.15 if b['d']<250 else .8)
  if g.geom_type!='Polygon' or g.is_empty:continue
  if g.exterior.is_ccw:g=Polygon(list(g.exterior.coords)[::-1],[list(i.coords) for i in g.interiors])
  BB.append(dict(p=poly(g),h=round(b['h'],1),m=round(b['mh'],1),n=b['n'],r=b['t'].get('roof:shape',''),k=b['t'].get('building',''),c=b['t'].get('building:colour','')))
trees=[[round(a,1) for a in N[i]] for i,t in NT.items() if t.get('natural')=='tree' and math.hypot(*N[i])<350]
side=Point(0,0).buffer(500,quad_segs=12).difference(unary_union(road))
side=[p for p in polys(side) if p.area>3]
json.dump(dict(side=[poly(q) for q in side],b=BB,road=[poly(q) for q in road],cw=CW,deck=[poly(q) for q in polys(deck)],tr=tr,trees=trees,ped=[poly(q) for q in polys(unary_union(ped))],lines=lines),open('city.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(BB),len(road),len(CW),len(trees),[ (n,len(p),p[0],p[-1]) for n,p in tr][:14]);import os;print(os.path.getsize('city.json'))
for b in out:
  if b['h']>55 or b['n'] in('Q-FRONT','MAGNET SHIBUYA','Shibuya 109','渋谷駅前ビル') or (b['d']<75):print(b['n'],b['h'],b['mh'],round(b['g'].centroid.x),round(b['g'].centroid.y),round(b['g'].area),b['part'])
from PIL import Image,ImageDraw
im=Image.new('RGB',(1400,1400),(150,150,150));d=ImageDraw.Draw(im);k=3.6;f=lambda p:(700+p[0]*k,700+p[1]*k)
for q in road:
  d.polygon([f(p) for p in q.exterior.coords],fill=(60,60,60))
  for i in q.interiors:d.polygon([f(p) for p in i.coords],fill=(150,150,150))
for q in polys(unary_union(ped)):d.polygon([f(p) for p in q.exterior.coords],fill=(150,110,90))
for b in BB:d.polygon([f(p) for p in b['p'][0]],fill=(200,190,150) if b['m']<3 else (120,140,200),outline=(0,0,0))
for q in polys(deck):d.polygon([f(p) for p in q.exterior.coords],outline=(255,0,0))
for c in CW:d.polygon([f(c[0]),f(c[1]),f(c[3]),f(c[2])],fill=(255,255,255))
im.save('../osm/plan.png')
