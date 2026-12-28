import bpy,sys,math,glob,numpy as np,random,os
from mathutils import Vector,Matrix
S=os.environ.get('SHIBUYA_WORK','./work/')+'';OUT=S+'ads/';os.makedirs(OUT,exist_ok=True)
def mat(c,r=.5,m=0,e=0,tr=0):
  M=bpy.data.materials.new('m');M.use_nodes=True;b=M.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
  if e:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e
  if tr:b.inputs['Transmission Weight'].default_value=tr;b.inputs['IOR'].default_value=1.33
  return M
def area(loc,to,size,p,c=(1,1,1)):
  l=bpy.data.lights.new('l','AREA');l.energy=p;l.size=size;l.color=c;o=bpy.data.objects.new('l',l);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.collection.objects.link(o)
def cam(loc,to,f,w,h):
  s=bpy.context.scene;c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);s.collection.objects.link(o);s.camera=o;o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();c.lens=f;s.render.resolution_x=w;s.render.resolution_y=h
def back(c,c2=None):
  bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,0));bpy.context.object.data.materials.append(mat(c,.35))
  bpy.ops.mesh.primitive_plane_add(size=60,location=(0,6,0),rotation=(math.pi/2,0,0));bpy.context.object.data.materials.append(mat(c2 or c,.8))
def load(n,size,loc,rot=(0,0,0)):
  o0=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=glob.glob(S+f'ph/{n}/*.gltf')[0]);N=[o for o in bpy.data.objects if o not in o0]
  bpy.context.view_layer.update();P=[o.matrix_world@Vector(c) for o in N if o.type=='MESH' for c in o.bound_box]
  lo=Vector(map(min,zip(*P)));hi=Vector(map(max,zip(*P)));k=size/max(hi-lo);c=(lo+hi)/2;c.z=lo.z
  e=bpy.data.objects.new('e',None);bpy.context.scene.collection.objects.link(e)
  X=Matrix.Translation(loc)@Matrix.Rotation(rot[2],4,'Z')@Matrix.Rotation(rot[0],4,'X')@Matrix.Scale(k,4)@Matrix.Translation(-c)
  for o in N:
    if o.parent is None:o.matrix_world=X@o.matrix_world
  return N
def person(name,frame,loc,yaw):
  R=os.environ.get('ROCKETBOX','./microsoft-rocketbox/')+'Assets/';d=glob.glob(R+f'Avatars/*/{name}')[0];o0=set(bpy.data.objects)
  bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{name}.fbx');N=[o for o in bpy.data.objects if o not in o0];ob=next(o for o in N if o.type=='MESH');arm=next(o for o in N if o.type=='ARMATURE')
  import importlib.util;B='Bip01 '
  KEEP=['Pelvis','Spine','Spine1','Spine2','Neck','Head']
  for s in 'LR':KEEP+=[f'{s} {k}' for k in('Clavicle','UpperArm','Forearm','Hand','Finger0','Finger2','Finger21','Thigh','Calf','Foot','Toe0')]
  KI={k:i for i,k in enumerate(KEEP)}
  def red(n):
    n=n.replace(B,'')
    if n in KI:return KI[n]
    if 'Finger' in n:
      f=n.split('Finger')[1]
      return KI[n[0]+(' Finger0' if f[0]=='0' else ' Finger2' if len(f)==1 else ' Finger21')]
    return KI['Head']
  M=np.load(S+f'ppl/{name}.npz')['M'][frame];gn=[red(g.name) for g in ob.vertex_groups];me=ob.data;W=ob.matrix_world.copy();co=[]
  for v in me.vertices:
    p=W@v.co;q=np.array([p.x,p.z,-p.y,1]);r=np.zeros(3);t=0
    for g in v.groups:r+=g.weight*(M[gn[g.group]]@q);t+=g.weight
    r/=t or 1;co.append((r[0],-r[2],r[1]))
  for m in list(ob.modifiers):ob.modifiers.remove(m)
  ob.parent=None;ob.matrix_world=Matrix.Translation(loc)@Matrix.Rotation(yaw,4,'Z')
  if me.has_custom_normals:
    with bpy.context.temp_override(object=ob,active_object=ob):bpy.ops.mesh.customdata_custom_splitnormals_clear()
  for v,c in zip(me.vertices,co):v.co=c
  me.update();me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
  for m in me.materials:
    kind=m.name.split('_')[-1].split('.')[0];m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();b=nt.nodes.new('ShaderNodeBsdfPrincipled');o=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(b.outputs[0],o.inputs[0])
    def tx(k,nc=False):
      t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(glob.glob(d+f'/Textures/*_{k}.tga')[0]);
      if nc:t.image.colorspace_settings.name='Non-Color'
      return t
    t=tx(kind+'_color');nt.links.new(t.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.48 if kind=='head' else .7
    if kind=='opacity':nt.links.new(t.outputs[1],b.inputs['Alpha'])
    else:
      n=tx(kind+'_normal',True);nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(n.outputs[0],nm.inputs[1]);nt.links.new(nm.outputs[0],b.inputs['Normal'])
  bpy.data.objects.remove(arm)
def can(loc,c,k=1,tilt=0):
  import bmesh
  pr=[(0,0),(.26,0),(.33,.06),(.33,1.05),(.27,1.17),(.27,1.2),(.25,1.2),(.24,1.17),(0,1.17)]
  me=bpy.data.meshes.new('c');V=[];F=[];n=48
  for r,z in pr:
    for i in range(n):a=i/n*2*math.pi;V.append((r*math.cos(a),r*math.sin(a),z))
  for j in range(len(pr)-1):
    for i in range(n):F.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
  me.from_pydata(V,[],F);o=bpy.data.objects.new('c',me);bpy.context.scene.collection.objects.link(o);me.materials.append(mat(c,.25,.55));me.materials.append(mat((.8,.8,.82),.2,1))
  for i,p in enumerate(me.polygons):p.use_smooth=True;p.material_index=0 if i//n==2 else 1
  o.matrix_world=Matrix.Translation(loc)@Matrix.Rotation(tilt,4,'Y')@Matrix.Scale(k,4)
  R=random.Random(3);w=mat((1,1,1),.02,0,0,1)
  for _ in range(170):
    a=R.uniform(math.pi,2*math.pi);z=R.uniform(.1,1.02);r=R.uniform(.004,.016)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10,ring_count=6,radius=r*k,location=o.matrix_world@Vector((.33*math.cos(a),.33*math.sin(a),z)));bpy.context.object.data.materials.append(w)
def go(n):
  bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.35,.38,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
  key=lambda p=300,c=(1,1,1):(area((-3,-3,4),(0,0,.6),2.5,p,c),area((3.5,-2,2.5),(0,0,.6),2,p*.5,c),area((0,3,3.5),(0,0,.8),2,p*.7,c))
  if n=='cake':back((.95,.45,.55));load('strawberry_chocolate_cake',1.6,(0.75,0,0),(0,0,.5));key(260);cam((0,-4.2,1.7),(0,0,.5),50,1024,512)
  elif n=='soda':
    back((.55,.85,.05));can((-.1,0,.05),(.12,.62,.08),1.15,.12)
    for x,y,z,r in((.75,.2,0,.4),(-.9,.3,0,.3),(.65,-.5,0,.0),(-.75,-.5,0,1.2)):load('food_lime_01',.5,(x,y,z),(r,0,r*3))
    key(330);cam((0,-4.6,1.0),(0,0,.95),50,512,1024)
  elif n=='watch':back((.03,.04,.07));load('digital_wrist_watch',1.5,(.8,0,0),(0,0,.6));key(420,(.8,.9,1));area((-3,1,1),(0,0,.5),1,300,(.1,.5,1));cam((0,-4,1.6),(0,0,.45),50,1024,512)
  elif n=='camera':back((.9,.62,.08));load('Camera_01',1.4,(-.8,0,0),(0,0,.45));key(300);cam((0,-4,1.3),(0,0,.5),50,1024,512)
  elif n=='game':back((.10,.03,.22),(.12,.02,.3));load('gamepad',1.7,(-.7,0,.15),(-.5,0,.3));key(120);area((-3,0,1.5),(0,0,.4),1,500,(1,.1,.6));area((3,0,1.5),(0,0,.4),1,500,(.05,.7,1));cam((0,-4,1.7),(0,0,.45),50,1024,512)
  elif n=='bread':back((.55,.33,.16));load('croissant',1.7,(.7,0,0),(0,0,.4));load('croissant',1.2,(-.1,.9,0),(0,0,2.2));key(260,(1,.9,.75));cam((0,-4,1.7),(0,0,.4),50,1024,512)
  elif n=='fashion':back((.06,.16,.42),(.05,.14,.4));person('Business_Female_04',36,(0,0,0),.35);area((-2.5,-3,3),(0,0,1.3),1.5,260);area((2.5,-2,2),(0,0,1.3),1.5,120,(.7,.85,1));area((1.5,2,2.6),(0,0,1.5),1,200);cam((0,-4.4,1.25),(0,0,1.12),50,512,1024)
  elif n=='coat':back((.8,.12,.1),(.82,.1,.08));person('Male_Adult_07',40,(.75,0,0),-.35);person('Female_Adult_09',8,(1.45,.5,0),-.2);area((-2.5,-3,3),(.8,0,1.3),1.5,330);area((3,-2,2),(.8,0,1.3),1.5,170);cam((0,-4.6,1.35),(0,0,1.18),50,1024,512)
  elif n=='band':
    back((.05,.02,.10),(.12,.02,.25))
    for i,(a,x,y,f) in enumerate((('Male_Adult_10',-1.15,.1,44),('Female_Adult_15',-.4,-.15,60),('Male_Adult_02',.4,.1,35),('Female_Adult_11',1.1,-.05,75))):person(a,f,(x,y,0),(.25,.1,-.1,-.3)[i])
    area((-3,-3,3),(0,0,1.2),1.5,200,(1,.6,.9));area((3,-3,3),(0,0,1.2),1.5,200,(.6,.85,1));area((-3,2.5,2),(0,0,1.2),1,600,(1,.1,.7));area((3,2.5,2),(0,0,1.2),1,600,(.1,.6,1));cam((0,-4.6,1.2),(0,0,1.05),45,1024,512)
  s.render.engine='CYCLES';s.cycles.samples=32;s.cycles.use_denoising=True;s.cycles.max_bounces=5;s.render.threads_mode='FIXED';s.render.threads=2
  s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Punchy' if 0 else 'None';s.render.filepath=OUT+n+'.png';bpy.ops.render.render(write_still=True)
for a in sys.argv[1:]:go(a)
