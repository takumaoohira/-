import bpy,sys,json,numpy as np,glob,os
from mathutils import Matrix,Vector,Quaternion
from PIL import Image
R=os.environ.get('ROCKETBOX','./microsoft-rocketbox/')+'Assets/';OUT=os.environ.get('SHIBUYA_WORK','./work/')+'ppl/'
name=sys.argv[1];fem='Female' in name
S='f_' if fem else 'm_'
seed=int(name[-1])
walk=(['walk_neutral','walk_neutral_01','walk_neutral_02','walk_stroll_01'][seed%4] if fem else ['walk_neutral','walk_neutral_01','walk_neutral_02'][seed%3])
CL=[('walk',glob.glob(R+f'Animations/*xy/{S}{walk}.max.fbx')[0],32),('idle',glob.glob(R+f'Animations/*static/{S}idle_neutral_01.max.fbx')[0],64),('phone',glob.glob(R+f'Animations/*static/{S}cell_phone_textmessage.max.fbx')[0],64)]
bpy.ops.wm.read_factory_settings(use_empty=True)
d=glob.glob(R+f'Avatars/*/{name}')[0]
bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{name}.fbx')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');ob=next(o for o in bpy.data.objects if o.type=='MESH')
B='Bip01 '
KEEP=['Pelvis','Spine','Spine1','Spine2','Neck','Head']
for s in 'LR':KEEP+=[f'{s} {k}' for k in('Clavicle','UpperArm','Forearm','Hand','Finger0','Finger2','Finger21','Thigh','Calf','Foot','Toe0')]
def red(n):
  n=n.replace(B,'')
  if n in KEEP:return n
  if 'Finger' in n:
    s=n[0];f=n.split('Finger')[1]
    if f[0]=='0':return f'{s} Finger0'
    return f'{s} Finger2' if len(f)==1 else f'{s} Finger21'
  return 'Head'
KI={k:i for i,k in enumerate(KEEP)}
# rest
AW=arm.matrix_world.copy()
# ---- animation
def clip(path,nf):
  o0=set(bpy.data.objects);bpy.ops.import_scene.fbx(filepath=path)
  new=[o for o in bpy.data.objects if o not in o0];A=next(o for o in new if o.type=='ARMATURE')
  act=A.animation_data.action;f0,f1=act.frame_range
  if nf==64:f1=min(f1,f0+255)
  sc=bpy.context.scene;frames=[]
  rb={b.name:b for b in arm.data.bones}
  order=[b.name for b in arm.data.bones]
  for i in range(nf+(1 if nf==32 else 0)):
    f=f0+(f1-f0)*i/nf;sc.frame_set(int(f),subframe=f-int(f))
    dg=bpy.context.evaluated_depsgraph_get();E=A.evaluated_get(dg)
    OW=E.matrix_world.copy();loc,rot,_=OW.decompose()
    P={}
    for n in order:
      bn=rb[n];pb=E.pose.bones.get(n)
      restL=(bn.parent.matrix_local.inverted()@bn.matrix_local) if bn.parent else bn.matrix_local.copy()
      if pb:
        q=((pb.parent.matrix.inverted()@pb.matrix) if pb.parent else pb.matrix).to_quaternion()
        L=Matrix.LocRotScale(restL.to_translation(),q,Vector((1,1,1)))
      else:L=restL
      P[n]=(P[bn.parent.name]@L) if bn.parent else L
    frames.append((loc.copy(),rot.copy(),P))
  for o in new:bpy.data.objects.remove(o)
  return frames,(f1-f0)/30
hipA=AW.to_translation().z
meta={'name':name,'clips':{}};M=[]
for cn,path,nf in CL:
  fr,dur=clip(path,nf)
  l0=fr[0][0];l1=fr[-1][0]
  drift=(l1-l0) if cn=='walk' else Vector((0,0,0))
  hip=sum(f[0].z for f in fr)/len(fr)
  mats=[]
  yaw=0
  for i in range(nf):
    loc,rot,P=fr[i]
    p=loc-l0-drift*(i/nf);p.z=loc.z
    root=Matrix.LocRotScale(p,rot,AW.to_scale())
    mats.append([root@P[B+k]@(AW@arm.data.bones[B+k].matrix_local).inverted() for k in KEEP])
  # 足が地面に着くように：足首・つま先の最低点を休止姿勢に合わせる
  rest=min((AW@arm.data.bones[B+k].head_local).z for k in('L Toe0','R Toe0'))
  low=min(((m[KI[k]]@(AW@arm.data.bones[B+k].head_local)).z) for m in mats for k in('L Toe0','R Toe0'))
  dz=Matrix.Translation((0,0,rest-low))
  mats=[[dz@x for x in m] for m in mats]
  if nf==64: # ループの継ぎ目をなじませる
    n=12
    for i in range(n):
      t=(i+1)/n
      mats[nf-n+i]=[a.lerp(b,t*t*(3-2*t)) for a,b in zip(mats[nf-n+i],mats[0])]
  meta['clips'][cn]={'start':len(M),'n':nf,'dur':round(dur,3),'drift':[round(x,3) for x in drift]}
  M+=mats
# ---- textures
tex={m.name.split('_')[-1]:i for i,m in enumerate(ob.data.materials)}
T=d+'/Textures/';pre=ob.data.materials[0].name.split('_')[0]
def im(n):return Image.open(glob.glob(T+f'*_{n}.tga')[0])
at=Image.new('RGB',(2048,1024));nm=Image.new('RGB',(1024,512),(128,128,255))
at.paste(im('body_color').convert('RGB').resize((1024,1024),3),(0,0));at.paste(im('head_color').convert('RGB').resize((512,512),3),(1024,0))
op=im('opacity_color').convert('RGBA').resize((512,512),3);a=op.split()[3]
at.paste(op.convert('RGB'),(1536,0));at.paste(Image.merge('RGB',(a,a,a)),(1536,512))
at.paste(im('body_specular').convert('RGB').resize((512,512),3),(1024,512))
nm.paste(im('body_normal').convert('RGB').resize((512,512),3),(0,0));nm.paste(im('head_normal').convert('RGB').resize((256,256),3),(512,0))
at.save(OUT+name+'.webp',quality=82,method=6);nm.save(OUT+name+'_n.webp',quality=72,method=6)
# ---- mesh LODs
slot={i:(('body','head','opacity').index(m.name.split('_')[-1])) for i,m in enumerate(ob.data.materials)}
res={}
for li,tgt in enumerate((5200,1500,420)):
  o=ob.copy();o.data=ob.data.copy();bpy.context.scene.collection.objects.link(o)
  for md in list(o.modifiers):o.modifiers.remove(md)
  tm=o.modifiers.new('t','TRIANGULATE');n=sum(len(p.vertices)-2 for p in o.data.polygons)
  dm=o.modifiers.new('d','DECIMATE');dm.ratio=min(1,tgt/n)
  dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);me=e.to_mesh();W=o.matrix_world
  gn=[g.name for g in o.vertex_groups];N3=W.to_3x3().inverted().transposed()
  uv=me.uv_layers.active.data;vm={};V=[];I=[]
  me.calc_loop_triangles();cn=me.corner_normals
  vw=[]
  for v in me.vertices:
    c={}
    for g in v.groups:
      k=KI[red(gn[g.group])];c[k]=c.get(k,0)+g.weight
    c=sorted(c.items(),key=lambda x:-x[1])[:4] or [(0,1)];s=sum(x[1] for x in c) or 1
    c=[(k,w/s) for k,w in c]+[(0,0)]*(4-len(c));vw.append(c)
  for t in me.loop_triangles:
    s=slot[t.material_index]
    for l in t.loops:
      vi=me.loops[l].vertex_index;u=uv[l].uv;nn=(N3@cn[l].vector).normalized()
      key=(vi,round(u[0],4),round(u[1],4),s,round(nn.x,1),round(nn.y,1),round(nn.z,1))
      j=vm.get(key)
      if j is None:
        j=vm[key]=len(V);p=W@me.vertices[vi].co
        uu=min(max(u[0],0),1) if 0<=u[0]<=1.001 else u[0]%1;vv=1-(u[1] if 0<=u[1]<=1.001 else u[1]%1)
        ax,ay,aw,ah=[(0,0,.5,1),(.5,0,.25,.5),(.75,0,.25,.5)][s]
        V.append((p,nn,(ax+(.002+.996*uu)*aw,ay+(.002+.996*vv)*ah),vw[vi]))
      I.append(j)
  # Blender(Z up,-Y前) → three(Y up,+Z前)
  P=np.array([[v[0].x,v[0].z,-v[0].y] for v in V],np.float32);N=np.array([[v[1].x,v[1].z,-v[1].y] for v in V],np.float32)
  res[f'P{li}']=np.round(P*8000).astype(np.int16);res[f'N{li}']=np.round(N*127).astype(np.int8)
  res[f'U{li}']=np.round(np.array([v[2] for v in V])*65535).astype(np.uint16)
  res[f'J{li}']=np.array([[x[0] for x in v[3]] for v in V],np.uint8);res[f'W{li}']=np.round(np.array([[x[1] for x in v[3]] for v in V])*255).astype(np.uint8)
  res[f'I{li}']=np.array(I,np.uint16);print(name,li,len(V),len(I)//3)
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)));Ci=C.inverted()
MM=np.array([[np.array(C@m@Ci)[:3] for m in f] for f in M],np.float32) # frames,bones,3,4
res['M']=MM;np.savez(OUT+name+'.npz',**res);json.dump(meta,open(OUT+name+'.json','w'));print(meta,MM.shape,abs(MM[...,3]).max(),P.min(0),P.max(0))
