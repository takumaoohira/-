import os
# 車：前後方向の断面をつなぎ、細分割で曲面化。ホイールアーチは切り抜き
import bpy,math,json,numpy as np,bmesh
from mathutils import Vector
OUT=os.environ.get('SHIBUYA_WORK','./work/')+'cars/';import os;os.makedirs(OUT,exist_ok=True)
MATS=['paint','glass','dark','chrome','tire','rim','head','tail','plate','lamp','accent']
def T(**k):return k
# st: x(前→後), 半幅, 腰線, 屋根, 種別(0=胴のみ 1=側窓 2=前後ガラス)
CARS=[
 T(k='taxi',L=4.40,W=1.695,wb=(.86,3.61),wr=.32,g=.2,st=[(0,.60,.62,0),(.06,.72,.76,0),(.22,.80,.86,0),(.62,.835,.97,0),(1.02,.845,1.03,0),(1.62,.72,1.03,1.62),(2.2,.70,1.02,1.72),(3.2,.70,1.02,1.73),(3.95,.70,1.03,1.66),(4.25,.80,1.05,0),(4.35,.79,.92,0),(4.40,.70,.7,0)]),
 T(k='sedan',L=4.6,W=1.78,wb=(.92,3.66),wr=.33,g=.16,st=[(0,.55,.56,0),(.07,.74,.68,0),(.28,.84,.76,0),(.8,.88,.86,0),(1.2,.888,.92,0),(2.1,.66,.94,1.40),(2.6,.64,.95,1.45),(3.2,.64,.96,1.42),(4.1,.80,1.0,0),(4.45,.82,.98,0),(4.55,.8,.85,0),(4.6,.7,.65,0)]),
 T(k='van',L=4.7,W=1.72,wb=(.9,3.75),wr=.33,g=.17,st=[(0,.62,.62,0),(.06,.76,.8,0),(.3,.84,.98,0),(.72,.858,1.08,0),(1.45,.74,1.08,1.78),(2,.72,1.07,1.88),(3.4,.72,1.07,1.89),(4.45,.73,1.07,1.83),(4.62,.83,1.08,0),(4.68,.83,.9,0),(4.7,.76,.65,0)]),
]
def build(C):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  st=C['st'];g=C['g'];hwmax=C['W']/2
  bm=bmesh.new();rings=[]
  for i,(x,hw,wl,rf) in enumerate(st):
    # 胴体断面（右半分）: 底→裾→最大幅→腰線→上面中央
    if rf:bw=hwmax;wlw=hwmax-.03
    else:bw=hw;wlw=hw-.03 if 0<i<len(st)-1 else hw-.05
    pr=[(0,g),(bw*.88,g),(bw*.985,g+.09),(bw,g+(wl-g)*.55),(wlw,wl-.04),(wlw-.09,wl),(0,wl+.035)]
    rings.append([bm.verts.new((x,y,z)) for y,z in pr])
  for a,b in zip(rings,rings[1:]):
    for j in range(len(a)-1):bm.faces.new((a[j],a[j+1],b[j+1],b[j]))
  for R,f in((rings[0],1),(rings[-1],0)):
    m=len(R);
    for j in range(m//2):
      q=[R[j],R[j+1],R[m-2-j],R[m-1-j]]
      q=list(dict.fromkeys(q))
      if len(q)>2:
        try:bm.faces.new(q if f else q[::-1])
        except:pass
  me=bpy.data.meshes.new('body');bm.to_mesh(me);bm.free();ob=bpy.data.objects.new('body',me);bpy.context.scene.collection.objects.link(ob)
  bpy.context.view_layer.objects.active=ob;ob.select_set(True)
  m=ob.modifiers.new('mir','MIRROR');m.use_axis=(False,True,False);m.use_clip=True
  s=ob.modifiers.new('sub','SUBSURF');s.levels=s.render_levels=2
  for x in C['wb']:
    bpy.ops.mesh.primitive_cylinder_add(radius=C['wr']+.06,depth=C['W']+1,vertices=28,location=(x,0,C['wr']),rotation=(math.pi/2,0,0));c=bpy.context.object;c.hide_render=True
    b=ob.modifiers.new('b','BOOLEAN');b.object=c;b.operation='DIFFERENCE';b.solver='EXACT'
  dg=bpy.context.evaluated_depsgraph_get();out={k:[] for k in MATS}  # tri: list of (p,n)
  def clip(o,sd,kin,kout):
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);M=e.to_mesh();M.polygons.foreach_set('use_smooth',[True]*len(M.polygons));M.set_sharp_from_angle(angle=math.radians(34));M.calc_loop_triangles();cn=M.corner_normals
    vn=[v.normal.copy() for v in M.vertices];S=[sd(v.co,vn[i]) for i,v in enumerate(M.vertices)]
    for t in M.loop_triangles:
      V=[(M.vertices[v].co.copy(),cn[l].vector.copy(),S[v]) for v,l in zip(t.vertices,t.loops)]
      for sg,k in((1,kin),(-1,kout)):
        poly=[]
        for a,b in zip(V,V[1:]+V[:1]):
          A,B=a[2]*sg,b[2]*sg
          if A>=0:poly.append(a)
          if (A>=0)!=(B>=0):
            f=A/(A-B);poly.append((a[0].lerp(b[0],f),a[1].lerp(b[1],f).normalized(),0))
        for i in range(1,len(poly)-1):
          q=(poly[0],poly[i],poly[i+1])
          if (q[1][0]-q[0][0]).cross(q[2][0]-q[0][0]).length<1e-7:continue
          out[k].append(([x[0] for x in q],[x[1] for x in q]))
    e.to_mesh_clear()
  def take(o,fn,smooth=True):
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);M=e.to_mesh();
    if smooth:M.polygons.foreach_set('use_smooth',[True]*len(M.polygons))
    M.set_sharp_from_angle(angle=math.radians(34));M.calc_loop_triangles();cn=M.corner_normals;W=o.matrix_world;N3=W.to_3x3()
    for t in M.loop_triangles:
      ps=[W@M.vertices[v].co for v in t.vertices];ns=[(N3@cn[l].vector).normalized() for l in t.loops];c=(ps[0]+ps[1]+ps[2])/3
      k=fn(c,(N3@t.normal).normalized())
      if k:out[k].append((ps,ns))
    e.to_mesh_clear()
  clip(ob,lambda c,n:max(g+.07-c.z,max(C['wr']+.075-math.hypot(c.x-x,c.z-C['wr']) for x in C['wb'])),'dark','paint')
  # キャビン（ガラスハウス）：腰線から屋根まで
  cab=[s for s in st if s[3]];fr=[s for s in st if s[0]<cab[0][0] and not s[3]][-1];rr=[s for s in st if s[0]>cab[-1][0]][0]
  secs=[(fr[0]+.04,hwmax-.1,fr[2]+.005,fr[2]+.02)]+[(x,hw,wl,rf) for x,hw,wl,rf in cab]+[(rr[0]-.03,hwmax-.1,rr[2]+.005,rr[2]+.02)]
  bm=bmesh.new();R=[]
  for i,(x,hw,wl,rf) in enumerate(secs):
    b=hwmax-.1
    R.append([bm.verts.new(v) for v in((x,b,wl-.05),(x,b-.005,wl),(x,hw+.03,wl+(rf-wl)*.82),(x,hw-.06,rf-.015),(x,0,rf+.03))])
  for a,b in zip(R,R[1:]):
    for j in range(4):bm.faces.new((a[j],a[j+1],b[j+1],b[j]))
  me=bpy.data.meshes.new('cab');bm.to_mesh(me);bm.free();co=bpy.data.objects.new('cab',me);bpy.context.scene.collection.objects.link(co)
  m=co.modifiers.new('mir','MIRROR');m.use_axis=(False,True,False);m.use_clip=True;s=co.modifiers.new('sub','SUBSURF');s.levels=s.render_levels=3
  x0,x1=cab[0][0],cab[-1][0];rfm=max(s[3] for s in cab);wlm=cab[0][2]
  xs=np.array([s[0] for s in secs]);rz=np.array([s[3] for s in secs]);wz=np.array([s[2] for s in secs])
  pill=[x0+(x1-x0)*.42]+([x0+(x1-x0)*.82] if C['k']!='sedan' else [x0+(x1-x0)*.95])
  def cabsd(c,n):
    top=np.interp(c.x,xs,rz);bot=np.interp(c.x,xs,wz);ay=abs(c.y)
    side=min(top-.105-c.z,c.z-bot-.03,c.x-(x0-.62),(x1+.14)-c.x,(abs(n.y)-.60)*.35,abs(c.x-pill[0])-.045,abs(c.x-pill[1])-.05)
    fr=min(c.z-bot-.03,(hwmax-.25-(c.z-bot)*.17)-ay,((.95 if C['k']=='sedan' else .885)-n.z)*.5,(.72-abs(n.y))*.4)
    return max(side,fr)
  clip(co,cabsd,'glass','paint')
  def bx(k,x,y,z,w,d,h,bev=.01,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.scale=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bev:
      b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=2
    o.rotation_euler[2]=rot;bpy.context.view_layer.update();take(o,lambda c,n:k)
  fz=st[1][2];L=C['L'];hw=st[1][1]
  for s in(-1,1):
    bx('head',.185,s*(hw-.16),fz-.03,.22,.34,.12,.03,s*-.45);bx('dark',.2,s*(hw-.16),fz-.035,.22,.38,.15,.03,s*-.45)
    rh=st[-2][1];rzv=st[-3][2]-.13;bx('tail',L-.165,s*(rh-.13),rzv,.2,.26 if C['k']!='van' else .16,.14 if C['k']=='sedan' else .34,.03,s*.35)
    bx('paint',x0-.32,s*(hwmax+.09),wlm+.1,.13,.2,.13,.035);bx('dark',x0-.3,s*(hwmax-.03),wlm+.06,.05,.12,.04,.01)
    for hx in(pill[0]-.28,pill[0]+.72):bx('chrome',hx,s*(hwmax-.006),wlm-.13,.18,.03,.025,.008)
    for dx in(x0-.38,pill[0],pill[0]+.92):bx('dark',dx,s*(hwmax-.014),(wlm+g)/2+.05,.007,.024,(wlm-g)*.8,0)
  bx('dark',.04,0,fz-.17,.1,hw*1.25,.16,.02);bx('chrome',.015,0,fz-.06,.06,hw*1.1,.018,.005)
  bx('dark',.07,0,g+.12,.14,hw*1.7,.12,.03);bx('plate',-.012,0,g+.19,.02,.33,.165,.004);bx('plate',L+.012,0,st[-2][2]-.12 if C['k']!='sedan' else .62,.02,.33,.165,.004);bx('dark',L-.05,0,g+.1,.12,hw*1.7,.12,.03)
  if C['k']=='taxi':
    bx('lamp',2.15,0,1.84,.2,.52,.13,.04);bx('accent',x0-.32,.38,wlm+.1,.02,.3,.08,.004)
  bx('dark',2.4,0,.75,1.9,1.2,.25,.05)
  for sx in(1.95,2.95):
    for s in(-1,1):bx('dark',sx+.25,s*.36,1.08,.14,.46,.55,.05)
  # 車輪
  def lathe(k,pr,x,y,s,seg=28):
    P=[[Vector((x+r*math.cos(a),y+s*d,C['wr']+r*math.sin(a))) for a in [i/seg*2*math.pi for i in range(seg)]] for r,d in pr]
    for a,b,(r0,d0),(r1,d1) in zip(P,P[1:],pr,pr[1:]):
      for i in range(seg):
        j=(i+1)%seg;nl=Vector((d1-d0,-(r1-r0)));nl.normalize()
        def nn(i):t=i/seg*2*math.pi;return Vector((math.cos(t)*nl.x,s*nl.y,math.sin(t)*nl.x))
        q=[a[i],a[j],b[j],b[i]];n=[nn(i),nn(j),nn(j),nn(i)]
        if (q[1]-q[0]).cross(q[2]-q[0]).dot(n[0]+n[1])<0:q=[q[0],q[3],q[2],q[1]];n=[n[0],n[3],n[2],n[1]]
        out[k].append(((q[0],q[1],q[2]),(n[0],n[1],n[2])));out[k].append(((q[0],q[2],q[3]),(n[0],n[2],n[3])))
  r=C['wr']
  for x in C['wb']:
    for s in(-1,1):
      y=s*(hwmax-.13)
      lathe('tire',[(r*.66,.10),(r*.9,.11),(r*.98,.08),(r,.04),(r,-.1),(r*.9,-.13)],x,y,s);lathe('rim',[(.02,.075),(r*.18,.08),(r*.22,.055),(r*.55,.045),(r*.64,.10),(r*.67,.10)],x,y,s)
      lathe('dark',[(.0,.03),(r*.6,.03)],x,y,s,12)
      for a in range(10):
        A=a/10*2*math.pi;o=Vector((math.cos(A),0,math.sin(A)));t=Vector((-math.sin(A),0,math.cos(A)));c=Vector((x,y+s*.082,r));p=[c+o*r*.14-t*.018,c+o*r*.14+t*.018,c+o*r*.63+t*.03,c+o*r*.63-t*.03]
        if s<0:p=p[::-1]
        n=Vector((0,s,0));
        if (p[1]-p[0]).cross(p[2]-p[0]).dot(n)<0:p=p[::-1]
        out['rim']+=[((p[0],p[1],p[2]),(n,n,n)),((p[0],p[2],p[3]),(n,n,n))]
  res={}
  for k,tr in out.items():
    if not tr:continue
    P=np.array([[tuple(v) for v in a] for a,_ in tr],np.float32).reshape(-1,3);N=np.array([[tuple(v) for v in b] for _,b in tr],np.float32).reshape(-1,3)
    P=np.stack([C['L']/2-P[:,0],P[:,2],P[:,1]],1);N=np.stack([-N[:,0],N[:,2],N[:,1]],1) # 前=+x, y上 （鏡像2回で向き維持）
    q=np.concatenate([np.round(P*1000),np.round(N*100)],1).astype(np.int16);u,inv=np.unique(q,axis=0,return_inverse=True);res[k+'_v']=u;res[k+'_i']=inv.reshape(-1).astype(np.uint32)
  np.savez(OUT+C['k']+'.npz',**res);print(C['k'],{k:len(v)//3 for k,v in res.items() if k.endswith('_i')})
for C in CARS:build(C)
