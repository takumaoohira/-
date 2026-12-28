import os
import bpy,sys,random,math
from mathutils import Vector
OUT=os.environ.get('SHIBUYA_WORK','./work/')+'int/'
import os;os.makedirs(OUT,exist_ok=True)
def mat(c,r=.6,e=0,m=0):
  M=bpy.data.materials.new('m');M.use_nodes=True;b=M.node_tree.nodes['Principled BSDF']
  b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
  if e:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e
  return M
def box(x,y,z,w,d,h,m):
  bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z+h/2));o=bpy.context.object;o.scale=(w,d,h);o.data.materials.append(m);return o
def cyl(x,y,z,r,h,m,v=20):
  bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=(x,y,z+h/2),vertices=v);bpy.context.object.data.materials.append(m)
import colorsys
def col(rnd,s=.8,v=.8):return colorsys.hsv_to_rgb(rnd.random(),s*rnd.uniform(.5,1),v*rnd.uniform(.5,1))
W,H,D=5,3,4.5
def room(wall,floor,ceil,light=(1,.97,.9),ls=14,panels=True):
  box(0,D/2,-.1,W,D,.1,mat(floor,.25));box(0,D/2,H,W,D,.1,mat(ceil,.9));box(0,D+.05,0,W,.1,H,mat(wall,.8))
  for s in(-1,1):box(s*(W/2+.05),D/2,0,.1,D,H,mat(wall,.8))
  if panels:
    m=mat(light,.5,ls)
    for y in(1,2.4,3.8):box(0,y,H-.03,3.4,.22,.02,m)
def many(L):
  # 多数の箱を1メッシュで
  by={}
  for x,y,z,w,d,h,c in L:by.setdefault(c,[]).append((x,y,z,w,d,h))
  for c,bs in by.items():
    V=[];F=[]
    for x,y,z,w,d,h in bs:
      n=len(V);V+=[(x+sx*w/2,y+sy*d/2,z+sz*h) for sx in(-1,1) for sy in(-1,1) for sz in(0,1)]
      F+=[tuple(n+i for i in f) for f in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3))]
    me=bpy.data.meshes.new('b');me.from_pydata(V,[],F);o=bpy.data.objects.new('b',me);bpy.context.scene.collection.objects.link(o);me.materials.append(mat(c,.35))
def shelf(R,x,y,w,d,h,n,pal,fr=(.85,.85,.85),side=False):
  L=[]
  for i in range(n):
    z=.12+i*(h/n);L.append((x,y,z-.03,w,d,.03,fr))
    a=w if not side else d;p=-a/2+.03
    while p<a/2-.08:
      q=R.uniform(.06,.15);c=R.choice(pal);k=R.randint(1,3);hh=min(h/n*.8,R.uniform(.08,.3))
      for j in range(k):
        if p+q>a/2:break
        if side:L.append((x,y+p+q/2,z,w*.9,q*.92,hh,c))
        else:L.append((x+p+q/2,y,z,q*.92,d*.9,hh,c))
        p+=q
  many(L)
def go(i):
  bpy.ops.wm.read_factory_settings(use_empty=True);R=random.Random(i*7+1);s=bpy.context.scene
  pal=[col(R) for _ in range(22)]+[(.9,.9,.9),(.9,.1,.1),(.95,.8,.1)]
  w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.05,.05,.06,1)
  if i==0: # コンビニ
    room((.85,.87,.88),(.75,.76,.76),(.95,.95,.95),ls=12)
    for x in(-1.55,0,1.55):shelf(R,x,1.9,.7,1.9,1.35,5,pal,side=True);shelf(R,x,.9,.75,.35,1.35,5,pal)
    shelf(R,0,4.25,4.8,.4,2.1,6,pal);box(0,4.4,2.35,4.8,.1,.35,mat((.1,.45,.9),.5,2));
    for s_ in(-1,1):shelf(R,s_*2.35,2.6,.3,3.2,2,6,pal,side=True)
  elif i==1: # ドラッグストア
    room((.95,.9,.6),(.8,.8,.8),(.95,.95,.95),ls=14)
    for x in(-1.7,-.6,.6,1.7):shelf(R,x,.7,.8,.4,1.2,5,pal);shelf(R,x,2.3,.55,2,1.6,6,pal,side=True)
    shelf(R,0,4.2,4.8,.4,2.4,8,pal)
    many([(R.uniform(-2.3,2.3),R.uniform(.4,3.5),R.uniform(2.1,2.6),.4,.02,.28,R.choice([(.9,.05,.05),(.98,.85,.05),(.95,.95,.95),(.1,.3,.8)])) for _ in range(26)])
    for s_ in(-1,1):shelf(R,s_*2.35,2.4,.3,3.6,2.4,8,pal,side=True)
  elif i==2: # 服
    room((.7,.68,.64),(.35,.24,.15),(.12,.12,.13),panels=False)
    pc=[(.05,.05,.06),(.6,.56,.48),(.12,.16,.26),(.75,.73,.7),(.35,.12,.12),(.25,.27,.2),(.45,.3,.18)]
    L=[]
    for (x,y,l) in((-1.6,1.4,1.5),(1.6,1.4,1.5),(0,3.0,1.8),(-1.6,3.5,1.5),(1.6,3.5,1.5)):
      L.append((x,y,1.5,l,.03,.03,(.02,.02,.02)));
      p=-l/2
      while p<l/2:q=R.uniform(.035,.07);L.append((x+p,y,1.5-R.uniform(.7,1),q*.85,.42,.68,R.choice(pc)));p+=q
    for x in(-1,1):L.append((x*1.9,4.42,1.1,.9,.1,.9,R.choice(pc)))
    many(L);box(0,1.0,0,1.1,.6,.75,mat((.5,.36,.22),.4));many([(x*.3,1.0,.75+k*.05,.26,.4,.045,R.choice(pc)) for x in(-1,0,1) for k in range(5)])
    for x in(-1.8,-.6,.6,1.8):
      for y in(.9,2.5,3.9):cyl(x,y,2.93,.09,.05,mat((1,.82,.6),.5,70))
  elif i==3: # カフェ
    room((.32,.2,.13),(.25,.16,.1),(.08,.07,.06),panels=False)
    box(0,3.6,0,4.4,.6,1.05,mat((.4,.25,.14),.4));box(0,4.4,1.3,4,.2,.05,mat((.4,.25,.14)));box(0,4.4,1.8,4,.2,.05,mat((.4,.25,.14)))
    many([(R.uniform(-1.9,1.9),4.4,R.choice([1.35,1.85]),.09,.09,R.uniform(.12,.3),R.choice([(.8,.8,.78),(.1,.25,.15),(.5,.3,.1),(.05,.05,.05)])) for _ in range(50)])
    for x in(-1.6,0,1.6):
      cyl(x,1.3,.7,.35,.04,mat((.5,.33,.2),.3));cyl(x,1.3,0,.04,.7,mat((.03,.03,.03)))
      for s_ in(-1,1):box(x+s_*.55,1.3,.42,.38,.4,.05,mat((.15,.1,.08)));box(x+s_*.74,1.3,.45,.04,.4,.45,mat((.15,.1,.08)));cyl(x+s_*.55,1.3,0,.03,.42,mat((.03,.03,.03)))
      cyl(x,1.3,.74,.04,.09,mat((.9,.9,.88)));cyl(x,1.3,1.9,.13,.18,mat((1,.65,.3),.5,25));cyl(x,3.4,2.1,.11,.16,mat((1,.65,.3),.5,30))
    box(-1.2,4.44,2.1,1.6,.03,.55,mat((.9,.85,.7),.5,2))
  elif i==4: # ラーメン
    room((.45,.1,.06),(.12,.1,.09),(.2,.1,.06),(1,.75,.45),12)
    box(0,2.2,0,4.6,.5,1.0,mat((.55,.3,.13),.3));box(0,2.6,1.0,4.6,.25,.3,mat((.6,.33,.15),.3))
    for k in range(6):cyl(-2+k*.8,1.5,.6,.17,.07,mat((.6,.05,.04)));cyl(-2+k*.8,1.5,0,.03,.6,mat((.6,.6,.6),.2,0,1));cyl(-2+k*.8,2.15,1.0,.1,.08,mat((.85,.82,.75)))
    many([(-2.2+k*.5,4.4,1.5+.4*(k%2),.3,.03,.55,(.93,.88,.7)) for k in range(10)]);box(0,4,0,4.4,.7,.95,mat((.6,.62,.63),.25,0,1))
    for k in range(4):cyl(-1.5+k,1.7,2.1,.16,.35,mat((1,.25,.08),.6,9))
    many([(-2.4+k*.6,.15,2.35,.56,.02,.5,(.65,.05,.04)) for k in range(9)])
  elif i==5: # 電器
    room((.6,.62,.66),(.5,.5,.52),(.96,.96,.97),(.95,.98,1),12)
    for y in(1.1,2.6):
      for x in(-1.4,1.4):
        box(x,y,.85,1.9,.7,.05,mat((.95,.95,.95),.2));box(x,y,0,1.5,.5,.85,mat((.85,.85,.87)))
        for k in range(4):box(x-.7+k*.46,y,.92,.3,.02,.2,mat(colorsys.hsv_to_rgb(R.random(),.75,.8),.4,.7))
    for k in range(5):
      for j in range(2):box(-1.9+k*.95,4.42,.9+j*.8,.85,.04,.6,mat(colorsys.hsv_to_rgb(R.random(),.8,.8),.4,.7))
  elif i==6: # ゲームセンター
    room((.12,.05,.2),(.1,.08,.14),(.05,.04,.08),(1,.4,.9),5)
    for y in(1.0,2.6,4.0):
      for k in range(5):
        x=-2+k;c=colorsys.hsv_to_rgb(R.choice([.55,.85,.92,.14,.75]),.7,1)
        box(x,y,0,.8,.7,.75,mat(tuple(v*.6 for v in c),.3));box(x,y,1.75,.84,.74,.28,mat(c,.4,2));box(x,y+.3,.75,.78,.05,1,mat((.95,.95,1),.5,.5))
        many([(x+R.uniform(-.3,.3),y+R.uniform(-.2,.2),.75,.17,.17,R.uniform(.1,.25),col(R,.7,1)) for _ in range(12)])
        for s_ in(-1,1):box(x+s_*.39,y-.33,.75,.03,.03,1,mat((.9,.9,.95),.2,0,1))
  elif i==7: # 靴・雑貨
    room((.88,.86,.82),(.6,.56,.5),(.93,.93,.92),(1,.93,.82),11)
    pc=[(.9,.9,.9),(.05,.05,.05),(.7,.1,.1),(.1,.2,.5),(.8,.6,.35),(.3,.5,.35),(.95,.75,.2)]
    L=[]
    for z in(.5,.95,1.4,1.85,2.3):
      L.append((0,4.35,z-.03,4.6,.3,.03,(.75,.6,.42)))
      for k in range(13):c=R.choice(pc);L+=[(-2.1+k*.35,4.3,z,.1,.27,.08,c),(-2.1+k*.35,4.38,z+.08,.09,.1,.06,c)]
      for s_ in(-1,1):
        L.append((s_*2.4,2.5,z-.03,.25,3.4,.03,(.75,.6,.42)))
        for k in range(9):c=R.choice(pc);L+=[(s_*2.38,1+k*.36,z,.24,.1,.08,c)]
    many(L)
    for x in(-1.1,1.1):box(x,1.8,0,1.2,1.2,.6,mat((.9,.88,.84),.4));many([(x+R.uniform(-.5,.5),1.8+R.uniform(-.5,.5),.6,.12,.28,.1,R.choice(pc)) for _ in range(9)])
  elif i in(8,9): # オフィス
    room((.8,.81,.82),(.25,.27,.3),(.9,.9,.9),(.95,.98,1) if i==8 else (1,.9,.75),9)
    for y in(1,2.4,3.7):
      for x in(-1.6,0,1.6):
        box(x,y,.7,1.4,.6,.04,mat((.85,.82,.76),.4));box(x,y,0,.05,.5,.7,mat((.6,.6,.6)));box(x,y+.1,.85,.55,.03,.33,mat((.03,.03,.04)));box(x,y-.0,.86,.5,.02,.29,mat((.5,.7,1),.4,1.2 if R.random()<.7 else .02))
        box(x+.1,y-.55,.45,.45,.06,.6,mat((.06,.07,.09)))
    box(-2,4.3,0,.8,.4,2,mat((.7,.7,.7)));box(1.8,4.3,0,1.2,.4,1.2,mat((.7,.7,.7)))
  elif i==10: # 上階レストラン
    room((.3,.17,.12),(.15,.1,.08),(.1,.07,.06),panels=False)
    for x in(-1.6,0,1.6):
      for y in(1,2.9):box(x,y,.7,.9,.8,.04,mat((.4,.22,.12),.3));box(x,y,0,.08,.08,.7,mat((.05,.05,.05)));cyl(x,y,1.75,.2,.2,mat((1,.6,.28),.5,16));box(x,y-.55,0,.7,.4,.85,mat((.35,.05,.05)));box(x,y+.55,0,.7,.4,.85,mat((.35,.05,.05)))
    box(0,4.4,1.1,3.6,.04,1.2,mat((.5,.32,.2),.5,.4))
  else: # カーテン・住居
    room((.75,.68,.58),(.35,.24,.15),(.85,.82,.78),(1,.8,.55),6)
    many([(-2.4+k*.12,.3,0,.09,.1,2.9,(.75,.7,.6)) for k in range(14)]+[(1.0+k*.12,.3,0,.09,.1,2.9,(.75,.7,.6)) for k in range(12)])
    box(.2,3.2,0,1.8,.8,.7,mat((.3,.32,.36)));box(0,4.4,1.3,1.1,.05,.8,mat((.4,.5,.6)))
  cd=bpy.data.cameras.new('c');c=bpy.data.objects.new('c',cd);s.collection.objects.link(c);s.camera=c;c.location=(0,-D,H/2);c.rotation_euler=(math.pi/2,0,0)
  cd.sensor_fit='HORIZONTAL';cd.angle_x=2*math.atan(W/2/D);cd.clip_start=D-.02
  s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.cycles.max_bounces=5;s.render.threads_mode='FIXED';s.render.threads=1
  s.render.resolution_x=640;s.render.resolution_y=384;s.view_settings.view_transform='Standard';s.view_settings.exposure=(-2.3 if i==5 else .5 if i in(3,2,10) else 0 if i in(4,0) else -.2)
  s.render.image_settings.file_format='PNG';s.render.filepath=OUT+f'{i:02d}.png';bpy.ops.render.render(write_still=True)
for a in sys.argv[1:]:go(int(a))
