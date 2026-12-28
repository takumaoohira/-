import json,numpy as np,gzip,base64,io,os
from PIL import Image,ImageEnhance
S=os.environ.get('SHIBUYA_WORK','./work/')+'';
H={'arr':{}};buf=bytearray()
def add(n,a):
  while len(buf)%4:buf.append(0)
  H['arr'][n]=[a.dtype.name,list(a.shape),len(buf)];buf.extend(np.ascontiguousarray(a).tobytes())
names=open(S+'names.txt').read().split();H['people']=[]
for i,n in enumerate(names):
  Z=np.load(S+f'ppl/{n}.npz');H['people'].append(json.load(open(S+f'ppl/{n}.json')))
  for k in Z.files:
    a=Z[k]
    if k=='M':a=a.astype(np.float32)
    add(f'p{i}{k}',a)
MI=dict(dark=(.018,.018,.02,.6,0),chrome=(.75,.75,.76,.12,1),tire=(.015,.015,.015,.9,0),rim=(.5,.5,.52,.3,1),plate=(.75,.75,.7,.5,0),accent=(.1,.7,.25,.5,0))
LI=dict(head=0,tail=1,lamp=2)
for c in('taxi','sedan','van'):
  Z=np.load(S+f'cars/{c}.npz')
  for k in('paint','glass'):add(f'{c}_{k}_v',Z[k+'_v']);add(f'{c}_{k}_i',Z[k+'_i'])
  for g,T in(('misc',MI),('lit',LI)):
    V=[];I=[];C=[];o=0
    for k,p in T.items():
      if k+'_v' not in Z.files:continue
      v=Z[k+'_v'];V.append(v);I.append(Z[k+'_i']+o);o+=len(v);C.append(np.tile(np.array(p if g=='misc' else (p,0,0,0,0),np.float32),(len(v),1)))
    add(f'{c}_{g}_v',np.concatenate(V));add(f'{c}_{g}_i',np.concatenate(I));add(f'{c}_{g}_c',np.round(np.concatenate(C)*(255 if g=='misc' else 100)).astype(np.uint8))
Z=np.load(S+'cars/hachi.npz');add('hachi_v',Z['bronze_v']);add('hachi_i',Z['bronze_i'])
H['city']=json.load(open('city.json'))
h=json.dumps(H,ensure_ascii=False,separators=(',',':')).encode()
while len(h)%4:h+=b' '
raw=len(h).to_bytes(4,'little')+h+bytes(buf);gz=gzip.compress(raw,9);print('bin',len(raw),len(gz))
F={'bin':('application/gzip',gz)}
def img(n,im,q=80):
  b=io.BytesIO();im.convert('RGB').save(b,'WEBP',quality=q,method=6);F[n]=('image/webp',b.getvalue())
for i,n in enumerate(names):
  im=Image.open(S+f'ppl/{n}.webp');F[f'p{i}']=('image/webp',open(S+f'ppl/{n}.webp','rb').read());F[f'n{i}']=('image/webp',open(S+f'ppl/{n}_n.webp','rb').read())
img('signs',Image.open(S+'signs.png'),84);img('ads',ImageEnhance.Color(ImageEnhance.Contrast(Image.open(S+'ads.png').convert('RGB')).enhance(1.22)).enhance(1.25),82)
A=Image.new('RGB',(2048,960))
for i in range(12):A.paste(Image.open(S+f'int/{i:02d}.png').convert('RGB').resize((512,320),3),(i%4*512,i//4*320))
img('rooms',A,82)
for k,n,s in(('asp','clean_asphalt',1024),('tile','granite_tile',1024),('wall','concrete_wall_008',512)):
  img(k,Image.open(S+f'ph/{n}_d.jpg').resize((s,s),3),78)
  if k!='wall':img(k+'n',Image.open(S+f'ph/{n}_n.jpg').resize((s,s),3),78)
for k,n in(('day','kloofendal_48d_partly_cloudy_puresky'),('dusk','belfast_sunset_puresky')):
  im=Image.open(S+f'ph/{n}.jpg').convert('RGB');w,hh=im.size;img(k,im.resize((2048,1024),3).crop((0,0,2048,560)),80)
tot=0
with open('assets.html','w') as f:
  for k,(m,b) in F.items():f.write(f'<script type="text/plain" class="asset" id="a-{k}" data-type="{m}">{base64.b64encode(b).decode()}</script>\n');tot+=len(b)
print('total',tot,{k:len(b) for k,(m,b) in F.items()})
