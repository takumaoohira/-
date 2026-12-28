import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

const $=s=>document.querySelector(s),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
const Q=new URLSearchParams(location.search);                  // 確認用（?t=rain&x=..）
const mobile=matchMedia('(pointer:coarse)').matches;
let rs=7;const R=()=>{rs=(rs*16807)%2147483647;return rs/2147483647;};
const pick=a=>a[R()*a.length|0];
// 航空写真（中心700,700・220m四方=1400px）の座標をメートルへ
const px=L=>L.map(([x,y])=>[(x-700)*.157143,(y-700)*.157143]);

/* ---------- 素材の読み込み ---------- */
const prog=p=>{$('#load i').style.width=(p*100).toFixed(0)+'%';};
const tick=()=>new Promise(r=>setTimeout(r,0));
const bytes=id=>{const e=$('#a-'+id),b=atob(e.textContent);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const t=e.dataset.type;e.remove();return [u,t];};
async function image(id){const [u,t]=bytes(id);const url=URL.createObjectURL(new Blob([u],{type:t}));const im=new Image();im.src=url;await im.decode();return im;}

/* ---------- レンダラー ---------- */
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
const aniso=renderer.capabilities.getMaxAnisotropy();
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x223,.0018);
const camera=new THREE.PerspectiveCamera(66,1,.08,1400);
// レイヤー：0=通常 1=地面など（映り込みには描かない）
camera.layers.enable(1);
const U={T:{value:0},night:{value:1},glow:{value:1},wet:{value:1},rain:{value:1},refl:{value:null},reflM:{value:new THREE.Matrix4()},rooms:{value:null},wall:{value:null},ads:{value:null},screen:{value:1}};
const T={};
function tex(im,{srgb=true,rep=false,flip=false}={}){const t=new THREE.Texture(im);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.flipY=flip;t.anisotropy=Math.min(8,aniso);if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;return t;}

/* ---------- 当たり判定（0.5mの升目） ---------- */
const GN=1100,GS=.5;const gridC=document.createElement('canvas');gridC.width=gridC.height=GN;const gx=gridC.getContext('2d',{willReadFrequently:true});
let solid=null;const g2=v=>(v/GS+GN/2);
const pathP=(c,P,f)=>{c.beginPath();for(const r of P){r.forEach((p,i)=>c[i?'lineTo':'moveTo'](f(p[0]),f(p[1])));c.closePath();}};
const blocked=(x,z)=>{const i=g2(x)|0,j=g2(z)|0;return i<0||j<0||i>=GN||j>=GN||solid[j*GN+i]===1;};
const free=(x,z,r=.34)=>{for(let k=0;k<8;k++){const a=k*Math.PI/4;if(blocked(x+Math.cos(a)*r,z+Math.sin(a)*r))return false;}return true;};
const onRoad=(x,z)=>{const i=g2(x)|0,j=g2(z)|0;return i>=0&&j>=0&&i<GN&&j<GN&&roadG[j*GN+i]===1;};let roadG=null;

/* ---------- 図形を貯めて1メッシュにする ---------- */
class Buf{constructor(ex={}){this.p=[];this.n=[];this.i=[];this.ex=ex;for(const k in ex)this[k]=[];}
  v(x,y,z,nx,ny,nz){this.p.push(x,y,z);this.n.push(nx,ny,nz);return this.p.length/3-1;}
  q(a,b,c,d){this.i.push(a,b,c,a,c,d);}
  geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));for(const k in this.ex)g.setAttribute(k,new THREE.Float32BufferAttribute(this[k],this.ex[k]));g.setIndex(this.i);return g;}}
const area2=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1];}return s;};
function flat(P,y,buf,up=1,extra){const out=P[0].map(p=>new THREE.Vector2(p[0],p[1])),h=P.slice(1).map(r=>r.map(p=>new THREE.Vector2(p[0],p[1])));
  const F=THREE.ShapeUtils.triangulateShape(out,h),A=out.concat(...h);const o=buf.p.length/3;for(const p of A){buf.v(p.x,y,p.y,0,up,0);extra&&extra(p);}
  for(const f of F){const [a,b,c]=f.map(k=>A[k]);const s=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(s*up<0)buf.i.push(o+f[0],o+f[1],o+f[2]);else buf.i.push(o+f[0],o+f[2],o+f[1]);}}
// 直方体（右向きの軸 rx,rz。前面の法線は右×上）
function box(b,cx,cy,cz,rx,rz,w,h,d,fn){const fx=-rz,fz=rx;const P=(a,c,e)=>[cx+rx*a*w/2+fx*e*d/2,cy+c*h/2,cz+rz*a*w/2+fz*e*d/2];
  const faces=[[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[fx,0,fz],0],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],[-fx,0,-fz],1],[[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1],[rx,0,rz],2],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1],[-rx,0,-rz],3],[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1],[0,1,0],4],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[0,-1,0],5]];
  for(const [a,c,e,f,n,k] of faces){const ids=[a,c,e,f].map((q,i)=>{const v=b.v(...P(...q),...n);fn&&fn(k,i);return v;});b.q(...ids);}}

/* ---------- 建物の外壁：窓・室内の奥行き・店先をシェーダーで描く ---------- */
const NOISE=`
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*9.1)*.08;}
`;
function facadeMat(){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,envMapIntensity:1});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{rooms:U.rooms,wallT:U.wall,uN:U.night,uG:U.glow});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aF,aG;varying vec4 vF;flat varying vec4 vG;varying vec3 vW,vNw;').replace('#include <begin_vertex>','#include <begin_vertex>\nvF=aF;vG=aG;vW=position;vNw=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vF;flat varying vec4 vG;varying vec3 vW,vNw;uniform sampler2D rooms,wallT;uniform float uN,uG;'+NOISE+`
vec3 room(vec2 p,vec3 rd,vec3 dim,float idx,float lod){
  vec3 r=rd/(dim*.5);r=mix(r,vec3(1e-3),lessThan(abs(r),vec3(1e-3)));vec3 pos=vec3(p,-1.),id=1./r,k=abs(id)-pos*id;pos+=min(min(k.x,k.y),k.z)*r;
  vec2 uv=clamp(pos.xy/(1.+(pos.z*.5+.5))*.5+.5,.012,.988);vec2 c=vec2(mod(idx,4.),floor(idx/4.));
  return textureLod(rooms,(c+vec2(uv.x,1.-uv.y))/vec2(4.,3.),lod).rgb;}
float gGlass,gRough,gMetal;vec3 gEmit;`)
    .replace('#include <color_fragment>',`#include <color_fragment>
  gGlass=0.;gRough=.82;gMetal=0.;gEmit=vec3(0.);
  if(vG.y>=0.){
    float u=vF.x,y=vF.y,len=vF.z,H=vF.w,seed=vG.x,st=vG.y;vec3 N0=normalize(vNw),T0=vec3(N0.z,0.,-N0.x),V0=normalize(vW-cameraPosition);
    vec3 rd=vec3(dot(V0,T0),V0.y,max(.02,-dot(V0,N0)));vec3 base=diffuseColor.rgb;
    float grime=.72+.5*texture2D(wallT,vF.xy/5.).g+.18*(fbm(vec2(u*.7,y*.11+seed*9.))-.5);base*=grime*(.82+.18*smoothstep(0.,3.,y));
    float gh=vG.z>0.?4.3:0.;
    if(vG.z<0.){vec2 q=vec2(u/1.8,y/2.7),e=fwidth(q);vec2 g=abs(fract(q)-.5);float j=max(smoothstep(.5-.012-e.x,.5-.004,g.x),smoothstep(.5-.010-e.y,.5-.003,g.y))*(1.-smoothstep(.15,.6,max(e.x,e.y)));diffuseColor.rgb=base*(.88+.10*h2(floor(q)+seed*7.))*(1.-.45*j);gRough=.62;}
    else if(y<gh){ // 店先
      float n=max(1.,floor(len/5.2+.5)),bw=len/n,c=floor(u/bw),lx=fract(u/bw),mx=lx*bw;float hs=h2(vec2(c,seed*91.));
      float e=fwidth(u)*1.2;float glass=smoothstep(.12,.12+e,mx)*(1.-smoothstep(bw-.12-e,bw-.12,mx))*step(.12,y)*step(y,3.05);
      float mull=1.-smoothstep(.03,.03+e,abs(mx-bw*.5))+(1.-smoothstep(.025,.025+e,abs(y-2.35)));
      float idx=floor(hs*7.99);float shut=step(.93,h1(hs*57.));
      vec3 rm=room(vec2(lx*2.-1.,y/3.1*2.-1.),rd,vec3(bw,3.1,4.6),idx,log2(1.+fwidth(u)*90.));
      vec3 frame=mix(vec3(.04),base*.5,step(.5,h1(hs*9.)));
      diffuseColor.rgb=mix(frame,vec3(.015),glass);gGlass=glass*(1.-shut)*(1.-clamp(mull,0.,1.));gRough=mix(.55,.06,gGlass);
      gEmit=rm*rm*gGlass*mix(.55,2.1,uN);
      if(shut>.5&&glass>.5){diffuseColor.rgb=vec3(.42,.43,.44)*(.7+.3*sin(y*60.));gRough=.5;}
      if(y>3.05){diffuseColor.rgb=base*.45;}
    }else{
      float yy=y-gh,HH=H-gh;float fh=st<.5?4.2:st<1.5?3.8:3.4;float nf=max(1.,floor(HH/fh+.4));fh=HH/nf;
      float ww=st<.5?1.6:st<1.5?2.6:st<2.5?2.4:3.2;float nw=max(1.,floor(len/ww+.5));ww=len/nw;
      vec2 cell=vec2(u/ww,yy/fh),id=floor(cell),f=fract(cell);vec2 fw=fwidth(cell);
      vec4 w=st<.5?vec4(.03,.97,.16,.985):st<1.5?vec4(.0,1.,.28,.82):st<2.5?vec4(.2,.8,.28,.78):vec4(.07,.93,.12,.86); // 左右下上
      if(st>1.5&&st<2.5&&h1(seed*33.)>.5)w=vec4(.1,.9,.3,.8);
      vec2 a=smoothstep(w.xz-fw,w.xz+fw,f)*(1.-smoothstep(w.yw-fw,w.yw+fw,f));float win=a.x*a.y;
      float far=smoothstep(.35,1.1,max(fw.x,fw.y));win=mix(win,(w.y-w.x)*(w.w-w.z),far);
      float grp=floor(id.x/(st<1.5?4.:2.));float on=step(h2(vec2(grp+seed*77.,id.y+seed*13.)),st<.5?.62:.5);on=mix(on,.5,far*.7);
      float idx=8.+floor(h2(vec2(grp*3.+seed*5.,id.y*7.))*3.99);if(st<1.5)idx=8.+step(.5,h1(seed*3.+id.y));
      float ex=min(2.,floor(2.));vec2 rp=vec2(fract(cell.x*.5)*2.-1.,(f.y-w.z)/(w.w-w.z)*2.-1.);
      vec3 rm=room(clamp(rp,-1.,1.),rd,vec3(ww*2.,fh*(w.w-w.z),4.5),idx,log2(1.+fwidth(u)*70.)+far*3.);
      float blind=step(.6,h2(id+seed*31.))*step(f.y,w.w)*step(w.w-.3*h2(id*1.7+seed),f.y)*(1.-far);
      vec3 tint=st<.5?mix(vec3(.10,.16,.19),vec3(.07,.12,.17),h1(seed*7.)):vec3(.03,.04,.045);
      float shade=1.-.55*smoothstep(w.w-.10,w.w,f.y)*step(1.5,st)*(1.-far);
      vec3 spand=st<.5?tint*1.4:base;float joint=st<.5?0.:(1.-smoothstep(0.,.02+fw.y,abs(f.y-.02)))*.35*(1.-far);
      diffuseColor.rgb=mix(spand*(1.-joint),tint*shade,win);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.55,.52),blind*win);
      gGlass=win*(1.-blind);gRough=mix(st<.5?.3:.8,.05,gGlass);gMetal=st<.5?.75*win+.3:.35*gGlass;
      vec3 av=vec3(.75,.68,.55);rm=mix(rm*rm,av*.35,far*.8);
      gEmit=rm*win*on*mix(.10,st<.5?1.0:1.3,uN)*(1.-.5*blind);
      if(st<.5){float cr=step(H-2.5,y);gEmit*=1.-cr;}
    }
  }`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=gRough;').replace('#include <metalnessmap_fragment>','float metalnessFactor=gMetal;')
    .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gEmit*uG;');};
  return m;}

/* ---------- 地面：濡れた路面の映り込み ---------- */
function groundMat(o,wetK,scale){const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.92,metalness:0},o));
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uWet:U.wet,uRain:U.rain,uT:U.T,refl:U.refl,reflM:U.reflM});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 wp0=(modelMatrix*vec4(position,1.)).xyz;
      #ifdef USE_MAP
      vMapUv=wp0.xz*${scale.toFixed(3)};
      #endif
      #ifdef USE_NORMALMAP
      vNormalMapUv=wp0.xz*${scale.toFixed(3)};
      #endif`).replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform float uWet,uRain,uT;uniform sampler2D refl;uniform mat4 reflM;float gPud;'+NOISE+`
vec2 ripple(vec2 p){vec2 r=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(k==0?2.3:3.7)+float(k)*17.;vec2 i=floor(q),f=fract(q)-.5;float t=fract(uT*1.3+h2(i)*7.);vec2 c=(vec2(h2(i+3.),h2(i+9.))-.5)*.5;float d=length(f-c);float w=sin((d-t*.45)*60.)*smoothstep(.07,0.,abs(d-t*.45))*(1.-t);r+=normalize(f-c+1e-4)*w;}return r;}`)
    .replace('#include <map_fragment>',`#include <map_fragment>
      float mac=fbm(vWP.xz*.09);diffuseColor.rgb*=.78+.5*mac;float stain=smoothstep(.52,.75,fbm(vWP.xz*.7+31.));diffuseColor.rgb*=1.-.22*stain;
      gPud=smoothstep(.50,.60,fbm(vWP.xz*.23+5.))*uWet;diffuseColor.rgb*=1.-uWet*.45;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.5,uWet);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 upV=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 bump=normal-upV;normal=normalize(mix(normal,upV,gPud*.92));`)
    .replace('#include <opaque_fragment>',`
      if(uWet>.01){vec4 rc=reflM*vec4(vWP,1.);vec2 ru=rc.xy/rc.w;float dist=length(vWP-cameraPosition);
        vec2 rp=ripple(vWP.xz)*uRain*smoothstep(26.,4.,dist);float k=1.-gPud;
        ru+=bump.xy*.035*k+rp*.012;float lod=mix(.4,3.2,k);vec3 a=vec3(0.);float tw=0.;
        for(int i=-3;i<=3;i++){float g=exp(-float(i*i)*.18);vec3 rr=textureLod(refl,ru+vec2(0.,float(i)*.011*k),lod).rgb;if(!(rr.r+rr.g+rr.b<1e4))rr=vec3(0.);a+=min(rr,vec3(6.))*g;tw+=g;}a/=tw;
        float ndv=clamp(dot(normalize(vViewPosition),upV),0.,1.);float F=.035+.965*pow(1.-ndv,4.5);
        outgoingLight+=a*F*uWet*${wetK.toFixed(2)}*mix(.62,1.15,gPud);}
      #include <opaque_fragment>`);};
  return m;}

/* ---------- 街をつくる ---------- */
const SCR=[];const SPOTLIGHTS=[];const lampPts=[];let trainPath=null,trainObj=null;const M={};
function uvRect(x,y,w,h,s=2048){return [(x+2)/s,(y+2)/s,(x+w-2)/s,(y+h-2)/s];}
const SV=i=>uvRect((i%16)*128,0,128,512),SH=i=>uvRect((i%4)*512,512+(i>>2)*128,512,128),AD=[[0,0],[1,0],[0,1],[1,1],[0,2],[1,2],[1,3]].map(([a,b])=>uvRect(a*1024,b*512,1024,512)).concat([uvRect(0,1536,512,512),uvRect(512,1536,512,512)]);
function buildCity(C){
  const D=C.city;
  gx.fillStyle='#000';gx.fillRect(0,0,GN,GN);
  // 道路の升目
  gx.fillStyle='#fff';for(const r of D.road){pathP(gx,r,g2);gx.fill('evenodd');}
  {const d=gx.getImageData(0,0,GN,GN).data;roadG=new Uint8Array(GN*GN);for(let i=0;i<GN*GN;i++)roadG[i]=d[i*4]>127?1:0;}
  /* 当たり判定 */
  gx.fillStyle='#000';gx.fillRect(0,0,GN,GN);gx.fillStyle='#fff';
  for(const r of D.deck){pathP(gx,r,g2);gx.fill('evenodd');}
  gx.fillStyle='#000';gx.fillRect(g2(30),g2(-8.5),g2(110)-g2(30),g2(15.2)-g2(-8.5));gx.fillRect(g2(47),g2(-110),g2(54)-g2(47),g2(-5)-g2(-110));gx.fillStyle='#fff';
  for(const b of D.b)if(b.m<2.6&&b.n!=='しぶにしデッキ'){pathP(gx,b.p,g2);gx.fill('evenodd');}
  const hoard=[[-7,66,45,66]];for(const h of hoard)gx.fillRect(g2(h[0]),g2(h[1])-1,g2(h[2])-g2(h[0]),4);
  gx.fillRect(g2(6.1),g2(48.3),g2(8.3)-g2(6.1),g2(50.5)-g2(48.3));
  {const d=gx.getImageData(0,0,GN,GN).data;solid=new Uint8Array(GN*GN);for(let i=0;i<GN*GN;i++)solid[i]=d[i*4]>127?1:0;}
  const bldAt=(x,z)=>blocked(x,z);
  /* 建物 */
  const W=new Buf({color:3,aF:4,aG:4}),roof=new Buf({color:3,aF:4,aG:4}),SG=new Buf({uv:2,glow:1}),MT=new Buf({color:3});
  const setB=(b,c,f,g)=>{b.color.push(...c);b.aF.push(...f);b.aG.push(...g);};
  const pal=[[.62,.60,.56],[.70,.69,.66],[.50,.49,.47],[.42,.38,.34],[.56,.50,.43],[.34,.35,.37],[.74,.72,.68],[.46,.36,.30],[.58,.61,.63]];const cc=new THREE.Color();
  const EXP=[];
  for(const b of D.b){const seed=R(),c0=b.p[0].reduce((s,p)=>[s[0]+p[0]/b.p[0].length,s[1]+p[1]/b.p[0].length],[0,0]),dist=Math.hypot(...c0);
    let col=pick(pal);if(b.c&&/^#?[0-9a-f]{6}$/i.test(b.c)){cc.set(b.c[0]==='#'?b.c:'#'+b.c);col=[cc.r*.8+.03,cc.g*.8+.03,cc.b*.8+.03];}
    let st=b.h>58?0:b.h<13?2:[1,2,3,3,2][R()*5|0];if(b.n==='Q-FRONT')st=0;if(b.n==='Shibuya 109'){col=[.72,.74,.76];st=9;}if(/西武/.test(b.n)){st=9;}
    const H=b.h-b.m;b.seed=seed;b.st=st;b.c0=c0;
    for(let ri=0;ri<b.p.length;ri++){let r=b.p[ri];const cw=area2(r)<0;if((ri===0)!==cw)r=r.slice().reverse();
      for(let i=0;i<r.length;i++){const a=r[i],q=r[(i+1)%r.length],dx=q[0]-a[0],dz=q[1]-a[1],L=Math.hypot(dx,dz);if(L<.05)continue;const ux=dx/L,uz=dz/L,nx=-uz,nz=ux,mx=(a[0]+q[0])/2,mz=(a[1]+q[1])/2;
        const open=!bldAt(mx+nx*1.6,mz+nz*1.6),wide=open&&!bldAt(mx+nx*3.2,mz+nz*3.2);
        const shop=open&&b.m<1&&b.h>6&&L>2.6&&dist<330;const style=st===9||(!open&&b.h<45)?-1:st;
        const g=[seed,style<0?3:style,style<0&&!shop?-1:(shop?1:0),0];const y0=b.m,y1=b.h;
        const face=(ya,yb,gg)=>{const ids=[[a,0,ya],[q,L,ya],[q,L,yb],[a,0,yb]].map(([p,u,y])=>{const v=W.v(p[0],y,p[1],nx,0,nz);setB(W,col,[u,y-y0,L,H],gg);return v;});W.i.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);};
        if(shop&&style<0){face(y0,y0+4.3,[seed,3,1,0]);face(y0+4.3,y1,[seed,3,-1,0]);}else face(y0,y1,g);
        if(b.m<1&&dist<300){ // 屋上の立ち上がり
          box(W,mx-nx*.15,b.h+.45,mz-nz*.15,ux,uz,L,.9,.3,()=>setB(W,col.map(v=>v*.8),[0,0,1,1],[0,-1,0,0]));}
        if(open&&b.m<1&&dist<260&&L>2.2)EXP.push({b,a,q,L,ux,uz,nx,nz,mx,mz,dist,wide,shop});
      }}
    flat(b.p,b.h,roof,1,()=>setB(roof,[.33,.34,.35],[0,0,1,1],[0,-1,0,0]));
    if(b.m>1)flat(b.p,b.m,roof,-1,()=>setB(roof,[.4,.4,.4],[0,0,1,1],[0,-1,0,0]));
    if(dist<330&&b.h>9&&b.m<1){const n=Math.min(9,2+(Math.abs(area2(b.p[0]))/130|0));for(let k=0;k<n;k++){const p=pick(b.p[0]),t=.25+R()*.6,x=lerp(p[0],c0[0],t),z=lerp(p[1],c0[1],t);if(!bldAt(x,z))continue;const h=1+R()*2.4,w=1.2+R()*3;const e=R()<.5?0:1.2;
      box(MT,x,b.h+h/2,z,Math.cos(e),Math.sin(e),w,h,1+R()*2.4,()=>MT.color.push(...[.5,.5,.5].map(v=>v*(.6+.5*seed))));}}
  }
  /* 看板 */
  const AG=new Buf({uv:2,glow:1});const SU=(B,uv,both)=>(k,i)=>{const [a,b,c,d]=uv;if(k===0||(k===1&&both)){B.uv.push(...[[a,d],[c,d],[c,b],[a,b]][i]);B.glow.push(1);}else{B.uv.push(a+.004,b+.004);B.glow.push(.12);}};
  const sign=(x,y,z,rx,rz,w,h,d,uv,both=false)=>{const B=AD.includes(uv)?AG:SG;box(B,x,y,z,rx,rz,w,h,d,SU(B,uv,both));};
  M.sign=sign;
  for(const e of EXP){const {b,a,L,ux,uz,nx,nz,mx,mz,dist}=e;if(b.h<6.5||/109|西武|渋谷駅$/.test(b.n))continue;const road=Math.min(...[2,5,8].map(k=>onRoad(mx+nx*k,mz+nz*k)?k:99));
    const busy=(e.wide?1:.5)*(dist<150?1:.6);
    if(e.shop&&L>3.2){const n=Math.max(1,Math.round(L/5.2)),w=L/n;for(let i=0;i<n;i++){if(R()>.86)continue;const t=(i+.5)*w,s=Math.min(w-.3,4.6);const x=a[0]+ux*t+nx*.14,z=a[1]+uz*t+nz*.14;if(b.h>55&&R()<.6)continue;sign(x,3.68,z,ux,uz,s,Math.min(1.1,s/4),.28,SH(R()*17|0));}}
    if(b.h<62&&L>3&&b.st!==0){ // 袖看板
      const k=Math.min(5,1+(L/7|0));for(let i=0;i<k;i++){if(R()>.62*busy+.18)continue;const t=R()<.5?.7+i*L/k:L-.7-i*L/k;let y=5;const top=Math.min(b.h-1,5+R()*22);while(y+3.3<top){const h=3.2,w=.8;const x=a[0]+ux*t+nx*(w/2+.2),z=a[1]+uz*t+nz*(w/2+.2);if(bldAt(x+nx*.6,z+nz*.6))break;sign(x,y+h/2,z,nx,nz,w,h,.22,SV(R()*16|0),true);y+=h+.12;if(R()<.35)break;}}
      if(e.wide&&L>8&&b.h>14&&R()<.5){const w=Math.min(L*.75,11),h=w/2;const y=Math.min(b.h-h/2-.8,7+h/2+R()*8);if(y-h/2>5)sign(mx+nx*.25,y,mz+nz*.25,ux,uz,w,h,.35,AD[R()*7|0]);}}
    if(b.h>16&&b.h<48&&dist<190&&e.wide&&L>8&&R()<.34){const w=Math.min(L,13),h=w/2;sign(mx-nx*.9,b.h+1.4+h/2,mz-nz*.9,ux,uz,w,h,.6,AD[R()*7|0],false);for(const s of[-.4,0,.4])box(MT,mx-nx*1.6+ux*w*s,b.h+h/2+.7,mz-nz*1.6+uz*w*s,ux,uz,.16,h+1.4,.16,()=>MT.color.push(.2,.2,.21));}
  }
  // 建物の外へ向いた壁のうち、指定した点にいちばん近いもの
  const near=(x,z,minL=4)=>EXP.filter(e=>e.L>minL).sort((p,q)=>Math.hypot(p.mx-x,p.mz-z)-Math.hypot(q.mx-x,q.mz-z))[0];
  const screen=(x,y,z,rx,rz,w,h,ch)=>{const g=new THREE.PlaneGeometry(w,h);const m=new THREE.ShaderMaterial({uniforms:{ads:U.ads,uT:U.T,ch:{value:ch},gain:U.screen,asp:{value:w/h},res:{value:new THREE.Vector2(w*9,h*9)},fogD:{value:0}},
      vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 vUv;uniform sampler2D ads;uniform float uT,ch,gain,asp;uniform vec2 res;
      vec4 rect(float i){return i<6.5?vec4(mod(i,2.)*.5,floor(i/2.)*.25,.5,.25):i<7.5?vec4(.0,.75,.25,.25):vec4(.25,.75,.25,.25);}
      vec3 ad(float n,vec2 uv,float t){n=mod(n,9.);if(n>5.5&&n<6.5)n=5.;vec4 r=n>5.5&&n<7.?vec4(.5,.75,.5,.25):rect(n);float a=r.z*2048./(r.w*2048.);vec2 p=uv-.5,b=p;vec3 bg=vec3(0.);float in_=1.;if(asp>a)p.y*=a/asp;else{b.x*=asp/a*.8;b.y*=.8;b+=.5;bg=textureLod(ads,r.xy+vec2(b.x,1.-b.y)*r.zw,5.).rgb*.8;p.y*=a/asp;in_=smoothstep(.5,.496,abs(p.y));}
        p=clamp(p*(1.-.05*t)+.5,.01,.99);return mix(bg,texture2D(ads,r.xy+vec2(p.x,1.-p.y)*r.zw).rgb,in_);}
      void main(){float t=uT/7.+ch*.37,n=floor(t),f=fract(t);float w=smoothstep(.9,1.,f);float k=step(vUv.x+.12*sin(vUv.y*9.)*(1.-w),w*1.2-.1);
        vec3 c=mix(ad(n*1.+ch*3.,vUv,f),ad(n+1.+ch*3.,vUv,0.),k);c+=vec3(.9,.95,1.)*smoothstep(.05,0.,abs(vUv.x-(w*1.2-.1)))*step(.001,w)*step(w,.999);
        vec2 g=vUv*res;float fw=max(fwidth(g.x),fwidth(g.y));vec2 q=abs(fract(g)-.5);float led=mix(smoothstep(.5,.3,max(q.x,q.y))*1.25,1.,smoothstep(.25,.8,fw));
        gl_FragColor=vec4(c*c*(3.-2.*c)*led*gain,1.);}`});
    const o=new THREE.Mesh(g,m);const fx=-rz,fz=rx;o.position.set(x+fx*.12,y,z+fz*.12);o.rotation.y=Math.atan2(fx,fz);scene.add(o);SCR.push(o);
    box(MT,x-fx*.25,y,z-fz*.25,rx,rz,w+.6,h+.6,.6,()=>MT.color.push(.03,.03,.035));return o;};
  M.screen=screen;
  // Q-FRONT 正面の大型ビジョン
  screen(-12.4,20.5,-28.2,1,-.03,18.5,17,0);
  {const e=near(27,-13,3);screen(e.mx+e.nx*.5,22,e.mz+e.nz*.5,e.ux,e.uz,Math.min(9,e.L),12,1);
   const w=near(22,-25,10);const f=.86;screen(w.q[0]-w.ux*9+w.nx*.4,18,w.q[1]-w.uz*9+w.nz*.4,w.ux,w.uz,13,8,4);
   const s=near(-46,14,5);screen(s.mx+s.nx*.5,20,s.mz+s.nz*.5,s.ux,s.uz,Math.min(12,s.L),7.5,2);
   const s2=near(-41,38,8);sign(s2.mx+s2.nx*.4,22,s2.mz+s2.nz*.4,s2.ux,s2.uz,16,8,.4,AD[5]);sign(s2.mx+s2.nx*.4,12.5,s2.mz+s2.nz*.4,s2.ux,s2.uz,16,8,.4,AD[4]);
   const t=near(-45,-22,5);screen(t.mx+t.nx*.5,15.5,t.mz+t.nz*.5,t.ux,t.uz,Math.min(13,t.L*.8),6.5,3);
   const n=near(-38,-34,8);sign(n.mx+n.nx*.4,14,n.mz+n.nz*.4,n.ux,n.uz,12,6,.4,AD[1]);
   const m2=near(32,-10.5,6);sign(m2.mx+m2.nx*.4,24,m2.mz+m2.nz*.4,m2.ux,m2.uz,14,7,.4,AD[4]);sign(m2.mx+m2.nx*.4,15,m2.mz+m2.nz*.4,m2.ux,m2.uz,14,7,.4,AD[6]);
   const k=near(44,20,5);sign(k.mx+k.nx*.3,5.6,k.mz+k.nz*.3,k.ux,k.uz,7,1.75,.3,SH(17));const k2=near(43,31,5);sign(43-.7,4.6,36,0,-1,8,2,.3,SH(18));}
  // 西武A館の壁面（懸垂幕と屋外広告）
  {const w=near(5,-52,8);for(let i=0;i<4;i++){const t=.14+i*.24;sign(lerp(w.a[0],w.q[0],t)+w.nx*.3,15.5,lerp(w.a[1],w.q[1],t)+w.nz*.3,w.ux,w.uz,3.4,13.6,.2,SV([10,7,13,0][i]));}}
  // SHIBUYA109 の円筒
  sign(-128.9,37.6,-7,0,-1,11.6,2.9,.5,SH(20));
  {const cx=-137.4,cz=-7,cr=8.2,cyl=(rad,y0,y1,t0,t1,m)=>{const g=new THREE.CylinderGeometry(rad,rad,y1-y0,48,1,true,t0,t1);const o=new THREE.Mesh(g,m);o.position.set(cx,(y0+y1)/2,cz);o.castShadow=o.receiveShadow=true;scene.add(o);return o;};
   const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#d3d6d9';g.fillRect(0,0,256,256);for(let i=0;i<4;i++)for(let j=0;j<4;j++){const v=205+R()*22|0;g.fillStyle=`rgb(${v},${v+3},${v+6})`;g.fillRect(i*64+1,j*64+1,62,62);}g.fillStyle='#8b9096';for(let i=0;i<4;i++){g.fillRect(i*64,0,1.5,256);g.fillRect(0,i*64,256,1.5);}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(9,6);t.anisotropy=8;
   const al=new THREE.MeshStandardMaterial({map:t,metalness:.55,roughness:.34});cyl(cr,5,42,0,Math.PI*2,al);
   const top=new THREE.Mesh(new THREE.CircleGeometry(cr,48),al);top.rotation.x=-Math.PI/2;top.position.set(cx,41.9,cz);scene.add(top);
   const ring=new THREE.MeshBasicMaterial({color:0xfff1dd});M.ring109=ring;for(const y of[5.2,33.6])cyl(cr+.12,y,y+.22,0,Math.PI*2,ring);
   M.later109=()=>{const pan=(y0,y1,th,w,uv)=>{const o=cyl(cr+.16,y0,y1,th-w/2,w,M.sg2),a=o.geometry.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,uv[0]+(uv[2]-uv[0])*a.getX(i),uv[3]+(uv[1]-uv[3])*a.getY(i));o.geometry.setAttribute('glow',new THREE.BufferAttribute(new Float32Array(a.count).fill(1),1));};
     pan(20.5,32.6,Math.PI/2,2.9,AD[2]);pan(7.5,19.6,Math.PI/2,2.9,AD[5]);};
   // 両翼の壁面広告
   for(const e of EXP)if(e.b.n==='Shibuya 109'&&e.L>11&&e.mx>-172){const n=Math.floor(e.L/12.5);for(let i=0;i<n;i++){const k=(i+.5)*e.L/n;for(const [y,j] of[[25,0],[15.5,3]])sign(e.a[0]+e.ux*k+e.nx*.3,y,e.a[1]+e.uz*k+e.nz*.3,e.ux,e.uz,11.6,5.8,.3,AD[(i*2+j)%7]);sign(e.a[0]+e.ux*k+e.nx*.3,4.6,e.a[1]+e.uz*k+e.nz*.3,e.ux,e.uz,6,1.5,.3,SH((i*5+3)%17));}}}
  // センター街の入口アーチ
  {const x=-22,z=-20.5,rx=.93,rz=-.36;sign(x,6.6,z,rx,rz,7.6,1.5,.4,SH(21),true);for(const s of[-1,1])box(MT,x+rx*s*3.7,3.3,z+rz*s*3.7,rx,rz,.28,6.6,.28,()=>MT.color.push(.72,.72,.74));}
  sign(84,3.2,-9.5,1,0,3.6,.9,.25,SH(22),true);
  for(const [x,z] of[[-37,17.2],[21.8,-7.6],[-33.2,-14.6]])sign(x,3.1,z,1,0,3.2,.8,.2,SH(23),true);
  // 自動販売機
  for(const [x,z,rx,rz] of[[-50.6,-22,1,-.1],[-52,-22,1,-.1],[-60,-20.9,1,-.1],[86,-8.2,1,0],[-33,38.5,.2,-1],[-33.3,40,.2,-1]])sign(x,1.07,z,rx,rz,1.05,1.85,.75,uvRect(1024,1280,256,512));
  // 仮囲い
  for(let x=-6;x<44;x+=3)box(MT,x+1.5,1.65,66,1,0,2.96,3,.12,()=>MT.color.push(.82,.83,.84));
  for(let i=0;i<6;i++)sign(-1.5+i*8.4,1.75,65.9,-1,0,5.4,2.7,.04,AD[(i*2+1)%7]);
  const add=(b,m,o={})=>{const me=new THREE.Mesh(b.geo(),m);me.castShadow=o.cast!==false;me.receiveShadow=true;if(o.layer)me.layers.set(o.layer);scene.add(me);return me;};
  M.fac=facadeMat();add(W,M.fac);add(roof,M.fac);
  M.sg=new THREE.MeshStandardMaterial({map:T.signs,roughness:.45,emissive:0xffffff,emissiveMap:T.signs});M.sg.onBeforeCompile=s=>{s.uniforms.uSg=M.sgGain;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float glow;varying float vGl;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGl=glow;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vGl;uniform float uSg;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance=pow(diffuseColor.rgb,vec3(1.25))*uSg*vGl;');};M.sgGain={value:1};
  M.sg2=M.sg.clone();M.sg2.onBeforeCompile=M.sg.onBeforeCompile;M.sg2.map=M.sg2.emissiveMap=T.ads; // 広告は別の画像
  M.finish=()=>{M.later109();add(SG,M.sg);add(AG,M.sg2);};
  /* 地面 */
  M.asp=groundMat({map:T.asp,normalMap:T.aspn,color:0xe2e2e2,normalScale:new THREE.Vector2(.9,.9)},1,.22);
  M.tile=groundMat({map:T.tile,normalMap:T.tilen,color:0xffffff,normalScale:new THREE.Vector2(.7,.7)},.75,.72);M.tile.color.setRGB(2.1,2.05,1.95);
  const gr=new THREE.Mesh(new THREE.PlaneGeometry(1400,1400).rotateX(-Math.PI/2),M.asp);gr.receiveShadow=true;gr.layers.set(1);scene.add(gr);
  const sw=new Buf(),curb=new Buf({color:3});for(const P of D.side){flat(P,.15,sw);for(const r0 of P)for(let i=0;i<r0.length;i++){const a=r0[i],b=r0[(i+1)%r0.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.02||Math.hypot(a[0],a[1])>300)continue;const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,ux=(b[0]-a[0])/L,uz=(b[1]-a[1])/L;const s=onRoad(mx-uz*.7,mz+ux*.7)?1:-1;
      box(curb,mx-uz*s*.02,.08,mz+ux*s*.02,ux,uz,L+.05,.17,.26,()=>curb.color.push(.5,.5,.49));}}
  add(sw,M.tile,{cast:false,layer:1});M.plain=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7});add(curb,M.plain,{cast:false,layer:1});
  /* 路面標示 */
  const PM=new Buf({color:3});const mark=(x,z,ux,uz,l,w,c=[.82,.82,.8])=>{const vx=-uz,vz=ux,y=.012;const id=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=PM.v(x+ux*a*l/2+vx*b*w/2,y,z+uz*a*l/2+vz*b*w/2,0,1,0);PM.color.push(...c);return v;});PM.i.push(id[0],id[2],id[1],id[0],id[3],id[2]);};
  for(const c of D.cw){const [a,b,d,e]=c;if(a[1]>58&&a[1]<96&&Math.abs(a[0]+18)<30)continue;const lx=b[0]-a[0],lz=b[1]-a[1],L=Math.hypot(lx,lz),wx=d[0]-a[0],wz=d[1]-a[1],w=Math.hypot(wx,wz);const n=Math.round(L/.9);const vx=wx/w,vz=wz/w;
    for(let i=0;i<n;i++){const t=(i+.5)/n;const w2=lerp(w,Math.hypot(e[0]-b[0],e[1]-b[1]),t);const x=a[0]+lx*t+vx*w2/2,z=a[1]+lz*t+vz*w2/2;if(onRoad(x,z))mark(x,z,vx,vz,w2,.45);}}
  const lane=(P,off,dash)=>{for(let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1],L=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/L,uz=(b[1]-a[1])/L;for(let s=0;s<L;s+=dash?10:2){const l=Math.min(dash?5:2.02,L-s),x=a[0]+ux*(s+l/2)-uz*off,z=a[1]+uz*(s+l/2)+ux*off;const dd=Math.hypot(x+2,z-2);if(dd<38||!onRoad(x,z)||(x<-88&&x>-128))continue;mark(x,z,ux,uz,l,.15,off===0&&!dash?[.75,.5,.06]:undefined);}}};
  lane(EW,0,false);lane(EW,3.5,true);lane(EW,-3.5,true);lane(NS,0,false);lane(NS,3.4,true);lane(NS,-3.4,true);
  for(const [x,z,ux,uz,l] of[[-36.3,-7.5,.06,1,9.5],[26.4,8.2,.06,1,8],[12.6,-26.5,1,.2,7.5],[-10.8,27.2,1,.24,9.5]])mark(x,z,ux,uz,l,.45);
  M.paint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,transparent:true});
  M.paint.onBeforeCompile=s=>{s.uniforms.uWet=U.wet;s.uniforms.uN=U.night;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform float uWet;'+NOISE).replace('#include <color_fragment>','#include <color_fragment>\nfloat wr=fbm(vWP.xz*6.)*.6+fbm(vWP.xz*1.1)*.5;diffuseColor.a=(.55+.45*smoothstep(.22,.40,wr))*.93*(1.-uWet*.28);diffuseColor.rgb*=.82+.2*wr;');};
  add(PM,M.paint,{cast:false,layer:1});
  // 点字ブロック
  {const b=new Buf({uv:2});const strip=(x,z,ux,uz,n)=>{for(let i=0;i<n;i++){const cx=x+ux*(i-n/2+.5)*.6,cz=z+uz*(i-n/2+.5)*.6;if(onRoad(cx,cz))continue;const o=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,c])=>{b.uv.push(.128+(a+1)*.058,.878+(c+1)*.058);return b.v(cx+ux*a*.3-uz*c*.3,.156,cz+uz*a*.3+ux*c*.3,0,1,0);});b.i.push(o[0],o[2],o[1],o[0],o[3],o[2]);}};
   strip(10,14.3,.8,-.6,14);strip(19.4,13.2,1,0,12);strip(-11,-12.4,.9,-.25,14);strip(-28.6,-12.9,1,0,11);strip(-28.6,8.4,1,.1,12);strip(20.7,-6.4,1,.1,10);strip(-21.5,16.2,.7,.7,8);strip(16.6,-17,.2,1,14);
   M.tac=new THREE.MeshStandardMaterial({map:T.signs,roughness:.75});add(b,M.tac,{cast:false,layer:1});}
  /* 高架と線路 */
  for(const P of D.deck){flat(P,6.7,W2,1,()=>W2.color.push(.30,.27,.24));flat(P,5.3,W2,-1,()=>W2.color.push(.34,.35,.36));for(const r of P)for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.1)continue;const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,ux=(b[0]-a[0])/L,uz=(b[1]-a[1])/L;box(W2,mx,6.6,mz,ux,uz,L,2.6,.35,()=>W2.color.push(.44,.46,.46));
      const n=Math.ceil(L/4);for(let k=0;k<n;k++){const t=(k+.5)/n,x=lerp(a[0],b[0],t),z=lerp(a[1],b[1],t);if(z>-9&&z<15.5)continue;if(z>15.5&&z<200)continue;box(W2,x,2.7,z,ux,uz,L/n,5.4,.5,()=>W2.color.push(.36,.35,.33));}}}
  for(const x of[52,58,65,72,79])for(const z of[-8.9,15.4])box(W2,x+(z<0?0:1),2.7,z,1,0,.8,5.4,.8,()=>W2.color.push(.4,.42,.42));
  for(let x=50;x<80;x+=6)for(const z of[-6,12])box(W2,x,5.22,z,1,0,2.4,.08,.2,()=>W2.color.push(9,8.6,7.6)); // ガード下の蛍光灯
  /* 車止め・街路灯・信号柱 */
  const tube=(x0,y0,z0,x1,y1,z1,r,c)=>{const L=Math.hypot(x1-x0,z1-z0);if(L<.01)box(MT,x0,(y0+y1)/2,z0,1,0,r*2,Math.abs(y1-y0),r*2,()=>MT.color.push(...c));else box(MT,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,(x1-x0)/L,(z1-z0)/L,L,r*2,r*2,()=>MT.color.push(...c));};M.tube=tube;
  const cwNear=(x,z)=>D.cw.some(c=>{const a=c[0],b=c[1],d=c[2],mx=(a[0]+b[0]+d[0]+c[3][0])/4,mz=(a[1]+b[1]+d[1]+c[3][1])/4;const L=Math.hypot(b[0]-a[0],b[1]-a[1])/2+1,w=Math.hypot(d[0]-a[0],d[1]-a[1])/2+1.4,ux=(b[0]-a[0])/(2*L-2),uz=(b[1]-a[1])/(2*L-2);const p=(x-mx)*ux+(z-mz)*uz,q=-(x-mx)*uz+(z-mz)*ux;return Math.abs(p)<L+2&&Math.abs(q)<w;});
  let acc=0;for(const P of D.side)for(const r of P)for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.4)continue;const ux=(b[0]-a[0])/L,uz=(b[1]-a[1])/L,s=onRoad((a[0]+b[0])/2-uz*.8,(a[1]+b[1])/2+ux*.8)?-1:1;
    for(let t=1;t<L;t+=2){const x=a[0]+ux*t-uz*s*.35,z=a[1]+uz*t+ux*s*.35;const d=Math.hypot(x,z);if(d>150)continue;acc++;const wideRoad=onRoad(x+uz*s*6,z-ux*s*6);if(!wideRoad)continue;
      if(!cwNear(x,z)&&d>24&&!cwNear(x+ux*2,z+uz*2)&&t+2<L){const c=[.78,.79,.8];tube(x,.15,z,x,.95,z,.035,c);for(const y of[.55,.92])tube(x,y,z,x+ux*2,y,z+uz*2,.028,c);}
      if(acc%13===0&&d>19){const c=[.16,.17,.18];tube(x,.15,z,x,7.6,z,.07,c);const ox=uz*s,oz=-ux*s;tube(x,7.55,z,x+ox*1.5,7.55,z+oz*1.5,.05,c);lampPts.push([x+ox*1.5,7.45,z+oz*1.5]);}}}
  M.w2=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.75});add(W2,M.w2);add(MT,M.w2);
  {const g=new THREE.SphereGeometry(.24,10,6).scale(1.4,.35,1);M.lamp=new THREE.MeshBasicMaterial({color:0xffffff});const im=new THREE.InstancedMesh(g,M.lamp,lampPts.length);const m=new THREE.Matrix4();lampPts.forEach((p,i)=>im.setMatrixAt(i,m.makeTranslation(...p)));im.frustumCulled=false;scene.add(im);}
  D.trees=D.trees.concat([[-28.5,17],[-29,23],[-30,29],[-32,35],[-34.5,31],[-33,46],[11,37],[29,24],[17,40]]).filter(p=>!onRoad(...p)&&!blocked(...p));trees(D.trees);
  statue(C);train(D);M.finish();
}
const W2=new Buf({color:3});
// 中央の車道の中心線（航空写真の縁石から）
const EW=[[-240,52],[-194,32],[-150,13],[-119,0],[-90,-3],[-60,-3.1],[-36,-2.5],[0,1.8],[24,4.6],[47,6.2],[85,4.9],[110,2.7],[194,-3],[260,-8]];
const NS=[[25,-230],[25,-140],[26,-104],[24.5,-89.5],[19.4,-63],[15,-44],[9,-22],[2,0],[-6,23.6],[-13,41],[-18.6,56.6],[-21,78.6],[-17,110],[-6,150],[10,205]];

function trees(L){const bark=new THREE.MeshStandardMaterial({color:0x4a4038,roughness:.95});const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  for(let i=0;i<520;i++){const a=R()*6.28,r=Math.pow(R(),.72)*118;g.save();g.translate(128+Math.cos(a)*r,128+Math.sin(a)*r);g.rotate(R()*6.28);const l=40+R()*45;g.fillStyle=`rgb(${l*.75|0},${l*1.15|0},${l*.42|0})`;g.beginPath();g.ellipse(0,0,2.4+R()*2,6+R()*3.5,0,0,6.3);g.fill();g.strokeStyle='rgba(190,205,130,.2)';g.beginPath();g.moveTo(0,-6);g.lineTo(0,6);g.stroke();g.restore();}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const leaf=new THREE.MeshLambertMaterial({map:t,color:0xd8dccf,alphaTest:.4,side:THREE.DoubleSide});
  leaf.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <defaultnormal_vertex>','vec3 transformedNormal=normalize(normalMatrix*(vec3(0.,.95,0.)+.5*normalize(mat3(instanceMatrix)*vec3(0.,0.,1.))));');s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');};
  const br=[],lv=[];for(const [x,z] of L){const h=2.6+R()*1.2,k=.85+R()*.5;br.push([x,.1,z,x+(R()-.5)*.4,h,z+(R()-.5)*.4,.17*k]);for(let i=0;i<6;i++){const a=i*1.05+R(),l=1.7*k+R();const e=[x+Math.cos(a)*l,h+1.2+R()*1.8*k,z+Math.sin(a)*l];br.push([x,h-.1,z,...e,.06*k]);for(let j=0;j<52;j++){const q=()=>(R()+R()+R()-1.5);lv.push([e[0]+q()*1.25*k,e[1]+q()*1.1*k+.3,e[2]+q()*1.25*k,.75+R()*.5]);}}}
  const cy=new THREE.CylinderGeometry(.7,1,1,8).translate(0,.5,0);const bi=new THREE.InstancedMesh(cy,bark,br.length);const m=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),a=new THREE.Vector3(),b=new THREE.Vector3();
  br.forEach((s,i)=>{a.set(s[0],s[1],s[2]);b.set(s[3],s[4],s[5]).sub(a);const l=b.length();q.setFromUnitVectors(up,b.normalize());bi.setMatrixAt(i,m.compose(a,q,new THREE.Vector3(s[6],l,s[6])));});
  const pl=new THREE.PlaneGeometry(.86,.86);{const n=pl.attributes.normal;for(let i=0;i<4;i++)n.setXYZ(i,0,.8,.6);}const li=new THREE.InstancedMesh(pl,leaf,lv.length);const e=new THREE.Euler();const col=new THREE.Color();
  lv.forEach((s,i)=>{q.setFromEuler(e.set(R()*6,R()*6,R()*6));li.setMatrixAt(i,m.compose(a.set(s[0],s[1],s[2]),q,b.setScalar(s[3])));li.setColorAt(i,col.setScalar(.65+R()*.7));});
  li.userData.noAO=true;for(const o of[bi,li]){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;scene.add(o);}}

function qgeo(v,i,s,c){const n=v.length/6,p=new Float32Array(n*3),nr=new Float32Array(n*3);for(let k=0;k<n;k++){for(let j=0;j<3;j++){p[k*3+j]=v[k*6+j]/s;nr[k*3+j]=v[k*6+3+j]/100;}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(nr,3));g.setIndex(new THREE.BufferAttribute(i,1));if(c)g.setAttribute('mt',new THREE.BufferAttribute(c,5));return g;}
function statue(C){const g=qgeo(C.hachi_v,C.hachi_i,2000);const m=new THREE.MeshStandardMaterial({color:0x6a5236,metalness:.85,roughness:.42});
  m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vP;'+NOISE).replace('#include <color_fragment>','#include <color_fragment>\nfloat pt=fbm(vP.xy*9.+vP.z*7.);diffuseColor.rgb=mix(diffuseColor.rgb*.55,mix(diffuseColor.rgb,vec3(.16,.22,.17),.35),smoothstep(.35,.65,pt));').replace('#include <roughnessmap_fragment>','float roughnessFactor=.3+.4*pt;');};
  const o=new THREE.Mesh(g,m);o.scale.setScalar(1.12);o.position.set(7.2,1.98,49.4);o.rotation.y=-Math.PI*.47;o.castShadow=o.receiveShadow=true;scene.add(o);
  const st=new THREE.MeshStandardMaterial({color:0x9d978d,roughness:.42});const b=(w,h,d,y)=>{const e=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),st);e.position.set(7.2,y,49.4);e.castShadow=e.receiveShadow=true;scene.add(e);};b(2,.4,2,.35);b(.98,1.43,1.3,1.26);
  M.sign(7.2,1.35,48.7,-1,0,.6,.3,.04,[.1265,.655,.249,.72]);}
function train(D){const A=D.tr.filter(t=>t[0]==='山手線').map(t=>t[1]);let P=null; // 南北につながる1本をつなぐ
  for(const s of A){if(s.some(p=>Math.abs(p[0]-54.7)<.5&&Math.abs(p[1]+11.2)<.5)&&s.length>3)P=s.slice();}
  if(!P)return;const pts=P.map(p=>new THREE.Vector3(p[0],6.75,p[1]));const a=pts[0],b=pts[pts.length-1];const fwd=[new THREE.Vector3(56.6,6.75,20),new THREE.Vector3(60,6.75,60),...[]];if(a.z>b.z)pts.reverse();
  trainPath=new THREE.CatmullRomCurve3([new THREE.Vector3(86,6.75,-448),new THREE.Vector3(80,6.75,-380),...pts.filter(p=>p.z>-330),...fwd]);trainPath.arcLengthDivisions=600;const L=trainPath.getLength();
  const m=new THREE.MeshStandardMaterial({map:T.signs,emissiveMap:T.signs,emissive:0xffffff,emissiveIntensity:.3,roughness:.35,metalness:.3});M.train=m;const g=new THREE.BoxGeometry(19.6,2.9,2.9);const uv=g.attributes.uv,n=g.attributes.normal;
  for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i);if(Math.abs(n.getZ(i))>.5)uv.setXY(i,.252+u*.245,.997-v*.12);else if(Math.abs(n.getX(i))>.5)uv.setXY(i,.02+u*.09,.99-v*.1);else uv.setXY(i,.255,.93);}
  trainObj=new THREE.InstancedMesh(g,m,10);trainObj.frustumCulled=false;trainObj.castShadow=true;scene.add(trainObj);trainObj.userData={L};
  const rl=new Buf({color:3});for(let s=0;s<L-4;s+=4){const p=trainPath.getPointAt(s/L),q=trainPath.getPointAt((s+4)/L),l=p.distanceTo(q),ux=(q.x-p.x)/l,uz=(q.z-p.z)/l;for(const o of[-.53,.53])box(rl,(p.x+q.x)/2-uz*o,6.82,(p.z+q.z)/2+ux*o,ux,uz,l,.14,.07,()=>rl.color.push(.35,.3,.27));}
  scene.add(new THREE.Mesh(rl.geo(),new THREE.MeshStandardMaterial({vertexColors:true,metalness:.7,roughness:.4})));}
let trainT=12;function updateTrain(dt){if(!trainObj)return;trainT+=dt;const {L}=trainObj.userData,per=48,t=trainT%per,m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler();for(let i=0;i<10;i++){const s=t*17-i*20-10;if(s<2||s>L-12){trainObj.setMatrixAt(i,m.makeScale(0,0,0));continue;}const p=trainPath.getPointAt(s/L),d=trainPath.getTangentAt(s/L);q.setFromEuler(e.set(0,Math.atan2(-d.z,d.x),0));m.compose(p.setY(6.95+1.6),q,new THREE.Vector3(1,1,1));trainObj.setMatrixAt(i,m);}trainObj.instanceMatrix.needsUpdate=true;}
