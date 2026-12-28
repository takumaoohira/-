# 忠犬ハチ公像：なめらかに溶け合う楕円体・カプセルの陰関数→メッシュ（おすわり、左耳が垂れている）
import numpy as np
from skimage.measure import marching_cubes
n=(130,190,190) # x横,y上,z前
lo=np.array([-.36,-.02,-.62]);hi=np.array([.36,1.12,.5])
g=np.stack(np.meshgrid(*[np.linspace(lo[i],hi[i],n[i]) for i in range(3)],indexing='ij'),-1).astype(np.float32)
def ell(c,r,rot=0):
  p=g-np.array(c,np.float32);
  if rot:
    s,k=np.sin(rot),np.cos(rot);p=np.stack([p[...,0],k*p[...,1]+s*p[...,2],-s*p[...,1]+k*p[...,2]],-1)
  r=np.array(r,np.float32);a=np.linalg.norm(p/r,axis=-1);b=np.linalg.norm(p/(r*r),axis=-1)+1e-6;return a*(a-1)/b
def cap(a,b,r0,r1):
  a,b=np.array(a,np.float32),np.array(b,np.float32);h=np.clip(((g-a)@(b-a))/((b-a)@(b-a)),0,1);return np.linalg.norm(g-a-h[...,None]*(b-a),axis=-1)-(r0+(r1-r0)*h)
def su(a,b,k):
  h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def ss(a,b,k):return -su(-a,b,k)
d=ell((0,.40,-.12),(.17,.32,.18),-.42)            # 胴
d=su(d,ell((0,.24,-.24),(.2,.2,.23)),.08)          # 腰
d=su(d,ell((0,.56,.04),(.15,.2,.15)),.08)          # 胸
d=su(d,cap((0,.62,.03),(0,.80,.10),.125,.115),.07)  # 首
d=su(d,ell((0,.885,.12),(.15,.125,.15)),.04)       # 頭
d=su(d,cap((0,.85,.2),(0,.822,.39),.088,.056),.045) # 口吻
d=su(d,ell((-.08,.835,.14),(.07,.07,.09)),.03);d=su(d,ell((.08,.835,.14),(.07,.07,.09)),.03)
d=su(d,ell((0,.855,.437),(.03,.023,.02)),.01)     # 鼻
d=ss(d,cap((-.06,.803,.40),(.06,.803,.40),.008,.008),.01);
for s in(-1,1):
  d=su(d,cap((s*.09,.5,.06),(s*.095,.05,.13),.066,.045),.045) # 前脚
  d=su(d,ell((s*.095,.035,.165),(.056,.042,.085)),.03)
  d=su(d,ell((s*.155,.2,-.14),(.085,.17,.17),.5),.05)          # もも
  d=su(d,ell((s*.17,.035,.02),(.055,.042,.12)),.035)
  d=ss(d,ell((s*.058,.893,.247),(.02,.012,.016)),.012);d=su(d,ell((s*.056,.89,.238),(.013,.011,.012)),.004)
  for k in(-1,0,1):d=ss(d,cap((s*.095+k*.022,.05,.24),(s*.095+k*.022,.02,.255),.005,.005),.01)
# 右耳は立ち、左耳は垂れる
d=su(d,ss(cap((-.09,.95,.08),(-.115,1.07,.1),.06,.014),ell((-.093,1.0,.145),(.03,.06,.03)),.01),.025)
d=su(d,cap((.085,.955,.09),(.135,.985,.13),.05,.035),.025);d=su(d,cap((.135,.985,.13),(.15,.90,.175),.035,.012),.02)
d=su(d,cap((0,.12,-.42),(.14,.09,-.40),.06,.05),.05);d=su(d,cap((.14,.09,-.40),(.2,.10,-.25),.05,.03),.04) # 尾
# 毛並みの浅い凹凸
f=np.sin(g[...,1]*70+np.sin(g[...,0]*31)*1.6)*np.sin(g[...,0]*83+g[...,2]*47+np.sin(g[...,1]*23)*2);d+=f*.0022*(g[...,1]>.08)
v,t,nn,_=marching_cubes(d.astype(np.float32),0,spacing=tuple((hi-lo)/(np.array(n)-1)));v+=lo
import trimesh
m=trimesh.Trimesh(v,t);print(len(t),m.is_watertight,m.volume)
if m.volume<0:m.invert()
np.savez('../cars/hachi_raw.npz',v=m.vertices,f=m.faces)
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('h');me.from_pydata([tuple(x) for x in m.vertices],[],[tuple(int(i) for i in x) for x in m.faces]);o=bpy.data.objects.new('h',me);bpy.context.scene.collection.objects.link(o)
md=o.modifiers.new('d','DECIMATE');md.ratio=16000/len(t);e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());M=e.to_mesh();M.calc_loop_triangles()
V=np.array([v.co[:] for v in M.vertices]);NN=np.array([v.normal[:] for v in M.vertices]);I=np.array([t.vertices[:] for t in M.loop_triangles])
np.savez('../cars/hachi.npz',bronze_v=np.concatenate([np.round(V*2000),np.round(NN*100)],1).astype(np.int16),bronze_i=I.reshape(-1).astype(np.uint32));print(len(I))
